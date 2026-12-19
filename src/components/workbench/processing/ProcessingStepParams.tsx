import { useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { FolderSearch, HelpCircle } from 'lucide-react';
import {
  DISCRETE_FILTER_WIDTHS,
  type AbscissaUnit,
  type ArithmeticOperator,
  type DecimalFormat,
  type NormalizeFlag,
  type NormalizeZeroPoint,
  type PeakDisplayType,
  type ProcessOrdinateUnit,
  type ProcessStep,
  type SmoothAlgorithm,
} from '@/schemas/processingSchema';
import {
  ABSCISSA_SHORT_UNIT,
  ABSCISSA_UNIT_LABELS,
  CONVERT_X_DEFAULT_DELTA,
  CONVERT_Y_ALLOWED_FROM,
  CONVERT_Y_TARGETS,
  getThresholdRange,
  isThresholdAOrdinate,
  ORDINATE_UNIT_LABELS,
  type StepChainContext,
} from '@/utils/processingChain';
import { FormField, FormInput, FormSegmented, FormSelect, FormSwitchRow } from '@/components/form';
import { ReferenceSpectrumDialog } from './ReferenceSpectrumDialog';

interface ProcessingStepParamsProps {
  step: Exclude<ProcessStep, { type: 'Equation' }>;
  ctx: StepChainContext;
  readOnly: boolean;
  onUpdate: (mutator: (step: ProcessStep) => void, recordUndo?: boolean) => void;
}

const SMOOTH_ALGO_OPTIONS: Array<{ value: SmoothAlgorithm; label: string }> = [
  { value: 'BlockAverage', label: 'Block Average' },
  { value: 'Triangular', label: 'Triangular' },
  { value: 'SavitzkyGolay', label: 'Savitzky-Golay' },
];

const ARITHMETIC_OPERATORS: Array<{ value: ArithmeticOperator; label: string }> = [
  { value: '+', label: '+ (Add)' },
  { value: '-', label: '− (Subtract)' },
  { value: '*', label: '× (Multiply)' },
  { value: '/', label: '÷ (Divide)' },
  { value: 'log', label: 'log₁₀' },
  { value: 'ln', label: 'ln' },
  { value: 'sqr', label: 'x² (Square)' },
  { value: 'sqrt', label: '√x (Square Root)' },
];

const WAVE_UNITS: AbscissaUnit[] = ['nm', 'cm-1', 'um', 'A'];
const TIME_UNITS: AbscissaUnit[] = ['s', 'min', 'h'];

const PEAK_PRECISION_OPTIONS = Array.from({ length: 15 }, (_, idx) => ({
  value: idx + 1,
  label: String(idx + 1),
}));

function parseNum(raw: string, fallback: number): number {
  const n = Number(raw);
  return raw.trim() !== '' && Number.isFinite(n) ? n : fallback;
}

export function ProcessingStepParams({ step, ctx, readOnly, onUpdate }: ProcessingStepParamsProps) {
  const [peakTab, setPeakTab] = useState<'detection' | 'formatting'>('detection');
  const [refDialogOpen, setRefDialogOpen] = useState(false);

  const xShort = ABSCISSA_SHORT_UNIT[ctx.xUnit];
  const [minX, maxX] = ctx.xRange;

  if (step.type === 'Smooth') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSelect<SmoothAlgorithm>
          id={`proc-${step.id}-smoothType`}
          label="Smoothing Algorithm"
          disabled={readOnly}
          value={p.smoothType}
          options={SMOOTH_ALGO_OPTIONS}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Smooth') s.params.smoothType = val;
            })
          }
        />

        <FormSegmented<number>
          label="Window Width (pts)"
          numeric
          disabled={readOnly}
          value={p.width}
          options={DISCRETE_FILTER_WIDTHS.map((w) => ({ value: w, label: String(w) }))}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Smooth') s.params.width = val;
            })
          }
        />

        <FormSwitchRow
          label="Smooth over range"
          checked={p.overRange}
          disabled={readOnly}
          onChange={(checked) =>
            onUpdate((s) => {
              if (s.type === 'Smooth') s.params.overRange = checked;
            })
          }
        />

        {p.overRange && (
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
            <FormInput
              id={`proc-${step.id}-start`}
              label="Start"
              type="number"
              step="any"
              unit={xShort}
              disabled={readOnly}
              value={p.start}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'Smooth') s.params.start = parseNum(e.target.value, s.params.start);
                })
              }
            />
            <FormInput
              id={`proc-${step.id}-end`}
              label="End"
              type="number"
              step="any"
              unit={xShort}
              disabled={readOnly}
              value={p.end}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'Smooth') s.params.end = parseNum(e.target.value, s.params.end);
                })
              }
            />
          </Box>
        )}
      </Box>
    );
  }

  if (step.type === 'Derivative') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSegmented<1 | 2 | 3 | 4>
          label="Derivative Order"
          disabled={readOnly}
          value={p.order}
          options={[
            { value: 1, label: '1st' },
            { value: 2, label: '2nd' },
            { value: 3, label: '3rd' },
            { value: 4, label: '4th' },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Derivative') s.params.order = val;
            })
          }
        />

        <FormSegmented<number>
          label="Window Width (pts)"
          numeric
          disabled={readOnly}
          value={p.width}
          options={DISCRETE_FILTER_WIDTHS.map((w) => ({ value: w, label: String(w) }))}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Derivative') s.params.width = val;
            })
          }
        />
      </Box>
    );
  }

  if (step.type === 'Normalize') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormInput
          id={`proc-${step.id}-value`}
          label="Normalize To"
          type="number"
          step={0.01}
          min={0.001}
          max={100}
          unit={ctx.yUnit}
          hint="0.001 – 100"
          disabled={readOnly}
          value={p.value}
          onChange={(e) =>
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.value = parseNum(e.target.value, s.params.value);
            })
          }
        />

        <FormSegmented<NormalizeFlag>
          label="Normalize On"
          disabled={readOnly}
          value={p.flag}
          options={[
            { value: 'MaximumOrdinate', label: 'Max in Range' },
            { value: 'AbscissaPoint', label: 'Abscissa Point' },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.flag = val;
            })
          }
        />

        {p.flag === 'MaximumOrdinate' ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
            <FormInput
              id={`proc-${step.id}-start`}
              label="Range Start"
              type="number"
              step="any"
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.start}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'Normalize') s.params.start = parseNum(e.target.value, s.params.start);
                })
              }
            />
            <FormInput
              id={`proc-${step.id}-end`}
              label="Range End"
              type="number"
              step="any"
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.end}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'Normalize') s.params.end = parseNum(e.target.value, s.params.end);
                })
              }
            />
          </Box>
        ) : (
          <FormInput
            id={`proc-${step.id}-abscissaPoint`}
            label="Abscissa Position"
            type="number"
            step="any"
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.abscissaPoint}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type === 'Normalize') s.params.abscissaPoint = parseNum(e.target.value, s.params.abscissaPoint);
              })
            }
          />
        )}

        <FormSegmented<NormalizeZeroPoint>
          label="Zero Point"
          disabled={readOnly}
          value={p.zeroPoint}
          options={[
            { value: 'Off', label: 'Off' },
            { value: 'Autozero', label: 'Auto (Min)' },
            { value: 'Manualzero', label: 'Manual' },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.zeroPoint = val;
            })
          }
        />

        {p.zeroPoint === 'Manualzero' && (
          <FormInput
            id={`proc-${step.id}-manualVal`}
            label="Manual Zero Position"
            type="number"
            step="any"
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.manualVal}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type === 'Normalize') s.params.manualVal = parseNum(e.target.value, s.params.manualVal);
              })
            }
          />
        )}
      </Box>
    );
  }

  if (step.type === 'Arithmetic') {
    const p = step.params;
    const isUnary = ['log', 'ln', 'sqr', 'sqrt'].includes(p.operator);
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSelect<ArithmeticOperator>
          id={`proc-${step.id}-operator`}
          label="Operator"
          disabled={readOnly}
          value={p.operator}
          options={ARITHMETIC_OPERATORS}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type !== 'Arithmetic') return;
              s.params.operator = val;
              if (['log', 'ln', 'sqr', 'sqrt'].includes(val)) {
                s.params.hasParameter = false;
                s.params.parameter = null;
                s.params.referenceId = null;
                s.params.referenceName = '';
              } else if (!s.params.hasParameter && !s.params.referenceName) {
                s.params.hasParameter = true;
                s.params.parameter = 1;
              }
            })
          }
        />

        {!isUnary && (
          <>
            <FormSegmented<'constant' | 'spectrum'>
              label="Operand Source"
              disabled={readOnly}
              value={p.hasParameter ? 'constant' : 'spectrum'}
              options={[
                { value: 'constant', label: 'Constant' },
                { value: 'spectrum', label: 'Reference Spectrum' },
              ]}
              onChange={(mode) =>
                onUpdate((s) => {
                  if (s.type !== 'Arithmetic') return;
                  if (mode === 'constant') {
                    s.params.hasParameter = true;
                    s.params.parameter = s.params.parameter ?? 1;
                    s.params.referenceId = null;
                    s.params.referenceName = '';
                  } else {
                    s.params.hasParameter = false;
                    s.params.parameter = null;
                  }
                })
              }
            />

            {p.hasParameter ? (
              <FormInput
                id={`proc-${step.id}-parameter`}
                label="Constant Value"
                type="number"
                step="any"
                hint="±0.000001 to ±10000 (non-zero)"
                disabled={readOnly}
                value={p.parameter ?? ''}
                onChange={(e) =>
                  onUpdate((s) => {
                    if (s.type === 'Arithmetic') {
                      s.params.parameter = e.target.value.trim() === '' ? null : parseNum(e.target.value, 1);
                    }
                  })
                }
              />
            ) : (
              <FormField label="Reference Spectrum" disabled={readOnly}>
                <Stack direction="row" spacing={0.75}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <FormInput
                      id={`proc-${step.id}-reference`}
                      ariaLabel="Reference spectrum"
                      disabled
                      value={p.referenceName}
                      onChange={() => {}}
                      placeholder="No spectrum selected"
                    />
                  </Box>
                  <Button
                    variant="outlined"
                    color="inherit"
                    disabled={readOnly}
                    startIcon={<FolderSearch size={14} />}
                    onClick={() => setRefDialogOpen(true)}
                  >
                    Browse
                  </Button>
                </Stack>
              </FormField>
            )}
          </>
        )}

        <ReferenceSpectrumDialog
          open={refDialogOpen}
          selectedIds={p.referenceId ? [p.referenceId] : []}
          onClose={() => setRefDialogOpen(false)}
          onSelect={(records) => {
            const first = records[0];
            if (!first) return;
            onUpdate((s) => {
              if (s.type !== 'Arithmetic') return;
              s.params.hasParameter = false;
              s.params.parameter = null;
              s.params.referenceId = first.id;
              s.params.referenceName = first.name;
            });
          }}
        />
      </Box>
    );
  }

  if (step.type === 'Difference') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormField label="Spectrum to Subtract" required disabled={readOnly}>
          <Stack direction="row" spacing={0.75}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <FormInput
                id={`proc-${step.id}-reference`}
                ariaLabel="Spectrum to subtract"
                disabled
                value={p.referenceName}
                onChange={() => {}}
                placeholder="No spectrum selected"
              />
            </Box>
            <Button
              variant="outlined"
              color="inherit"
              disabled={readOnly}
              startIcon={<FolderSearch size={14} />}
              onClick={() => setRefDialogOpen(true)}
            >
              Browse
            </Button>
          </Stack>
        </FormField>

        <FormSegmented<'auto' | 'manual'>
          label="Subtraction Factor"
          disabled={readOnly}
          value={p.autoFactor ? 'auto' : 'manual'}
          options={[
            { value: 'auto', label: 'Automatic' },
            { value: 'manual', label: 'Manual' },
          ]}
          onChange={(mode) =>
            onUpdate((s) => {
              if (s.type !== 'Difference') return;
              s.params.autoFactor = mode === 'auto';
              if (mode === 'manual' && !s.params.factor) {
                s.params.factor = 1;
              }
            })
          }
        />

        {!p.autoFactor && (
          <FormInput
            id={`proc-${step.id}-factor`}
            label="Manual Factor"
            type="number"
            step={0.01}
            min={0.0001}
            max={10000}
            hint="0.0001 – 10000"
            disabled={readOnly}
            value={p.factor ?? ''}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type === 'Difference') {
                  s.params.factor = e.target.value.trim() === '' ? null : parseNum(e.target.value, 1);
                }
              })
            }
          />
        )}

        <ReferenceSpectrumDialog
          open={refDialogOpen}
          selectedIds={p.referenceId ? [p.referenceId] : []}
          onClose={() => setRefDialogOpen(false)}
          onSelect={(records) => {
            const first = records[0];
            if (!first) return;
            onUpdate((s) => {
              if (s.type !== 'Difference') return;
              s.params.referenceId = first.id;
              s.params.referenceName = first.name;
            });
          }}
        />
      </Box>
    );
  }

  if (step.type === 'ConvertX') {
    const p = step.params;
    const allowedUnits = ctx.isTimeAxis ? TIME_UNITS : WAVE_UNITS;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSelect<AbscissaUnit>
          id={`proc-${step.id}-abscissa`}
          label="Target Abscissa Unit"
          disabled={readOnly}
          value={p.abscissa}
          options={allowedUnits.map((u) => ({ value: u, label: ABSCISSA_UNIT_LABELS[u] }))}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'ConvertX') {
                s.params.abscissa = val;
                s.params.delta = CONVERT_X_DEFAULT_DELTA[val];
              }
            })
          }
        />

        <FormInput
          id={`proc-${step.id}-delta`}
          label="Data Interval"
          type="number"
          step="any"
          min={0.0001}
          max={10000}
          unit={ABSCISSA_SHORT_UNIT[p.abscissa]}
          hint="0.0001 – 10000"
          disabled={readOnly}
          value={p.delta}
          onChange={(e) =>
            onUpdate((s) => {
              if (s.type === 'ConvertX') s.params.delta = parseNum(e.target.value, s.params.delta);
            })
          }
        />
      </Box>
    );
  }

  if (step.type === 'ConvertY') {
    const p = step.params;
    const allowed = CONVERT_Y_ALLOWED_FROM[ctx.yUnit] ?? CONVERT_Y_TARGETS;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <Typography variant="caption" color="text.secondary">
            Upstream ordinate: <strong>{ORDINATE_UNIT_LABELS[ctx.yUnit]}</strong>
          </Typography>
          <Tooltip title="Allowed target units depend on the physical ordinate entering this step (A/%T or %R/K-M/log(1/R)).">
            <IconButton size="small" aria-label="Convert Y compatibility" sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
              <HelpCircle size={13} />
            </IconButton>
          </Tooltip>
        </Stack>

        <FormSelect<ProcessOrdinateUnit>
          id={`proc-${step.id}-ordinate`}
          label="Target Ordinate Unit"
          disabled={readOnly}
          value={p.ordinate}
          options={CONVERT_Y_TARGETS.map((u) => ({
            value: u,
            label: ORDINATE_UNIT_LABELS[u],
            disabled: !allowed.includes(u),
          }))}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'ConvertY') s.params.ordinate = val;
            })
          }
        />
      </Box>
    );
  }

  if (step.type === 'Interpolate') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
          <FormInput
            id={`proc-${step.id}-start`}
            label="Start"
            type="number"
            step="any"
            unit={xShort}
            disabled={readOnly}
            value={p.start}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type === 'Interpolate') s.params.start = parseNum(e.target.value, s.params.start);
              })
            }
          />
          <FormInput
            id={`proc-${step.id}-end`}
            label="End"
            type="number"
            step="any"
            unit={xShort}
            disabled={readOnly}
            value={p.end}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type === 'Interpolate') s.params.end = parseNum(e.target.value, s.params.end);
              })
            }
          />
        </Box>

        <FormInput
          id={`proc-${step.id}-delta`}
          label="Data Interval"
          type="number"
          step={0.01}
          min={0.01}
          max={1000}
          unit={xShort}
          hint="0.01 – 1000"
          disabled={readOnly}
          value={p.delta}
          onChange={(e) =>
            onUpdate((s) => {
              if (s.type === 'Interpolate') s.params.delta = parseNum(e.target.value, s.params.delta);
            })
          }
        />
      </Box>
    );
  }

  // PeakTable (2-tab inline inspector: Detection | Formatting)
  const p = step.params;
  const useThresholdA = isThresholdAOrdinate(ctx.yUnit);
  const thresholdValue = useThresholdA ? p.thresholdA : p.thresholdT;
  const [thMin, thMax] = getThresholdRange(ctx.yUnit);

  const updateDecimal = (axis: 'abscissaDS' | 'ordinateDS', patch: Partial<DecimalFormat>) => {
    onUpdate((s) => {
      if (s.type === 'PeakTable') {
        s.params[axis] = { ...s.params[axis], ...patch };
      }
    });
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
      <Tabs
        value={peakTab}
        onChange={(_, v: 'detection' | 'formatting') => setPeakTab(v)}
        sx={{
          minHeight: 30,
          borderBottom: '1px solid var(--wb-rule)',
          '& .MuiTab-root': { minHeight: 30, py: 0.25, px: 1.25, fontSize: 12 },
        }}
      >
        <Tab value="detection" label="Detection" />
        <Tab value="formatting" label="Formatting" />
      </Tabs>

      {peakTab === 'detection' ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
          <FormInput
            id={`proc-${step.id}-threshold`}
            label="Threshold"
            type="number"
            step="any"
            min={thMin}
            max={thMax}
            unit={ctx.yUnit}
            hint={`${thMin} – ${thMax} ${ctx.yUnit}`}
            disabled={readOnly}
            value={thresholdValue}
            onChange={(e) =>
              onUpdate((s) => {
                if (s.type !== 'PeakTable') return;
                const val = parseNum(e.target.value, thresholdValue);
                if (useThresholdA) s.params.thresholdA = val;
                else s.params.thresholdT = val;
              })
            }
          />

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
            <FormInput
              id={`proc-${step.id}-start`}
              label="Start"
              type="number"
              step="any"
              unit={xShort}
              disabled={readOnly}
              value={p.start}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.start = parseNum(e.target.value, s.params.start);
                })
              }
            />
            <FormInput
              id={`proc-${step.id}-end`}
              label="End"
              type="number"
              step="any"
              unit={xShort}
              disabled={readOnly}
              value={p.end}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.end = parseNum(e.target.value, s.params.end);
                })
              }
            />
          </Box>

          <FormField label="Find Features" disabled={readOnly}>
            <Stack direction="row" spacing={2}>
              <FormControlLabel
                control={
                  <Checkbox
                    id={`proc-${step.id}-peaks`}
                    disabled={readOnly}
                    checked={p.peaks}
                    onChange={(e) =>
                      onUpdate((s) => {
                        if (s.type === 'PeakTable') s.params.peaks = e.target.checked;
                      })
                    }
                  />
                }
                label="Peaks"
              />
              <FormControlLabel
                control={
                  <Checkbox
                    disabled={readOnly}
                    checked={p.bases}
                    onChange={(e) =>
                      onUpdate((s) => {
                        if (s.type === 'PeakTable') s.params.bases = e.target.checked;
                      })
                    }
                  />
                }
                label="Bases (Valleys)"
              />
            </Stack>
          </FormField>

          <FormControlLabel
            control={
              <Checkbox
                disabled={readOnly}
                checked={p.actualDataPoint}
                onChange={(e) =>
                  onUpdate((s) => {
                    if (s.type === 'PeakTable') s.params.actualDataPoint = e.target.checked;
                  })
                }
              />
            }
            label="Return actual data point (disable interpolation)"
          />

          <FormSegmented<PeakDisplayType>
            label="Display Mode"
            disabled={readOnly}
            value={p.displayType}
            options={[
              { value: 'AllPeaks', label: 'All Peaks' },
              { value: 'TopX', label: 'Top X' },
            ]}
            onChange={(val) =>
              onUpdate((s) => {
                if (s.type === 'PeakTable') s.params.displayType = val;
              })
            }
          />

          {p.displayType === 'TopX' && (
            <FormInput
              id={`proc-${step.id}-topXPeaks`}
              label="Top X Count"
              type="number"
              min={1}
              max={199}
              hint="1 – 199"
              disabled={readOnly}
              value={p.topXPeaks}
              onChange={(e) =>
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.topXPeaks = Math.max(1, Math.round(parseNum(e.target.value, 10)));
                })
              }
            />
          )}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
          <FormSegmented<DecimalFormat['mode']>
            label={`Abscissa Precision (${xShort})`}
            disabled={readOnly}
            value={p.abscissaDS.mode}
            options={[
              { value: 'SignificantFigure', label: 'Sig Figs' },
              { value: 'DecimalPlace', label: 'Decimal Places' },
            ]}
            onChange={(mode) => updateDecimal('abscissaDS', { mode })}
          />
          <FormSelect<number>
            label={p.abscissaDS.mode === 'SignificantFigure' ? 'Abscissa Significant Figures' : 'Abscissa Decimal Places'}
            numeric
            disabled={readOnly}
            value={
              p.abscissaDS.mode === 'SignificantFigure'
                ? p.abscissaDS.significantFigure
                : p.abscissaDS.decimalPlace
            }
            options={PEAK_PRECISION_OPTIONS}
            onChange={(val) =>
              updateDecimal(
                'abscissaDS',
                p.abscissaDS.mode === 'SignificantFigure' ? { significantFigure: val } : { decimalPlace: val }
              )
            }
          />

          <FormSegmented<DecimalFormat['mode']>
            label={`Ordinate Precision (${ctx.yUnit})`}
            disabled={readOnly}
            value={p.ordinateDS.mode}
            options={[
              { value: 'SignificantFigure', label: 'Sig Figs' },
              { value: 'DecimalPlace', label: 'Decimal Places' },
            ]}
            onChange={(mode) => updateDecimal('ordinateDS', { mode })}
          />
          <FormSelect<number>
            label={p.ordinateDS.mode === 'SignificantFigure' ? 'Ordinate Significant Figures' : 'Ordinate Decimal Places'}
            numeric
            disabled={readOnly}
            value={
              p.ordinateDS.mode === 'SignificantFigure'
                ? p.ordinateDS.significantFigure
                : p.ordinateDS.decimalPlace
            }
            options={PEAK_PRECISION_OPTIONS}
            onChange={(val) =>
              updateDecimal(
                'ordinateDS',
                p.ordinateDS.mode === 'SignificantFigure' ? { significantFigure: val } : { decimalPlace: val }
              )
            }
          />
        </Box>
      )}
    </Box>
  );
}
