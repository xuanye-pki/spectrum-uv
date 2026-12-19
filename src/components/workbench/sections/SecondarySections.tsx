import { Alert, Box, Checkbox, Divider, FormControlLabel, Stack, Typography } from '@mui/material';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  FormCardGrid,
  FormSectionCard,
  FormSegmented,
  FormSelect,
  FormUnitInput,
} from '@/components/form';

interface SectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export { AccessoriesSection } from './AccessoriesSection';

export function CorrectionsSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const c = method.correction;
  const isEnergy = method.dataCollection.ordinateType === 'E1' || method.dataCollection.ordinateType === 'E2';
  const disabled = readOnly || isEnergy;

  return (
    <Stack spacing={2} sx={{ maxWidth: 960 }}>
      <Typography variant="h2">Baseline Corrections</Typography>

      {isEnergy && (
        <Alert severity="info">Energy mode ({method.dataCollection.ordinateType}) disables baseline corrections.</Alert>
      )}

      <FormCardGrid minTwoColWidth={680}>
        <FormSectionCard title="Baseline Determination">
          <FormSelect
            label="Collection Mode"
            disabled={disabled}
            value={c.collectionType}
            options={[
              { value: 'AlwaysTaskStart', label: 'Always at Task Start' },
              { value: 'AsRequiredTaskStart', label: 'As Required at Task Start' },
              { value: 'Import', label: 'Import Existing Baseline' },
            ]}
            onChange={(val) =>
              mutateActiveMethod((m) => {
                m.correction.collectionType = val;
              })
            }
          />

          <Divider />

          <Stack spacing={0.75}>
            <FormControlLabel
              control={
                <Checkbox
                  disabled={disabled}
                  checked={c.use100Baseline && !isEnergy}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.correction.use100Baseline = e.target.checked;
                    })
                  }
                />
              }
              label="100%T / 0A Baseline Correction"
            />
            <FormControlLabel
              control={
                <Checkbox
                  disabled={disabled}
                  checked={c.use0Baseline && !isEnergy}
                  onChange={(e) =>
                    mutateActiveMethod((m) => {
                      m.correction.use0Baseline = e.target.checked;
                    })
                  }
                />
              }
              label="0%T Dark Baseline Correction"
            />
          </Stack>
        </FormSectionCard>

        <FormSectionCard title="Baseline Expiration">
          <FormControlLabel
            control={
              <Checkbox
                disabled={disabled}
                checked={c.neverExpire}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.correction.neverExpire = e.target.checked;
                    delete m.expirationDraft;
                  })
                }
              />
            }
            label="Never Expire"
          />

          <FormUnitInput
            label="Expires In"
            disabled={disabled || c.neverExpire}
            min={1}
            id="baseline-expiration"
            step={1}
            value={disabled || c.neverExpire ? c.expireTime : method.expirationDraft ?? c.expireTime}
            error={!disabled && !c.neverExpire && method.expirationDraft !== undefined && 'Enter a positive whole number'}
            onValueChange={(raw) =>
              mutateActiveMethod((m) => {
                const value = Number(raw);
                if (Number.isSafeInteger(value) && value > 0) {
                  m.correction.expireTime = value;
                  delete m.expirationDraft;
                } else {
                  m.expirationDraft = raw;
                }
              })
            }
            unitValue={c.expireUnit}
            onUnitChange={(unit) =>
              mutateActiveMethod((m) => {
                m.correction.expireUnit = unit;
              })
            }
            unitOptions={[
              { value: 'hours', label: 'Hours' },
              { value: 'days', label: 'Days' },
            ]}
            unitWidth={102}
            sx={{ maxWidth: 240 }}
          />
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}

export function OutputOptionsSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const o = method.options;
  const decimal = o.precisionMode === 'Decimal';
  const digits = decimal ? o.decimalPlaces : o.sigFigs;
  const example = decimal ? (12.3456789).toFixed(digits) : (12.3456789).toPrecision(digits);

  return (
    <Stack spacing={2} sx={{ maxWidth: 960 }}>
      <Typography variant="h2">Output & Display Options</Typography>

      <FormCardGrid minTwoColWidth={680}>
        <FormSectionCard title="Report & Archiving">
          <FormSelect
            label="Report Template"
            disabled={readOnly}
            value={o.reportTemplate}
            options={[
              { value: 'Standard_Quant_Report_v2', label: 'Standard_Quant_Report (rev. 2)' },
              { value: 'USP_UV_Compliance_Report', label: 'USP_UV_Compliance_Report' },
              { value: 'Compact_Summary_A4', label: 'Compact_Summary_A4' },
            ]}
            onChange={(val) =>
              mutateActiveMethod((m) => {
                m.options.reportTemplate = val;
              })
            }
          />

          <FormSelect
            label="Print / Export Frequency"
            disabled={readOnly}
            value={o.printFreq}
            options={[
              { value: 'OnDemand', label: 'On Demand' },
              { value: 'AfterEachSample', label: 'After Each Sample' },
              { value: 'WhenTaskCompleted', label: 'When Task Completed' },
            ]}
            onChange={(val) =>
              mutateActiveMethod((m) => {
                m.options.printFreq = val;
              })
            }
          />

          <Divider />

          <FormControlLabel
            control={
              <Checkbox
                disabled={readOnly}
                checked={o.saveToDb}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.options.saveToDb = e.target.checked;
                  })
                }
              />
            }
            label="Print to Database"
          />
        </FormSectionCard>

        <FormSectionCard title="Numeric Precision & Interpolation" contentSx={{ containerType: 'inline-size' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', '@container (min-width: 355px)': { gridTemplateColumns: 'minmax(0, 1fr) 92px' }, gap: 1.25, alignItems: 'start' }}>
            <FormSegmented
              label="Precision Mode"
              disabled={readOnly}
              value={o.precisionMode}
              options={[
                { value: 'Decimal', label: 'Decimal Places' },
                { value: 'SigFigs', label: 'Sig. Figures' },
              ]}
              onChange={(val) =>
                mutateActiveMethod((m) => {
                  m.options.precisionMode = val;
                })
              }
            />
            <FormSelect<number>
              label="Digits"
              numeric
              disabled={readOnly}
              value={digits}
              options={Array.from({ length: decimal ? 10 : 9 }, (_, i) => {
                const value = decimal ? i : i + 1;
                return { value, label: String(value) };
              })}
              onChange={value => mutateActiveMethod(m => {
                if (decimal) m.options.decimalPlaces = value;
                else m.options.sigFigs = value;
              })}
            />
          </Box>
          <Typography className="tabular-nums" aria-live="polite">12.3456789 → {example}</Typography>

          <Divider />

          <FormControlLabel
            control={
              <Checkbox
                disabled={readOnly}
                checked={o.linearInterpolation}
                onChange={(e) =>
                  mutateActiveMethod((m) => {
                    m.options.linearInterpolation = e.target.checked;
                  })
                }
              />
            }
            label="Linear Interpolation Between Points"
          />
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
