import { useRef } from 'react';
import type { HistoryStack } from '@/store/types';
import { Box, Button, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormInput, FormSectionCard, FormSelect } from '@/components/form';
import type { MethodRecord, Ramp, ValidationIssue } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { calibration, rampCurve } from '@/utils/methodCurves';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';

type Props = { method: MethodRecord; readOnly: boolean; issues: ValidationIssue[] };
const RAMP_KEYS: Array<keyof Ramp> = [
  'start', 'end', 'rate', 'interval', 'tolerance', 'wait', 'hold', 'cycles',
];

function advanceRow(event: React.KeyboardEvent, nextId: string) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  event.preventDefault();
  const next = document.getElementById(nextId);
  if (next instanceof HTMLInputElement) {
    next.focus();
    next.select();
  }
}

export function RampSection({ method, readOnly, issues }: Props) {
  const { t } = useTranslation('methods');
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const theme = useWorkbenchStore(s => s.themeMode);
  const columns = RAMP_KEYS.map((key): [keyof Ramp, string] => [key, t(`curves.ramp.columns.${key}`)]);
  const errors = new Map<string, string>();
  for (const issue of issues) {
    if (issue.section === 'ramp' && !errors.has(issue.fieldId)) errors.set(issue.fieldId, issue.message);
  }
  const line = errors.size ? [] : rampCurve(method.ramps);
  const add = () => mutate(m => {
    const last = m.ramps[m.ramps.length - 1];
    m.ramps.push({ ...last, start: last.end, end: last.start });
  });

  return <Stack spacing={2}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="h2">{t('curves.ramp.title')}</Typography>
      <Button variant="outlined" startIcon={<Plus size={14} />} disabled={readOnly} onClick={add}>{t('curves.ramp.addRamp')}</Button>
    </Stack>
    <FormSectionCard title={t('curves.ramp.programCardTitle')} tooltip={t('curves.ramp.programTooltip')} contentSx={{ overflowX: 'auto' }}>
      <Table size="small" aria-label={t('curves.ramp.tableAria')} sx={{ '& td, & th': { px: 0.5, textAlign: 'center' } }}>
        <TableHead><TableRow>
          <TableCell>#</TableCell>
          {columns.map(([key, label]) => <TableCell key={key}>{label.split(' ')[0]}<br />{label.split(' ')[1]}</TableCell>)}
          <TableCell />
        </TableRow></TableHead>
        <TableBody>{method.ramps.map((row, i) => <TableRow key={i}>
          <TableCell>{i + 1}</TableCell>
          {columns.map(([key, label]) => <TableCell key={key} sx={{ minWidth: 64 }}>
            <FormInput id={`ramp-${i}-${key}`} ariaLabel={t('curves.ramp.cellAria', { index: i + 1, label })} type="number" inputSx={{ '& input': { px: 0.5 } }}
              onKeyDown={event => advanceRow(event, `ramp-${i + (event.shiftKey ? -1 : 1)}-${key}`)}
              error={errors.get(`ramp-${i}-${key}`)}
              step={key === 'cycles' ? 1 : 'any'} value={row[key]} disabled={readOnly}
              onChange={e => mutate(m => { m.ramps[i][key] = Number(e.target.value); })} />
          </TableCell>)}
          <TableCell sx={{ whiteSpace: 'nowrap' }}>
            <IconButton aria-label={t('curves.ramp.duplicateAria', { index: i + 1 })} disabled={readOnly}
              onClick={() => mutate(m => { m.ramps.splice(i + 1, 0, { ...row }); })}><Copy size={16} /></IconButton>
            <IconButton aria-label={t('curves.ramp.deleteAria', { index: i + 1 })} disabled={readOnly || method.ramps.length === 1}
            onClick={() => mutate(m => { m.ramps.splice(i, 1); })}><Trash2 size={16} /></IconButton></TableCell>
        </TableRow>)}</TableBody>
      </Table>
    </FormSectionCard>
    {Array.from(errors, ([id, message]) => (
      <Typography key={id} id={id + '-error'} color="error">
        {message}
      </Typography>
    ))}
    <FormSectionCard title={t('curves.ramp.previewTitle')} meta={line.length ? line[line.length - 1][0].toFixed(2) + ' min' : undefined}>
      {line.length ? <SpectrumChart option={buildSpectrumChartOption(method, { kind: 'ramp', line }, theme)} />
        : <Typography color="error">{t('curves.ramp.checkSettings')}</Typography>}
    </FormSectionCard>
  </Stack>;
}

