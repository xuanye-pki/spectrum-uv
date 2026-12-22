import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Paper,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { TFunction } from 'i18next';
import { Trans, useTranslation } from 'react-i18next';
import type { MethodRecord } from '@/schemas/methodSchema';
import type { ConditionFillTone, ProcessChainKey } from '@/schemas/processingSchema';
import { colors, typography, type ThemeMode } from '@/theme/designTokens';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  buildSpectrumChartOption,
  executeProcessingPipeline,
} from '@/utils/spectrumEngine';
import { ABSCISSA_SHORT_UNIT, formatDecimalNumber } from '@/utils/processingChain';
import { SpectrumChart } from '@/components/common/SpectrumChart';

interface ProcessingPreviewPaneProps {
  method: MethodRecord;
  chain: ProcessChainKey;
  selectedStepId: string | null;
  docked?: boolean;
}

export function resolveConditionSurface(tone: ConditionFillTone, mode: ThemeMode): string | undefined {
  if (!tone) return undefined;
  return colors[mode].statusSurface[tone];
}

export function resolveConditionAccent(tone: ConditionFillTone, mode: ThemeMode): string | undefined {
  if (!tone) return undefined;
  return colors[mode].status[tone];
}

function resolveUserTextColor(rawColor: string | undefined, mode: ThemeMode): string | undefined {
  if (!rawColor) return undefined;
  // Light default text token should adapt cleanly to dark mode onSurface
  if (mode === 'dark' && rawColor.toLowerCase() === colors.light.onSurface.toLowerCase()) {
    return colors.dark.onSurface;
  }
  return rawColor;
}

function ToneIcon({ tone, mode }: { tone: ConditionFillTone; mode: ThemeMode }) {
  if (!tone || tone === 'neutral') return null;
  const color = resolveConditionAccent(tone, mode);
  const style = { color, flexShrink: 0 };
  if (tone === 'positive') return <CheckCircle2 size={12} style={style} aria-hidden="true" />;
  if (tone === 'caution') return <AlertTriangle size={12} style={style} aria-hidden="true" />;
  if (tone === 'negative') return <XCircle size={12} style={style} aria-hidden="true" />;
  return <Info size={12} style={style} aria-hidden="true" />;
}

function classifyCellErrorStatus(t: TFunction<'methods'>, errorReason?: string): string {
  if (!errorReason) return t('processing.preview.errorStatus.unavailable');
  const lower = errorReason.toLowerCase();
  if (lower.includes('reference') || lower.includes('spectrum')) return t('processing.preview.errorStatus.missingRef');
  if (lower.includes('replicate') || lower.includes('preview')) return t('processing.preview.errorStatus.previewNa');
  if (lower.includes('empty')) return t('processing.preview.errorStatus.emptyFormula');
  return t('processing.preview.errorStatus.invalid');
}

