import { z } from 'zod';
import type { InstrumentSubType, MethodRecord, SampleColumn, ValidationIssue } from '../schemas/methodSchema';

const timing = z.object({
  description: z.string(), fill: z.number().min(0).max(9999), delay: z.number().min(0).max(9999),
  purge: z.number().min(0).max(9999), flush: z.boolean(),
});
const defaults = { description: '', fill: 2, delay: 2, purge: 2, flush: true };
export const settingsSchema = z.object({
  autoSampler: timing.extend({
    model: z.enum(['S23', 'S25']), tray: z.number().int(), zero: z.number().int().positive(),
    depth: z.number().min(0).max(152),
  }),
  cellChanger: z.object({
    description: z.string(), positions: z.array(z.number().int().positive()).nonempty(),
    every: z.boolean(), zero: z.number().int().positive(),
  }),
  sipper: timing.extend({ speed: z.number().min(0.01).max(100), prompt: z.boolean() }),
  peltier: z.object({
    description: z.string(), control: z.boolean(), external: z.boolean(),
    tolerance: z.number().positive().max(2), monitor: z.enum(['Block', 'Probe 1', 'Probe 2']),
    correction: z.object({
      start: z.number().min(-5).max(100), end: z.number().min(-5).max(100),
      interval: z.number().positive(), tolerance: z.number().positive().max(2),
      probe: z.enum(['Probe 1', 'Probe 2']), precise: z.boolean(), rate: z.number().nonnegative(),
      hold: z.number().min(0).max(1000), wait: z.number().min(0).max(1000),
    }).superRefine(({ start, end, interval }, ctx) => {
      if (end <= start) ctx.addIssue({ code: 'custom', path: ['end'], message: 'End must exceed start' });
      else if (interval > end - start + 1e-9) ctx.addIssue({ code: 'custom', path: ['interval'], message: 'Interval exceeds the temperature span' });
    }),
    block: z.boolean(), probe1: z.boolean(), probe2: z.boolean(), predicted: z.boolean(),
  }),
  stirrer: z.object({ description: z.string(), speed: z.enum(['Stop', 'Low', 'Medium', 'High']) }),
});
type Settings = z.infer<typeof settingsSchema>;
export type Accessory = keyof Settings;
export const positions = (count: number) => Array.from({ length: count }, (_, i) => i + 1);
export const trays = { S23: [21, 60, 90, 96], S25: [21, 60, 90] };
export function defaultSettings(count = 8): Settings {
  return {
    autoSampler: { ...defaults, model: 'S23', tray: 60, zero: 1, depth: 130 },
    cellChanger: { description: '', positions: positions(count), every: true, zero: 1 },
    sipper: { ...defaults, speed: 100, prompt: false },
    peltier: { description: '', control: true, external: false, tolerance: 0.5, monitor: 'Block',
      correction: { start: 30, end: 90, interval: 5, tolerance: 0.5, probe: 'Probe 1', precise: false,
        rate: 5, hold: 3, wait: 10 },
      block: true, probe1: false, probe2: false, predicted: false },
    stirrer: { description: '', speed: 'High' },
  };
}

type Capability = { supportsSipperPumpSpeed: boolean; cells: number[]; temperature: 'PTCK' | 'Routine' | null; available: Accessory[] };
const common: Accessory[] = ['autoSampler', 'cellChanger', 'peltier', 'sipper'];
export const capabilities: Record<InstrumentSubType, Capability> = {
  'Lambda 365+': { supportsSipperPumpSpeed: true, cells: [5, 8], temperature: 'PTCK', available: [...common, 'stirrer'] },
  'Lambda 365': { supportsSipperPumpSpeed: true, cells: [5, 8], temperature: 'PTCK', available: common },
  'Lambda 35 Peak': { supportsSipperPumpSpeed: false, cells: [8], temperature: null, available: ['autoSampler', 'cellChanger'] },
  'Lambda 45': { supportsSipperPumpSpeed: false, cells: [5, 6, 8, 9, 13], temperature: 'Routine', available: common },
};

type Accessories = MethodRecord['accessories'];
export function cellModels(m: MethodRecord) {
  const spec = capabilities[m.instrumentSubType];
  return spec.temperature === 'PTCK' && m.accessories.peltier ? [1, 6] : spec.cells;
}

