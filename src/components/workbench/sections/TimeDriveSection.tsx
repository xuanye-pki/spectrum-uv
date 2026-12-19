import { Box, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { FormCardGrid, FormInput, FormSectionCard, FormSegmented, FormSelect } from '@/components/form';
import { displayDuration, secondsPerUnit, type ValidationIssue, type TimeDrive, type MethodRecord } from '@/schemas/methodSchema';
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
  const { t, field, update } = useTimeFields(props);
  return <>
    <FormInput id="td-duration" label="Duration" type="number" step="any" disabled={props.readOnly}
      value={displayDuration(t)}
      onChange={e => update('durationSeconds', Number(e.target.value) * secondsPerUnit[t.unit])} />
    <FormSelect<TimeDrive['unit']> label="Time Unit" value={t.unit} disabled={props.readOnly}
      options={[{ value: 's', label: 'Seconds' }, { value: 'min', label: 'Minutes' }, { value: 'h', label: 'Hours' }]}
      onChange={unit => update('unit', unit)} />
    {field('interval', 'Sampling Interval', 's')}
    {field('response', 'Response Time', 's')}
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
  const { t, field, update } = useTimeFields(props);
  const slope = t.analysis === 'Slope';
  return <Stack spacing={2} sx={{ maxWidth: 1080 }}>
    <Typography variant="h2">Rate</Typography>
    <FormCardGrid minTwoColWidth={800} sx={{ alignItems: 'start' }}>
      <FormSectionCard title="1. Analysis">
        <FormSegmented<TimeDrive['analysis']> label="Calculation" value={t.analysis} disabled={props.readOnly}
          options={[{ value: 'None', label: 'None' }, { value: 'Slope', label: 'Slope Analysis' }, { value: 'Endpoint', label: 'Endpoint Analysis' }]}
          onChange={value => update('analysis', value)} />
        {t.analysis !== 'None' && (slope ? <>
          <FieldPair>
            {field('start', 'Slope Start', 's')}
            {field('end', 'Slope End', 's')}
          </FieldPair>
          {field('baseline', 'Baseline Correction')}
        </> : <>
          <FormSelect<TimeDrive['endpoint']> label="Endpoint" value={t.endpoint} disabled={props.readOnly}
            options={[{ value: 'Automatic', label: 'Automatic' }, { value: 'Manual', label: 'Manual' },
              { value: 'Baseline corrected', label: 'Baseline Corrected' }]}
            onChange={value => update('endpoint', value)} />
          {t.endpoint === 'Manual' && field('manual', 'Endpoint Time', 's')}
        </>)}
        {(slope ? t.baseline : t.analysis === 'Endpoint' && t.endpoint === 'Baseline corrected') && <>
          <FieldPair>
            {field('baselineStart', 'Baseline Start', 's')}
            {field('baselineEnd', 'Baseline End', 's')}
          </FieldPair>
        </>}
      </FormSectionCard>
      {t.analysis !== 'None' && <FormSectionCard title="2. Calculations">
        {slope ? <>
        {field('enzyme', 'Calculate Enzyme Activity')}
        {t.enzyme && <>
          {field('factor', 'Enzyme Activity Factor')}
          <FieldPair>
            {field('enzymeName', 'Enzyme Component')}
            {field('enzymeUnit', 'Enzyme Units')}
          </FieldPair>
        </>}
        </> : <>
        {field('substrate', 'Calculate Substrate Concentration')}
        {t.substrate && <>
          <FieldPair>
            {field('substrateName', 'Substrate Component')}
            {field('substrateUnit', 'Substrate Units')}
          </FieldPair>
          <FieldPair>
            {field('weight', 'Molecular Weight', 'g/mol')}
            {field('path', 'Cuvette Path Length', 'cm')}
          </FieldPair>
          {field('extinction', 'Molar Extinction Coefficient', 'L/(mmol·cm)')}
        </>}
        </>}
      </FormSectionCard>}
    </FormCardGrid>
  </Stack>;
}
