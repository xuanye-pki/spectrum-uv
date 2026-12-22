import { useRef, useState, type ReactNode } from 'react';
import {
  Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  ListItemButton, Stack, Switch, ToggleButton, Typography,
} from '@mui/material';
import { Droplets, Grid3x3, Pipette, RotateCw, Thermometer } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FormCardGrid, FormInput, FormSectionCard, FormSegmented, FormSelect } from '@/components/form';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { capabilities, cellModels, positions, trays, type Accessory } from '@/utils/accessories';

export const accessoryNames: Record<Accessory, string> = {
  autoSampler: 'AutoSampler', cellChanger: 'Cell Changer', peltier: 'Peltier',
  sipper: 'Sipper', stirrer: 'Magnetic Stirrer',
};
const icons = { autoSampler: Pipette, cellChanger: Grid3x3, peltier: Thermometer, sipper: Droplets, stirrer: RotateCw };
const options = <T extends string | number>(items: T[]) => items.map(value => ({ value, label: String(value) }));
type Config = MethodRecord['accessories'];

function Fields({ children, count = 2 }: { children: ReactNode; count?: number }) {
  return <Box sx={{ containerType: 'inline-size' }}>
    <Box sx={{ display: 'grid', gap: 'var(--wb-field-gap)', gridTemplateColumns: 'minmax(0, 1fr)',
      [`@container (min-width: ${count * 127}px)`]: { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` },
    }}>{children}</Box>
  </Box>;
}

type NumberProps = {
  id: string; label: string; value: number; unit: string; min: number; max?: number; positive?: boolean;
  disabled?: boolean; set: (a: Config, n: number) => void;
};

function NumberField({ id, label, value, unit, min, max, positive, disabled, set, method, owner }: NumberProps & {
  method: MethodRecord; owner: Accessory;
}) {
  const { t } = useTranslation('methods');
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const pending = method.accessoryDrafts?.[id];
  const [text, setText] = useState<string>();
  const editing = useRef(false);
  const range = max === undefined ? '≥ ' + min : (positive ? '> 0 to ' : min + ' to ') + max;
  const reset = () => {
    setText(undefined);
    if (pending) mutate(m => { delete m.accessoryDrafts?.[id]; });
    editing.current = false;
  };
  return <FormInput id={'acc-' + id} label={label} numeric disabled={disabled} unit={unit}
    tooltip={range + ' ' + unit} error={pending && range + ' ' + unit}
    value={pending?.raw ?? (text !== undefined && Number(text) === value ? text : value)}
    onChange={e => {
      const raw = e.target.value;
      const n = Number(raw);
      const valid = /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw) && Number.isFinite(n) &&
        (positive ? n > 0 : n >= min) && (max === undefined || n <= max);
      setText(raw);
      if (valid && value === n && !pending) return;
      mutate(m => {
        if (valid) {
          delete m.accessoryDrafts?.[id];
          set(m.accessories, n);
        } else {
          m.accessoryDrafts ??= {};
          m.accessoryDrafts[id] = { key: owner, raw, message: t('accessories.mustBeRange', { label, range, unit }) };
        }
      }, { recordUndo: !editing.current });
      editing.current = true;
    }}
    onKeyDown={e => {
      if (e.key === 'Enter') e.currentTarget.blur();
      if (e.key === 'Escape') reset();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') editing.current = false;
    }}
    onBlur={() => { setText(undefined); editing.current = false; }} />;
}

export function accessorySummary(item: Accessory, method: MethodRecord) {
  const a = method.accessories;
  if (!a[item]) return 'Off';
  const { cellChanger, autoSampler, sipper, stirrer, peltier } = a.settings;
  const spec = capabilities[method.instrumentSubType];
  switch (item) {
    case 'cellChanger': return `${a.cellCount}+1 · ${cellChanger.positions.length}/${a.cellCount} active`;
    case 'autoSampler': return `${autoSampler.model} · ${autoSampler.tray}-pos · ${autoSampler.flush ? 'Flush' : 'Return'}`;
    case 'sipper': return (spec.supportsSipperPumpSpeed ? sipper.speed + ' rpm · ' : '') + (sipper.flush ? 'Flush' : 'Return');
    case 'stirrer': return stirrer.speed;
    case 'peltier': {
      const target = a.tempTarget + ' °C';
      if (spec.temperature === 'PTCK') return target + ' · ' + (peltier.predicted ? 'Predicted' : peltier.monitor);
      if (!peltier.control) return peltier.external ? 'Probe only' : 'Control off';
      return target + (peltier.external ? ' · Probe' : '');
    }
  }
}

export function AccessoriesSection({ method, readOnly }: { method: MethodRecord; readOnly: boolean }) {
  const { t } = useTranslation(['methods', 'common']);
  const a = method.accessories;
  const { available, temperature, supportsSipperPumpSpeed } = capabilities[method.instrumentSubType];
  const cells = cellModels(method);
  const [key, select] = useState<Accessory>(() => available.find(item => a[item]) ?? available[0]);
  const [resetCount, confirmReset] = useState(0);
  const disabled = readOnly || !a[key];
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const notify = useWorkbenchStore(s => s.notify);
  const change = (edit: (config: Config) => void) => mutate(m => edit(m.accessories));
  const { cellChanger: changer, autoSampler: sampler, peltier, stirrer, sipper } = a.settings;
  const correction = peltier.correction;
  const routine = temperature === 'Routine';
  const flow = key === 'autoSampler' || key === 'sipper' ? key : undefined;
  const timing = flow && a.settings[flow];
  const number = (props: NumberProps) => <NumberField key={props.id} {...props} disabled={disabled || props.disabled}
    method={method} owner={key} />;
  const check = (label: string, checked: boolean, edit: (c: Config, v: boolean) => void) =>
    <FormControlLabel key={label} sx={{ mr: 0 }} label={label} control={<Checkbox disabled={disabled}
      checked={checked} onChange={(_, v) => change(c => edit(c, v))} />} />;

  function toggle(item: Accessory, checked: boolean) {
    select(item);
    change(config => { config[item] = checked; });
    if (temperature !== 'PTCK') return;
    if (item === 'peltier') notify(t(checked ? 'methods:accessories.toasts.cellChanger1Plus1' : 'methods:accessories.toasts.cellChanger8Plus1'), 'info');
    if (item === 'cellChanger' && !checked && a.peltier) notify(t('methods:accessories.toasts.peltierDisabled'), 'info');
  }

  function afterSampling(flush: boolean) {
    if (!flow) return;
    if (flow === 'autoSampler' && flush && !sampler.flush) {
      const count = method.samples.filter(row => row.status === 'Pending' &&
        row.values?.asReturnCell && row.values.asReturnCell !== 'Original').length;
      if (count) return confirmReset(count);
    }
    change(c => { c.settings[flow].flush = flush; });
  }

  return <Stack sx={{ maxWidth: 1160, gap: 2, containerType: 'inline-size' }}>
    <Typography variant="h2">{t('methods:accessories.title')}</Typography>
    <Box sx={{ display: 'grid', gap: 2, alignItems: 'start', gridTemplateColumns: 'minmax(0, 1fr)',
      '@container (min-width: 580px)': { gridTemplateColumns: '216px minmax(0, 1fr)' } }}>
      <Box role="group" aria-label={t('methods:accessories.selectionAria')} sx={{
        '@container (min-width: 580px)': { position: 'sticky', top: 0 },
        border: 1, borderColor: 'divider', bgcolor: 'background.paper', display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 176px), 1fr))' }}>
        {available.map(item => {
          const Icon = icons[item];
          return <Stack key={item} direction="row" sx={{ alignItems: 'center', pr: 1,
            bgcolor: item === key ? 'var(--wb-selection)' : undefined,
            borderLeft: 2, borderColor: item === key ? 'var(--wb-accent)' : 'transparent' }}>
            <ListItemButton id={'accessory-' + item} onClick={() => select(item)} aria-pressed={item === key}
              sx={{ minWidth: 0, gap: 0.75, px: 0.75, py: 'var(--wb-form-gap)' }}>
              <Icon size={16} style={{ flexShrink: 0 }} color={item === key ? 'var(--wb-accent)' : 'var(--wb-muted)'} />
              <Stack sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography variant="body1">{accessoryNames[item]}</Typography>
                <Typography variant="caption" color="text.secondary" className="tabular-nums">{accessorySummary(item, method)}</Typography>
              </Stack>
            </ListItemButton>
            <Switch size="small" checked={a[item]} disabled={readOnly}
              slotProps={{ input: { 'aria-label': t('methods:accessories.enableAria', { name: accessoryNames[item] }) } }}
              onChange={(_, checked) => toggle(item, checked)} />
          </Stack>;
        })}
      </Box>
      <Stack key={key} sx={{ gap: 'var(--wb-field-gap)', minWidth: 0 }}>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Typography variant="h3">{key === 'peltier' ? t('methods:accessories.peltierHeading', { temperature }) : accessoryNames[key]}</Typography>
          {!a[key] && !readOnly && <Button variant="outlined" onClick={() => toggle(key, true)}>
            {t('methods:accessories.enableButton', { name: accessoryNames[key] })}
          </Button>}
        </Stack>
        {temperature === 'PTCK' && a.peltier && (key === 'cellChanger' || key === 'peltier') &&
          <Typography variant="body2" color="text.secondary">{t('methods:accessories.ptckHint')}</Typography>}
        <FormInput label={t('methods:accessories.description')} value={a.settings[key].description} disabled={disabled}
          onChange={e => change(c => { c.settings[key].description = e.target.value; })} />
        <FormCardGrid minTwoColWidth={700} sx={{ alignItems: 'start' }}>
          {key === 'cellChanger' && <>
            <FormSectionCard title={t('methods:accessories.cellChanger.cardConfig')}>
              <FormSelect label={t('methods:accessories.cellChanger.model')} value={a.cellCount} disabled={disabled || cells.length === 1}
                options={cells.map(value => ({ value, label: value + '+1' }))}
                onChange={n => change(c => { c.cellCount = n; })} />
              <FormSegmented label={t('methods:accessories.cellChanger.autozero')} disabled={disabled} value={changer.every ? 'Every Cell' : 'Fixed Cell'}
                options={[
                  { value: 'Every Cell', label: t('methods:accessories.cellChanger.everyCell') },
                  { value: 'Fixed Cell', label: t('methods:accessories.cellChanger.fixedCell') },
                ]}
                onChange={v => change(c => { c.settings.cellChanger.every = v === 'Every Cell'; })} />
              {!changer.every && <FormSelect label={t('methods:accessories.cellChanger.autozeroCell')} disabled={disabled} value={changer.zero}
                options={options(positions(a.cellCount))} onChange={v => change(c => { c.settings.cellChanger.zero = v; })} />}
            </FormSectionCard>
            <FormSectionCard title={t('methods:accessories.cellChanger.cardPositions')} meta={t('methods:accessories.cellChanger.activeCount', { active: changer.positions.length, total: a.cellCount })}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1 }}>
                {positions(a.cellCount).map(n => {
                  const active = changer.positions.includes(n);
                  const zero = !changer.every && n === changer.zero;
                  return <ToggleButton key={n} value={n} selected={active} size="small" sx={{ px: 0, gap: 0.5 }}
                    disabled={disabled || (active && changer.positions.length === 1)}
                    onChange={() => change(c => {
                      c.settings.cellChanger.positions = active ? changer.positions.filter(p => p !== n)
                        : [...changer.positions, n].sort((x, y) => x - y);
                    })}>{n}{zero && <Typography variant="caption">AZ</Typography>}</ToggleButton>;
                })}
              </Box>
              <Button sx={{ alignSelf: 'end' }} disabled={disabled || changer.positions.length === a.cellCount}
                onClick={() => change(c => { c.settings.cellChanger.positions = positions(a.cellCount); })}>{t('methods:accessories.cellChanger.enableAll')}</Button>
            </FormSectionCard>
          </>}
          {key === 'autoSampler' && <FormSectionCard title={t('methods:accessories.autoSampler.cardTray')}>
            <Fields>
              <FormSelect label={t('methods:accessories.autoSampler.model')} disabled={disabled} value={sampler.model}
                options={options(['S23', 'S25'] as const)} onChange={v => change(c => { c.settings.autoSampler.model = v; })} />
              <FormSelect label={t('methods:accessories.autoSampler.trayLayout')} disabled={disabled} value={sampler.tray}
                options={trays[sampler.model].map(value => ({ value, label: t('methods:accessories.autoSampler.trayPositions', { count: value }) }))}
                onChange={v => change(c => { c.settings.autoSampler.tray = v; })} />
              <FormSelect label={t('methods:accessories.autoSampler.autozeroPosition')} disabled={disabled} value={sampler.zero}
                options={options(positions(sampler.tray))} onChange={v => change(c => { c.settings.autoSampler.zero = v; })} />
              {number({ id: 'depth', label: t('methods:accessories.autoSampler.probeDepth'), unit: 'mm', min: 0, max: 152, value: sampler.depth,
                set: (c, v) => { c.settings.autoSampler.depth = v; } })}
            </Fields>
          </FormSectionCard>}
          {flow && timing && <FormSectionCard title={t('methods:accessories.fluidic.cardTiming')}>
            <FormSegmented label={t('methods:accessories.fluidic.afterSampling')} disabled={disabled} value={timing.flush ? 'Flush' : 'Return'}
              options={[
                { value: 'Flush', label: t('methods:accessories.fluidic.flush') },
                { value: 'Return', label: t('methods:accessories.fluidic.return') },
              ]} onChange={v => afterSampling(v === 'Flush')} />
            <Fields count={3}>
              {(['fill', 'purge', 'delay'] as const).map(field => number({ id: flow + '-' + field,
                label: {
                  fill: t('methods:accessories.fluidic.fillTime'),
                  purge: timing.flush ? t('methods:accessories.fluidic.flushTime') : t('methods:accessories.fluidic.returnTime'),
                  delay: t('methods:accessories.fluidic.delayTime'),
                }[field],
                unit: 's', min: 0, max: 9999, value: timing[field], set: (c, v) => { c.settings[flow][field] = v; } }))}
            </Fields>
            <Typography variant="body2" color="text.secondary" className="tabular-nums">
              {t('methods:accessories.fluidic.defaultTime', { seconds: Number((timing.fill + timing.purge + timing.delay).toFixed(6)) })}
            </Typography>
            {flow === 'sipper' && check(t('methods:accessories.fluidic.promptBeforeFlushing'), sipper.prompt, (c, v) => { c.settings.sipper.prompt = v; })}
          </FormSectionCard>}
          {key === 'sipper' && supportsSipperPumpSpeed && <FormSectionCard title={t('methods:accessories.sipper.cardPump')}>
            {number({ id: 'pump', label: t('methods:accessories.sipper.pumpSpeed'), unit: 'rpm', min: 0.01, max: 100, value: sipper.speed,
              set: (c, v) => { c.settings.sipper.speed = v; } })}
          </FormSectionCard>}
          {key === 'peltier' && <>
            <FormSectionCard title={t('methods:accessories.peltier.cardTempControl')}>
              {routine && <>
                {check(t('methods:accessories.peltier.tempControl'), peltier.control, (c, v) => { c.settings.peltier.control = v; })}
                {check(t('methods:accessories.peltier.externalProbe'), peltier.external, (c, v) => { c.settings.peltier.external = v; })}
              </>}
              <Fields>
                {number({ id: 'target', label: t('methods:accessories.peltier.targetTemp'), unit: '°C', min: -5, max: 100, value: a.tempTarget,
                  disabled: routine && !peltier.control, set: (c, v) => { c.tempTarget = v; } })}
                {!routine && number({ id: 'tolerance', label: t('methods:accessories.peltier.errorRange'), unit: '°C', min: 0, positive: true,
                  max: 2, value: peltier.tolerance, set: (c, v) => { c.settings.peltier.tolerance = v; } })}
              </Fields>
              {!routine && <FormSelect label={t('methods:accessories.peltier.monitor')} value={peltier.monitor} disabled={disabled || peltier.predicted}
                options={options(['Block', 'Probe 1', 'Probe 2'] as const)}
                onChange={v => change(c => { c.settings.peltier.monitor = v; })} />}
            </FormSectionCard>
            {!routine && <FormSectionCard title={t('methods:accessories.peltier.cardChannels')}>
              <Fields>
                {(['block', 'probe1', 'probe2', 'predicted'] as const).map(field =>
                  check({
                    block: t('methods:accessories.peltier.block'),
                    probe1: t('methods:accessories.peltier.probe1'),
                    probe2: t('methods:accessories.peltier.probe2'),
                    predicted: t('methods:accessories.peltier.predicted'),
                  }[field],
                    peltier[field], (c, v) => { c.settings.peltier[field] = v; }))}
              </Fields>
            </FormSectionCard>}
            {!routine && peltier.predicted && <FormSectionCard title={t('methods:accessories.peltier.cardCorrection')} sx={{ gridColumn: '1 / -1' }}>
              <FormSelect label={t('methods:accessories.peltier.correctionProbe')} value={correction.probe} disabled={disabled}
                options={options(['Probe 1', 'Probe 2'] as const)}
                onChange={v => change(c => { c.settings.peltier.correction.probe = v; })} />
              <Fields>
                {([
                  ['start', t('methods:accessories.peltier.start'), -5, 100],
                  ['end', t('methods:accessories.peltier.end'), -5, 100],
                  ['interval', t('methods:accessories.peltier.interval'), 0, 105],
                  ['tolerance', t('methods:accessories.peltier.correctionErrorRange'), 0, 2],
                ] as const).map(([field, label, min, max]) => number({ id: 'correction-' + field, label, min, max,
                  positive: min === 0, unit: '°C', value: correction[field],
                  set: (c, v) => { c.settings.peltier.correction[field] = v; } }))}
              </Fields>
              {correction.end <= correction.start
                ? <Typography color="error" variant="body2">{t('methods:accessories.peltier.endMustExceedStart')}</Typography>
                : correction.interval > correction.end - correction.start + 1e-9 &&
                  <Typography color="error" variant="body2">{t('methods:accessories.peltier.intervalExceedsSpan')}</Typography>}
              {check(t('methods:accessories.peltier.preciseMode'), correction.precise, (c, v) => { c.settings.peltier.correction.precise = v; })}
              <Fields count={3}>
                {(['rate', 'hold', 'wait'] as const).map(field => number({ id: 'correction-' + field,
                  label: {
                    rate: t('methods:accessories.peltier.rate'),
                    hold: t('methods:accessories.peltier.holdTime'),
                    wait: t('methods:accessories.peltier.waitTime'),
                  }[field], min: 0,
                  max: field === 'rate' ? undefined : 1000, unit: field === 'rate' ? '°C/min' : 'min',
                  value: correction[field], disabled: !correction.precise,
                  set: (c, v) => { c.settings.peltier.correction[field] = v; } }))}
              </Fields>
            </FormSectionCard>}
          </>}
          {key === 'stirrer' && <FormSectionCard title={t('methods:accessories.stirrer.cardSpeed')}>
            <FormSegmented label={t('methods:accessories.stirrer.stirrerSpeed')} value={stirrer.speed} disabled={disabled}
              options={options(['Stop', 'Low', 'Medium', 'High'] as const)}
              onChange={v => change(c => { c.settings.stirrer.speed = v; })} />
          </FormSectionCard>}
        </FormCardGrid>
      </Stack>
    </Box>
    <Dialog open={resetCount > 0} onClose={() => confirmReset(0)} aria-labelledby="return-reset">
      <DialogTitle id="return-reset">{t('methods:accessories.resetDialog.title')}</DialogTitle>
      <DialogContent>{t('methods:accessories.resetDialog.body', { count: resetCount })}</DialogContent>
      <DialogActions>
        <Button onClick={() => confirmReset(0)}>{t('common:actions.cancel')}</Button>
        <Button variant="contained" disabled={readOnly} onClick={() => {
          change(c => { c.settings.autoSampler.flush = true; });
          confirmReset(0);
        }}>{t('methods:accessories.resetDialog.confirm')}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
