import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import type { CellStyle, ColDef, GridApi, RowClickedEvent } from 'ag-grid-community';
import { SpectrumChart, type SpectrumChartClickParams } from '@/components/common/SpectrumChart';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { colors, typography, type ThemeMode } from '@/theme/designTokens';
import type { TaskRunRecord } from '@/store/types';
import {
  buildSpectrumChartOption,
  type DetectedFeature,
  type TaskChartSeriesInput,
} from '@/utils/spectrumEngine';
import { ABSCISSA_SHORT_UNIT, formatDecimalNumber } from '@/utils/processingChain';
import type { ResultTableKey } from '@/utils/taskResults';

interface TaskSpectrumAndPeaksProps {
  task: TaskRunRecord;
  activeTable: ResultTableKey;
  selectedRowKey: string | null;
  selectedPeakKey: string | null;
  themeMode: ThemeMode;
  onSelectRowKey: (rowKey: string) => void;
  onSelectPeakKey: (peakKey: string | null) => void;
}

interface PeakGridRow {
  peakKey: string;
  index: number;
  kind: 'Peak' | 'Base';
  x: number;
  y: number;
  xLabel: string;
  yLabel: string;
}

export function makePeakKey(peak: DetectedFeature, index: number): string {
  return `${peak.kind}:${index}:${peak.x.toFixed(4)}`;
}

