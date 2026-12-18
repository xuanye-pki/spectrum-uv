import type { EChartsOption } from 'echarts';
import type { MethodRecord } from '@/schemas/methodSchema';

export interface SpectrumPoint {
  x: number;
  y: number;
}

export interface ComputedSpectra {
  raw: SpectrumPoint[];
  processed: SpectrumPoint[];
  peaks: SpectrumPoint[];
  peakThreshold: number | null;
  start: number;
  end: number;
}

export function computeMethodSpectra(m: MethodRecord): ComputedSpectra {
  const start = Math.max(190, Math.min(950, Number(m.dataCollection.start) || 200));
  const end = Math.max(start + 20, Math.min(1100, Number(m.dataCollection.end) || 400));
  const count = 120;
  const raw: SpectrumPoint[] = [];

  for (let i = 0; i <= count; i++) {
    const wl = start + ((end - start) * i) / count;
    const p1 = 0.86 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.30)) / ((end - start) * 0.065), 2));
    const p2 = 0.46 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.44)) / ((end - start) * 0.075), 2));
    const p3 = 0.24 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.68)) / ((end - start) * 0.05), 2));
    const noise = 0.03 * Math.sin(i * 1.85) + 0.016 * Math.cos(i * 3.6);
    const y = Math.max(0.02, 0.06 + p1 + p2 + p3 + noise);
    raw.push({ x: Number(wl.toFixed(1)), y: Number(y.toFixed(4)) });
  }

  let processed = raw.map((pt) => ({ ...pt }));
  let peaks: SpectrumPoint[] = [];
  let peakThreshold: number | null = null;

  for (const step of m.processSteps) {
    if (!step.enabled) continue;
    if (step.type === 'Smooth') {
      const half = Math.max(1, Math.floor((Number(step.params.points) || 5) / 2));
      processed = processed.map((pt, idx) => {
        let sum = 0;
        let n = 0;
        for (let k = -half; k <= half; k++) {
          const j = idx + k;
          if (j >= 0 && j < processed.length) {
            sum += processed[j].y;
            n++;
          }
        }
        return { x: pt.x, y: Number((sum / n).toFixed(4)) };
      });
    } else if (step.type === 'Derivative') {
      const order = Number(step.params.order) || 1;
      for (let o = 0; o < order; o++) {
        processed = processed.map((pt, idx) => {
          const prev = processed[Math.max(0, idx - 1)].y;
          const next = processed[Math.min(processed.length - 1, idx + 1)].y;
          return { x: pt.x, y: Number((0.42 + (next - prev) * 4.2).toFixed(4)) };
        });
      }
    } else if (step.type === 'Normalize') {
      const maxY = Math.max(...processed.map((p) => p.y), 0.001);
      processed = processed.map((pt) => ({ x: pt.x, y: Number((pt.y / maxY).toFixed(4)) }));
    } else if (step.type === 'PeakTable') {
      peakThreshold = Number(step.params.threshold) || 0.15;
      const maxPeaks = Number(step.params.maxPeaks) || 5;
      const found: SpectrumPoint[] = [];
      for (let i = 2; i < processed.length - 2; i++) {
        const cur = processed[i];
        if (
          cur.y > peakThreshold &&
          cur.y >= processed[i - 1].y &&
          cur.y >= processed[i + 1].y &&
          cur.y >= processed[i - 2].y &&
          cur.y >= processed[i + 2].y
        ) {
          found.push(cur);
        }
      }
      peaks = found.sort((a, b) => b.y - a.y).slice(0, maxPeaks);
    }
  }

  return { raw, processed, peaks, peakThreshold, start, end };
}

