import { TimingFields } from './TimeDriveSection';
import { estimatedPoints } from '@/schemas/methodSchema';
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
import {
  getInstrumentIntervalConstraint,
  INSTRUMENT_CAPABILITIES,
  type MethodRecord,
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
  readOnly: boolean;
}

const ORDINATE_OPTIONS: Array<{ value: OrdinateType; label: string }> = [
  { value: 'Absorbance', label: 'A' },
  { value: 'Transmittance', label: '%T' },
  { value: 'Reflectance', label: '%R' },
  { value: 'E1', label: 'E1' },
  { value: 'E2', label: 'E2' },
];

export function DataCollectionSection({ method, readOnly }: DataCollectionSectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);
  const [wlInput, setWlInput] = useState('');

  const dc = method.dataCollection;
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
  const intervalInputError =
    intervalSpec.mode === 'input' && (!Number.isFinite(dc.interval) || dc.interval < intervalSpec.min || dc.interval > intervalSpec.max)
      ? `Range ${intervalSpec.min} – ${intervalSpec.max} nm`
      : false;
  const estPoints = time ? estimatedPoints(method.timeDrive) : isWavelength ? dc.wavelengths.length : Math.max(1, Math.floor((dc.end - dc.start) / (dc.interval || 1)) + 1);
  const estSeconds = isWavelength ? dc.wavelengths.length * 1.5 : Math.max(1, ((dc.end - dc.start) / (dc.scanSpeed || 480)) * 60);

  const startError = dc.start < 190 || dc.start > 1100 ? 'Range 190 – 1100 nm' : false;
  const endError = dc.end <= dc.start ? 'Must exceed start wavelength' : dc.end > 1100 ? 'Range 190 – 1100 nm' : false;
  const lampSwitchInvalid =
    dc.isUVLamp && dc.isVisibleLamp && (dc.lampChangeOverWavelength < 290 || dc.lampChangeOverWavelength > 370)
      ? 'Range 290 – 370 nm'
      : false;

  const handleAddWavelengths = () => {
    const nums = wlInput
      .split(/[,，\s]+/)
      .map(Number)
      .filter((n) => Number.isFinite(n) && n >= 190 && n <= 1100);
    if (nums.length === 0) {
      notify('Enter valid wavelengths between 190 and 1100 nm (comma-separated supported)', 'warning');
      return;
    }
    mutateActiveMethod((m) => {
      m.dataCollection.wavelengths = Array.from(new Set([...m.dataCollection.wavelengths, ...nums])).sort((a, b) => a - b);
    });
    setWlInput('');
  };

  return (
    <Stack spacing={2} sx={{ maxWidth: 1080 }}>
      <Stack direction="row" sx={{ flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 1.5 }}>
        <Typography variant="h2">Data Collection</Typography>
        <Paper
          variant="outlined"
          className="tabular-nums"
          sx={{ px: 1.5, py: 0.75, display: 'flex', alignItems: 'center', gap: 1.5, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}
        >
          <Clock size={14} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="body2">
            {isWavelength ? 'Wavelengths' : 'Est. Points'}: <strong>{Number.isFinite(estPoints) && estPoints > 0 ? estPoints : '—'}</strong>
          </Typography>
          {!time && !thermal && <>
          <Divider orientation="vertical" flexItem />
          <Typography variant="body2">
            Est. Scan Time: <strong>{estSeconds.toFixed(1)} s</strong>
          </Typography>
          </>}
        </Paper>
      </Stack>

      {isEnergy && (
        <Alert severity="warning" icon={<AlertTriangle size={16} />} sx={{ py: 0.5 }}>
          Linked rule: Energy ordinate mode (<strong>{dc.ordinateType}</strong>) automatically disables 100%T / 0%T baseline corrections and skips AutoZero.
        </Alert>
      )}

      <FormCardGrid>
        {/* Card 1: Range / Wavelengths + Ordinate */}
        <FormSectionCard
          title={time ? '1. Time Drive' : isWavelength ? '1. Wavelength List & Ordinate' : '1. Scan Range & Ordinate'}
          meta="190 – 1100 nm"
        >
          {time ? (
            <FormInput id="dc-wavelength" label="Wavelength" unit="nm" type="number" disabled={readOnly}
              value={dc.wavelengths[0]} onChange={e => mutateActiveMethod(m => {
                m.dataCollection.wavelengths = [Number(e.target.value)];
              })} />
          ) : isWavelength ? (
            <FormField label="Discrete Wavelengths (nm)" disabled={readOnly}>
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
                    id="dc-wavelength" ariaLabel="Add wavelengths (nm)"
                    disabled={readOnly}
                    placeholder="e.g., 230, 340"
                    value={wlInput}
                    onChange={(e) => setWlInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        handleAddWavelengths();
                      }
                    }}
                  />
                  <Button variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly} onClick={handleAddWavelengths} sx={{ flexShrink: 0 }}>
                    Add
                  </Button>
                </Stack>
              </Stack>
            </FormField>
          ) : (
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <FormInput
                id="dc-start"
                label="Start Wavelength"
                type="number"
                unit="nm"
                min={190}
                max={1100}
                disabled={readOnly}
                value={dc.start}
                error={startError}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.start = Number(e.target.value);
                  })
                }
              />
              <FormInput
                id="dc-end"
                label="End Wavelength"
                type="number"
                unit="nm"
                min={190}
                max={1100}
                disabled={readOnly}
                value={dc.end}
                error={endError}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.dataCollection.end = Number(e.target.value);
                  })
                }
              />
            </Box>
          )}

          <FormSegmented
            label="Ordinate Mode"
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
        <FormSectionCard title="2. Optics & Acquisition">
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(148px, 1fr))', gap: 1.5 }}>
            {isFixedSlit ? (
              <FormInput
                label="Slit Width"
                meta="Fixed"
                unit="nm"
                numeric
                readOnly
                disabled
                value={effectiveSlitWidth.toFixed(1)}
                onChange={() => {}}
              />
            ) : (
              <FormSelect<number>
                label="Slit Width"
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
            {!time && !thermal && <>
            <FormSelect
              label="Scan Speed"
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
                label="Data Interval"
                meta={`${intervalSpec.min} – ${intervalSpec.max} nm`}
                type="number"
                unit="nm"
                min={intervalSpec.min}
                max={intervalSpec.max}
                step={0.1}
                disabled={readOnly}
                value={dc.interval}
                error={intervalInputError}
                onChange={(e) => {
                  mutateActiveMethod((m) => {
                    m.dataCollection.interval = Number(e.target.value);
                  });
                }}
              />
            ) : (
              <FormSelect
                id="dc-interval"
                label="Data Interval"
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
          </Box>
        </FormSectionCard>

        {/* Card 3: Lamps */}
        <FormSectionCard
          title="3. Lamps"
          meta={dc.isUVLamp && dc.isVisibleLamp ? 'Auto UV + Visible' : dc.isUVLamp ? 'UV Only' : dc.isVisibleLamp ? 'Visible Only' : 'Off'}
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
              label="UV Lamp (Deuterium)"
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
              label="Visible Lamp (Tungsten)"
            />
          </Box>

          <FormInput
            id="dc-switch-wl"
            label="Lamp Changeover Wavelength"
            meta="290 – 370 nm"
            type="number"
            unit="nm"
            step={0.1}
            disabled={readOnly || !(dc.isUVLamp && dc.isVisibleLamp)}
            value={dc.lampChangeOverWavelength}
            error={lampSwitchInvalid}
            onChange={(e) =>
              mutateActiveMethod((m) => {
                m.dataCollection.lampChangeOverWavelength = Number(e.target.value);
              })
            }
            sx={{ maxWidth: 260 }}
          />
        </FormSectionCard>

        {/* Card 4: Cycles */}
        {!time && !thermal && <FormSectionCard title="4. Cycles">
          <Box sx={{ display: 'grid', gridTemplateColumns: '112px minmax(0, 1fr)', gap: 1.5, alignItems: 'start' }}>
            <FormInput
              label="Cycle Count"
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
            <FormSegmented
              label="Cycle Mode"
              disabled={readOnly}
              value={dc.cycleASAP ? 'asap' : 'interval'}
              options={[
                { value: 'asap', label: 'As fast as possible' },
                { value: 'interval', label: 'Timed Interval' },
              ]}
              onChange={(val) =>
                mutateActiveMethod((m) => {
                  m.dataCollection.cycleASAP = val === 'asap';
                })
              }
            />
          </Box>

          {!dc.cycleASAP && (
            <FormUnitInput
              label="Cycle Interval"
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
                { value: 's', label: 'sec (s)' },
                { value: 'min', label: 'min' },
              ]}
              unitWidth={96}
              sx={{ maxWidth: 240 }}
            />
          )}
        </FormSectionCard>}
      </FormCardGrid>
    </Stack>
  );
}
