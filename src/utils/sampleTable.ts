import type { MethodRecord, MethodType, SampleColumn, SampleRow, TableFormat, ValidationIssue } from '../schemas/methodSchema';

type Prep = TableFormat['prep'];
export const preparations: Record<Prep, string> = {
  None: 'None', Factor: 'Factor', Dilution: 'Dilution', DissolvedSolid: 'Dissolved Solid',
  DissolvedAndDilution: 'Dissolved Solid + Dilution', Concentration: 'Concentration',
  SubstrateConcentration: 'Substrate Concentration',
};

export function prepOptions(type: MethodType): Prep[] {
  if (type.endsWith('Quant')) return ['Concentration', 'DissolvedSolid', 'DissolvedAndDilution'];
  if (type === 'TimeDrive') return ['None', 'Dilution', 'SubstrateConcentration'];
  return ['Factor', 'None', 'Dilution', 'DissolvedSolid', 'DissolvedAndDilution'];
}

const inputs: Record<Prep, string[]> = {
  None: [], Factor: [], Concentration: [],
  Dilution: ['taken', 'final'],
  DissolvedSolid: ['weight', 'volume'],
  DissolvedAndDilution: ['weight', 'volume', 'taken', 'final'],
  SubstrateConcentration: ['substrate', 'start', 'added'],
};
export const volumeLabels: Record<string, string> = {
  volume: 'Preparation volume', taken: 'Volume taken for dilution', final: 'Final volume',
  start: 'Starting volume', added: 'Added volume',
};
export function volumeKeys(prep: Prep) {
  return inputs[prep].filter(key => key in volumeLabels);
}

export function defaultFormat(type: MethodType): TableFormat {
  const system = (key: string, name: string, numeric = false, unit = ''): SampleColumn =>
    ({ key, name, kind: 'System', numeric, unit });
  return {
    prefix: 'Sample_', auto: true, prep: prepOptions(type)[0], volumes: {}, mustComplete: false,
    mode: 'Replicates', replicates: 1, seq: 'BySample', ctrlStart: false, ctrlEnd: false, ctrlEvery: null,
    columns: [
      { ...system('sampleId', 'Sample ID'), required: true }, { ...system('type', 'Type'), required: true },
      system('weight', 'Weight', true), system('substrate', 'Substrate concentration', true),
      ...Object.entries(volumeLabels).map(([key, name]) => system(key, name, true, 'mL')),
      system('concentration', 'Concentration', true), system('factor', 'Factor', true),
      system('cell', 'Cell'), system('status', 'Status'), system('comments', 'Comments'),
    ],
  };
}

export function activeColumns(f: TableFormat, changer: boolean) {
  return f.columns.filter(({ key }) => {
    if (key === 'cell') return changer;
    if (key === 'factor') return f.prep === 'Factor' || f.prep === 'Dilution' || f.prep.startsWith('Dissolved');
    if (key in volumeLabels || key === 'weight' || key === 'substrate') return inputs[f.prep].includes(key);
    return true;
  });
}

export function formatError(f: TableFormat) {
  if (f.auto && !f.prefix.trim()) return 'Enter a sample ID prefix.';
  const names = new Set<string>();
  for (const c of f.columns) {
    const name = c.name.trim().toLowerCase();
    if (!name || names.has(name)) return 'Column names must be unique and nonempty.';
    names.add(name);
    if (c.kind === 'Text Selection' || c.kind === 'Sample Tag') {
      if (!c.choices?.some(v => v.trim())) return 'Add at least one choice for ' + c.name + '.';
    }
    if (c.precision === 'Significant figures' && !c.digits) return 'Use at least one significant figure.';
  }
}

export function computed(key: string, f: TableFormat) {
  return (key === 'factor' && f.prep !== 'Factor') ||
    (key === 'concentration' && f.prep.startsWith('Dissolved'));
}

