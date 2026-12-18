import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { Box } from '@mui/material';

interface SpectrumChartProps {
  option: EChartsOption;
  height?: number | string;
}

export function SpectrumChart({ option, height = 220 }: SpectrumChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el);
    chartRef.current = instance;

    const observer = new ResizeObserver(() => {
      instance.resize();
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      instance.dispose();
      chartRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.setOption(option, { notMerge: true });
  }, [option]);

  return (
    <Box
      ref={containerRef}
      sx={{
        width: '100%',
        height,
        minHeight: typeof height === 'number' ? height : 180,
      }}
    />
  );
}
