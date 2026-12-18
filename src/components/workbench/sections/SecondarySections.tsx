import { Alert, Box, Checkbox, Divider, FormControlLabel, Stack, Typography } from '@mui/material';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  FormCardGrid,
  FormInput,
  FormSectionCard,
  FormSegmented,
  FormSelect,
  FormSwitchRow,
  FormUnitInput,
} from '@/components/form';

interface SectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export function AccessoriesSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const items: Array<{ key: keyof Pick<MethodRecord['accessories'], 'cellChanger' | 'peltier' | 'autoSampler' | 'sipper' | 'stirrer'>; name: string; impact: string }> = [
    { key: 'cellChanger', name: 'Cell Changer', impact: 'Automatically adds the Cell position column to the Sample Info table' },
    { key: 'peltier', name: 'Peltier Temperature Controller', impact: 'Automatically enables Cell Changer (1/8-cell temperature control mode)' },
    { key: 'autoSampler', name: 'AutoSampler', impact: 'Adds tray position, probe depth, and rinse time columns to the sample table' },
    { key: 'sipper', name: 'Sipper', impact: 'Adds sample draw, delay, and flush time columns to the sample table' },
    { key: 'stirrer', name: 'Magnetic Stirrer', impact: 'Maintains sample homogeneity during measurement at the configured speed' },
  ];

  return (
    <Stack spacing={2} sx={{ maxWidth: 880 }}>
      <Typography variant="h2">Accessories</Typography>

      <Stack spacing={1.25}>
        {items.map((item) => (
          <FormSwitchRow
            key={item.key}
            label={item.name}
            tooltip={item.impact}
            disabled={readOnly}
            checked={method.accessories[item.key]}
            onChange={(checked) => {
              mutateActiveMethod((m) => {
                m.accessories[item.key] = checked;
                if (item.key === 'peltier' && checked && !m.accessories.cellChanger) {
                  m.accessories.cellChanger = true;
                }
              });
              if (item.key === 'peltier' && checked && !method.accessories.cellChanger) {
                notify('Hardware linkage: Enabling Peltier automatically enabled Cell Changer', 'info');
              }
            }}
          />
        ))}
      </Stack>
    </Stack>
  );
}

export function CorrectionsSection({ method, readOnly }: SectionProps) {
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const c = method.correction;
  const isEnergy = method.dataCollection.ordinateType === 'E1' || method.dataCollection.ordinateType === 'E2';
  const disabled = readOnly || isEnergy;

  return (
    <Stack spacing={2} sx={{ maxWidth: 960 }}>
      <Typography variant="h2">Baseline Corrections</Typography>

      {isEnergy && (
        <Alert severity="info">Ordinate mode is currently set to Energy ({method.dataCollection.ordinateType}); baseline corrections are disabled.</Alert>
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
            value={c.expireTime}
            onValueChange={(raw) =>
              mutateActiveMethod((m) => {
                m.correction.expireTime = Math.max(1, Number(raw) || 1);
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

        <FormSectionCard title="Numeric Precision & Interpolation">
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 92px', gap: 1.25, alignItems: 'start' }}>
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
            <FormInput
              label="Digits"
              type="number"
              min={o.precisionMode === 'Decimal' ? 0 : 1}
              max={9}
              disabled={readOnly}
              value={o.precisionMode === 'Decimal' ? o.decimalPlaces : o.sigFigs}
              onChange={(e) => {
                const v = Math.max(0, Math.min(9, Number(e.target.value) || 0));
                mutateActiveMethod((m) => {
                  if (m.options.precisionMode === 'Decimal') m.options.decimalPlaces = v;
                  else m.options.sigFigs = Math.max(1, v);
                });
              }}
            />
          </Box>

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
