import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import type { EChartsOption } from 'echarts';
import { MoveRight, Play, Save } from 'lucide-react';
import type {
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  InstrumentRecord,
} from '@/contracts';
import { CELL_CHANGER_MODEL_LABELS, getInstrumentCapabilities } from '@/contracts';
import { FormCardGrid, FormField, FormSectionCard, FormSelect } from '@/components/form';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { colors, type ThemeMode } from '@/theme/designTokens';

interface CellChangerControlSectionProps {
  instrument: InstrumentRecord;
  setting: CellChangerControlSetting;
  calibrationTrace: CellChangerCalibrationPoint[];
  themeMode: ThemeMode;
  interlocked?: boolean;
  onMove: (position: number) => Promise<void>;
  onRunCalibration: () => Promise<{ steps: number[]; trace: CellChangerCalibrationPoint[] } | null>;
  onRequestSaveCalibration: (steps: number[]) => void;
}

export function CellChangerControlSection({
  instrument,
  setting,
  calibrationTrace,
  themeMode,
  interlocked = false,
  onMove,
  onRunCalibration,
  onRequestSaveCalibration,
}: CellChangerControlSectionProps) {
  const { t } = useTranslation('instrument');
  const [subTab, setSubTab] = useState<'position' | 'calibration'>('position');
  const [targetPos, setTargetPos] = useState(setting.position);
  const [pendingSteps, setPendingSteps] = useState<number[]>(setting.calibrationSteps);
  const [busy, setBusy] = useState(false);
  const disabledAll = busy || interlocked;

  useEffect(() => {
    setTargetPos(setting.position);
    setPendingSteps(setting.calibrationSteps);
  }, [setting]);

  const supportsCalibration = getInstrumentCapabilities(instrument.subType).supportsCellChangerCalibration;

  useEffect(() => {
    if (!supportsCalibration && subTab === 'calibration') {
      setSubTab('position');
    }
  }, [supportsCalibration, subTab]);

  const cellOptions = useMemo(
    () =>
      Array.from({ length: setting.cellChangerType }, (_, idx) => ({
        value: idx + 1,
        label: t('cellChanger.cellLabel', { index: idx + 1 }),
      })),
    [setting.cellChangerType, t]
  );

  const chartOption = useMemo<EChartsOption>(() => {
    const tokens = colors[themeMode];
    const traceColor = themeMode === 'dark' ? colors.series.tealDark : colors.series.teal;
    const peakColor = themeMode === 'dark' ? colors.series.roseDark : colors.series.rose;
    const traceData = calibrationTrace.map((pt) => [pt.step, pt.signal]);
    const peakData = pendingSteps.map((step, idx) => ({
      name: t('cellChanger.cellLabel', { index: idx + 1 }),
      value: [step, 92],
    }));

    return {
      animation: false,
      backgroundColor: 'transparent',
      grid: { left: 52, right: 16, top: 24, bottom: 32 },
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: tokens.surface,
        borderColor: tokens.borderStrong,
        textStyle: { color: tokens.onSurface, fontSize: 12 },
      },
      xAxis: {
        type: 'value',
        name: t('cellChanger.chart.motorStep'),
        nameLocation: 'middle',
        nameGap: 20,
        axisLabel: { color: tokens.textSecondary, fontSize: 11 },
        splitLine: { lineStyle: { color: tokens.border, width: 1 } },
      },
      yAxis: {
        type: 'value',
        name: t('cellChanger.chart.transmission'),
        nameLocation: 'middle',
        nameGap: 36,
        axisLabel: { color: tokens.textSecondary, fontSize: 11 },
        splitLine: { lineStyle: { color: tokens.border, width: 1 } },
      },
      series: [
        {
          name: t('cellChanger.chart.scanTrace'),
          type: 'line',
          showSymbol: false,
          lineStyle: { color: traceColor, width: 2 },
          data: traceData,
        },
        {
          name: t('cellChanger.chart.detectedPeaks'),
          type: 'scatter',
          symbolSize: 8,
          itemStyle: { color: peakColor, borderColor: tokens.surface, borderWidth: 1.5 },
          data: peakData,
        },
      ],
    };
  }, [calibrationTrace, pendingSteps, themeMode, t]);

  const handleRunCalibration = async () => {
    setBusy(true);
    try {
      const res = await onRunCalibration();
      if (res) {
        setPendingSteps(res.steps);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid var(--wb-rule)' }}>
        <Tabs
          value={subTab}
          onChange={(_, val: 'position' | 'calibration') => setSubTab(val)}
          sx={{ minHeight: 34 }}
        >
          <Tab value="position" label={t('cellChanger.tabPosition')} sx={{ minHeight: 34 }} />
          <Tab
            value="calibration"
            label={t('cellChanger.tabCalibration')}
            disabled={!supportsCalibration}
            sx={{ minHeight: 34 }}
          />
        </Tabs>
        <Typography variant="caption" color="text.secondary" sx={{ pr: 1 }}>
          {CELL_CHANGER_MODEL_LABELS[setting.cellChangerType]}
        </Typography>
      </Stack>

      {subTab === 'position' ? (
        <FormCardGrid>
          <FormSectionCard
            step={1}
            title={t('cellChanger.goToPosition')}
            meta={t('cellChanger.activeCell', { position: setting.position })}
          >
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
              <FormField label={t('cellChanger.targetCell')} htmlFor="cell-changer-target-cell">
                <FormSelect<number>
                  id="cell-changer-target-cell"
                  value={targetPos}
                  disabled={disabledAll}
                  options={cellOptions}
                  onChange={setTargetPos}
                />
              </FormField>
              <Button
                size="small"
                variant="contained"
                startIcon={<MoveRight size={14} />}
                disabled={disabledAll}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onMove(targetPos);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('cellChanger.move')}
              </Button>
            </Box>

            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
              {cellOptions.map((cell) => {
                const isCurrent = cell.value === setting.position;
                return (
                  <Button
                    key={cell.value}
                    size="small"
                    variant={isCurrent ? 'contained' : 'outlined'}
                    color={isCurrent ? 'primary' : 'inherit'}
                    disabled={disabledAll}
                    onClick={async () => {
                      setTargetPos(cell.value);
                      setBusy(true);
                      try {
                        await onMove(cell.value);
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="tabular-nums"
                    sx={{ minWidth: 64 }}
                  >
                    {cell.label}
                  </Button>
                );
              })}
            </Stack>
          </FormSectionCard>
        </FormCardGrid>
      ) : (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button
              size="small"
              variant="outlined"
              startIcon={<Play size={14} />}
              disabled={disabledAll}
              onClick={() => void handleRunCalibration()}
            >
              {t('cellChanger.startScan')}
            </Button>
            <Button
              size="small"
              variant="contained"
              startIcon={<Save size={14} />}
              disabled={disabledAll || pendingSteps.length === 0}
              onClick={() => onRequestSaveCalibration(pendingSteps)}
            >
              {t('cellChanger.saveCalibrationEs')}
            </Button>
          </Stack>

          <FormSectionCard
            title={t('cellChanger.opticalAlignmentTrace')}
            meta={calibrationTrace.length > 0 ? t('cellChanger.peaksDetected', { count: pendingSteps.length }) : t('cellChanger.ready')}
          >
            {calibrationTrace.length > 0 ? (
              <SpectrumChart option={chartOption} height={240} />
            ) : (
              <Box
                sx={{
                  height: 180,
                  display: 'grid',
                  placeItems: 'center',
                  color: 'var(--wb-muted)',
                  border: '1px dashed var(--wb-rule)',
                  borderRadius: 'var(--wb-radius)',
                }}
              >
                <Typography variant="body2">{t('cellChanger.emptyScanPrompt')}</Typography>
              </Box>
            )}
          </FormSectionCard>

          <FormSectionCard title={t('cellChanger.calibratedCellSteps')}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))',
                gap: 1,
              }}
            >
              {pendingSteps.map((step, idx) => (
                <Paper
                  key={idx}
                  variant="outlined"
                  sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}
                >
                  <Typography variant="caption" color="text.secondary">
                    {t('cellChanger.cellLabel', { index: idx + 1 })}
                  </Typography>
                  <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                    {t('cellChanger.stepsValue', { steps: step })}
                  </Typography>
                </Paper>
              ))}
            </Box>
          </FormSectionCard>
        </Stack>
      )}
    </Stack>
  );
}
