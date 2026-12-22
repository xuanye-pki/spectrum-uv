import { Box, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import { FormCardGrid, FormInput, FormSectionCard, FormSegmented, FormSelect } from '@/components/form';
import { displayDuration, secondsPerUnit, usesTimeBaseline, type ValidationIssue, type TimeDrive, type MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

type Props = { method: MethodRecord; readOnly: boolean; issues?: ValidationIssue[] };

function useTimeFields({ method, readOnly, issues }: Props) {
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const t = method.timeDrive;
  function update<K extends keyof TimeDrive>(key: K, value: TimeDrive[K]) {
    mutate(m => { m.timeDrive[key] = value; });
  }
  function field(key: keyof TimeDrive, label: string, unit?: string) {
    const value = t[key];
    if (typeof value === 'boolean') {
      return <FormControlLabel label={label} control={<Checkbox checked={value} disabled={readOnly}
        onChange={e => update(key, e.target.checked)} />} />;
    }
    const numeric = typeof value === 'number';
    return <FormInput id={'td-' + key} label={label} unit={unit} value={value} disabled={readOnly}
      error={issues?.find(issue => issue.fieldId === 'td-' + key)?.message}
      type={numeric ? 'number' : 'text'} step={numeric ? 'any' : undefined}
      onChange={e => update(key, numeric ? Number(e.target.value) : e.target.value)} />;
  }
  return { t, field, update };
}

export function TimingFields(props: Props) {
  const { t: tr } = useTranslation('methods');
  const { t, field, update } = useTimeFields(props);
  return <>
    <FormInput id="td-duration" label={tr('timeDrive.duration')} type="number" step="any" disabled={props.readOnly}
      value={displayDuration(t)}
      onChange={e => update('durationSeconds', Number(e.target.value) * secondsPerUnit[t.unit])} />
    <FormSelect<TimeDrive['unit']> label={tr('timeDrive.timeUnit')} value={t.unit} disabled={props.readOnly}
      options={[
        { value: 's', label: tr('timeDrive.unitSeconds') },
        { value: 'min', label: tr('timeDrive.unitMinutes') },
        { value: 'h', label: tr('timeDrive.unitHours') },
      ]}
      onChange={unit => update('unit', unit)} />
    {field('interval', tr('timeDrive.samplingInterval'), 's')}
    {field('response', tr('timeDrive.responseTime'), 's')}
  </>;
}

function FieldPair({ children }: { children: React.ReactNode }) {
  return <Box sx={{ containerType: 'inline-size' }}>
    <Box sx={{ display: 'grid', gap: 'var(--wb-field-gap)',
      '@container (min-width: 316px)': { gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' } }}>
      {children}
    </Box>
  </Box>;
}

export function RateSection(props: Props) {
  const { t: tr } = useTranslation('methods');
  const { t, field, update } = useTimeFields(props);
  const slope = t.analysis === 'Slope';
  return <Stack spacing={2} sx={{ maxWidth: 1080 }}>
    <Typography variant="h2">{tr('timeDrive.rateTitle')}</Typography>
    <FormCardGrid minTwoColWidth={800} sx={{ alignItems: 'start' }}>
      <FormSectionCard title={tr('timeDrive.cardAnalysis')}>
        <FormSegmented<TimeDrive['analysis']> label={tr('timeDrive.calculation')} value={t.analysis} disabled={props.readOnly}
          options={[
            { value: 'None', label: tr('timeDrive.calcNone') },
            { value: 'Slope', label: tr('timeDrive.calcSlope') },
            { value: 'Endpoint', label: tr('timeDrive.calcEndpoint') },
          ]}
          onChange={value => update('analysis', value)} />
        {t.analysis !== 'None' && (slope ? <>
          <FieldPair>
            {field('start', tr('timeDrive.slopeStart'), 's')}
            {field('end', tr('timeDrive.slopeEnd'), 's')}
          </FieldPair>
          {field('baseline', tr('timeDrive.baselineCorrection'))}
        </> : <>
          <FormSelect<TimeDrive['endpoint']> label={tr('timeDrive.endpoint')} value={t.endpoint} disabled={props.readOnly}
            options={[
              { value: 'Automatic', label: tr('timeDrive.endpointAuto') },
              { value: 'Manual', label: tr('timeDrive.endpointManual') },
              { value: 'Baseline corrected', label: tr('timeDrive.endpointBaseline') },
            ]}
            onChange={value => update('endpoint', value)} />
          {t.endpoint === 'Manual' && field('manual', tr('timeDrive.endpointTime'), 's')}
        </>)}
        {usesTimeBaseline(t) && <>
          <FieldPair>
            {field('baselineStart', tr('timeDrive.baselineStart'), 's')}
            {field('baselineEnd', tr('timeDrive.baselineEnd'), 's')}
          </FieldPair>
        </>}
      </FormSectionCard>
      {t.analysis !== 'None' && <FormSectionCard title={tr('timeDrive.cardCalculations')}>
        {slope ? <>
        {field('enzyme', tr('timeDrive.calcEnzyme'))}
        {t.enzyme && <>
          {field('factor', tr('timeDrive.enzymeFactor'))}
          <FieldPair>
            {field('enzymeName', tr('timeDrive.enzymeComponent'))}
            {field('enzymeUnit', tr('timeDrive.enzymeUnits'))}
          </FieldPair>
        </>}
        </> : <>
        {field('substrate', tr('timeDrive.calcSubstrate'))}
        {t.substrate && <>
          <FieldPair>
            {field('substrateName', tr('timeDrive.substrateComponent'))}
            {field('substrateUnit', tr('timeDrive.substrateUnits'))}
          </FieldPair>
          <FieldPair>
            {field('weight', tr('timeDrive.molecularWeight'), 'g/mol')}
            {field('path', tr('timeDrive.pathLength'), 'cm')}
          </FieldPair>
          {field('extinction', tr('timeDrive.extinctionCoeff'), 'L/(mmol·cm)')}
        </>}
        </>}
      </FormSectionCard>}
    </FormCardGrid>
  </Stack>;
}