export function accessoryIssues(m: MethodRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const a = m.accessories;
  const spec = capabilities[m.instrumentSubType];
  const { cellChanger, autoSampler, peltier } = a.settings;
  const ptck = spec.temperature === 'PTCK';
  function report(key: Accessory, message: string) {
    issues.push({ section: 'accessories', fieldId: 'accessory-' + key, message });
  }
  for (const draft of Object.values(m.accessoryDrafts ?? {})) report(draft.key, draft.message);
  for (const key of Object.keys(settingsSchema.shape) as Accessory[]) {
    if (!a[key]) continue;
    if (!spec.available.includes(key)) {
      report(key, 'Unsupported accessory for ' + m.instrumentSubType);
      continue;
    }
    const result = settingsSchema.shape[key].safeParse(a.settings[key]);
    if (!result.success) for (const issue of result.error.issues) {
      const [field, sub] = issue.path;
      if (key === 'sipper' && field === 'speed' && !spec.supportsSipperPumpSpeed) continue;
      if (key === 'cellChanger' && field === 'zero' && cellChanger.every) continue;
      if (key === 'peltier') {
        if (!ptck && field !== 'control' && field !== 'external') continue;
        if (ptck && (field === 'control' || field === 'external')) continue;
        if (field === 'monitor' && peltier.predicted) continue;
        if (field === 'correction' && (!peltier.predicted || (!peltier.correction?.precise &&
          ['hold', 'wait', 'rate'].includes(String(sub))))) continue;
      }
      report(key, [key, ...issue.path].join(' · ') + ' — ' + issue.message);
    }
  }
  if (a.peltier && ptck && !a.cellChanger) report('peltier', 'Peltier requires a cell changer');
  if (a.peltier && (ptck || peltier.control) &&
    (!Number.isFinite(a.tempTarget) || a.tempTarget < -5 || a.tempTarget > 100)) {
    report('peltier', 'Target temperature must be between −5 and 100 °C');
  }
  if (a.cellChanger) {
    if (!cellModels(m).includes(a.cellCount)) report('cellChanger', 'Unsupported cell changer model');
    if (cellChanger.positions.some(n => n > a.cellCount) || new Set(cellChanger.positions).size !== cellChanger.positions.length)
      report('cellChanger', 'Invalid enabled positions');
    if (!cellChanger.every && cellChanger.zero > a.cellCount) report('cellChanger', 'Invalid autozero cell');
  }
  if (a.autoSampler) {
    if (!trays[autoSampler.model]?.includes(autoSampler.tray)) report('autoSampler', 'Unsupported tray layout');
    if (autoSampler.zero > autoSampler.tray) report('autoSampler', 'Invalid autozero position');
  }
  return issues;
}
function accessoryColumns(a: Accessories, routine: boolean) {
  const columns: SampleColumn[] = [];
  const { autoSampler: sampler, sipper, peltier } = a.settings;
  function select(key: string, name: string, choices: string[]) {
    columns.push({ key, name, kind: 'System', choices });
  }
  function override(key: string, name: string, unit: string, value: number, min = 0, max = 9999) {
    columns.push({ key, name, unit, kind: 'System', required: key === 'targetTemp',
      override: { min, max, value } });
  }
  function times(prefix: string, label: string, config: z.infer<typeof timing>) {
    override(prefix + 'Fill', 'Fill Time ' + label, 's', config.fill);
    override(prefix + 'Purge', 'Flush/Return Time ' + label, 's', config.purge);
    override(prefix + 'Delay', 'Delay Time ' + label, 's', config.delay);
  }
  if (a.autoSampler) {
    const slots = positions(sampler.tray).filter(n => n !== sampler.zero).map(String);
    select('asSampleCell', 'Position [AutoSampler]', slots);
    override('asProbeDepth', 'Probe Depth [AutoSampler]', 'mm', sampler.depth, 0, 152);
    select('asReturnCell', 'Return Position [AutoSampler]', sampler.flush ? ['Rinse Port'] : ['Original', ...slots]);
    times('asSample', '[AutoSampler]', sampler);
  }
  if (a.sipper) times('sipper', '[Sipper]', sipper);
  if (routine && a.peltier && peltier.control) override('targetTemp', 'Target Temperature', '°C', a.tempTarget, -5, 100);
  return columns;
}

export function validOverride(column: SampleColumn, value: string) {
  const range = column.override;
  return !range || value === 'Default' || (!!value.trim() && Number(value) >= range.min && Number(value) <= range.max);
}