export function ProcessingPreviewPane({
  method,
  chain,
  selectedStepId,
  docked = false,
}: ProcessingPreviewPaneProps) {
  const { t } = useTranslation('methods');
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const [scope, setScope] = useState<'final' | 'selected'>('final');
  const [eqView, setEqView] = useState<'current' | 'all' | 'spectrum'>('current');
  const [selectedPeakIndex, setSelectedPeakIndex] = useState<number | null>(null);

  const activeColHeaderRef = useRef<HTMLTableCellElement | null>(null);

  const isDiscrete = method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const isPostOnly = chain === 'postProcessChain';
  const activeStep = method[chain].find((s) => s.id === selectedStepId) ?? method[chain][0] ?? null;
  const isEquationSelected = activeStep?.type === 'Equation';
  const effectiveEqView: 'current' | 'all' | 'spectrum' =
    isDiscrete && eqView === 'spectrum' ? 'current' : eqView;
  const upToStepId = scope === 'selected' && activeStep ? activeStep.id : undefined;

  const pipeline = useMemo(
    () => executeProcessingPipeline(method, chain, { upToStepId, referenceSpectra }),
    [method, chain, upToStepId, referenceSpectra]
  );

  // Clear highlighted peak if it is no longer valid in the current pipeline output
  useEffect(() => {
    setSelectedPeakIndex((prev) => (prev !== null && prev < pipeline.peaks.length ? prev : null));
  }, [pipeline.peaks.length, selectedStepId, scope]);

  const highlightedPeak =
    selectedPeakIndex !== null && selectedPeakIndex < pipeline.peaks.length
      ? pipeline.peaks[selectedPeakIndex]
      : null;

  const chartOption = useMemo(
    () =>
      buildSpectrumChartOption(method, 'processing', themeMode, {
        upToStepId: chain === 'preProcessChain' ? upToStepId : undefined,
        referenceSpectra,
        highlightedPeak,
        activeStepId: chain === 'preProcessChain' ? (activeStep?.id ?? null) : null,
      }),
    [method, chain, themeMode, upToStepId, referenceSpectra, highlightedPeak, activeStep?.id]
  );

  // Auto-scroll the active equation column into view when viewing the full results table
  useEffect(() => {
    if (effectiveEqView === 'all' && activeColHeaderRef.current) {
      activeColHeaderRef.current.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }, [effectiveEqView, activeStep?.id, scope]);

  const equationRows = pipeline.equationRows;
  const visibleEquationRows = equationRows.slice(0, 8);
  const allEquationCols = equationRows[0]?.equations ?? [];
  const hasEquationColumns = allEquationCols.length > 0;
  const showScopeToggle = method[chain].length > 1;
  const xShort = ABSCISSA_SHORT_UNIT[pipeline.xUnit];
  const rawXShort = ABSCISSA_SHORT_UNIT[pipeline.rawXUnit];
  const activeStepMeta = activeStep ? pipeline.stepMetaById[activeStep.id] ?? null : null;

  const activeStepError = activeStep
    ? pipeline.stepErrors.find((e) => e.stepId === activeStep.id) ?? null
    : null;

  const activeEquationMeta = useMemo(() => {
    if (!isEquationSelected || !activeStep) return null;
    return allEquationCols.find((eq) => eq.stepId === activeStep.id) ?? null;
  }, [isEquationSelected, activeStep, allEquationCols]);

  const renderEquationValueCell = (
    eq: (typeof allEquationCols)[number],
    rowBg: string | undefined,
    isActiveCol: boolean
  ) => {
    const cellTone = eq.format.fillTone;
    const cellBg = !rowBg ? resolveConditionSurface(cellTone, themeMode) : undefined;
    const toneAccent = resolveConditionAccent(cellTone, themeMode);
    const hasError = eq.rawNumber === null && Boolean(eq.errorReason);
    const textColor = hasError
      ? 'var(--wb-danger)'
      : eq.format.active && toneAccent
        ? toneAccent
        : resolveUserTextColor(eq.textColor, themeMode);
    const shownText = hasError ? classifyCellErrorStatus(t, eq.errorReason) : eq.displayText;

    const valueContent = (
      <Stack
        direction="row"
        spacing={0.4}
        sx={{
          alignItems: 'center',
          justifyContent: 'flex-end',
          cursor: hasError ? 'help' : undefined,
        }}
      >
        {eq.format.active && !hasError && <ToneIcon tone={cellTone} mode={themeMode} />}
        <span>{shownText}</span>
      </Stack>
    );

    return (
      <TableCell
        key={eq.stepId}
        align="right"
        sx={{
          py: 0.5,
          fontWeight: 600,
          bgcolor: cellBg ?? (isActiveCol && !rowBg ? 'var(--wb-selection)' : undefined),
          color: textColor,
          whiteSpace: 'nowrap',
        }}
      >
        {hasError ? (
          <Tooltip title={eq.errorReason ?? ''} arrow placement="top">
            <span>{valueContent}</span>
          </Tooltip>
        ) : (
          valueContent
        )}
      </TableCell>
    );
  };

  // Focused current-equation table (Sample ID + currently selected equation column only)
  const renderFocusedEquationNode = () => {
    if (!activeStep || activeStep.type !== 'Equation') return null;
    const colTitle =
      activeEquationMeta?.columnName ??
      (activeStep.params.equationResult.columnName.trim() ||
        activeStep.params.name.trim() ||
        activeStep.params.variableName.trim() ||
        t('processing.preview.equationFallback'));
    const unitText = activeEquationMeta?.unit ?? activeStep.params.equationResult.unit.trim();
    const headerLabel = unitText ? `${colTitle} (${unitText})` : colTitle;

    if (!activeStep.enabled) {
      return (
        <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Typography variant="body2" color="text.secondary">
            <Trans
              ns="methods"
              i18nKey="processing.preview.stepDisabledNotice"
              values={{ name: activeStep.name }}
              components={{ name: <strong /> }}
            />
          </Typography>
        </Paper>
      );
    }

    if (equationRows.length === 0) {
      return (
        <Typography variant="body2" color="text.secondary">
          {t('processing.preview.noSampleRows')}
        </Typography>
      );
    }

    if (!activeStep.params.content.trim() && !activeStep.params.condition.condition.trim()) {
      return (
        <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Typography variant="body2" color="text.secondary">
            <Trans
              ns="methods"
              i18nKey="processing.preview.enterFormulaPrompt"
              values={{ name: colTitle }}
              components={{ name: <strong /> }}
            />
          </Typography>
        </Paper>
      );
    }

    if (!activeEquationMeta) {
      return (
        <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Typography variant="body2" color="text.secondary">
            {activeStepError
              ? activeStepError.message
              : t('processing.preview.previewUnavailable')}
          </Typography>
        </Paper>
      );
    }

    return (
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small" className="tabular-nums">
          <TableHead>
            <TableRow>
              <TableCell sx={{ py: 0.5, whiteSpace: 'nowrap' }}>{t('processing.preview.sampleIdCol')}</TableCell>
              <TableCell align="right" sx={{ py: 0.5, maxWidth: 180 }}>
                <Tooltip title={headerLabel} enterDelay={350}>
                  <Typography variant="caption" component="span" noWrap sx={{ fontWeight: 600, display: 'block' }}>
                    {headerLabel}
                  </Typography>
                </Tooltip>
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleEquationRows.map((row) => {
              const eqCell = row.equations.find((e) => e.stepId === activeStep.id);
              const rowBg = resolveConditionSurface(row.rowFillTone, themeMode);
              return (
                <TableRow key={row.sampleId} sx={{ bgcolor: rowBg }}>
                  <TableCell sx={{ py: 0.5, fontWeight: 500, whiteSpace: 'nowrap' }}>{row.sampleId}</TableCell>
                  {eqCell ? (
                    renderEquationValueCell(eqCell, rowBg, false)
                  ) : (
                    <TableCell align="right" sx={{ py: 0.5, color: 'var(--wb-muted)' }}>
                      {t('processing.preview.errorStatus.previewNa')}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        {equationRows.length > 8 && (
          <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ display: 'block', mt: 0.5 }}>
            {t('processing.preview.showingSubset', { total: equationRows.length })}
          </Typography>
        )}
      </Box>
    );
  };

  // Full results table with sticky Sample ID column and auto-scroll to active equation column
  const renderAllEquationsTableNode = (showSubHeading: boolean) =>
    (isDiscrete || hasEquationColumns) && (
      <Box sx={{ overflowX: 'auto' }}>
        {showSubHeading && (
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            {isDiscrete ? t('processing.preview.sampleDataAndEquations') : t('processing.preview.equationResults')}
          </Typography>
        )}
        {equationRows.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('processing.preview.noSampleRows')}
          </Typography>
        ) : (
          <Table size="small" className="tabular-nums">
            <TableHead>
              <TableRow>
                <TableCell
                  sx={{
                    py: 0.5,
                    position: 'sticky',
                    left: 0,
                    zIndex: 2,
                    bgcolor: 'var(--wb-surface)',
                    borderRight: '1px solid var(--wb-rule)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {t('processing.preview.sampleIdCol')}
                </TableCell>
                {isDiscrete &&
                  method.dataCollection.wavelengths.map((wl) => (
                    <TableCell key={wl} align="right" sx={{ py: 0.5, whiteSpace: 'nowrap' }}>
                      {wl} nm
                    </TableCell>
                  ))}
                {allEquationCols.map((eq) => {
                  const isActiveCol = Boolean(activeStep && eq.stepId === activeStep.id);
                  const fullLabel = `${eq.columnName}${eq.unit ? ` (${eq.unit})` : ''}`;
                  return (
                    <TableCell
                      key={eq.stepId}
                      ref={isActiveCol ? activeColHeaderRef : undefined}
                      align="right"
                      sx={{
                        py: 0.5,
                        maxWidth: 160,
                        bgcolor: isActiveCol ? 'var(--wb-selection)' : undefined,
                        borderBottom: isActiveCol ? '2px solid var(--wb-accent)' : undefined,
                      }}
                    >
                      <Tooltip title={fullLabel} enterDelay={350}>
                        <Typography
                          variant="caption"
                          component="span"
                          noWrap
                          sx={{
                            fontWeight: isActiveCol ? 700 : 600,
                            color: isActiveCol ? 'var(--wb-accent)' : 'inherit',
                            display: 'block',
                          }}
                        >
                          {fullLabel}
                        </Typography>
                      </Tooltip>
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableHead>
            <TableBody>
              {visibleEquationRows.map((row) => {
                const rowBg = resolveConditionSurface(row.rowFillTone, themeMode);
                return (
                  <TableRow key={row.sampleId} sx={{ bgcolor: rowBg }}>
                    <TableCell
                      sx={{
                        py: 0.5,
                        fontWeight: 500,
                        position: 'sticky',
                        left: 0,
                        zIndex: 1,
                        bgcolor: rowBg ?? 'var(--wb-surface)',
                        borderRight: '1px solid var(--wb-rule)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.sampleId}
                    </TableCell>
                    {isDiscrete &&
                      method.dataCollection.wavelengths.map((wl) => (
                        <TableCell key={wl} align="right" sx={{ py: 0.5, whiteSpace: 'nowrap' }}>
                          {(row.wavelengthValues[wl] ?? 0).toFixed(4)}
                        </TableCell>
                      ))}
                    {row.equations.map((eq) =>
                      renderEquationValueCell(eq, rowBg, Boolean(activeStep && eq.stepId === activeStep.id))
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {equationRows.length > 8 && (
          <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ display: 'block', mt: 0.5 }}>
            {t('processing.preview.showingSubset', { total: equationRows.length })}
          </Typography>
        )}
      </Box>
    );

  const headerTitle = isEquationSelected
    ? t('processing.preview.equationResults')
    : isDiscrete
      ? t('processing.preview.wavelengthAndEquationPreview')
      : isPostOnly
        ? t('processing.preview.equationResults')
        : t('processing.preview.liveSpectrumPreview');

  const headerContent = (
    <Box
      sx={{
        minHeight: docked ? undefined : 'var(--wb-panel-header)',
        px: docked ? 0 : 'var(--wb-inset)',
        py: docked ? 0 : 0.5,
        pb: docked ? 1 : 0.5,
        borderBottom: '1px solid var(--wb-rule)',
        bgcolor: docked ? 'transparent' : 'var(--wb-subtle)',
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 0.75,
      }}
    >
      <Typography variant="h3">{headerTitle}</Typography>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {showScopeToggle && (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={scope}
            aria-label={t('processing.preview.scopeAria')}
            onChange={(_, val: 'final' | 'selected' | null) => {
              if (val) setScope(val);
            }}
            sx={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              '& .MuiToggleButton-root': {
                py: 0.2,
                px: 1,
                fontSize: 11,
                minHeight: 22,
                whiteSpace: 'nowrap',
              },
            }}
          >
            <ToggleButton value="selected">{t('processing.preview.scopeSelected')}</ToggleButton>
            <ToggleButton value="final">{t('processing.preview.scopeFinal')}</ToggleButton>
          </ToggleButtonGroup>
        )}
        {pipeline.hasImportedReference ? (
          <>
            <span className="wb-pill">{t('processing.preview.pillSyntheticSample')}</span>
            <span className="wb-pill">{t('processing.preview.pillImportedRef')}</span>
          </>
        ) : (
          <span className="wb-pill">{t('processing.preview.pillSyntheticPreview')}</span>
        )}
      </Stack>
    </Box>
  );

  const bodyContent = (
    <Box
      sx={{
        p: docked ? 0 : 1.5,
        pt: docked ? 1.25 : 1.5,
        flex: 1,
        overflowY: docked ? 'visible' : 'auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 1.25,
      }}
    >
      {pipeline.stepErrors.length > 0 && (
        <Box
          role="alert"
          sx={{
            p: 0.75,
            borderRadius: 'var(--wb-radius)',
            bgcolor: 'var(--wb-danger-bg)',
            border: '1px solid var(--wb-danger)',
            display: 'flex',
            flexDirection: 'column',
            gap: 0.25,
          }}
        >
          {pipeline.stepErrors.map((err, idx) => (
            <Typography key={`${err.stepId}_${idx}`} variant="caption" sx={{ color: 'var(--wb-danger)', fontWeight: 600 }}>
              {err.stepName}: {err.message}
            </Typography>
          ))}
        </Box>
      )}

      {isEquationSelected ? (
        <>
          <Stack
            direction="row"
            spacing={0.5}
            sx={{
              alignItems: 'center',
              justifyContent: 'space-between',
              borderBottom: '1px solid var(--wb-rule)',
              minWidth: 0,
            }}
          >
            <Tabs
              value={effectiveEqView}
              aria-label={t('processing.preview.eqModeAria')}
              variant="scrollable"
              scrollButtons={false}
              onChange={(_, v: 'current' | 'all' | 'spectrum') => setEqView(v)}
              sx={{
                minHeight: 28,
                minWidth: 0,
                '& .MuiTab-root': {
                  minHeight: 28,
                  minWidth: 0,
                  py: 0.25,
                  px: 0.85,
                  fontSize: typography.labelSm.fontSize,
                },
              }}
            >
              <Tab value="current" label={t('processing.preview.tabCurrent')} />
              <Tab value="all" label={t('processing.preview.tabAllResults', { count: allEquationCols.length })} />
              {!isDiscrete && <Tab value="spectrum" label={t('processing.preview.tabSpectrum')} />}
            </Tabs>
            {scope === 'selected' && activeStep && (
              <Typography variant="caption" color="text.secondary" noWrap sx={{ flexShrink: 0 }}>
                {t('processing.preview.throughStep', { name: activeStep.name })}
              </Typography>
            )}
          </Stack>

          {effectiveEqView === 'current' && renderFocusedEquationNode()}
          {effectiveEqView === 'all' && renderAllEquationsTableNode(false)}
          {effectiveEqView === 'spectrum' && !isDiscrete && (
            <SpectrumChart option={chartOption} height={docked ? 210 : 225} />
          )}
        </>
      ) : (
        <>
          {isPostOnly && renderAllEquationsTableNode(false)}
          {!isDiscrete && activeStep && !activeStep.enabled && (
            <Paper variant="outlined" sx={{ px: 1, py: 0.65, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
              <Typography variant="caption" color="text.secondary">
                <Trans
                  ns="methods"
                  i18nKey="processing.preview.stepDisabledExcluded"
                  values={{ name: activeStep.name }}
                  components={{ name: <strong /> }}
                />
              </Typography>
            </Paper>
          )}
          {!isDiscrete && activeStep && activeStep.enabled && activeStepMeta && (
            <Paper
              variant="outlined"
              sx={{
                px: 1,
                py: 0.65,
                borderColor: 'var(--wb-rule)',
                bgcolor: 'var(--wb-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 0.2,
              }}
            >
              <Typography variant="caption" className="tabular-nums" sx={{ fontWeight: 600, color: 'var(--wb-text)' }}>
                {activeStep.name}: {activeStepMeta.summary}
              </Typography>
              {activeStepMeta.detail && (
                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                  {activeStepMeta.detail}
                </Typography>
              )}
            </Paper>
          )}
          {!isDiscrete && !pipeline.rawCompatible && (!activeStepMeta?.detail?.includes('hidden')) && (
            <Typography variant="caption" color="text.secondary" className="tabular-nums">
              {t('processing.preview.originalRangeHidden', {
                start: pipeline.rawStart.toFixed(1),
                end: pipeline.rawEnd.toFixed(1),
                xUnit: rawXShort,
                yUnit: pipeline.rawYUnit,
              })}
            </Typography>
          )}
          {!isDiscrete && <SpectrumChart option={chartOption} height={docked ? 200 : isPostOnly ? 190 : 225} />}

          {!isDiscrete && pipeline.peakParams && (
            <Box>
              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                  {t('processing.preview.detectedFeatures', { count: pipeline.peaks.length })}
                </Typography>
                {highlightedPeak && (
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Typography variant="caption" className="tabular-nums" sx={{ color: 'var(--wb-accent)', fontWeight: 600 }}>
                      {highlightedPeak.kind} {formatDecimalNumber(highlightedPeak.x, pipeline.peakParams.abscissaDS)} {xShort}
                    </Typography>
                    <Button
                      size="small"
                      variant="text"
                      onClick={() => setSelectedPeakIndex(null)}
                      sx={{ minHeight: 18, minWidth: 0, py: 0, px: 0.5, fontSize: typography.labelSm.fontSize }}
                    >
                      {t('processing.preview.clear')}
                    </Button>
                  </Stack>
                )}
              </Stack>
              {pipeline.peaks.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  {t('processing.preview.noPeaksMatched')}
                </Typography>
              ) : (
                <Table size="small" className="tabular-nums" aria-label={t('processing.preview.peaksTableAria')}>
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ py: 0.5 }}>#</TableCell>
                      <TableCell sx={{ py: 0.5 }}>{t('processing.preview.typeCol')}</TableCell>
                      <TableCell align="right" sx={{ py: 0.5 }}>
                        {t('processing.preview.abscissaCol', { unit: xShort })}
                      </TableCell>
                      <TableCell align="right" sx={{ py: 0.5 }}>
                        {t('processing.preview.ordinateCol', { unit: pipeline.yUnit })}
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {pipeline.peaks.map((pk, idx) => {
                      const isSelected = selectedPeakIndex === idx;
                      const toggleSelect = () => setSelectedPeakIndex((prev) => (prev === idx ? null : idx));
                      return (
                        <TableRow
                          key={`${pk.kind}_${pk.x}_${idx}`}
                          hover
                          selected={isSelected}
                          aria-selected={isSelected}
                          tabIndex={0}
                          onClick={toggleSelect}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleSelect();
                            }
                          }}
                          sx={{
                            cursor: 'pointer',
                            bgcolor: isSelected ? 'var(--wb-selection)' : undefined,
                            '&:hover': { bgcolor: isSelected ? 'var(--wb-selection)' : 'var(--wb-subtle)' },
                            '& td': {
                              color: isSelected ? 'var(--wb-accent)' : undefined,
                            },
                          }}
                        >
                          <TableCell sx={{ py: 0.5 }}>{idx + 1}</TableCell>
                          <TableCell sx={{ py: 0.5 }}>{pk.kind}</TableCell>
                          <TableCell align="right" sx={{ py: 0.5, fontWeight: 600 }}>
                            {formatDecimalNumber(pk.x, pipeline.peakParams!.abscissaDS)}
                          </TableCell>
                          <TableCell align="right" sx={{ py: 0.5 }}>
                            {formatDecimalNumber(pk.y, pipeline.peakParams!.ordinateDS)}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Box>
          )}

          {!isPostOnly && renderAllEquationsTableNode(true)}
        </>
      )}
    </Box>
  );

  if (docked) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        {headerContent}
        {bodyContent}
      </Box>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderColor: 'var(--wb-rule)',
      }}
    >
      {headerContent}
      {bodyContent}
    </Paper>
  );
}