// Keep the original manual fields intact when switching preparation modes.
export function cellValue(row: SampleRow, key: string, f: TableFormat): string {
  if (computed(key, f)) {
    if (!inputs[f.prep].length) return '';
    let factor = 1;
    for (const input of inputs[f.prep]) {
      const n = Number(row.values?.[input]);
      if (!(n > 0)) return '';
      factor = input === 'taken' || input === 'weight' ? factor / n : factor * n;
    }
    const result = key === 'factor' ? factor : 1 / factor;
    return Number.isFinite(result) && result > 0 ? String(result) : '';
  }
  switch (key) {
    case 'sampleId': case 'type': case 'comments': case 'cell': case 'status': case 'concentration':
      return row[key];
    case 'factor': return String(row.factor);
    default: return row.values?.[key] ?? '';
  }
}

export function formatValue(c: SampleColumn, value: string) {
  if (!value || !c.numeric || !c.precision || !Number.isFinite(Number(value))) return value;
  return c.precision === 'Decimal places' ? Number(value).toFixed(c.digits) :
    Number(value).toPrecision(Math.max(1, c.digits ?? 3));
}

export const groupKey = (row: SampleRow) => row.groupId ?? row.id;
export const finished = (row: SampleRow) => row.status !== 'Pending';
export const repeatable = (row: SampleRow) => row.type === 'Sample' || row.type === 'Standard';
export function groups(rows: SampleRow[]) {
  const map = new Map<string, SampleRow[]>();
  for (const row of rows) {
    if (row.generated) continue;
    const key = groupKey(row);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(row);
  }
  return [...map.values()].sort(([a], [b]) => (a.groupOrder ?? Infinity) - (b.groupOrder ?? Infinity));
}

function nameSequence(rows: SampleRow[], prefix: string) {
  const used = new Set(rows.map(r => r.sampleId.trim()));
  let i = 1;
  return () => {
    while (used.has(prefix + i)) i++;
    return prefix + i++;
  };
}

export function nextName(rows: SampleRow[], prefix: string) {
  return nameSequence(rows, prefix)();
}

export function newSample(rows: SampleRow[], f: TableFormat, cells: number, source?: SampleRow): SampleRow {
  return createSample(rows.length, cells, f.auto ? nextName(rows, f.prefix) : '', source);
}

export function newSamples(rows: SampleRow[], f: TableFormat, cells: number, count: number) {
  const next = f.auto ? nameSequence(rows, f.prefix) : () => '';
  return Array.from({ length: count }, (_, i) => createSample(rows.length + i, cells, next()));
}

function createSample(index: number, cells: number, sampleId: string, source?: SampleRow): SampleRow {
  return {
    type: 'Sample', concentration: '', factor: 1, comments: '', cell: String(index % cells + 1),
    ...source, id: crypto.randomUUID(), groupId: undefined, groupOrder: undefined, repeat: undefined, generated: false,
    values: { ...source?.values }, status: 'Pending',
    sampleId,
  };
}

function withDefaults(row: SampleRow, f: TableFormat, previous?: TableFormat) {
  const values = { ...row.values };
  for (const key of volumeKeys(f.prep)) {
    const value = f.volumes[key];
    if (value !== undefined && (values[key] === undefined || (previous && previous.volumes[key] !== value))) {
      values[key] = String(value);
    }
  }
  return { ...row, values };
}

