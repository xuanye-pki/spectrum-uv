import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  Tab,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import type { CellStyle, ColDef, GridApi, ICellRendererParams, RowClickedEvent } from 'ag-grid-community';
import { Thermometer } from 'lucide-react';
import { colors, typography, type ThemeMode } from '@/theme/designTokens';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import type { TaskRunRecord } from '@/store/types';
import {
  RESULT_TABLE_SPECS,
  type ResultTableKey,
  type RoutedEquationColumn,
  type TaskCustomSummaryRow,
  type TaskResultRow,
} from '@/utils/taskResults';
import type { ConditionFillTone } from '@/schemas/processingSchema';

interface TaskResultsTablesProps {
  task: TaskRunRecord;
  activeTable: ResultTableKey;
  selectedRowKey: string | null;
  themeMode: ThemeMode;
  onTableChange: (table: ResultTableKey) => void;
  onSelectRowKey: (rowKey: string) => void;
}

function resolveToneSurface(tone: ConditionFillTone, mode: ThemeMode): string | undefined {
  if (!tone) return undefined;
  return colors[mode].statusSurface[tone];
}

function resolveToneColor(tone: ConditionFillTone, mode: ThemeMode): string | undefined {
  if (!tone) return undefined;
  return colors[mode].status[tone];
}

function formatTempValue(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toFixed(2);
}

function SampleStatusCell(params: ICellRendererParams<TaskResultRow>) {
  const status = params.data?.status;
  if (!status) return <span>—</span>;
  const tone =
    status === 'Complete'
      ? { color: 'var(--wb-good)', bg: 'var(--wb-good-bg)' }
      : status === 'Aborted'
        ? { color: 'var(--wb-danger)', bg: 'var(--wb-danger-bg)' }
        : { color: 'var(--wb-warning)', bg: 'var(--wb-warning-bg)' };
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 0.75,
        height: 18,
        borderRadius: 'var(--wb-radius)',
        bgcolor: tone.bg,
        color: tone.color,
        fontSize: typography.badgeSm.fontSize,
        fontWeight: 600,
        lineHeight: 1,
      }}
    >
      {status}
    </Box>
  );
}

function CustomTargetBadgeCell(params: ICellRendererParams<TaskCustomSummaryRow>) {
  const target = params.data?.targetTable;
  if (!target) return <span>—</span>;
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: 0.75,
        height: 18,
        borderRadius: 'var(--wb-radius)',
        bgcolor: 'var(--wb-info-bg)',
        color: 'var(--wb-info)',
        fontSize: typography.badgeSm.fontSize,
        fontWeight: 600,
      }}
    >
      {target}
    </Box>
  );
}

