import { useMemo, useState } from 'react';
import {
  Box,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { MethodRecord } from '@/schemas/methodSchema';
import type { ConditionFillTone, ProcessChainKey } from '@/schemas/processingSchema';
import { colors, type ThemeMode } from '@/theme/designTokens';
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

export function ProcessingPreviewPane({
  method,
  chain,
  selectedStepId,
  docked = false,
}: ProcessingPreviewPaneProps) {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const [scope, setScope] = useState<'final' | 'selected'>('final');

  const isDiscrete = method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const isPostOnly = chain === 'postProcessChain';
  const activeStep = method[chain].find((s) => s.id === selectedStepId) ?? method[chain][0] ?? null;
  const upToStepId = scope === 'selected' && activeStep ? activeStep.id : undefined;

  const pipeline = useMemo(
    () => executeProcessingPipeline(method, chain, { upToStepId, referenceSpectra }),
    [method, chain, upToStepId, referenceSpectra]
  );

  const chartOption = useMemo(
    () =>
      buildSpectrumChartOption(method, 'processing', themeMode, {
        upToStepId: chain === 'preProcessChain' ? upToStepId : undefined,
        referenceSpectra,
      }),
    [method, chain, themeMode, upToStepId, referenceSpectra]
  );

  const equationRows = pipeline.equationRows;
  const visibleEquationRows = equationRows.slice(0, 8);
  const hasEquationColumns = (equationRows[0]?.equations.length ?? 0) > 0;
  const showScopeToggle = method[chain].length > 1;
  const xShort = ABSCISSA_SHORT_UNIT[pipeline.xUnit];

  const equationTableNode = (isDiscrete || hasEquationColumns) && (
    <Box sx={{ overflowX: 'auto' }}>
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
        {isDiscrete ? 'Sample Data & Equation Results' : 'Equation Results Preview'}
      </Typography>
      {equationRows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No sample rows configured
        </Typography>
      ) : (
        <Table size="small" className="tabular-nums">
          <TableHead>
            <TableRow>
              <TableCell sx={{ py: 0.5 }}>Sample ID</TableCell>
              {isDiscrete &&
                method.dataCollection.wavelengths.map((wl) => (
                  <TableCell key={wl} align="right" sx={{ py: 0.5 }}>
                    {wl} nm
                  </TableCell>
                ))}
              {equationRows[0]?.equations.map((eq) => (
                <TableCell key={eq.stepId} align="right" sx={{ py: 0.5 }}>
                  {eq.columnName}
                  {eq.unit ? ` (${eq.unit})` : ''}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {visibleEquationRows.map((row) => {
              const rowBg = resolveConditionSurface(row.rowFillTone, themeMode);
              return (
                <TableRow key={row.sampleId} sx={{ bgcolor: rowBg }}>
                  <TableCell sx={{ py: 0.5, fontWeight: 500 }}>{row.sampleId}</TableCell>
                  {isDiscrete &&
                    method.dataCollection.wavelengths.map((wl) => (
                      <TableCell key={wl} align="right" sx={{ py: 0.5 }}>
                        {(row.wavelengthValues[wl] ?? 0).toFixed(4)}
                      </TableCell>
                    ))}
                  {row.equations.map((eq) => {
                    const cellTone = eq.format.fillTone;
                    const cellBg = !rowBg ? resolveConditionSurface(cellTone, themeMode) : undefined;
                    const toneAccent = resolveConditionAccent(cellTone, themeMode);
                    const textColor =
                      eq.format.active && toneAccent
                        ? toneAccent
                        : resolveUserTextColor(eq.textColor, themeMode);
                    const valueContent = (
                      <Stack
                        direction="row"
                        spacing={0.4}
                        sx={{
                          alignItems: 'center',
                          justifyContent: 'flex-end',
                          cursor: eq.rawNumber === null && eq.errorReason ? 'help' : undefined,
                        }}
                      >
                        {eq.format.active && <ToneIcon tone={cellTone} mode={themeMode} />}
                        <span>{eq.displayText}</span>
                      </Stack>
                    );
                    return (
                      <TableCell
                        key={eq.stepId}
                        align="right"
                        sx={{ py: 0.5, fontWeight: 600, bgcolor: cellBg, color: textColor }}
                      >
                        {eq.rawNumber === null && eq.errorReason ? (
                          <Tooltip title={eq.errorReason} arrow placement="top">
                            <span>{valueContent}</span>
                          </Tooltip>
                        ) : (
                          valueContent
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
      {equationRows.length > 8 && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
          Showing 8 of {equationRows.length} rows (all {equationRows.length} rows included in calculations)
        </Typography>
      )}
    </Box>
  );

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
      <Typography variant="h3">
        {isDiscrete
          ? 'Wavelength & Equation Preview'
          : isPostOnly
            ? 'Equation Results Preview'
            : 'Live Spectrum Preview'}
      </Typography>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {showScopeToggle && (
          <ToggleButtonGroup
            exclusive
            size="small"
            value={scope}
            aria-label="Preview pipeline scope"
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
            <ToggleButton value="selected">Up to Step</ToggleButton>
            <ToggleButton value="final">Final</ToggleButton>
          </ToggleButtonGroup>
        )}
        <span className="wb-pill">Synthetic preview</span>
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
        gap: 1.5,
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
      {isPostOnly && equationTableNode}
      {!isDiscrete && <SpectrumChart option={chartOption} height={docked ? 200 : isPostOnly ? 190 : 225} />}

      {!isDiscrete && pipeline.peakParams && (
        <Box>
          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
            Detected Features ({pipeline.peaks.length})
          </Typography>
          {pipeline.peaks.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No peaks or bases matched current threshold
            </Typography>
          ) : (
            <Table size="small" className="tabular-nums">
              <TableHead>
                <TableRow>
                  <TableCell sx={{ py: 0.5 }}>#</TableCell>
                  <TableCell sx={{ py: 0.5 }}>Type</TableCell>
                  <TableCell align="right" sx={{ py: 0.5 }}>
                    Abscissa ({xShort})
                  </TableCell>
                  <TableCell align="right" sx={{ py: 0.5 }}>
                    Ordinate ({pipeline.yUnit})
                  </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {pipeline.peaks.map((pk, idx) => (
                  <TableRow key={`${pk.kind}_${pk.x}_${idx}`}>
                    <TableCell sx={{ py: 0.5 }}>{idx + 1}</TableCell>
                    <TableCell sx={{ py: 0.5 }}>{pk.kind}</TableCell>
                    <TableCell align="right" sx={{ py: 0.5, fontWeight: 600 }}>
                      {formatDecimalNumber(pk.x, pipeline.peakParams!.abscissaDS)}
                    </TableCell>
                    <TableCell align="right" sx={{ py: 0.5 }}>
                      {formatDecimalNumber(pk.y, pipeline.peakParams!.ordinateDS)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Box>
      )}

      {!isPostOnly && equationTableNode}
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
