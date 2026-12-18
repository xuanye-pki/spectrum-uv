import type { EChartsOption } from 'echarts';
import type { MethodRecord, OrdinateType } from '@/schemas/methodSchema';
import { colors, spacing, typography, type ThemeMode } from '@/theme/designTokens';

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

function formatOrdinateAxisName(ordinate: OrdinateType): string {
  switch (ordinate) {
    case 'Absorbance':
      return 'Absorbance (A)';
    case 'Transmittance':
      return 'Transmittance (%T)';
    case 'Reflectance':
      return 'Reflectance (%R)';
    case 'E1':
      return 'Energy (E1)';
    case 'E2':
      return 'Energy (E2)';
  }
}

export function computeMethodSpectra(m: MethodRecord): ComputedSpectra {
  const { start, end } = m.dataCollection;
  if (!(start >= 190 && end <= 1100 && end > start)) {
    return { raw: [], processed: [], peaks: [], peakThreshold: null, start, end };
  }
  const count = 120;
  const raw: SpectrumPoint[] = [];

  for (let i = 0; i <= count; i++) {
    const wl = start + ((end - start) * i) / count;
    const p1 = 0.86 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.3)) / ((end - start) * 0.065), 2));
    const p2 = 0.46 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.44)) / ((end - start) * 0.075), 2));
    const p3 = 0.24 * Math.exp(-Math.pow((wl - (start + (end - start) * 0.68)) / ((end - start) * 0.05), 2));
    const noise = 0.03 * Math.sin(i * 1.85) + 0.016 * Math.cos(i * 3.6);
    const y = Math.max(0.02, 0.06 + p1 + p2 + p3 + noise);
    raw.push({ x: wl, y: Number(y.toFixed(4)) });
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
  mode: 'acquisition' | 'quant' | 'processing' | {
    kind: 'ramp' | 'calibration'; line: number[][]; points?: number[][];
  },
  themeMode: ThemeMode = 'light'
): EChartsOption {
  const dc = m.dataCollection;
  const q = m.quant;
  const palette = colors[themeMode];
  const isDark = themeMode === 'dark';

  // Scientific series colors from flow-pilot DESIGN.md (status colors are never used for data curves)
  const primaryCurve = isDark ? colors.series.tealDark : colors.series.teal;
  const rawCurve = isDark ? colors.series.slateDark : colors.series.slate;
  const changeoverColor = isDark ? colors.series.amberDark : colors.series.amber;
  const baselineColor = isDark ? colors.series.blueDark : colors.series.blue;
  const thresholdColor = isDark ? colors.series.violetDark : colors.series.violet;
  const peakMarkerColor = isDark ? colors.series.roseDark : colors.series.rose;

  const axisText = {
    color: palette.textSecondary,
    fontFamily: typography.chartLabel.fontFamily,
    fontSize: typography.chartLabel.fontSize,
  };
  const axisLine = { lineStyle: { color: palette.borderStrong } };
  const splitLine = { lineStyle: { color: palette.border, width: spacing.chart.gridLine } };

  if (typeof mode === 'object') {
    const ramp = mode.kind === 'ramp';
    const axis = { axisLabel: axisText, nameTextStyle: axisText, axisLine, splitLine, nameLocation: 'middle' as const };
    return {
      animation: false,
      grid: { top: 16, left: 76, right: 26, bottom: 54 },
      tooltip: { trigger: 'item', renderMode: 'richText', backgroundColor: palette.surface, textStyle: axisText },
      xAxis: { ...axis, type: 'value', name: ramp ? 'Time (min)' : 'Concentration (' + q.unit + ')', nameGap: 32 },
      yAxis: { ...axis, type: 'value', scale: true, name: ramp ? 'Temperature (°C)' : 'Response', nameGap: 52 },
      series: [
        { type: 'line', data: mode.line, showSymbol: ramp, color: primaryCurve },
        { type: 'scatter', data: mode.points ?? [], color: baselineColor },
      ],
    };
  }

  if (mode === 'acquisition' && (m.methodType === 'WavelengthProgram' || m.methodType === 'WavelengthQuant')) {
    if (!dc.wavelengths.length) return { animation: false, series: [] };
    const min = Math.min(...dc.wavelengths);
    const max = Math.max(...dc.wavelengths);
    const padding = Math.max(1, (max - min) * 0.08);
    return {
      animation: false,
      grid: { top: 24, bottom: 54, left: 26, right: 26 },
      tooltip: {
        trigger: 'item', confine: true, renderMode: 'richText', formatter: '{b}',
        backgroundColor: palette.surface,
        borderColor: palette.borderStrong,
        textStyle: { ...axisText, color: palette.onSurface },
      },
      xAxis: {
        type: 'value', name: 'Wavelength (nm)', nameLocation: 'middle', nameGap: 32,
        min: min - padding, max: max + padding, axisLine, splitLine,
        axisLabel: { ...axisText, hideOverlap: true, showMinLabel: false, showMaxLabel: false },
        nameTextStyle: axisText,
      },
      yAxis: { type: 'value', min: 0, max: 1, show: false },
      series: [{
        type: 'scatter', color: primaryCurve, symbolSize: 9,
        label: { ...axisText, show: true, position: 'top', formatter: '{b}' },
        labelLayout: { hideOverlap: true },
        // Stagger nearby labels without introducing a measured ordinate.
        data: dc.wavelengths.map((wl, index) => ({
          name: wl + ' nm', value: [wl, dc.wavelengths.length === 1 ? 0.5 : 0.8 - (index % 4) * 0.21],
        })),
      }],
    };
  }

  const { raw, processed, peaks, peakThreshold, start, end } = computeMethodSpectra(m);
  if (!raw.length) return { animation: false, series: [] };
  const markLineData: Array<Record<string, unknown>> = [];
  const markAreaData: Array<[Record<string, unknown>, Record<string, unknown>]> = [];

  if (mode === 'acquisition' && dc.isUVLamp && dc.isVisibleLamp) {
    if (dc.lampChangeOverWavelength >= start && dc.lampChangeOverWavelength <= end) {
      markLineData.push({
        xAxis: dc.lampChangeOverWavelength,
        lineStyle: { color: changeoverColor, type: 'dashed', width: spacing.chart.line },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: `Switch ${dc.lampChangeOverWavelength} nm`,
          color: changeoverColor,
          fontSize: 11,
        },
      });
    }
  }

  if (mode === 'quant') {
    const s1 = Math.max(start, Math.min(end, q.signalStart));
    const s2 =
      q.ordinateMode === 'Wavelength' ? Math.min(end, s1 + 2) : Math.max(start, Math.min(end, q.signalEnd));
    markAreaData.push([
      {
        name: q.ordinateMode,
        xAxis: Math.min(s1, s2),
        itemStyle: { color: isDark ? 'rgba(107, 160, 232, 0.20)' : 'rgba(57, 113, 193, 0.14)' },
      },
      { xAxis: Math.max(s1, s2) },
    ]);
    if (q.baselineMode === 'OnePoint') {
      markLineData.push({
        xAxis: q.basePoint1,
        lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: `Base ${q.basePoint1} nm`,
          color: baselineColor,
          fontSize: 11,
        },
      });
    } else if (q.baselineMode === 'TwoPoint') {
      markLineData.push(
        {
          xAxis: q.basePoint1,
          lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
          label: {
            position: 'insideEndTop',
            distance: 4,
            formatter: `B1 ${q.basePoint1} nm`,
            color: baselineColor,
            fontSize: 11,
          },
        },
        {
          xAxis: q.basePoint2,
          lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
          label: {
            position: 'insideEndTop',
            distance: 4,
            formatter: `B2 ${q.basePoint2} nm`,
            color: baselineColor,
            fontSize: 11,
          },
        }
      );
    }
  }

  if (mode === 'processing' && peakThreshold !== null) {
    markLineData.push({
      yAxis: peakThreshold,
      lineStyle: { color: thresholdColor, type: 'dotted', width: spacing.chart.line },
      label: {
        position: 'insideEndTop',
        distance: 4,
        formatter: `Threshold ${peakThreshold.toFixed(2)} A`,
        color: thresholdColor,
        fontSize: 11,
      },
    });
  }

  const series: EChartsOption['series'] = [
    {
      name: 'Raw Spectrum',
      type: 'line',
      data: raw.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: spacing.chart.line, type: 'dashed', color: rawCurve },
      itemStyle: { color: rawCurve },
      smooth: false,
    },
    {
      name: mode === 'processing' ? 'Processed Spectrum' : 'Reference Spectrum',
      type: 'line',
      data: processed.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: spacing.chart.selectedLine, color: primaryCurve },
      itemStyle: { color: primaryCurve },
      markLine: markLineData.length > 0 ? { symbol: 'none', silent: true, data: markLineData as never } : undefined,
      markArea: markAreaData.length > 0 ? { silent: true, data: markAreaData as never } : undefined,
    },
  ];

  if (mode === 'processing' && peaks.length > 0) {
    series.push({
      name: 'Detected Peaks',
      type: 'scatter',
      data: peaks.map((p) => [p.x, p.y]),
      symbolSize: spacing.chart.marker * 2,
      itemStyle: { color: peakMarkerColor, borderColor: palette.surface, borderWidth: 1.5 },
      label: {
        show: true,
        position: 'top',
        formatter: (params: unknown) => {
          const val = (params as { value: [number, number] }).value;
          return `${val[0].toFixed(0)} nm`;
        },
        fontSize: 11,
        fontFamily: typography.chartLabel.fontFamily,
        color: palette.onSurface,
      },
    });
  }

  return {
    animation: false,
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: palette.surface,
      borderColor: palette.borderStrong,
      textStyle: {
        color: palette.onSurface,
        fontFamily: typography.chartLabel.fontFamily,
        fontSize: typography.chartLabel.fontSize,
      },
      valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '—')),
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 14,
      itemHeight: 8,
      itemGap: 12,
      textStyle: {
        fontSize: 11,
        fontFamily: typography.chartLabel.fontFamily,
        color: palette.textSecondary,
      },
    },
    grid: {
      left: 58,
      right: 14,
      top: 30,
      bottom: 40,
    },
    xAxis: {
      type: 'value',
      name: 'Wavelength (nm)',
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: axisText,
      min: start,
      max: end,
      axisLabel: axisText,
      axisLine,
      splitLine,
    },
    yAxis: {
      type: 'value',
      name: formatOrdinateAxisName(dc.ordinateType),
      nameLocation: 'middle',
      nameGap: 42,
      nameRotate: 90,
      nameTextStyle: axisText,
      axisLabel: axisText,
      axisLine: { ...axisLine, show: true },
      splitLine,
    },
    series,
  };
}