// Reconcile in the same undo step as the switch, tray change or sample insertion.
export function syncAccessories(m: MethodRecord, previous?: MethodRecord, rowsChanged = true) {
  const a = m.accessories;
  const { available, temperature } = capabilities[m.instrumentSubType];
  const { cellChanger: changer, autoSampler: sampler } = a.settings;
  for (const key of Object.keys(a.settings) as Accessory[]) {
    if (!available.includes(key)) a[key] = false;
  }
  if (temperature === 'PTCK') {
    if (previous?.accessories.cellChanger && !a.cellChanger) a.peltier = false;
    if (a.peltier) {
      a.cellChanger = true;
      if (previous && !previous.accessories.peltier) a.cellCount = 1;
    } else if (previous?.accessories.peltier) a.cellCount = 8;
  }
  if (!cellModels(m).includes(a.cellCount)) a.cellCount = temperature === 'PTCK' && a.peltier ? 1 : 8;
  if ((previous && a.cellCount !== previous.accessories.cellCount) || !changer.positions.length || changer.positions.some(n => n > a.cellCount)) {
    changer.positions = positions(a.cellCount);
  }
  if (changer.zero > a.cellCount) changer.zero = 1;
  if (!trays[sampler.model].includes(sampler.tray)) sampler.tray = trays[sampler.model][0];
  if (sampler.zero > sampler.tray) sampler.zero = 1;

  // Linkage may have just turned off PTCK along with its cell changer.
  const p = a.settings.peltier;
  for (const [id, draft] of Object.entries(m.accessoryDrafts ?? {})) {
    if (!a[draft.key] || (id.startsWith('correction-') && !p.predicted) ||
      (['correction-rate', 'correction-wait', 'correction-hold'].includes(id) && !p.correction.precise) ||
      (id === 'target' && temperature === 'Routine' && !p.control)) {
      delete m.accessoryDrafts?.[id];
    }
  }

  const columns = m.tableFormat.columns;
  const dynamic = accessoryColumns(a, temperature === 'Routine');
  const remaining = new Map(dynamic.map(c => [c.key, c]));
  const removed: string[] = [];
  m.tableFormat.columns = columns.flatMap(c => {
    if (c.key === 'cell') return [{ ...c, choices: changer.positions.map(String) }];
    if (c.kind !== 'System' || (!c.override && !c.choices)) return [c];
    const replacement = remaining.get(c.key);
    if (!replacement) {
      removed.push(c.key);
      return [];
    }
    remaining.delete(c.key);
    return [{ ...replacement, hidden: c.hidden }];
  });
  const list = m.tableFormat.columns;
  list.splice(list.findIndex(c => c.key === 'cell') + 1, 0, ...remaining.values());

  // Parameter-only edits can change the displayed default without changing any row.
  if (!rowsChanged && previous && !removed.length && !remaining.size &&
    a.cellChanger === previous.accessories.cellChanger && list.every(c => !c.choices || c.kind !== 'System' ||
      JSON.stringify(c.choices) === JSON.stringify(previous.tableFormat.columns.find(old => old.key === c.key)?.choices))) return;
  syncSampleValues(m, previous, dynamic, removed);
}

export function syncSampleValues(m: MethodRecord, previous: MethodRecord | undefined,
  dynamic = accessoryColumns(m.accessories, capabilities[m.instrumentSubType].temperature === 'Routine'),
  removed: string[] = []) {
  const a = m.accessories;
  const changer = a.settings.cellChanger;
  const existing = new Set(previous?.samples.map(r => r.id));
  m.samples.forEach((row, i) => {
    if (row.status !== 'Pending') return;
    const inserted = previous && !existing.has(row.id);
    if (a.cellChanger && (!changer.positions.includes(Number(row.cell)) || inserted ||
      (previous && !previous.accessories.cellChanger))) {
      row.cell = String(changer.positions[i % changer.positions.length]);
    }
    for (const key of removed) if (row.values) delete row.values[key];
    for (const c of dynamic) {
      const values = row.values ??= {};
      const value = values[c.key];
      if (c.choices && (!c.choices.includes(value) || (inserted && c.key === 'asSampleCell'))) {
        values[c.key] = c.choices[c.key === 'asSampleCell' ? i % c.choices.length : 0];
      } else if (c.override && value === undefined) values[c.key] = 'Default';
    }
  });
}