export function CalibrationSection({ method, readOnly, issues }: Props) {
  const { t } = useTranslation('methods');
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const theme = useWorkbenchStore(s => s.themeMode);
  const { standards, points, line, fit, levels, level } = calibration(method);
  const notify = useWorkbenchStore(s => s.notify);
  const setSection = useWorkbenchStore(s => s.setActiveSection);
  const q = method.quant;
  // Only the intercepted paste lacks a native undo entry. Leave ordinary typing to the browser.
  const pasteHistory = useRef<{ stack: HistoryStack; action: 'undo' | 'redo' } | null>(null);
  function responseKey(event: React.KeyboardEvent, index: number) {
    const key = event.key.toLowerCase();
    const action = key === 'y' || (key === 'z' && event.shiftKey) ? 'redo' : 'undo';
    const state = useWorkbenchStore.getState();
    const pending = pasteHistory.current;
    if (!readOnly && (event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y') &&
        pending?.action === action && pending.stack === state.history[method.id] && state.activeTab === method.id) {
      event.preventDefault();
      state[action]();
      pasteHistory.current = {
        stack: useWorkbenchStore.getState().history[method.id],
        action: action === 'undo' ? 'redo' : 'undo',
      };
      return;
    }
    advanceRow(event, `cal-response-${index + (event.shiftKey ? -1 : 1)}`);
  }

  function pasteResponses(event: React.ClipboardEvent, index: number) {
    if (readOnly) return;
    const text = event.clipboardData.getData('text/plain');
    if (!/[\r\n\t]/.test(text)) return;
    event.preventDefault();
    const cells = text.replace(/\r\n?/g, '\n').replace(/\n$/, '').split('\n');
    if (text.includes('\t') || cells.length > standards.length - index ||
        cells.some(cell => !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(cell.trim()) || !Number.isFinite(Number(cell)))) {
      notify(t('curves.calibration.pasteError'), 'warning');
      return;
    }
    mutate(m => {
      cells.forEach((value, offset) => { m.responses[standards[index + offset].id] = Number(value); });
    });
    pasteHistory.current = { stack: useWorkbenchStore.getState().history[method.id], action: 'undo' };
    notify(t('curves.calibration.pastedCount', { count: cells.length }), 'info');
  }
  const factor = q.calibrationType === 'Factor';
  const manual = q.calibrationType === 'SlopeIntercept';
  const single = q.calibrationType === 'SingleStandard';
  return <Stack spacing={2}>
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="h2">{t('curves.calibration.title')}</Typography>
      <Button variant="outlined" onClick={() => setSection('sampleInfo')}>{t('curves.calibration.openSampleInfo')}</Button>
    </Stack>
    {(factor || manual) && <FormSectionCard title={factor ? t('curves.calibration.factorFormula') : t('curves.calibration.slopeFormula')}>
      {factor ? <FormInput label={t('curves.calibration.factor')} id="cal-factor" error={issues.find(i => i.fieldId === 'cal-factor')?.message} type="number" step="any" disabled={readOnly} value={q.factor}
        onChange={e => mutate(m => { m.quant.factor = Number(e.target.value); })} />
        : (['slope', 'intercept'] as const).map(key => <FormInput key={key} id={'cal-' + key} error={issues.find(i => i.fieldId === 'cal-' + key)?.message}
          label={key === 'slope' ? t('curves.calibration.slope') : t('curves.calibration.intercept')} type="number" step="any" disabled={readOnly} value={method[key]}
          onChange={e => mutate(m => { m[key] = Number(e.target.value); })} />)}
    </FormSectionCard>}
    <FormSectionCard title={t('curves.calibration.standardsTitle')} tooltip={t('curves.calibration.standardsTooltip')}
      meta={t('curves.calibration.responsesCount', {
        entered: standards.filter(row => method.responses[row.id] != null).length,
        total: standards.length,
      })} contentSx={{ overflowX: 'auto' }}>
      {single && levels.length > 0 && <FormSelect<number> label={t('curves.calibration.standardLevel', { unit: q.unit })} numeric
        value={level} disabled={readOnly} options={levels.map(value => ({ value, label: String(value) }))}
        onChange={value => mutate(m => { m.standardLevel = value; })} />}
      <Table size="small" aria-label={t('curves.calibration.standardsTitle')} sx={{
        tableLayout: 'fixed', minWidth: 315,
        '& td, & th': { px: 0.5 },
        '& td': { overflowWrap: 'anywhere' },
        '& th:nth-of-type(2)': { width: '26%' },
        '& th:nth-of-type(3)': { width: '29%' },
        '& td:not(:first-of-type)': { textAlign: 'right', fontVariantNumeric: 'tabular-nums lining-nums' },
        '& th:not(:first-of-type)': { textAlign: 'right' },
      }}>
        <TableHead><TableRow>
          <TableCell>{t('curves.calibration.sampleIdCol')}</TableCell>
          <TableCell aria-label={t('curves.calibration.concColAria', { unit: q.unit })}>{t('curves.calibration.concCol', { unit: q.unit })}</TableCell>
          <TableCell>{t('curves.calibration.responseCol')}</TableCell>
          <TableCell>{t('curves.calibration.residualCol')}</TableCell>
        </TableRow></TableHead>
        <TableBody>{standards.map((row, i) => {
          const y = method.responses[row.id];
          const x = Number(row.concentration);
          return <TableRow key={row.id}>
            <TableCell>{row.sampleId}</TableCell><TableCell>{row.concentration || '—'}</TableCell>
            <TableCell onPaste={event => pasteResponses(event, i)}><FormInput id={`cal-response-${i}`}
              onBlur={() => { pasteHistory.current = null; }}
              onKeyDown={event => responseKey(event, i)}
              type="number" step="any" ariaLabel={t('curves.calibration.responseInputAria', { sampleId: row.sampleId })}
              value={y ?? ''} disabled={readOnly} onChange={e => mutate(m => {
                if (e.target.value === '') delete m.responses[row.id];
                else m.responses[row.id] = Number(e.target.value);
              })} /></TableCell>
            <TableCell>{fit && y != null && row.concentration.trim() && Number.isFinite(x)
              ? (y - fit.predict(x)).toPrecision(5) : '—'}</TableCell>
          </TableRow>;
        })}</TableBody>
      </Table>
      {!standards.length && <Typography>{t('curves.calibration.emptyStandards')}</Typography>}
    </FormSectionCard>
    <FormSectionCard title={t('curves.calibration.curveTitle')} meta={single ? t('curves.calibration.singleStandard') : !manual && !factor ? q.curveType : undefined}>
      {fit ? <Box className="tabular-nums" sx={{ display: 'flex', flexWrap: 'wrap', gap: 2 }}>
        {fit.coefficients.map((v, i) => <span key={i}>a{i} = {Number(v.toPrecision(6))}</span>)}
        <Typography color={q.checkR2 && fit.r2 != null && fit.r2 < q.r2Limit ? 'error' : 'inherit'}>
          R² = {fit.r2?.toFixed(6) ?? '—'}
        </Typography>
      </Box> : <Typography color="text.secondary">{manual || factor ? t('curves.calibration.checkParams')
        : single && !levels.length ? t('curves.calibration.needNonzeroLevel')
        : single && points.length < standards.length ? t('curves.calibration.completeResponses')
        : points.length < standards.length
          ? t('curves.calibration.completeBoth') : t('curves.calibration.insufficientLevels')}</Typography>}
      {(line.length > 0 || points.length > 0) &&
        <SpectrumChart option={buildSpectrumChartOption(method, { kind: 'calibration', line, points }, theme)} />}
    </FormSectionCard>
  </Stack>;
}