export function buildSpectrumChartOption(
  m: MethodRecord,
  mode: 'acquisition' | 'quant' | 'processing'
): EChartsOption {
  const { raw, processed, peaks, peakThreshold, start, end } = computeMethodSpectra(m);
  const dc = m.dataCollection;
  const q = m.quant;

  const markLineData: Array<Record<string, unknown>> = [];
  const markAreaData: Array<[Record<string, unknown>, Record<string, unknown>]> = [];

  if (mode === 'acquisition' && dc.isUVLamp && dc.isVisibleLamp) {
    if (dc.lampChangeOverWavelength >= start && dc.lampChangeOverWavelength <= end) {
      markLineData.push({
        xAxis: dc.lampChangeOverWavelength,
        lineStyle: { color: '#D97706', type: 'dashed', width: 1.5 },
        label: { formatter: `Switch ${dc.lampChangeOverWavelength}nm`, color: '#B45309', fontSize: 11 },
      });
    }
  }

  if (mode === 'quant') {
    const s1 = Math.max(start, Math.min(end, q.signalStart));
    const s2 = q.ordinateMode === 'Wavelength' ? Math.min(end, s1 + 2) : Math.max(start, Math.min(end, q.signalEnd));
    markAreaData.push([
      {
        name: q.ordinateMode,
        xAxis: Math.min(s1, s2),
        itemStyle: { color: 'rgba(70, 0, 185, 0.14)' },
      },
      { xAxis: Math.max(s1, s2) },
    ]);
    if (q.baselineMode === 'OnePoint') {
      markLineData.push({
        xAxis: q.basePoint1,
        lineStyle: { color: '#0284C7', type: 'dashed', width: 1.5 },
        label: { formatter: `Base ${q.basePoint1}nm`, color: '#0369A1', fontSize: 11 },
      });
    } else if (q.baselineMode === 'TwoPoint') {
      markLineData.push(
        {
          xAxis: q.basePoint1,
          lineStyle: { color: '#0284C7', type: 'dashed', width: 1.5 },
          label: { formatter: `B1 ${q.basePoint1}`, color: '#0369A1', fontSize: 11 },
        },
        {
          xAxis: q.basePoint2,
          lineStyle: { color: '#0284C7', type: 'dashed', width: 1.5 },
          label: { formatter: `B2 ${q.basePoint2}`, color: '#0369A1', fontSize: 11 },
        }
      );
    }
  }

  if (mode === 'processing' && peakThreshold !== null) {
    markLineData.push({
      yAxis: peakThreshold,
      lineStyle: { color: '#15803D', type: 'dotted', width: 1.2 },
      label: { formatter: `Threshold ${peakThreshold.toFixed(2)}A`, color: '#15803D', fontSize: 11 },
    });
  }

  const series: EChartsOption['series'] = [
    {
      name: 'Raw Spectrum',
      type: 'line',
      data: raw.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: 1.2, type: 'dashed', color: '#9CA3AF' },
      smooth: false,
    },
    {
      name: mode === 'processing' ? 'Processed Spectrum' : 'Reference Spectrum',
      type: 'line',
      data: processed.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: 2, color: '#4600B9' },
      areaStyle: {
        color: 'rgba(70, 0, 185, 0.06)',
      },
      markLine: markLineData.length > 0 ? { symbol: 'none', silent: true, data: markLineData as never } : undefined,
      markArea: markAreaData.length > 0 ? { silent: true, data: markAreaData as never } : undefined,
    },
  ];

  if (mode === 'processing' && peaks.length > 0) {
    series.push({
      name: 'Detected Peaks',
      type: 'scatter',
      data: peaks.map((p) => [p.x, p.y]),
      symbolSize: 8,
      itemStyle: { color: '#DC2626', borderColor: '#FFFFFF', borderWidth: 1.5 },
      label: {
        show: true,
        position: 'top',
        formatter: (params: unknown) => {
          const val = (params as { value: [number, number] }).value;
          return `${val[0].toFixed(0)}nm`;
        },
        fontSize: 11,
        color: '#18181B',
      },
    });
  }

  return {
    animationDuration: 220,
    tooltip: {
      trigger: 'axis',
      textStyle: { fontSize: 12 },
      valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '')),
    },
    legend: {
      top: 0,
      right: 6,
      itemWidth: 14,
      itemHeight: 8,
      textStyle: { fontSize: 11, color: '#52525B' },
    },
    grid: {
      left: 42,
      right: 16,
      top: 28,
      bottom: 26,
    },
    xAxis: {
      type: 'value',
      min: start,
      max: end,
      axisLabel: { fontSize: 11, color: '#52525B', formatter: '{value} nm' },
      splitLine: { lineStyle: { color: '#ECEEF4' } },
    },
    yAxis: {
      type: 'value',
      axisLabel: { fontSize: 11, color: '#52525B' },
      splitLine: { lineStyle: { color: '#ECEEF4' } },
    },
    series,
  };
}