export function TaskResultsTables({
  task,
  activeTable,
  selectedRowKey,
  themeMode,
  onTableChange,
  onSelectRowKey,
}: TaskResultsTablesProps) {
  const { t } = useTranslation('tasks');
  const gridTheme = useWorkbenchGridTheme({ wrapperBorder: false });
  const gridApiRef = useRef<GridApi | null>(null);
  const [showTempCols, setShowTempCols] = useState(true);
  const [sampleTypeFilter, setSampleTypeFilter] = useState<'ALL' | 'Sample' | 'Control' | 'Blank'>('ALL');

  const bundle = task.resultBundle;
  const isCustomTable = activeTable === 'SampleCustom' || activeTable === 'StandardCustom';
  const isReplicateTable = activeTable === 'SampleReplicate' || activeTable === 'StandardReplicate';
  const isQuant =
    task.methodType === 'ScanningQuant' || task.methodType === 'WavelengthQuant';
  const isTimeDrive = task.methodType === 'TimeDrive';
  const routedCols = bundle.routedEquations.byTable[activeTable];
  const tempCtx = bundle.temperatureContext;

  const rowData = useMemo(() => {
    if (isCustomTable) {
      return bundle.tables[activeTable];
    }
    const rows = bundle.tables[activeTable];
    if (activeTable === 'SampleResult' && sampleTypeFilter !== 'ALL') {
      return rows.filter((r) => r.sampleType === sampleTypeFilter);
    }
    return rows;
  }, [bundle.tables, activeTable, isCustomTable, sampleTypeFilter]);

  // Keep AG Grid selection synchronized when selection originates from the Spectrum Chart
  useEffect(() => {
    const api = gridApiRef.current;
    if (!api || api.isDestroyed() || !selectedRowKey || isCustomTable) return;
    api.forEachNode((node) => {
      const data = node.data as TaskResultRow | undefined;
      if (!data) return;
      const shouldSelect = data.rowKey === selectedRowKey;
      if (node.isSelected() !== shouldSelect) {
        node.setSelected(shouldSelect);
      }
      if (shouldSelect && node.rowIndex !== null) {
        api.ensureIndexVisible(node.rowIndex, 'middle');
      }
    });
  }, [selectedRowKey, activeTable, task.id, isCustomTable]);

  const sampleColDefs = useMemo<ColDef<TaskResultRow>[]>(() => {
    const cols: ColDef<TaskResultRow>[] = [
      {
        field: 'sampleId',
        headerName: t('resultsTables.columns.sampleId'),
        pinned: 'left',
        minWidth: 108,
        width: 118,
        cellStyle: (): CellStyle | null => ({ fontWeight: 600 }),
      },
      {
        field: 'sampleType',
        headerName: t('resultsTables.columns.type'),
        width: 80,
      },
    ];

    if (isReplicateTable) {
      cols.push({
        field: 'replicateIndex',
        headerName: task.methodSnapshot.tableFormat.mode === 'Replicates'
          ? t('resultsTables.columns.repIndex')
          : t('resultsTables.columns.measIndex'),
        width: 78,
        valueFormatter: (p) => (p.value != null ? `#${p.value}` : '—'),
        cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
      });
    }

    cols.push(
      {
        field: 'cell',
        headerName: t('resultsTables.columns.cell'),
        width: 58,
        cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
      },
      {
        field: 'status',
        headerName: t('resultsTables.columns.status'),
        width: 88,
        cellRenderer: SampleStatusCell,
      }
    );

    if (isQuant) {
      cols.push(
        {
          field: 'quantConcentration',
          headerName: `${task.methodSnapshot.quant.componentName} (${task.methodSnapshot.quant.unit})`,
          width: 126,
          minWidth: 110,
          valueFormatter: (p) => (typeof p.value === 'number' ? p.value.toFixed(2) : '—'),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        },
        {
          field: 'quantOrdinate',
          headerName: t('resultsTables.columns.ordinate', { unit: bundle.yUnit }),
          width: 104,
          valueFormatter: (p) => (typeof p.value === 'number' ? p.value.toFixed(4) : '—'),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        }
      );
    }

    if (isTimeDrive) {
      cols.push(
        {
          field: 'rateSlope',
          headerName: t('resultsTables.columns.slope'),
          width: 108,
          valueFormatter: (p) => (typeof p.value === 'number' ? p.value.toFixed(5) : '—'),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        },
        {
          field: 'rateActivity',
          headerName: t('resultsTables.columns.activity', { unit: task.methodSnapshot.timeDrive.enzymeUnit }),
          width: 124,
          valueFormatter: (p) => (typeof p.value === 'number' ? p.value.toFixed(2) : '—'),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        }
      );
    }

    if (bundle.isDiscrete) {
      for (const wl of bundle.wavelengths) {
        cols.push({
          colId: `wl_${wl}`,
          headerName: t('resultsTables.columns.wavelength', { wl, unit: bundle.yUnit }),
          width: 110,
          valueGetter: (p) => p.data?.wavelengthValues[wl],
          valueFormatter: (p) => (typeof p.value === 'number' ? p.value.toFixed(4) : '—'),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        });
      }
    }

    // Dynamic Equation columns routed by analyzeEquationTargetTable
    for (const eqCol of routedCols) {
      const header = eqCol.unit ? `${eqCol.columnName} (${eqCol.unit})` : eqCol.columnName;
      cols.push({
        colId: `eq_${eqCol.stepId}`,
        headerName: header,
        width: 142,
        minWidth: 120,
        valueGetter: (p) => p.data?.equations[eqCol.stepId]?.displayText ?? '—',
        cellStyle: (params): CellStyle | null => {
          const cell = params.data?.equations[eqCol.stepId];
          const base: CellStyle = { textAlign: 'right', fontWeight: 600 };
          if (!cell) return base;
          if (cell.rawNumber === null && cell.errorReason) {
            return { ...base, color: colors[themeMode].status.negative };
          }
          const bg = resolveToneSurface(cell.format.fillTone, themeMode);
          const fg = cell.format.active ? resolveToneColor(cell.format.fillTone, themeMode) : undefined;
          const style: CellStyle = { ...base };
          if (bg) style.backgroundColor = bg;
          if (fg) style.color = fg;
          return style;
        },
      });
    }

    // Measured Temperature columns (PTCK ActualTemp / CalcTemp / Monitor & Peltier probes)
    if (showTempCols) {
      cols.push(
        {
          colId: 'temp_actual',
          headerName: t('resultsTables.columns.actualTemp'),
          width: 124,
          valueGetter: (p) => p.data?.temperature?.actualTempC ?? null,
          valueFormatter: (p) => formatTempValue(p.value as number | null),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        },
        {
          colId: 'temp_calc',
          headerName: t('resultsTables.columns.calcTemp'),
          width: 116,
          valueGetter: (p) => p.data?.temperature?.calcTempC ?? null,
          valueFormatter: (p) => formatTempValue(p.value as number | null),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        },
        {
          colId: 'temp_monitor',
          headerName: t('resultsTables.columns.monitor'),
          width: 94,
          valueGetter: (p) => p.data?.temperature?.monitor ?? '—',
        },
        {
          colId: 'temp_probe',
          headerName: t('resultsTables.columns.peltierProbe'),
          width: 132,
          valueGetter: (p) => p.data?.temperature?.externalProbeTempC ?? p.data?.temperature?.blockTempC ?? null,
          valueFormatter: (p) => formatTempValue(p.value as number | null),
          cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
        }
      );
    }

    if (bundle.peakParams) {
      cols.push({
        field: 'peakCount',
        headerName: t('resultsTables.columns.peaks'),
        width: 72,
        cellStyle: (): CellStyle | null => ({ textAlign: 'right' }),
      });
    }

    return cols;
  }, [
    isReplicateTable,
    isQuant,
    isTimeDrive,
    bundle.isDiscrete,
    bundle.wavelengths,
    bundle.yUnit,
    bundle.peakParams,
    routedCols,
    showTempCols,
    task.methodSnapshot,
    themeMode,
    t,
  ]);

  const customColDefs = useMemo<ColDef<TaskCustomSummaryRow>[]>(
    () => [
      {
        field: 'metricName',
        headerName: t('resultsTables.columns.metric'),
        minWidth: 160,
        flex: 1,
        cellStyle: (): CellStyle | null => ({ fontWeight: 600 }),
      },
      {
        field: 'variableName',
        headerName: t('resultsTables.columns.variable'),
        minWidth: 130,
        cellClass: 'wb-mono',
      },
      {
        field: 'formula',
        headerName: t('resultsTables.columns.formula'),
        minWidth: 210,
        flex: 1.4,
        cellClass: 'wb-mono',
      },
      {
        field: 'displayText',
        headerName: t('resultsTables.columns.value'),
        width: 120,
        cellStyle: (params): CellStyle | null => {
          const row = params.data;
          const base: CellStyle = { textAlign: 'right', fontWeight: 600 };
          if (!row) return base;
          if (row.rawNumber === null && row.errorReason) {
            return { ...base, color: colors[themeMode].status.negative };
          }
          const bg = resolveToneSurface(row.format.fillTone, themeMode);
          const fg = row.format.active ? resolveToneColor(row.format.fillTone, themeMode) : undefined;
          const style: CellStyle = { ...base };
          if (bg) style.backgroundColor = bg;
          if (fg) style.color = fg;
          return style;
        },
      },
      {
        field: 'unit',
        headerName: t('resultsTables.columns.unit'),
        width: 84,
        valueFormatter: (p) => (p.value ? String(p.value) : '—'),
      },
      {
        field: 'targetTable',
        headerName: t('resultsTables.columns.targetTable'),
        width: 138,
        cellRenderer: CustomTargetBadgeCell,
      },
    ],
    [themeMode, t]
  );

  const handleSampleRowClick = (event: RowClickedEvent<TaskResultRow>) => {
    if (event.data?.rowKey) {
      onSelectRowKey(event.data.rowKey);
    }
  };

  const handleCustomRowClick = (event: RowClickedEvent<TaskCustomSummaryRow>) => {
    if (event.data?.linkedRowKey) {
      onSelectRowKey(event.data.linkedRowKey);
    }
  };

  return (
    <Paper
      variant="outlined"
      sx={{
        borderColor: 'var(--wb-rule)',
        bgcolor: 'var(--wb-surface)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        minWidth: 0,
      }}
    >
      {/* 6-Table Result Switcher */}
      <Box
        sx={{
          borderBottom: '1px solid var(--wb-rule-header)',
          bgcolor: 'var(--wb-subtle)',
          px: 0.75,
        }}
      >
        <Tabs
          value={activeTable}
          onChange={(_, val: ResultTableKey) => onTableChange(val)}
          variant="scrollable"
          scrollButtons="auto"
          aria-label={t('resultsTables.tabsAriaLabel')}
          sx={{
            minHeight: 34,
            '& .MuiTab-root': {
              minHeight: 34,
              py: 0.5,
              px: 1,
              fontSize: typography.labelSm.fontSize,
              textTransform: 'none',
            },
          }}
        >
          {RESULT_TABLE_SPECS.map((spec) => {
            const count = bundle.tables[spec.key].length;
            const eqCount = bundle.routedEquations.byTable[spec.key].length;
            return (
              <Tab
                key={spec.key}
                value={spec.key}
                data-result-table={spec.key}
                label={
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <span>{t(`resultsTables.tableLabels.${spec.key}`)}</span>
                    <Box
                      component="span"
                      className="tabular-nums"
                      sx={{
                        px: 0.5,
                        borderRadius: 'var(--wb-radius)',
                        fontSize: 10,
                        bgcolor: activeTable === spec.key ? 'var(--wb-selection)' : 'var(--wb-surface)',
                        color: activeTable === spec.key ? 'var(--wb-accent)' : 'var(--wb-muted)',
                        border: '1px solid',
                        borderColor: activeTable === spec.key ? 'var(--wb-selection-border)' : 'var(--wb-rule)',
                      }}
                    >
                      {count}
                    </Box>
                    {eqCount > 0 && (
                      <Tooltip title={t('resultsTables.routedEquationsTooltip', { count: eqCount })}>
                        <Box
                          component="span"
                          className="tabular-nums"
                          sx={{
                            px: 0.5,
                            borderRadius: 'var(--wb-radius)',
                            fontSize: 10,
                            bgcolor: 'var(--wb-info-bg)',
                            color: 'var(--wb-info)',
                          }}
                        >
                          fx {eqCount}
                        </Box>
                      </Tooltip>
                    )}
                  </Stack>
                }
              />
            );
          })}
        </Tabs>
      </Box>

      {/* Compact Routed Equations, Filters & Temperature Metadata Bar */}
      <Box
        sx={{
          px: 1.25,
          py: 0.65,
          borderBottom: '1px solid var(--wb-rule-header)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 0.75,
          bgcolor: 'var(--wb-surface)',
        }}
      >
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
            {activeTable}
          </Typography>
          {routedCols.length > 0 ? (
            routedCols.map((col: RoutedEquationColumn) => (
              <Tooltip key={col.stepId} title={`${col.variableName} = ${col.formula}`}>
                <span className="wb-pill">
                  fx {col.columnName}
                  {col.unit ? ` (${col.unit})` : ''}
                </span>
              </Tooltip>
            ))
          ) : (
            <Typography variant="caption" color="text.secondary">
              {t('resultsTables.noEquationsRouted')}
            </Typography>
          )}
        </Stack>

        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          {activeTable === 'SampleResult' && (
            <ToggleButtonGroup
              exclusive
              size="small"
              value={sampleTypeFilter}
              aria-label={t('resultsTables.filterSampleTypesAriaLabel')}
              onChange={(_, val: 'ALL' | 'Sample' | 'Control' | 'Blank' | null) => {
                if (val) setSampleTypeFilter(val);
              }}
              sx={{
                '& .MuiToggleButton-root': {
                  py: 0.15,
                  px: 0.75,
                  fontSize: 11,
                  minHeight: 22,
                  textTransform: 'none',
                },
              }}
            >
              <ToggleButton value="ALL">{t('resultsTables.filters.all')}</ToggleButton>
              <ToggleButton value="Sample">{t('resultsTables.filters.sample')}</ToggleButton>
              <ToggleButton value="Control">{t('resultsTables.filters.control')}</ToggleButton>
              <ToggleButton value="Blank">{t('resultsTables.filters.blank')}</ToggleButton>
            </ToggleButtonGroup>
          )}
          {!isCustomTable && (
            <>
              <span className="wb-pill tabular-nums">
                <Thermometer size={12} aria-hidden="true" />
                {tempCtx.enabled
                  ? t('resultsTables.tempBanner', {
                      kind: tempCtx.controllerKind,
                      target: tempCtx.targetTempC ?? '—',
                      monitor: tempCtx.monitor,
                    })
                  : t('resultsTables.tempReserved')}
              </span>
              <FormControlLabel
                sx={{ m: 0 }}
                control={
                  <Switch
                    size="small"
                    checked={showTempCols}
                    onChange={(e) => setShowTempCols(e.target.checked)}
                  />
                }
                label={<Typography variant="caption">{t('resultsTables.tempSwitch')}</Typography>}
              />
            </>
          )}
        </Stack>
      </Box>

      {/* AG Grid Data Surface */}
      <Box className="wb-grid" sx={{ height: 248, width: '100%' }}>
        {isCustomTable ? (
          <AgGridReact<TaskCustomSummaryRow>
            key={`${task.id}-${activeTable}`}
            theme={gridTheme}
            rowData={rowData as TaskCustomSummaryRow[]}
            columnDefs={customColDefs}
            getRowId={(p) => p.data.rowKey}
            rowSelection={{ mode: 'singleRow', checkboxes: false, enableClickSelection: true }}
            onRowClicked={handleCustomRowClick}
            overlayNoRowsTemplate={`<span>${t('resultsTables.noCustomEquations')}</span>`}
            defaultColDef={{ resizable: true, sortable: true }}
            animateRows={false}
          />
        ) : (
          <AgGridReact<TaskResultRow>
            key={`${task.id}-${activeTable}`}
            theme={gridTheme}
            rowData={rowData as TaskResultRow[]}
            columnDefs={sampleColDefs}
            getRowId={(p) => p.data.rowKey}
            suppressColumnVirtualisation
            rowSelection={{ mode: 'singleRow', checkboxes: false, enableClickSelection: true }}
            onGridReady={(params) => {
              gridApiRef.current = params.api;
              if (selectedRowKey) {
                params.api.forEachNode((node) => {
                  if (node.data?.rowKey === selectedRowKey) {
                    node.setSelected(true);
                  }
                });
              }
            }}
            onRowClicked={handleSampleRowClick}
            overlayNoRowsTemplate={`<span>${t('resultsTables.noRows')}</span>`}
            defaultColDef={{ resizable: true, sortable: true }}
            animateRows={false}
          />
        )}
      </Box>
    </Paper>
  );
}
