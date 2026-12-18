import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  MenuItem,
  Paper,
  Slider,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import type { MethodRecord, ProcessStep, ProcessStepType } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { buildSpectrumChartOption, computeMethodSpectra } from '@/utils/spectrumEngine';
import { SpectrumChart } from '@/components/common/SpectrumChart';

interface ProcessingStudioSectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

const STEP_DEFAULTS: Record<ProcessStepType, { name: string; params: ProcessStep['params'] }> = {
  Smooth: { name: 'Savitzky-Golay Smooth', params: { points: 9, order: 2 } },
  Derivative: { name: '1st Derivative', params: { order: 1, points: 5 } },
  Normalize: { name: 'Max Normalize', params: {} },
  PeakTable: { name: 'Peak Table Detection', params: { threshold: 0.15, maxPeaks: 5 } },
  Equation: { name: 'Custom Equation', params: { columnName: 'Result_Calc', formula: '@A(260) - @A(320)' } },
};

export function ProcessingStudioSection({ method, readOnly }: ProcessingStudioSectionProps) {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const selectedProcessId = useWorkbenchStore((s) => s.selectedProcessId);
  const setSelectedProcessId = useWorkbenchStore((s) => s.setSelectedProcessId);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);

  const [newStepType, setNewStepType] = useState<ProcessStepType>('Smooth');

  const steps = method.processSteps;
  const activeStep = steps.find((s) => s.id === selectedProcessId) ?? steps[0] ?? null;

  const chartOption = useMemo(
    () => buildSpectrumChartOption(method, 'processing', themeMode),
    [method, themeMode]
  );
  const { peaks } = useMemo(() => computeMethodSpectra(method), [method]);

  const handleAddStep = () => {
    const def = STEP_DEFAULTS[newStepType];
    const nextStep: ProcessStep = {
      id: `p_${Date.now()}`,
      type: newStepType,
      name: def.name,
      enabled: true,
      params: { ...def.params },
    };
    mutateActiveMethod((m) => {
      m.processSteps.push(nextStep);
    });
    setSelectedProcessId(nextStep.id);
  };

  const updateActiveStepParam = (key: keyof ProcessStep['params'], value: string | number, recordUndo = true) => {
    if (!activeStep) return;
    mutateActiveMethod(
      (m) => {
        const target = m.processSteps.find((x) => x.id === activeStep.id);
        if (target) {
          target.params = { ...target.params, [key]: value };
        }
      },
      { recordUndo }
    );
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h2">Processing Pipeline Studio</Typography>
        <Typography variant="body2" color="text.secondary">
          Order pipeline steps on the left, adjust parameters inline in the center, and inspect live Raw vs. Processed ECharts spectra with peak markers on the right.
        </Typography>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, containerType: 'inline-size' }}>
        <Box
          sx={{
            height: '100%',
            minHeight: 360,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 1.5,
            '@container (min-width: 620px)': {
              gridTemplateColumns: 'minmax(220px, 260px) minmax(0, 1fr)',
            },
            '@container (min-width: 960px)': {
              gridTemplateColumns: '250px minmax(240px, 1fr) minmax(320px, 1.25fr)',
            },
          }}
        >
          {/* Col 1: Ordered Pipeline List */}
          <Paper variant="outlined" sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderColor: 'var(--wb-rule)' }}>
          <Box sx={{ p: 'var(--wb-inset)', borderBottom: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)', display: 'flex', alignItems: 'center', gap: 0.75 }}>
            <TextField
              select
              disabled={readOnly}
              value={newStepType}
              onChange={(e) => setNewStepType(e.target.value as ProcessStepType)}
              sx={{ flex: 1 }}
            >
              <MenuItem value="Smooth">Smooth</MenuItem>
              <MenuItem value="Derivative">Derivative</MenuItem>
              <MenuItem value="Normalize">Normalize</MenuItem>
              <MenuItem value="PeakTable">Peak Table</MenuItem>
              <MenuItem value="Equation">Equation</MenuItem>
            </TextField>
            <Button variant="contained" aria-label="Add processing step" disabled={readOnly} onClick={handleAddStep} sx={{ minWidth: 34, px: 1 }}>
              <Plus size={15} />
            </Button>
          </Box>

          <Stack spacing={0.75} sx={{ p: 'var(--wb-inset)', flex: 1, overflowY: 'auto' }}>
            {steps.map((step, idx) => {
              const selected = activeStep?.id === step.id;
              return (
                <Paper
                  key={step.id}
                  variant="outlined"
                  onClick={() => setSelectedProcessId(step.id)}
                  sx={{
                    px: 1,
                    py: 0.75,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 0.5,
                    borderRadius: 'var(--wb-radius)',
                    borderColor: selected ? 'var(--wb-selection-border)' : 'var(--wb-rule)',
                    bgcolor: selected ? 'var(--wb-selection)' : 'var(--wb-surface)',
                  }}
                >
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', minWidth: 0 }}>
                    <Checkbox
                      disabled={readOnly}
                      checked={step.enabled}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        mutateActiveMethod((m) => {
                          const target = m.processSteps.find((x) => x.id === step.id);
                          if (target) target.enabled = e.target.checked;
                        })
                      }
                    />
                    <Typography
                      variant="body2"
                      noWrap
                      sx={{
                        fontWeight: selected ? 600 : 500,
                        textDecoration: step.enabled ? 'none' : 'line-through',
                        opacity: step.enabled ? 1 : 0.55,
                      }}
                    >
                      {idx + 1}. {step.name}
                    </Typography>
                  </Stack>

                  <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0 }}>
                    <IconButton
                      disabled={readOnly || idx === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateActiveMethod((m) => {
                          [m.processSteps[idx - 1], m.processSteps[idx]] = [m.processSteps[idx], m.processSteps[idx - 1]];
                        });
                      }}
                    >
                      <ArrowUp size={13} />
                    </IconButton>
                    <IconButton
                      disabled={readOnly || idx === steps.length - 1}
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateActiveMethod((m) => {
                          [m.processSteps[idx], m.processSteps[idx + 1]] = [m.processSteps[idx + 1], m.processSteps[idx]];
                        });
                      }}
                    >
                      <ArrowDown size={13} />
                    </IconButton>
                    <IconButton
                      color="error"
                      disabled={readOnly}
                      onClick={(e) => {
                        e.stopPropagation();
                        mutateActiveMethod((m) => {
                          m.processSteps = m.processSteps.filter((x) => x.id !== step.id);
                        });
                      }}
                    >
                      <Trash2 size={13} />
                    </IconButton>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        </Paper>

        {/* Col 2: Selected Step Inline Parameter Editor */}
        <Paper variant="outlined" sx={{ minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderColor: 'var(--wb-rule)' }}>
          <Box sx={{ minHeight: 'var(--wb-panel-header)', px: 'var(--wb-inset)', py: 0.75, borderBottom: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)', display: 'flex', alignItems: 'center' }}>
            <Typography variant="h3">Step Parameters {activeStep ? `· ${activeStep.type}` : ''}</Typography>
          </Box>
          <Box sx={{ p: 2, flex: 1, overflowY: 'auto' }}>
            {!activeStep ? (
              <Typography variant="body2" color="text.secondary">
                Select a step on the left to configure its parameters
              </Typography>
            ) : (
              <Stack spacing={2}>
                {activeStep.type === 'Smooth' && (
                  <>
                    <Box>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">
                          Savitzky-Golay Window (Points)
                        </Typography>
                        <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                          {activeStep.params.points ?? 9} pts
                        </Typography>
                      </Stack>
                      <Slider
                        size="small"
                        min={3}
                        max={25}
                        step={2}
                        disabled={readOnly}
                        value={activeStep.params.points ?? 9}
                        onChange={(_, val) => updateActiveStepParam('points', val as number, false)}
                      />
                      <Typography variant="caption" color="text.secondary">
                        Drag the slider to observe live noise smoothing in the spectrum preview
                      </Typography>
                    </Box>
                    <TextField
                      select
                      label="Polynomial Order"
                      disabled={readOnly}
                      value={activeStep.params.order ?? 2}
                      onChange={(e) => updateActiveStepParam('order', Number(e.target.value))}
                    >
                      {[2, 3, 4].map((o) => (
                        <MenuItem key={o} value={o}>
                          Order {o}
                        </MenuItem>
                      ))}
                    </TextField>
                  </>
                )}

                {activeStep.type === 'Derivative' && (
                  <>
                    <TextField
                      select
                      label="Derivative Order"
                      disabled={readOnly}
                      value={activeStep.params.order ?? 1}
                      onChange={(e) => updateActiveStepParam('order', Number(e.target.value))}
                    >
                      <MenuItem value={1}>1st Derivative</MenuItem>
                      <MenuItem value={2}>2nd Derivative</MenuItem>
                    </TextField>
                    <Typography variant="body2" color="text.secondary">
                      Enable the checkbox on the left to preview the derivative curve in real time.
                    </Typography>
                  </>
                )}

                {activeStep.type === 'PeakTable' && (
                  <>
                    <Box>
                      <Stack direction="row" sx={{ justifyContent: 'space-between' }}>
                        <Typography variant="body2" color="text.secondary">
                          Detection Threshold (A)
                        </Typography>
                        <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                          {(activeStep.params.threshold ?? 0.15).toFixed(2)} A
                        </Typography>
                      </Stack>
                      <Slider
                        size="small"
                        min={0.05}
                        max={0.85}
                        step={0.05}
                        disabled={readOnly}
                        value={activeStep.params.threshold ?? 0.15}
                        onChange={(_, val) => updateActiveStepParam('threshold', val as number, false)}
                      />
                    </Box>
                    <TextField
                      label="Maximum Peaks"
                      type="number"
                      disabled={readOnly}
                      value={activeStep.params.maxPeaks ?? 5}
                      onChange={(e) => updateActiveStepParam('maxPeaks', Math.max(1, Number(e.target.value) || 1))}
                      slotProps={{ htmlInput: { min: 1, max: 20, style: { textAlign: 'right' } } }}
                    />
                  </>
                )}

                {activeStep.type === 'Equation' && (
                  <>
                    <TextField
                      label="Output Sample Table Column"
                      disabled={readOnly}
                      value={activeStep.params.columnName ?? ''}
                      onChange={(e) => updateActiveStepParam('columnName', e.target.value)}
                    />
                    <TextField
                      label="Formula Expression"
                      multiline
                      rows={3}
                      disabled={readOnly}
                      value={activeStep.params.formula ?? ''}
                      onChange={(e) => updateActiveStepParam('formula', e.target.value)}
                      slotProps={{ htmlInput: { style: { fontFamily: 'var(--wb-mono-font)' } } }}
                    />
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.75 }}>
                        Click a token to insert into the expression:
                      </Typography>
                      <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                        {['@A(260)', '@A(280)', '@A(230)', '@PeakMax', '@Area(250,270)'].map((tok) => (
                          <Chip
                            key={tok}
                            label={tok}
                            variant="outlined"
                            disabled={readOnly}
                            onClick={() => updateActiveStepParam('formula', `${activeStep.params.formula ?? ''} ${tok}`.trim())}
                            sx={{ fontFamily: 'var(--wb-mono-font)', cursor: 'pointer' }}
                          />
                        ))}
                      </Stack>
                    </Box>
                  </>
                )}

                {activeStep.type === 'Normalize' && (
                  <Typography variant="body2" color="text.secondary">
                    Normalize linearly scales the maximum ordinate of the current spectrum to 1.000.
                  </Typography>
                )}
              </Stack>
            )}
          </Box>
        </Paper>

        {/* Col 3: Live ECharts Spectrum + Peak Table */}
        <Paper
          variant="outlined"
          sx={{
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderColor: 'var(--wb-rule)',
            '@container (min-width: 620px) and (max-width: 959px)': {
              gridColumn: '1 / -1',
            },
          }}
        >
          <Box sx={{ minHeight: 'var(--wb-panel-header)', px: 'var(--wb-inset)', py: 0.75, borderBottom: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 0.75 }}>
            <Typography variant="h3">Live Spectrum Preview</Typography>
            <span className="wb-pill">Synthetic preview</span>
          </Box>
          <Box sx={{ p: 1.5, flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <SpectrumChart option={chartOption} height={240} />

            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.5 }}>
                Detected Peak Table ({peaks.length})
              </Typography>
              {peaks.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Enable the Peak Table step and adjust the threshold to detect peaks
                </Typography>
              ) : (
                <Table size="small" className="tabular-nums">
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ py: 0.5 }}>#</TableCell>
                      <TableCell align="right" sx={{ py: 0.5 }}>Wavelength (nm)</TableCell>
                      <TableCell align="right" sx={{ py: 0.5 }}>Absorbance (A)</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {peaks.map((pk, idx) => (
                      <TableRow key={pk.x}>
                        <TableCell sx={{ py: 0.5 }}>{idx + 1}</TableCell>
                        <TableCell align="right" sx={{ py: 0.5, fontWeight: 600 }}>{pk.x.toFixed(1)}</TableCell>
                        <TableCell align="right" sx={{ py: 0.5 }}>{pk.y.toFixed(4)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Box>
          </Box>
        </Paper>
        </Box>
      </Box>
    </Box>
  );
}
