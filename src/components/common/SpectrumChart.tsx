import { useEffect, useRef } from 'react';
import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { Box } from '@mui/material';

export interface SpectrumChartClickParams {
  seriesId?: string;
  seriesName?: string;
  seriesType?: string;
  dataIndex?: number;
  data?: unknown;
  name?: string;
}

interface SpectrumChartProps {
  option: EChartsOption;
  height?: number | string;
  onChartClick?: (params: SpectrumChartClickParams) => void;
}

export function SpectrumChart({ option, height = 220, onChartClick }: SpectrumChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const onClickRef = useRef<SpectrumChartProps['onChartClick']>(onChartClick);
  onClickRef.current = onChartClick;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const instance = echarts.init(el);
    chartRef.current = instance;

    instance.on('click', (params: unknown) => {
      const p = params as SpectrumChartClickParams;
      onClickRef.current?.({
        seriesId: p.seriesId,
        seriesName: p.seriesName,
        seriesType: p.seriesType,
        dataIndex: p.dataIndex,
        data: p.data,
        name: p.name,
      });
    });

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
