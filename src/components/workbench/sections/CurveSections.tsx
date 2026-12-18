import { Box, Button, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { Plus, Trash2 } from 'lucide-react';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormInput, FormSectionCard, FormSelect } from '@/components/form';
import type { MethodRecord, Ramp } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { calibration, rampCurve } from '@/utils/methodCurves';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';

type Props = { method: MethodRecord; readOnly: boolean };
const columns: [keyof Ramp, string][] = [
  ['start', 'Start (°C)'], ['end', 'End (°C)'], ['rate', 'Rate (°C/min)'], ['interval', 'Interval (°C)'],
  ['tolerance', 'Tolerance (°C)'], ['wait', 'Wait (min)'], ['hold', 'Hold (min)'], ['cycles', 'Cycles'],
];

export function RampSection({ method, readOnly }: Props) {
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const theme = useWorkbenchStore(s => s.themeMode);
  const line = rampCurve(method.ramps);
  const add = () => mutate(m => {
    const last = m.ramps[m.ramps.length - 1];
    m.ramps.push({ ...last, start: last.end, end: last.start });
  });

  return <Stack spacing={2}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="h2">Ramp</Typography>
      <Button variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly} onClick={add}>Add Ramp</Button>
    </Stack>
    <FormSectionCard title="Temperature Program" contentSx={{ overflowX: 'auto' }}>
      <Table size="small" aria-label="Temperature program" sx={{ '& td, & th': { px: 0.5, textAlign: 'center' } }}>
        <TableHead><TableRow>
          <TableCell>#</TableCell>
          {columns.map(([key, label]) => <TableCell key={key}>{label.split(' ')[0]}<br />{label.split(' ')[1]}</TableCell>)}
          <TableCell />
        </TableRow></TableHead>
        <TableBody>{method.ramps.map((row, i) => <TableRow key={i}>
          <TableCell>{i + 1}</TableCell>
          {columns.map(([key, label]) => <TableCell key={key} sx={{ minWidth: 64 }}>
            <FormInput id={`ramp-${i}-${key}`} ariaLabel={`Ramp ${i + 1} ${label}`} type="number" inputSx={{ '& input': { px: 0.5 } }}
              step={key === 'cycles' ? 1 : 'any'} value={row[key]} disabled={readOnly}
              onChange={e => mutate(m => { m.ramps[i][key] = Number(e.target.value); })} />
          </TableCell>)}
          <TableCell><IconButton aria-label={`Delete ramp ${i + 1}`} disabled={readOnly || method.ramps.length === 1}
            onClick={() => mutate(m => { m.ramps.splice(i, 1); })}><Trash2 size={16} /></IconButton></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </FormSectionCard>
    <FormSectionCard title="Temperature Preview" meta={line.length ? line[line.length - 1][0].toFixed(2) + ' min' : undefined}>
      {line.length ? <SpectrumChart option={buildSpectrumChartOption(method, { kind: 'ramp', line }, theme)} />
        : <Typography color="error">Check ramp settings</Typography>}
    </FormSectionCard>
  </Stack>;
}

export function CalibrationSection({ method, readOnly }: Props) {
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const theme = useWorkbenchStore(s => s.themeMode);
  const { standards, points, line, fit, levels, level } = calibration(method);
  const q = method.quant;
  const factor = q.calibrationType === 'Factor';
  const manual = q.calibrationType === 'SlopeIntercept';
  const single = q.calibrationType === 'SingleStandard';
  return <Stack spacing={2}>
    <Typography variant="h2">Calibration</Typography>
    {(factor || manual) && <FormSectionCard title={factor ? 'Concentration = Response × Factor' : 'Response = Intercept + Slope × Concentration'}>
      {factor ? <FormInput label="Factor" id="cal-factor" type="number" step="any" disabled={readOnly} value={q.factor}
        onChange={e => mutate(m => { m.quant.factor = Number(e.target.value); })} />
        : (['slope', 'intercept'] as const).map(key => <FormInput key={key} id={'cal-' + key}
          label={key === 'slope' ? 'Slope' : 'Intercept'} type="number" step="any" disabled={readOnly} value={method[key]}
          onChange={e => mutate(m => { m[key] = Number(e.target.value); })} />)}
    </FormSectionCard>}
    <FormSectionCard title="Standards" meta={q.componentName} contentSx={{ overflowX: 'auto' }}>
      {single && levels.length > 0 && <FormSelect<number> label={`Standard Level (${q.unit})`} numeric
        value={level} disabled={readOnly} options={levels.map(value => ({ value, label: String(value) }))}
        onChange={value => mutate(m => { m.standardLevel = value; })} />}
      <Table size="small" aria-label="Standards">
        <TableHead><TableRow>
          <TableCell>Sample ID</TableCell><TableCell>Concentration ({q.unit})</TableCell>
          <TableCell>Response</TableCell><TableCell>Residual</TableCell>
        </TableRow></TableHead>
        <TableBody>{standards.map(row => {
          const y = method.responses[row.id];
          const x = Number(row.concentration);
          return <TableRow key={row.id}>
            <TableCell>{row.sampleId}</TableCell><TableCell>{row.concentration || '—'}</TableCell>
            <TableCell sx={{ minWidth: 128 }}><FormInput type="number" step="any" ariaLabel={row.sampleId + ' response'}
              value={y ?? ''} disabled={readOnly} onChange={e => mutate(m => {
                if (e.target.value === '') delete m.responses[row.id];
                else m.responses[row.id] = Number(e.target.value);
              })} /></TableCell>
            <TableCell>{fit && y != null && row.concentration.trim() && Number.isFinite(x)
              ? (y - fit.predict(x)).toPrecision(5) : '—'}</TableCell>
          </TableRow>;
        })}</TableBody>
      </Table>
      {!standards.length && <Typography>Add standards in Sample Info</Typography>}
    </FormSectionCard>
    <FormSectionCard title="Calibration Curve" meta={single ? 'Single Standard' : !manual && !factor ? q.curveType : undefined}>
      {fit ? <Box className="tabular-nums" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        {fit.coefficients.map((v, i) => <span key={i}>a{i} = {Number(v.toPrecision(6))}</span>)}
        <Typography color={q.checkR2 && fit.r2 != null && fit.r2 < q.r2Limit ? 'error' : 'inherit'}>
          R² = {fit.r2?.toFixed(6) ?? '—'}
        </Typography>
      </Box> : <Typography color="text.secondary">{manual || factor ? 'Check calibration parameters'
        : single && !levels.length ? 'Use one nonzero standard level'
        : single && points.length < standards.length ? 'Complete standard responses'
        : points.length < standards.length
          ? 'Complete standard concentrations and responses' : 'Insufficient distinct standard levels'}</Typography>}
      {(line.length > 0 || points.length > 0) &&
        <SpectrumChart option={buildSpectrumChartOption(method, { kind: 'calibration', line, points }, theme)} />}
    </FormSectionCard>
  </Stack>;
}
