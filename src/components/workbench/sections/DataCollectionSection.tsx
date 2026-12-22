import { TimingFields } from './TimeDriveSection';
import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  Typography,
} from '@mui/material';
import { AlertTriangle, Clock, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  estimateCycleTiming,
  estimatedPoints,
  hasInvalidAcquisitionRange,
  getInstrumentIntervalConstraint,
  INSTRUMENT_CAPABILITIES,
  type MethodRecord,
  type ValidationIssue,
  type OrdinateType,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  FormCardGrid,
  FormField,
  FormInput,
  FormSectionCard,
  FormSegmented,
  FormSelect,
  FormUnitInput,
} from '@/components/form';

interface DataCollectionSectionProps {
  method: MethodRecord;
  issues: ValidationIssue[];
  readOnly: boolean;
}

const ORDINATE_OPTIONS: Array<{ value: OrdinateType; label: string }> = [
  { value: 'Absorbance', label: 'A' },
  { value: 'Transmittance', label: '%T' },
  { value: 'Reflectance', label: '%R' },
  { value: 'E1', label: 'E1' },
  { value: 'E2', label: 'E2' },
];

export function DataCollectionSection({ method, readOnly, issues }: DataCollectionSectionProps) {
  const { t } = useTranslation('methods');
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const wlInput = useWorkbenchStore(s => s.wavelengthDrafts[method.id] ?? '');
  const setDraft = useWorkbenchStore(s => s.setWavelengthDraft);
  const [batchError, setBatchError] = useState('');
  const errorFor = (id: string) => issues.find(issue => issue.fieldId === id)?.message;

  const dc = method.dataCollection;
  const previous = useWorkbenchStore(s => s.history[method.id]?.undo.at(-1)?.dataCollection);
  const adjusted = previous && previous.scanSpeed !== dc.scanSpeed && previous.interval !== dc.interval;
  const isEnergy = dc.ordinateType === 'E1' || dc.ordinateType === 'E2';
  const time = method.methodType === 'TimeDrive';
  const thermal = method.methodType === 'ThermalDenaturation';
  const isWavelength = thermal || method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const capability = INSTRUMENT_CAPABILITIES[method.instrumentSubType];
  const slitWidths = capability.slitWidths;
  const isFixedSlit = slitWidths.length <= 1;
  const effectiveSlitWidth = slitWidths.includes(dc.slitWidth) ? dc.slitWidth : slitWidths[0];
  const intervalSpec = getInstrumentIntervalConstraint(method.instrumentSubType, dc.scanSpeed);
  const scanSpeedOptions = intervalSpec.speeds.map((sp) => ({ value: sp, label: `${sp} nm/min` }));
  const scan = !time && !isWavelength;
  const invalid = hasInvalidAcquisitionRange(issues);
  const estPoints = invalid ? 0 : time ? estimatedPoints(method.timeDrive) : isWavelength
    ? dc.wavelengths.length : Math.floor((dc.end - dc.start) / dc.interval + 1e-9) + 1;
  const estSeconds = isWavelength ? dc.wavelengths.length * 1.5 : ((dc.end - dc.start) / dc.scanSpeed) * 60;
  const timing = invalid || time || thermal ? null : estimateCycleTiming(dc, estSeconds);

  const handleAddWavelengths = () => {
    const entries = wlInput.trim().split(/[,，\s]+/).filter(Boolean);
    const nums = entries.map(Number);
    const bad = nums.findIndex(n => !Number.isFinite(n) || n < 190 || n > 1100);
    if (!nums.length || bad >= 0) {
      setBatchError(
        bad >= 0
          ? t('dataCollection.batchRangeError', { index: bad + 1, value: entries[bad] })
          : t('dataCollection.batchEmptyError')
      );
      return;
    }
    setBatchError('');
    mutateActiveMethod((m) => {
      m.dataCollection.wavelengths = Array.from(new Set([...m.dataCollection.wavelengths, ...nums])).sort((a, b) => a - b);
    });
    setDraft(method.id, '');
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 1080 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="h2">{t('dataCollection.title')}</Typography>
        <Paper
          variant="outlined"
          className="tabular-nums"
          sx={{ px: 1.5, py: 0.75, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 1.5, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}
        >
          <Clock size={14} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="body2">
            {isWavelength ? t('dataCollection.wavelengths') : t('dataCollection.estPoints')}: <strong>{Number.isFinite(estPoints) && estPoints > 0 ? estPoints : '—'}</strong>
          </Typography>
          {!time && !thermal && <>
            <Divider orientation="vertical" flexItem />
            <Typography variant="body2">
              {dc.cycleCount > 1 ? t('dataCollection.perScan') : t('dataCollection.estScanTime')}: <strong>{invalid ? '—' : `${estSeconds.toFixed(1)} s`}</strong>
            </Typography>
            {dc.cycleCount > 1 && (
              <Typography variant="body2" role="status">
                {!errorFor('dc-cycle-count') && t('dataCollection.cyclesCount', { count: dc.cycleCount })}
                {t('dataCollection.estTotal')} <strong>{timing
                  ? `${timing.lowerBound ? '≥ ' : ''}${timing.totalSeconds.toFixed(1)} s`
                  : '—'}</strong>
              </Typography>
            )}
          </>}
        </Paper>
      </Stack>

      {isEnergy && (
        <Alert severity="warning" icon={<AlertTriangle size={16} />} sx={{ py: 0.5 }}>
          {t('dataCollection.energyWarning', { ordinate: dc.ordinateType })}
        </Alert>
      )}

      <FormCardGrid>
        {/* Card 1: Range / Wavelengths + Ordinate */}
        <FormSectionCard
          step={1}
          title={time ? t('dataCollection.cardTimeDrive') : t('dataCollection.cardMeasurement')}
          meta="190 – 1100 nm"
        >
          {time ? (
            <FormInput id="dc-wavelength" label={t('dataCollection.wavelength')} error={errorFor('dc-wavelength')} unit="nm" type="number" disabled={readOnly}
              value={dc.wavelengths[0]} onChange={e => mutateActiveMethod(m => {
                m.dataCollection.wavelengths = [Number(e.target.value)];
              })} />
          ) : isWavelength ? (
            <FormField label={t('dataCollection.discreteWavelengths')} htmlFor="dc-wavelength" disabled={readOnly}
              error={batchError || errorFor('dc-wavelength')} errorId="dc-wavelength-error">
              <Stack spacing={1}>
                {dc.wavelengths.length > 0 && (
                  <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 0.75 }}>
                    {dc.wavelengths.map((wl, i) => (
                      <Chip
                        key={wl}
                        label={`${wl} nm`}
                        onDelete={
                          readOnly
                            ? undefined
                            : () =>
                                mutateActiveMethod((m) => {
                                  m.dataCollection.wavelengths.splice(i, 1);
                                })
                        }
                        className="tabular-nums"
                      />
                    ))}
                  </Stack>
                )}
                <Stack direction="row" spacing={1}>
                  <FormInput
                    id="dc-wavelength" ariaLabel={t('dataCollection.addWavelengthsAria')}
                    disabled={readOnly}
                    placeholder={t('dataCollection.addWavelengthsPlaceholder')}
                    value={wlInput}
                    error={batchError || errorFor('dc-wavelength')}
                    onChange={(e) => {
                      setBatchError('');
                      setDraft(method.id, e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        handleAddWavelengths();
                      }
                    }}
                  />
                  <Button variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly} onClick={handleAddWavelengths} sx={{ flexShrink: 0 }}>
                    {t('dataCollection.add')}
                  </Button>
                </Stack>
              </Stack>
            </FormField>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <FormInput
                id="dc-start"
                label={t('dataCollection.startWavelength')}
                type="number"
                unit="nm"
                min={190}
                max={1100}
                disabled={readOnly}
                value={dc.start}
                error={errorFor('dc-start')}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.start = Number(e.target.value);
                  })
                }
              />
              <FormInput
                id="dc-end"
                label={t('dataCollection.endWavelength')}
                type="number"
                unit="nm"
                min={190}
                max={1100}
                disabled={readOnly}
                value={dc.end}
                error={errorFor('dc-end')}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.end = Number(e.target.value);
                  })
                }
              />
            </Box>
          )}

          <FormSegmented
            label={t('dataCollection.ordinateMode')}
            disabled={readOnly}
            value={dc.ordinateType}
            options={ORDINATE_OPTIONS}
            onChange={(val) => {
              mutateActiveMethod((m) => {
                m.dataCollection.ordinateType = val;
                if (val === 'E1' || val === 'E2') {
                  m.correction.use100Baseline = false;
                  m.correction.use0Baseline = false;
                }
              });
            }}
          />
        </FormSectionCard>

        {/* Card 2: Optics & Acquisition */}
        <FormSectionCard step={2} title={t('dataCollection.cardAcquisition')}>
          <Box sx={{ display: 'grid', gridTemplateColumns: scan ? 'repeat(2, minmax(0, 1fr))' : 'repeat(auto-fit, minmax(148px, 1fr))', gap: 1.5 }}>
            {scan && <>
              <FormSelect
                label={t('dataCollection.scanSpeed')}
                numeric
                disabled={readOnly}
                value={intervalSpec.effectiveSpeed}
                options={scanSpeedOptions}
                onChange={(speed) => {
                  const nextSpec = getInstrumentIntervalConstraint(method.instrumentSubType, speed);
                  mutateActiveMethod((m) => {
                    m.dataCollection.scanSpeed = speed;
                    if (nextSpec.mode === 'input') {
                      if (m.dataCollection.interval < nextSpec.min || m.dataCollection.interval > nextSpec.max) {
                        m.dataCollection.interval = nextSpec.min;
                      }
                    } else if (!nextSpec.options.includes(m.dataCollection.interval)) {
                      m.dataCollection.interval = nextSpec.options[0];
                    }
                  });
                }}
              />

              {intervalSpec.mode === 'input' ? (
                <FormInput
                  id="dc-interval"
                  label={t('dataCollection.dataInterval')}
                  meta={`${intervalSpec.min} – ${intervalSpec.max} nm`}
                  type="number"
                  unit="nm"
                  min={intervalSpec.min}
                  max={intervalSpec.max}
                  step={0.1}
                  disabled={readOnly}
                  value={dc.interval}
                  error={errorFor('dc-interval')}
                  onChange={(e) => {
                    mutateActiveMethod((m) => {
                      m.dataCollection.interval = Number(e.target.value);
                    });
                  }}
                />
              ) : (
                <FormSelect
                  id="dc-interval"
                  label={t('dataCollection.dataInterval')}
                  error={errorFor('dc-interval')}
                  numeric
                  disabled={readOnly}
                  value={intervalSpec.options.includes(dc.interval) ? dc.interval : intervalSpec.options[0]}
                  options={intervalSpec.options.map((iv) => ({
                    value: iv,
                    label: `${iv.toFixed(2)} nm`,
                  }))}
                  onChange={(iv) => {
                    mutateActiveMethod((m) => {
                      m.dataCollection.interval = iv;
                    });
                  }}
                />
              )}
            </>}
            {isFixedSlit ? (
              <FormField label={t('dataCollection.slitWidth')} meta={t('dataCollection.fixed')}>
                <Typography className="tabular-nums" sx={{ textAlign: 'right', py: 0.5 }}>
                  {effectiveSlitWidth.toFixed(1)} nm
                </Typography>
              </FormField>
            ) : (
              <FormSelect<number>
                label={t('dataCollection.slitWidth')}
                numeric
                disabled={readOnly}
                value={effectiveSlitWidth}
                options={slitWidths.map((slit) => ({
                  value: slit,
                  label: `${slit.toFixed(1)} nm`,
                }))}
                onChange={(val) => {
                  mutateActiveMethod((m) => {
                    m.dataCollection.slitWidth = val;
                  });
                }}
              />
            )}
            {time && <TimingFields method={method} readOnly={readOnly} />}
          </Box>
          {scan && adjusted && (
            <Typography role="status" variant="body2" color="text.secondary">
              {t('dataCollection.intervalAdjusted', {
                from: previous.interval.toFixed(2),
                to: dc.interval.toFixed(2),
              })}
            </Typography>
          )}
        </FormSectionCard>

        {/* Card 3: Lamps */}
        <FormSectionCard
          step={3} title={t('dataCollection.cardLightSource')}
          meta={
            dc.isUVLamp && dc.isVisibleLamp
              ? t('dataCollection.lampAutoUvVis')
              : dc.isUVLamp
                ? t('dataCollection.lampUvOnly')
                : dc.isVisibleLamp
                  ? t('dataCollection.lampVisOnly')
                  : t('dataCollection.lampOff')
          }
        >
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
              gap: 1,
              p: 1,
              borderRadius: 'var(--wb-radius)',
              bgcolor: 'var(--wb-subtle)',
              border: '1px solid var(--wb-rule)',
            }}
          >
            <FormControlLabel
              control={
                <Switch
                  disabled={readOnly}
                  checked={dc.isUVLamp}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.isUVLamp = e.target.checked;
                    })
                  }
                />
              }
              label={t('dataCollection.uvLampLabel')}
            />
            <FormControlLabel
              control={
                <Switch
                  disabled={readOnly}
                  checked={dc.isVisibleLamp}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.dataCollection.isVisibleLamp = e.target.checked;
                    })
                  }
                />
              }
              label={t('dataCollection.visLampLabel')}
            />
          </Box>

          <FormInput
            id="dc-switch-wl"
            label={t('dataCollection.lampChangeover')}
            meta="290 – 370 nm"
            type="number"
            unit="nm"
            step={0.1}
            disabled={readOnly || !(dc.isUVLamp && dc.isVisibleLamp)}
            value={dc.lampChangeOverWavelength}
            error={errorFor('dc-switch-wl')}
            onChange={(e) =>
              mutateActiveMethod((m) => {
                m.dataCollection.lampChangeOverWavelength = Number(e.target.value);
              })
            }
            sx={{ maxWidth: 260 }}
          />
        </FormSectionCard>

        {/* Card 4: Cycles */}
        {!time && !thermal && <FormSectionCard step={4} title={t('dataCollection.cardCycles')} sx={{ alignSelf: 'start' }} contentSx={{ containerType: 'inline-size' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: '132px minmax(0, 1fr)', gap: 1.5, alignItems: 'start',
            '@container (max-width: 440px)': { gridTemplateColumns: '1fr' } }}>
            <FormInput
              id="dc-cycle-count"
              sx={{ maxWidth: 144 }}
              error={errorFor('dc-cycle-count')}
              label={t('dataCollection.cycleCount')}
              meta="1–999"
              type="number"
              min={1}
              max={999}
              disabled={readOnly}
              value={dc.cycleCount}
              onChange={(e) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.cycleCount = Math.max(1, Number(e.target.value) || 1);
                })
              }
            />
            {dc.cycleCount > 1 && <FormSegmented
              label={t('dataCollection.cycleMode')}
              disabled={readOnly}
              value={dc.cycleASAP ? 'asap' : 'interval'}
              options={[
                { value: 'asap', label: t('dataCollection.cycleAsap') },
                { value: 'interval', label: t('dataCollection.cycleTimed') },
              ]}
              onChange={(val) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.cycleASAP = val === 'asap';
                })
              }
            />}
          </Box>

          {dc.cycleCount > 1 && !dc.cycleASAP && (
            <FormUnitInput
              id="dc-cycle-interval"
              label={t('dataCollection.cycleInterval')}
              tooltip={t('dataCollection.cycleIntervalTooltip')}
              error={errorFor('dc-cycle-interval')}
              disabled={readOnly}
              min={1}
              value={dc.cycleInterval}
              onValueChange={(raw) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.cycleInterval = Math.max(1, Number(raw) || 1);
                })
              }
              unitValue={dc.cycleTimeUnit}
              onUnitChange={(unit) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.cycleTimeUnit = unit;
                })
              }
              unitOptions={[
                { value: 's', label: t('dataCollection.unitSec') },
                { value: 'min', label: t('dataCollection.unitMin') },
              ]}
              unitWidth={96}
              sx={{ maxWidth: 240 }}
            />
          )}
          {timing?.lowerBound && (
            <Alert severity="warning" icon={<AlertTriangle size={16} />}>
              {t('dataCollection.cycleIntervalWarning')}
            </Alert>
          )}
        </FormSectionCard>}
      </FormCardGrid>
    </Stack>
  );
}
