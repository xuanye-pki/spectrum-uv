import { useEffect, useState } from 'react';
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
import { useTranslation } from 'react-i18next';
import type { ValidationIssue } from '@/schemas/methodSchema';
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
  issues?: ValidationIssue[];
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

interface DraftNumberInputProps {
  id: string;
  label: string;
  value: number | null;
  disabled: boolean;
  unit?: string;
  hint?: string;
  externalError?: string;
  nullable?: boolean;
  integer?: boolean;
  min?: number;
  max?: number;
  onCommit: (next: number | null) => void;
}

/**
 * Numeric input that permits intermediate typing states ("", "-", ".", "0.") without
 * snapping back mid-edit, validating and committing cleanly on blur or Enter.
 */
function DraftNumberInput({
  id,
  label,
  value,
  disabled,
  unit,
  hint,
  externalError,
  nullable = false,
  integer = false,
  min,
  max,
  onCommit,
}: DraftNumberInputProps) {
  const { t } = useTranslation('methods');
  const formatted = value === null || !Number.isFinite(value) ? '' : String(value);
  const [draft, setDraft] = useState<string>(formatted);
  const [editing, setEditing] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraft(formatted);
      setDraftError(null);
    }
  }, [formatted, editing]);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) {
      if (nullable) {
        setDraftError(null);
        onCommit(null);
        return;
      }
      setDraftError(t('processing.params.validation.required'));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setDraftError(t('processing.params.validation.validNumber'));
      return;
    }
    const finalVal = integer ? Math.round(parsed) : parsed;
    if (integer && !Number.isInteger(parsed)) {
      setDraftError(t('processing.params.validation.wholeNumber'));
      return;
    }
    if (min !== undefined && finalVal < min) {
      setDraftError(t('processing.params.validation.min', { min }));
      onCommit(finalVal);
      return;
    }
    if (max !== undefined && finalVal > max) {
      setDraftError(t('processing.params.validation.max', { max }));
      onCommit(finalVal);
      return;
    }
    setDraftError(null);
    onCommit(finalVal);
  };

  return (
    <FormInput
      id={id}
      label={label}
      numeric
      type="text"
      unit={unit}
      hint={hint}
      disabled={disabled}
      value={editing ? draft : formatted}
      error={draftError || externalError || false}
      onFocus={() => {
        setEditing(true);
        setDraft(formatted);
      }}
      onChange={(e) => {
        const next = e.target.value;
        // Permit intermediate numeric characters while typing
        if (next === '' || /^[+-]?(?:\d+\.?\d*|\.\d*)(?:[eE][+-]?\d*)?$/.test(next) || /^[+-]?\.?$/.test(next)) {
          setDraft(next);
          setDraftError(null);
        }
      }}
      onBlur={() => {
        commitDraft(draft);
        setEditing(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          (e.currentTarget as HTMLInputElement).blur();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setDraft(formatted);
          setDraftError(null);
          setEditing(false);
          (e.currentTarget as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function stripStepPrefix(msg: string): string {
  const idx = msg.indexOf('): ');
  return idx >= 0 ? msg.slice(idx + 3) : msg;
}

export function ProcessingStepParams({
  step,
  ctx,
  readOnly,
  issues = [],
  onUpdate,
}: ProcessingStepParamsProps) {
  const { t } = useTranslation('methods');
  const [peakTab, setPeakTab] = useState<'detection' | 'formatting'>('detection');
  const [refDialogOpen, setRefDialogOpen] = useState(false);

  const smoothAlgoOptions: Array<{ value: SmoothAlgorithm; label: string }> = [
    { value: 'BlockAverage', label: t('processing.params.smooth.blockAverage') },
    { value: 'Triangular', label: t('processing.params.smooth.triangular') },
    { value: 'SavitzkyGolay', label: t('processing.params.smooth.savitzkyGolay') },
  ];

  const arithmeticOperators: Array<{ value: ArithmeticOperator; label: string }> = [
    { value: '+', label: t('processing.params.arithmetic.opAdd') },
    { value: '-', label: t('processing.params.arithmetic.opSub') },
    { value: '*', label: t('processing.params.arithmetic.opMul') },
    { value: '/', label: t('processing.params.arithmetic.opDiv') },
    { value: 'log', label: t('processing.params.arithmetic.opLog') },
    { value: 'ln', label: t('processing.params.arithmetic.opLn') },
    { value: 'sqr', label: t('processing.params.arithmetic.opSqr') },
    { value: 'sqrt', label: t('processing.params.arithmetic.opSqrt') },
  ];

  const xShort = ABSCISSA_SHORT_UNIT[ctx.xUnit];
  const [minX, maxX] = ctx.xRange;

  const issueFor = (field: string): string | undefined => {
    const found = issues.find((iss) => iss.fieldId === `proc-${step.id}-${field}`);
    return found ? stripStepPrefix(found.message) : undefined;
  };

  if (step.type === 'Smooth') {
    const p = step.params;
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSelect<SmoothAlgorithm>
          id={`proc-${step.id}-smoothType`}
          label={t('processing.params.smooth.algorithm')}
          disabled={readOnly}
          value={p.smoothType}
          options={smoothAlgoOptions}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Smooth') s.params.smoothType = val;
            })
          }
        />

        <FormSegmented<number>
          label={t('processing.params.smooth.windowWidth')}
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
          label={t('processing.params.smooth.overRange')}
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
            <DraftNumberInput
              id={`proc-${step.id}-start`}
              label={t('processing.params.smooth.start')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.start}
              externalError={issueFor('start')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'Smooth') s.params.start = val;
                });
              }}
            />
            <DraftNumberInput
              id={`proc-${step.id}-end`}
              label={t('processing.params.smooth.end')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.end}
              externalError={issueFor('end')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'Smooth') s.params.end = val;
                });
              }}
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
          label={t('processing.params.derivative.order')}
          disabled={readOnly}
          value={p.order}
          options={[
            { value: 1, label: t('processing.params.derivative.order1') },
            { value: 2, label: t('processing.params.derivative.order2') },
            { value: 3, label: t('processing.params.derivative.order3') },
            { value: 4, label: t('processing.params.derivative.order4') },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Derivative') s.params.order = val;
            })
          }
        />

        <FormSegmented<number>
          label={t('processing.params.derivative.windowWidth')}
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
        <DraftNumberInput
          id={`proc-${step.id}-value`}
          label={t('processing.params.normalize.normalizeTo')}
          min={0.001}
          max={100}
          unit={ctx.yUnit}
          hint="0.001 – 100"
          disabled={readOnly}
          value={p.value}
          externalError={issueFor('value')}
          onCommit={(val) => {
            if (val === null) return;
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.value = val;
            });
          }}
        />

        <FormSegmented<NormalizeFlag>
          label={t('processing.params.normalize.normalizeOn')}
          disabled={readOnly}
          value={p.flag}
          options={[
            { value: 'MaximumOrdinate', label: t('processing.params.normalize.maxInRange') },
            { value: 'AbscissaPoint', label: t('processing.params.normalize.abscissaPoint') },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.flag = val;
            })
          }
        />

        {p.flag === 'MaximumOrdinate' ? (
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
            <DraftNumberInput
              id={`proc-${step.id}-start`}
              label={t('processing.params.normalize.rangeStart')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.start}
              externalError={issueFor('start')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'Normalize') s.params.start = val;
                });
              }}
            />
            <DraftNumberInput
              id={`proc-${step.id}-end`}
              label={t('processing.params.normalize.rangeEnd')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.end}
              externalError={issueFor('end')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'Normalize') s.params.end = val;
                });
              }}
            />
          </Box>
        ) : (
          <DraftNumberInput
            id={`proc-${step.id}-abscissaPoint`}
            label={t('processing.params.normalize.abscissaPosition')}
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.abscissaPoint}
            externalError={issueFor('abscissaPoint')}
            onCommit={(val) => {
              if (val === null) return;
              onUpdate((s) => {
                if (s.type === 'Normalize') s.params.abscissaPoint = val;
              });
            }}
          />
        )}

        <FormSegmented<NormalizeZeroPoint>
          label={t('processing.params.normalize.zeroPoint')}
          disabled={readOnly}
          value={p.zeroPoint}
          options={[
            { value: 'Off', label: t('processing.params.normalize.zeroOff') },
            { value: 'Autozero', label: t('processing.params.normalize.zeroAuto') },
            { value: 'Manualzero', label: t('processing.params.normalize.zeroManual') },
          ]}
          onChange={(val) =>
            onUpdate((s) => {
              if (s.type === 'Normalize') s.params.zeroPoint = val;
            })
          }
        />

        {p.zeroPoint === 'Manualzero' && (
          <DraftNumberInput
            id={`proc-${step.id}-manualVal`}
            label={t('processing.params.normalize.manualZeroPosition')}
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.manualVal}
            externalError={issueFor('manualVal')}
            onCommit={(val) => {
              if (val === null) return;
              onUpdate((s) => {
                if (s.type === 'Normalize') s.params.manualVal = val;
              });
            }}
          />
        )}
      </Box>
    );
  }

  if (step.type === 'Arithmetic') {
    const p = step.params;
    const isUnary = ['log', 'ln', 'sqr', 'sqrt'].includes(p.operator);
    const refError = issueFor('reference');
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormSelect<ArithmeticOperator>
          id={`proc-${step.id}-operator`}
          label={t('processing.params.arithmetic.operator')}
          disabled={readOnly}
          value={p.operator}
          options={arithmeticOperators}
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
              label={t('processing.params.arithmetic.operandSource')}
              disabled={readOnly}
              value={p.hasParameter ? 'constant' : 'spectrum'}
              options={[
                { value: 'constant', label: t('processing.params.arithmetic.constant') },
                { value: 'spectrum', label: t('processing.params.arithmetic.referenceSpectrum') },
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
              <DraftNumberInput
                id={`proc-${step.id}-parameter`}
                label={t('processing.params.arithmetic.constantValue')}
                nullable
                hint={t('processing.params.arithmetic.constantHint')}
                disabled={readOnly}
                value={p.parameter}
                externalError={issueFor('parameter')}
                onCommit={(val) =>
                  onUpdate((s) => {
                    if (s.type === 'Arithmetic') s.params.parameter = val;
                  })
                }
              />
            ) : (
              <FormField label={t('processing.params.arithmetic.referenceSpectrum')} disabled={readOnly} error={refError ?? false}>
                <Stack direction="row" spacing={0.75}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <FormInput
                      id={`proc-${step.id}-reference`}
                      ariaLabel={t('processing.params.arithmetic.referenceAria')}
                      disabled
                      error={Boolean(refError)}
                      value={p.referenceName}
                      onChange={() => {}}
                      placeholder={t('processing.params.arithmetic.noSpectrumSelected')}
                    />
                  </Box>
                  <Button
                    variant={refError ? 'contained' : 'outlined'}
                    color={refError ? 'primary' : 'inherit'}
                    disabled={readOnly}
                    startIcon={<FolderSearch size={14} />}
                    onClick={() => setRefDialogOpen(true)}
                  >
                    {refError && p.referenceName ? t('processing.params.arithmetic.reselect') : t('processing.params.arithmetic.browse')}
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
    const refError = issueFor('reference');
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
        <FormField label={t('processing.params.difference.spectrumToSubtract')} required disabled={readOnly} error={refError ?? false}>
          <Stack direction="row" spacing={0.75}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <FormInput
                id={`proc-${step.id}-reference`}
                ariaLabel={t('processing.params.difference.spectrumToSubtractAria')}
                disabled
                error={Boolean(refError)}
                value={p.referenceName}
                onChange={() => {}}
                placeholder={t('processing.params.arithmetic.noSpectrumSelected')}
              />
            </Box>
            <Button
              variant={refError ? 'contained' : 'outlined'}
              color={refError ? 'primary' : 'inherit'}
              disabled={readOnly}
              startIcon={<FolderSearch size={14} />}
              onClick={() => setRefDialogOpen(true)}
            >
              {refError && p.referenceName ? t('processing.params.arithmetic.reselect') : t('processing.params.arithmetic.browse')}
            </Button>
          </Stack>
        </FormField>

        <FormSegmented<'auto' | 'manual'>
          label={t('processing.params.difference.subtractionFactor')}
          disabled={readOnly}
          value={p.autoFactor ? 'auto' : 'manual'}
          options={[
            { value: 'auto', label: t('processing.params.difference.automatic') },
            { value: 'manual', label: t('processing.params.difference.manual') },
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
          <DraftNumberInput
            id={`proc-${step.id}-factor`}
            label={t('processing.params.difference.manualFactor')}
            nullable
            min={0.0001}
            max={10000}
            hint="0.0001 – 10000"
            disabled={readOnly}
            value={p.factor}
            externalError={issueFor('factor')}
            onCommit={(val) =>
              onUpdate((s) => {
                if (s.type === 'Difference') s.params.factor = val;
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
          label={t('processing.params.convertX.targetUnit')}
          disabled={readOnly}
          value={p.abscissa}
          error={issueFor('abscissa') ?? false}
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

        <DraftNumberInput
          id={`proc-${step.id}-delta`}
          label={t('processing.params.convertX.dataInterval')}
          min={0.0001}
          max={10000}
          unit={ABSCISSA_SHORT_UNIT[p.abscissa]}
          hint="0.0001 – 10000"
          disabled={readOnly}
          value={p.delta}
          externalError={issueFor('delta')}
          onCommit={(val) => {
            if (val === null) return;
            onUpdate((s) => {
              if (s.type === 'ConvertX') s.params.delta = val;
            });
          }}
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
            {t('processing.params.convertY.upstreamOrdinate')} <strong>{ORDINATE_UNIT_LABELS[ctx.yUnit]}</strong>
          </Typography>
          <Tooltip title={t('processing.params.convertY.compatibilityTooltip')}>
            <IconButton size="small" aria-label={t('processing.params.convertY.compatibilityAria')} sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
              <HelpCircle size={13} />
            </IconButton>
          </Tooltip>
        </Stack>

        <FormSelect<ProcessOrdinateUnit>
          id={`proc-${step.id}-ordinate`}
          label={t('processing.params.convertY.targetUnit')}
          disabled={readOnly}
          value={p.ordinate}
          error={issueFor('ordinate') ?? false}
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
          <DraftNumberInput
            id={`proc-${step.id}-start`}
            label={t('processing.params.interpolate.start')}
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.start}
            externalError={issueFor('start')}
            onCommit={(val) => {
              if (val === null) return;
              onUpdate((s) => {
                if (s.type === 'Interpolate') s.params.start = val;
              });
            }}
          />
          <DraftNumberInput
            id={`proc-${step.id}-end`}
            label={t('processing.params.interpolate.end')}
            unit={xShort}
            hint={`${minX} – ${maxX}`}
            disabled={readOnly}
            value={p.end}
            externalError={issueFor('end')}
            onCommit={(val) => {
              if (val === null) return;
              onUpdate((s) => {
                if (s.type === 'Interpolate') s.params.end = val;
              });
            }}
          />
        </Box>

        <DraftNumberInput
          id={`proc-${step.id}-delta`}
          label={t('processing.params.interpolate.dataInterval')}
          min={0.01}
          max={1000}
          unit={xShort}
          hint="0.01 – 1000"
          disabled={readOnly}
          value={p.delta}
          externalError={issueFor('delta')}
          onCommit={(val) => {
            if (val === null) return;
            onUpdate((s) => {
              if (s.type === 'Interpolate') s.params.delta = val;
            });
          }}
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
        <Tab value="detection" label={t('processing.params.peakTable.tabDetection')} />
        <Tab value="formatting" label={t('processing.params.peakTable.tabFormatting')} />
      </Tabs>

      {peakTab === 'detection' ? (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
          <DraftNumberInput
            id={`proc-${step.id}-threshold`}
            label={t('processing.params.peakTable.threshold')}
            min={thMin}
            max={thMax}
            unit={ctx.yUnit}
            hint={`${thMin} – ${thMax} ${ctx.yUnit}`}
            disabled={readOnly}
            value={thresholdValue}
            externalError={issueFor('threshold')}
            onCommit={(val) => {
              if (val === null) return;
              onUpdate((s) => {
                if (s.type !== 'PeakTable') return;
                if (useThresholdA) s.params.thresholdA = val;
                else s.params.thresholdT = val;
              });
            }}
          />

          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.25 }}>
            <DraftNumberInput
              id={`proc-${step.id}-start`}
              label={t('processing.params.peakTable.start')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.start}
              externalError={issueFor('start')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.start = val;
                });
              }}
            />
            <DraftNumberInput
              id={`proc-${step.id}-end`}
              label={t('processing.params.peakTable.end')}
              unit={xShort}
              hint={`${minX} – ${maxX}`}
              disabled={readOnly}
              value={p.end}
              externalError={issueFor('end')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.end = val;
                });
              }}
            />
          </Box>

          <FormField label={t('processing.params.peakTable.findFeatures')} disabled={readOnly} error={issueFor('peaks') ?? false}>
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
                label={t('processing.params.peakTable.peaks')}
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
                label={t('processing.params.peakTable.bases')}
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
            label={t('processing.params.peakTable.actualDataPoint')}
          />

          <FormSegmented<PeakDisplayType>
            label={t('processing.params.peakTable.displayMode')}
            disabled={readOnly}
            value={p.displayType}
            options={[
              { value: 'AllPeaks', label: t('processing.params.peakTable.allPeaks') },
              { value: 'TopX', label: t('processing.params.peakTable.topX') },
            ]}
            onChange={(val) =>
              onUpdate((s) => {
                if (s.type === 'PeakTable') s.params.displayType = val;
              })
            }
          />

          {p.displayType === 'TopX' && (
            <DraftNumberInput
              id={`proc-${step.id}-topXPeaks`}
              label={t('processing.params.peakTable.topXCount')}
              integer
              min={1}
              max={199}
              hint="1 – 199"
              disabled={readOnly}
              value={p.topXPeaks}
              externalError={issueFor('topXPeaks')}
              onCommit={(val) => {
                if (val === null) return;
                onUpdate((s) => {
                  if (s.type === 'PeakTable') s.params.topXPeaks = val;
                });
              }}
            />
          )}
        </Box>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
          <FormSegmented<DecimalFormat['mode']>
            label={t('processing.params.peakTable.abscissaPrecision', { unit: xShort })}
            disabled={readOnly}
            value={p.abscissaDS.mode}
            options={[
              { value: 'SignificantFigure', label: t('processing.params.peakTable.sigFigs') },
              { value: 'DecimalPlace', label: t('processing.params.peakTable.decimalPlaces') },
            ]}
            onChange={(mode) => updateDecimal('abscissaDS', { mode })}
          />
          <FormSelect<number>
            label={
              p.abscissaDS.mode === 'SignificantFigure'
                ? t('processing.params.peakTable.abscissaSigFigs')
                : t('processing.params.peakTable.abscissaDecPlaces')
            }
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
            label={t('processing.params.peakTable.ordinatePrecision', { unit: ctx.yUnit })}
            disabled={readOnly}
            value={p.ordinateDS.mode}
            options={[
              { value: 'SignificantFigure', label: t('processing.params.peakTable.sigFigs') },
              { value: 'DecimalPlace', label: t('processing.params.peakTable.decimalPlaces') },
            ]}
            onChange={(mode) => updateDecimal('ordinateDS', { mode })}
          />
          <FormSelect<number>
            label={
              p.ordinateDS.mode === 'SignificantFigure'
                ? t('processing.params.peakTable.ordinateSigFigs')
                : t('processing.params.peakTable.ordinateDecPlaces')
            }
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
