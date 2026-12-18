import { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { ArrowDown, ArrowUp, HelpCircle, Plus, Trash2 } from 'lucide-react';
import type { MethodRecord, ProcessStep, ProcessStepType } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { buildSpectrumChartOption, computeMethodSpectra } from '@/utils/spectrumEngine';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormField, FormInput, FormSelect, FormSlider } from '@/components/form';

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

const STEP_TYPE_OPTIONS: Array<{ value: ProcessStepType; label: string }> = [
  { value: 'Smooth', label: 'Smooth' },
  { value: 'Derivative', label: 'Derivative' },
  { value: 'Normalize', label: 'Normalize' },
  { value: 'PeakTable', label: 'Peak Table' },
  { value: 'Equation', label: 'Equation' },
];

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
      <Typography variant="h2">Processing Pipeline</Typography>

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
              <FormSelect<ProcessStepType>
                ariaLabel="Processing step type"
                disabled={readOnly}
                value={newStepType}
                options={STEP_TYPE_OPTIONS}
                onChange={setNewStepType}
                sx={{ flex: 1 }}
              />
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
                        aria-label={`Move ${step.name} up`}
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
                        aria-label={`Move ${step.name} down`}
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
                        aria-label={`Remove ${step.name}`}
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
            <Box sx={{ p: 'var(--wb-card-pad)', flex: 1, overflowY: 'auto' }}>
              {!activeStep ? (
                <Typography variant="body2" color="text.secondary">
                  No step selected
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
                  {activeStep.type === 'Smooth' && (
                    <>
                      <FormSlider
                        label="Savitzky-Golay Window"
                        value={activeStep.params.points ?? 9}
                        valueText={`${activeStep.params.points ?? 9} pts`}
                        min={3}
                        max={25}
                        step={2}
                        disabled={readOnly}
                        onChange={(val) => updateActiveStepParam('points', val, false)}
                      />
                      <FormSelect
                        label="Polynomial Order"
                        numeric
                        disabled={readOnly}
                        value={activeStep.params.order ?? 2}
                        options={[2, 3, 4].map((o) => ({ value: o, label: `Order ${o}` }))}
                        onChange={(val) => updateActiveStepParam('order', val)}
                      />
                    </>
                  )}

                  {activeStep.type === 'Derivative' && (
                    <FormSelect
                      label="Derivative Order"
                      disabled={readOnly}
                      value={activeStep.params.order ?? 1}
                      options={[
                        { value: 1, label: '1st Derivative' },
                        { value: 2, label: '2nd Derivative' },
                      ]}
                      onChange={(val) => updateActiveStepParam('order', val)}
                    />
                  )}

                  {activeStep.type === 'PeakTable' && (
                    <>
                      <FormSlider
                        label="Detection Threshold"
                        value={activeStep.params.threshold ?? 0.15}
                        valueText={`${(activeStep.params.threshold ?? 0.15).toFixed(2)} A`}
                        min={0.05}
                        max={0.85}
                        step={0.05}
                        disabled={readOnly}
                        onChange={(val) => updateActiveStepParam('threshold', val, false)}
                      />
                      <FormInput
                        label="Maximum Peaks"
                        type="number"
                        min={1}
                        max={20}
                        disabled={readOnly}
                        value={activeStep.params.maxPeaks ?? 5}
                        onChange={(e) => updateActiveStepParam('maxPeaks', Math.max(1, Number(e.target.value) || 1))}
                      />
                    </>
                  )}

                  {activeStep.type === 'Equation' && (
                    <>
                      <FormInput
                        label="Output Sample Table Column"
                        disabled={readOnly}
                        value={activeStep.params.columnName ?? ''}
                        onChange={(e) => updateActiveStepParam('columnName', e.target.value)}
                      />
                      <FormInput
                        label="Formula Expression"
                        multiline
                        rows={3}
                        mono
                        disabled={readOnly}
                        value={activeStep.params.formula ?? ''}
                        onChange={(e) => updateActiveStepParam('formula', e.target.value)}
                      />
                      <FormField label="Insert Token" disabled={readOnly}>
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
                      </FormField>
                    </>
                  )}

                  {activeStep.type === 'Normalize' && (
                    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                      <Typography variant="body2" color="text.secondary">
                        Max Normalize (1.000)
                      </Typography>
                      <Tooltip title="Linearly scales the maximum ordinate of the current spectrum to 1.000.">
                        <IconButton size="small" aria-label="About Max Normalize" sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
                          <HelpCircle size={14} />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  )}
                </Box>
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
                    No peaks detected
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
