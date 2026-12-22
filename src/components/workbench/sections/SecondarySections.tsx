import { Alert, Box, Checkbox, Divider, FormControlLabel, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { formatOutputNumber, type MethodRecord } from '@/schemas/methodSchema';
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
  const { t } = useTranslation('methods');
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const c = method.correction;
  const isEnergy = method.dataCollection.ordinateType === 'E1' || method.dataCollection.ordinateType === 'E2';
  const disabled = readOnly || isEnergy;

  return (
    <Stack spacing={2} sx={{ maxWidth: 960 }}>
      <Typography variant="h2">{t('corrections.title')}</Typography>

      {isEnergy && (
        <Alert severity="info">
          {t('corrections.energyAlert', { ordinate: method.dataCollection.ordinateType })}
        </Alert>
      )}

      <FormCardGrid minTwoColWidth={680} sx={{ alignItems: 'start' }}>
        <FormSectionCard title={t('corrections.cardDetermination')} contentSx={{ containerType: 'inline-size' }}>
          <FormSelect
            label={t('corrections.collectionMode')}
            disabled={disabled}
            value={c.collectionType}
            options={[
              { value: 'AlwaysTaskStart', label: t('corrections.alwaysStart') },
              { value: 'AsRequiredTaskStart', label: t('corrections.asRequiredStart') },
              { value: 'Import', label: t('corrections.importExisting') },
            ]}
            onChange={(val) =>
              mutateActiveMethod((m) => {
                m.correction.collectionType = val;
              })
            }
          />

          <Divider />

          <Stack sx={{ gap: 1.5, '@container (min-width: 510px)': { flexDirection: 'row', flexWrap: 'wrap' } }}>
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
              label={t('corrections.use100Baseline')}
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
              label={t('corrections.use0Baseline')}
            />
          </Stack>
        </FormSectionCard>

        <FormSectionCard title={t('corrections.cardExpiration')} contentSx={{ containerType: 'inline-size' }}>
          <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start',
            '@container (min-width: 350px)': { gridTemplateColumns: 'auto minmax(0, 240px)', justifyContent: 'start',
              '& .MuiFormControlLabel-root': { mt: 'calc(18px + var(--wb-label-gap))', minHeight: 'var(--wb-control)' },
            } }}>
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
              label={t('corrections.neverExpire')}
            />

            <FormUnitInput
              label={t('corrections.expiresIn')}
              disabled={disabled || c.neverExpire}
              min={1}
              id="baseline-expiration"
              step={1}
              value={disabled || c.neverExpire ? c.expireTime : method.expirationDraft ?? c.expireTime}
              error={!disabled && !c.neverExpire && method.expirationDraft !== undefined && t('corrections.positiveIntegerError')}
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
                { value: 'hours', label: t('corrections.unitHours') },
                { value: 'days', label: t('corrections.unitDays') },
              ]}
              unitWidth={102}
              sx={{ maxWidth: 240 }}
            />
          </Box>
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}

export function OutputOptionsSection({ method, readOnly }: SectionProps) {
  const { t } = useTranslation('methods');
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const o = method.options;
  const decimal = o.precisionMode === 'Decimal';
  const digits = decimal ? o.decimalPlaces : o.sigFigs;
  const example = formatOutputNumber(12.3456789, o);

  return (
    <Stack spacing={2} sx={{ maxWidth: 960 }}>
      <Typography variant="h2">{t('outputOptions.title')}</Typography>

      <FormCardGrid minTwoColWidth={680} sx={{ alignItems: 'start' }}>
        <FormSectionCard title={t('outputOptions.cardReport')} contentSx={{ containerType: 'inline-size' }}>
          <Box sx={{ display: 'grid', gap: 'var(--wb-field-gap)',
            '@container (min-width: 500px)': { gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)' } }}>
            <FormSelect
              label={t('outputOptions.reportTemplate')}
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
              label={t('outputOptions.printFreq')}
              disabled={readOnly}
              value={o.printFreq}
              options={[
                { value: 'OnDemand', label: t('outputOptions.freqOnDemand') },
                { value: 'AfterEachSample', label: t('outputOptions.freqAfterSample') },
                { value: 'WhenTaskCompleted', label: t('outputOptions.freqTaskCompleted') },
              ]}
              onChange={(val) =>
                mutateActiveMethod((m) => {
                  m.options.printFreq = val;
                })
              }
            />
          </Box>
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
            label={t('outputOptions.saveToDb')}
          />
        </FormSectionCard>

        <FormSectionCard title={t('outputOptions.cardPrecision')} contentSx={{ containerType: 'inline-size' }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', '@container (min-width: 355px)': { gridTemplateColumns: 'minmax(0, 1fr) 92px' }, gap: 1.25, alignItems: 'start' }}>
            <FormSegmented
              label={t('outputOptions.precisionMode')}
              disabled={readOnly}
              value={o.precisionMode}
              options={[
                { value: 'Decimal', label: t('outputOptions.decimalPlaces') },
                { value: 'SigFigs', label: t('outputOptions.sigFigs') },
              ]}
              onChange={(val) =>
                mutateActiveMethod((m) => {
                  m.options.precisionMode = val;
                })
              }
            />
            <FormSelect<number>
              label={t('outputOptions.digits')}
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
          <Typography className="tabular-nums" sx={{ textAlign: 'right' }} aria-live="polite">12.3456789 → {example}</Typography>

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
            label={t('outputOptions.linearInterpolation')}
          />
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