export function TaskSpectrumAndPeaks({
  task,
  activeTable,
  selectedRowKey,
  selectedPeakKey,
  themeMode,
  onSelectRowKey,
  onSelectPeakKey,
}: TaskSpectrumAndPeaksProps) {
  const { t } = useTranslation('tasks');
  const gridTheme = useWorkbenchGridTheme({ wrapperBorder: false });
  const peakGridApiRef = useRef<GridApi | null>(null);
  const [viewMode, setViewMode] = useState<'overlay' | 'selected'>('overlay');
  const [showRaw, setShowRaw] = useState(true);

  const bundle = task.resultBundle;
  const xShort = ABSCISSA_SHORT_UNIT[bundle.xUnit];

  // Build chart series pool aligned with the currently active result table domain
  const seriesPool = useMemo<TaskChartSeriesInput[]>(() => {
    const keys: string[] =
      activeTable === 'SampleCustom' || activeTable === 'StandardCustom'
        ? bundle.orderedSpectrumKeys
        : bundle.tables[activeTable].map((r) => r.rowKey);

    const resolvedKeys = keys.length > 0 ? keys : bundle.orderedSpectrumKeys;
    const out: TaskChartSeriesInput[] = [];
    for (const key of resolvedKeys) {
      const entry = bundle.spectraByRowKey[key];
      if (!entry) continue;
      out.push({
        rowKey: entry.rowKey,
        label: entry.label,
        sampleType: entry.sampleType,
        raw: entry.raw,
        processed: entry.processed,
        wavelengthValues: entry.wavelengthValues,
      });
    }
    return out;
  }, [bundle, activeTable]);

  const activeSpectrum = useMemo(() => {
    if (selectedRowKey && bundle.spectraByRowKey[selectedRowKey]) {
      return bundle.spectraByRowKey[selectedRowKey];
    }
    const firstKey = seriesPool[0]?.rowKey;
    return firstKey ? bundle.spectraByRowKey[firstKey] ?? null : null;
  }, [bundle.spectraByRowKey, selectedRowKey, seriesPool]);

  const peakRows = useMemo<PeakGridRow[]>(() => {
    const peaks = activeSpectrum?.peaks ?? [];
    const xFmt = bundle.peakParams?.abscissaDS ?? { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 1 };
    const yFmt = bundle.peakParams?.ordinateDS ?? { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 };
    return peaks.map((pk, idx) => ({
      peakKey: makePeakKey(pk, idx),
      index: idx + 1,
      kind: pk.kind,
      x: pk.x,
      y: pk.y,
      xLabel: formatDecimalNumber(pk.x, xFmt),
      yLabel: formatDecimalNumber(pk.y, yFmt),
    }));
  }, [activeSpectrum?.peaks, bundle.peakParams]);

  const highlightedPeak = useMemo<DetectedFeature | null>(() => {
    if (!selectedPeakKey || !activeSpectrum) return null;
    const matched = peakRows.find((r) => r.peakKey === selectedPeakKey);
    if (!matched) return null;
    return activeSpectrum.peaks[matched.index - 1] ?? null;
  }, [selectedPeakKey, activeSpectrum, peakRows]);

  // Sync Peak Table AG Grid selection when a peak marker is clicked on the chart
  useEffect(() => {
    const api = peakGridApiRef.current;
    if (!api || api.isDestroyed()) return;
    api.forEachNode((node) => {
      const data = node.data as PeakGridRow | undefined;
      if (!data) return;
      const shouldSelect = data.peakKey === selectedPeakKey;
      if (node.isSelected() !== shouldSelect) {
        node.setSelected(shouldSelect);
      }
      if (shouldSelect && node.rowIndex !== null) {
        api.ensureIndexVisible(node.rowIndex, 'middle');
      }
    });
  }, [selectedPeakKey, activeSpectrum?.rowKey]);

  const chartOption = useMemo(
    () =>
      buildSpectrumChartOption(
        task.methodSnapshot,
        {
          kind: 'taskResults',
          seriesList: seriesPool,
          selectedRowKey: activeSpectrum?.rowKey ?? null,
          showAllOverlay: viewMode === 'overlay',
          showRaw,
          xUnit: bundle.xUnit,
          yUnit: bundle.yUnit,
          rawCompatible: bundle.rawCompatible,
          peakThreshold: bundle.peakThreshold,
          peaks: activeSpectrum?.peaks ?? [],
          highlightedPeak,
          discrete: bundle.isDiscrete,
          wavelengths: bundle.wavelengths,
        },
        themeMode
      ),
    [
      task.methodSnapshot,
      seriesPool,
      activeSpectrum,
      viewMode,
      showRaw,
      bundle.xUnit,
      bundle.yUnit,
      bundle.rawCompatible,
      bundle.peakThreshold,
      bundle.isDiscrete,
      bundle.wavelengths,
      highlightedPeak,
      themeMode,
    ]
  );

  const handleChartClick = (params: SpectrumChartClickParams) => {
    const itemName = params.name ?? (params.data as { name?: string } | undefined)?.name;
    if (itemName?.startsWith('peak:') && activeSpectrum) {
      const pkIdx = Number(itemName.slice('peak:'.length));
      const pk = Number.isInteger(pkIdx) ? activeSpectrum.peaks[pkIdx] : undefined;
      if (pk) {
        const key = makePeakKey(pk, pkIdx);
        onSelectPeakKey(selectedPeakKey === key ? null : key);
        return;
      }
    }
    if (itemName && bundle.spectraByRowKey[itemName]) {
      onSelectRowKey(itemName);
      return;
    }
    if (params.seriesId?.startsWith('sample::')) {
      const clickedKey = params.seriesId.slice('sample::'.length);
      if (clickedKey) {
        onSelectRowKey(clickedKey);
        return;
      }
    }
    if (params.seriesName) {
      const matched = seriesPool.find((item) => item.label === params.seriesName);
      if (matched) {
        onSelectRowKey(matched.rowKey);
      }
    }
  };

  const peakColDefs = useMemo<ColDef<PeakGridRow>[]>(
    () => [
      {
        field: 'index',
        headerName: t('spectrumPeaks.columns.index'),
        width: 48,
        cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
      },
      {
        field: 'kind',
        headerName: t('spectrumPeaks.columns.type'),
        width: 78,
        valueFormatter: (p) =>
          p.value === 'Peak'
            ? t('spectrumPeaks.featureKind.Peak')
            : p.value === 'Base'
              ? t('spectrumPeaks.featureKind.Base')
              : String(p.value ?? ''),
        cellStyle: (params): CellStyle | null => ({
          fontWeight: 600,
          color:
            params.data?.kind === 'Peak'
              ? themeMode === 'dark'
                ? colors.series.roseDark
                : colors.series.rose
              : themeMode === 'dark'
                ? colors.series.blueDark
                : colors.series.blue,
        }),
      },
      {
        field: 'xLabel',
        headerName: t('spectrumPeaks.columns.abscissa', { unit: xShort }),
        flex: 1,
        minWidth: 108,
        cellStyle: (): CellStyle | null => ({ textAlign: 'right', fontWeight: 600 }),
      },
      {
        field: 'yLabel',
        headerName: t('spectrumPeaks.columns.ordinate', { unit: bundle.yUnit }),
        flex: 1,
        minWidth: 108,
        cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
      },
    ],
    [xShort, bundle.yUnit, themeMode, t]
  );

  const handlePeakRowClick = (event: RowClickedEvent<PeakGridRow>) => {
    const key = event.data?.peakKey;
    if (!key) return;
    onSelectPeakKey(selectedPeakKey === key ? null : key);
  };

  return (
    <Box
      sx={{
        display: 'grid',
        gap: 1.5,
        gridTemplateColumns: 'minmax(0, 1fr)',
        '@container tasks-canvas (min-width: 780px)': {
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(290px, 1fr)',
        },
      }}
    >
      {/* Spectrum Chart Panel */}
      <Paper
        variant="outlined"
        sx={{
          borderColor: 'var(--wb-rule)',
          bgcolor: 'var(--wb-surface)',
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            minHeight: 'var(--wb-panel-header)',
            px: 'var(--wb-inset)',
            py: 0.5,
            borderBottom: '1px solid var(--wb-rule-header)',
            bgcolor: 'var(--wb-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 0.75,
          }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
            <Typography variant="h3">{t('spectrumPeaks.spectrumTitle')}</Typography>
            {activeSpectrum && (
              <Box
                component="span"
                data-active-spectrum={activeSpectrum.label}
                sx={{
                  px: 0.75,
                  py: 0.15,
                  borderRadius: 'var(--wb-radius)',
                  bgcolor: 'var(--wb-selection)',
                  color: 'var(--wb-accent)',
                  border: '1px solid var(--wb-selection-border)',
                  fontSize: typography.labelSm.fontSize,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                }}
              >
                {activeSpectrum.label}
              </Box>
            )}
          </Stack>

          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            {!bundle.isDiscrete && bundle.rawCompatible && (
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Switch
                    size="small"
                    checked={showRaw}
                    onChange={(e) => setShowRaw(e.target.checked)}
                  />
                }
                label={<Typography variant="caption">{t('spectrumPeaks.rawSwitch')}</Typography>}
              />
            )}
            <ToggleButtonGroup
              exclusive
              size="small"
              value={viewMode}
              aria-label={t('spectrumPeaks.overlayModeAriaLabel')}
              onChange={(_, val: 'overlay' | 'selected' | null) => {
                if (val) setViewMode(val);
              }}
              sx={{
                '& .MuiToggleButton-root': {
                  py: 0.15,
                  px: 0.85,
                  fontSize: 11,
                  minHeight: 22,
                  textTransform: 'none',
                },
              }}
            >
              <ToggleButton value="overlay">{t('spectrumPeaks.overlay')}</ToggleButton>
              <ToggleButton value="selected">{t('spectrumPeaks.selected')}</ToggleButton>
            </ToggleButtonGroup>
          </Stack>
        </Box>

        <Box sx={{ p: 1.25 }}>
          <SpectrumChart option={chartOption} height={260} onChartClick={handleChartClick} />
        </Box>
      </Paper>

      {/* Peak Table Panel */}
      <Paper
        variant="outlined"
        sx={{
          borderColor: 'var(--wb-rule)',
          bgcolor: 'var(--wb-surface)',
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            minHeight: 'var(--wb-panel-header)',
            px: 'var(--wb-inset)',
            py: 0.5,
            borderBottom: '1px solid var(--wb-rule-header)',
            bgcolor: 'var(--wb-subtle)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 0.75,
          }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Typography variant="h3">{t('spectrumPeaks.peakTableTitle')}</Typography>
            <span className="wb-pill tabular-nums">{peakRows.length}</span>
          </Stack>

          {highlightedPeak && (
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <Typography
                variant="caption"
                data-highlighted-peak={`${highlightedPeak.kind}:${highlightedPeak.x.toFixed(1)}`}
                className="tabular-nums"
                sx={{ color: 'var(--wb-accent)', fontWeight: 600 }}
              >
                {t(`spectrumPeaks.featureKind.${highlightedPeak.kind}`)} {highlightedPeak.x.toFixed(1)} {xShort}
              </Typography>
              <Button
                size="small"
                variant="text"
                onClick={() => onSelectPeakKey(null)}
                sx={{ minHeight: 20, minWidth: 0, py: 0, px: 0.5, fontSize: typography.labelSm.fontSize }}
              >
                {t('spectrumPeaks.clear')}
              </Button>
            </Stack>
          )}
        </Box>

        <Box className="wb-grid" sx={{ flex: 1, minHeight: 260, width: '100%' }}>
          {!bundle.peakParams ? (
            <Box
              sx={{
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                p: 2,
                textAlign: 'center',
              }}
            >
              <Typography variant="body2" color="text.secondary">
                {t('spectrumPeaks.noPeakOperator')}
              </Typography>
            </Box>
          ) : (
            <AgGridReact<PeakGridRow>
              key={`${task.id}-${activeSpectrum?.rowKey ?? 'none'}-peaks`}
              theme={gridTheme}
              rowData={peakRows}
              columnDefs={peakColDefs}
              getRowId={(p) => p.data.peakKey}
              rowSelection={{ mode: 'singleRow', checkboxes: false, enableClickSelection: true }}
              onGridReady={(params) => {
                peakGridApiRef.current = params.api;
              }}
              onRowClicked={handlePeakRowClick}
              overlayNoRowsTemplate={`<span>${t('spectrumPeaks.noPeaksMatched')}</span>`}
              defaultColDef={{ resizable: true, sortable: true }}
              animateRows={false}
            />
          )}
        </Box>
      </Paper>
    </Box>
  );
}