export function arrange(rows: SampleRow[], f: TableFormat, previous?: TableFormat): SampleRow[] {
  const blocks = groups(rows).map((group, groupOrder) => {
    const first = group[0];
    const count = repeatable(first) ? f.replicates : 1;
    return Array.from({ length: count }, (_, i) => {
      const row = group[i] ?? { ...first, id: crypto.randomUUID() };
      return withDefaults({ ...row, groupId: first.id, groupOrder, repeat: i + 1 }, f, previous);
    });
  });
  // Reorder only the measurement slots, keeping manual blanks and controls anchored.
  const ordered = blocks.flat();
  if (f.seq === 'ByReplicate') {
    const rounds = ordered.filter(repeatable).sort((a, b) => a.repeat! - b.repeat!);
    let index = 0;
    ordered.forEach((r, i) => { if (repeatable(r)) ordered[i] = rounds[index++]; });
  }
  const result: SampleRow[] = [];
  const controls = rows.filter(r => r.generated);
  const nextControl = nameSequence(rows, 'Control ');
  let index = 0;
  const control = () => {
    const existing = controls[index++];
    const row: SampleRow = existing ?? {
      id: crypto.randomUUID(), generated: true, sampleId: nextControl(),
      type: 'Control', cell: '1', concentration: '', comments: '', factor: 1, status: 'Pending',
    };
    result.push(withDefaults(row, f, previous));
  };
  if (f.ctrlStart && ordered.length && ordered[0].type !== 'Control') control();
  ordered.forEach((row, i) => {
    if (i && f.ctrlEvery && i % f.ctrlEvery === 0 && row.type !== 'Control' && ordered[i-1].type !== 'Control') control();
    result.push(row);
  });
  if (f.ctrlEnd && ordered.length && result.at(-1)?.type !== 'Control') control();
  return result;
}

type SampleTable = Pick<MethodRecord, 'samples' | 'tableFormat'>;

export function updateCell(m: SampleTable, id: string, key: string, value: string) {
  const row = m.samples.find(r => r.id === id);
  if (!row || finished(row) || computed(key, m.tableFormat)) return;
  if (key === 'type' || key === 'sampleId') {
    if (m.samples.some(finished) || (key === 'type' && row.generated)) return;
    for (const item of m.samples.filter(r => groupKey(r) === groupKey(row))) {
      if (key === 'sampleId') item.sampleId = value;
      else item.type = value as SampleRow['type'];
    }
    if (key === 'type') m.samples = arrange(m.samples, m.tableFormat);
  } else if (key === 'comments' || key === 'concentration' || key === 'cell') row[key] = value;
  else if (key === 'factor') {
    if (value.trim() && Number.isFinite(Number(value))) row.factor = Number(value);
  } else row.values = { ...row.values, [key]: value };
}

export function sampleIssues(m: SampleTable & { accessories: Pick<MethodRecord['accessories'], 'cellChanger'> }): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Map<string, string>();
  const f = m.tableFormat;
  const columns = activeColumns(f, m.accessories.cellChanger);
  if (f.mustComplete && !m.samples.length) issues.push({ runOnly: true, section: 'sampleInfo', fieldId: 'sample-count-input', message: 'Add a sample before running.' });
  m.samples.forEach((row, i) => {
    const issue = (message: string, runOnly = false) => issues.push({ runOnly, section: 'sampleInfo', fieldId: 'sample-row-' + row.id, message: 'Row ' + (i+1) + ': ' + message });
    const id = row.sampleId.trim();
    if (id && seen.has(id) && seen.get(id) !== groupKey(row)) issue('Duplicate Sample ID "' + id + '"');
    seen.set(id, groupKey(row));
    for (const c of columns) {
      const value = cellValue(row, c.key, f).trim();
      const required = c.required || (c.key === 'concentration' && ['Control', 'Standard'].includes(row.type));
      const preRun = f.mustComplete && row.type !== 'Blank' && (inputs[f.prep].includes(c.key) ||
        (c.key === 'concentration' && f.prep === 'Concentration') || (c.key === 'factor' && computed(c.key, f)));
      if (!value && (required || preRun)) issue(c.name + ' is required', !required);
      if (value && inputs[f.prep].includes(c.key) && (Number(value) < 0 || (c.key in volumeLabels && Number(value) > 999999.99))) {
        issue(c.name + ' is out of range');
      }
      if (value && c.numeric && !Number.isFinite(Number(value))) issue(c.name + ' must be numeric');
      if (value && c.choices && !c.choices.includes(value)) issue('Invalid ' + c.name);
    }
  });
  return issues;
}
