import { expect, test } from 'vitest';
import { TableFormatSchema, type SampleRow } from '../src/schemas/methodSchema';
import { arrange, cellValue, defaultFormat, formatError, formatValue, groups, newSample, prepOptions, sampleIssues, updateCell } from '../src/utils/sampleTable';

const f = defaultFormat('Scan');
const a = newSample([], f, 4);
const b = newSample([a], f, 4);
const control: SampleRow = { ...newSample([a, b], f, 4), type: 'Control', concentration: '50' };

test('method options and boundaries', () => {
  expect(prepOptions('ScanningQuant')).toEqual(['Concentration', 'DissolvedSolid', 'DissolvedAndDilution']);
  expect(prepOptions('TimeDrive')).toEqual(['None', 'Dilution', 'SubstrateConcentration']);
  for (const patch of [{ replicates: 10 }, { replicates: 1.2 }, { ctrlEvery: 0 }, { ctrlEvery: 1000 }]) {
    expect(TableFormatSchema.safeParse({ ...f, ...patch }).success).toBe(false);
  }
});

test('pre-run checks allow drafts while mandatory fields still block save', () => {
  const tableFormat = { ...f, prep: 'Dilution' as const, mustComplete: true };
  const m = { tableFormat, samples: [a], accessories: { cellChanger: false } };
  const issues = sampleIssues(m);
  expect(issues.length).toBeGreaterThan(0);
  expect(issues.every(issue => issue.runOnly)).toBe(true);
  tableFormat.columns = [...f.columns, { key: 'lot', kind: 'Data Entry', name: 'Lot', required: true }];
  expect(sampleIssues(m).filter(issue => !issue.runOnly)).toHaveLength(1);
});

test('measurement groups inherit defaults and manual IDs stay in sync', () => {
  const tableFormat = { ...f, prep: 'Dilution' as const, auto: false, mode: 'Measurements' as const, replicates: 3, volumes: { taken: 5, final: 10 } };
  const samples = arrange([newSample([], tableFormat, 4)], tableFormat);
  const m = { tableFormat, samples, accessories: { cellChanger: false } };
  expect(samples.map(r => r.sampleId)).toEqual(['', '', '']);
  updateCell(m, samples[1].id, 'sampleId', 'Lot-20');
  expect(samples.every(r => r.sampleId === 'Lot-20' && cellValue(r, 'factor', tableFormat) === '2')).toBe(true);
  expect(sampleIssues(m)).toEqual([]);
});

test('repeat order, stable ids, manual control, collapse and non-mutating preview', () => {
  const format = { ...f, replicates: 2 };
  const rows = arrange([a, control, b], format);
  expect(rows.map(r => r.sampleId)).toEqual([a, a, control, b, b].map(r => r.sampleId));
  const rounds = arrange(rows, { ...format, seq: 'ByReplicate' });
  expect(rounds.map(r => r.sampleId)).toEqual([a, b, control, a, b].map(r => r.sampleId));
  expect(arrange(rounds, format)).toEqual(rows);
  expect(arrange(rounds, f).map(r => r.id)).toEqual([a.id, control.id, b.id]);
  expect(groups(rounds)).toHaveLength(3);
  expect(a.repeat).toBeUndefined();
});

test('generated controls are unique and do not replace manual controls', () => {
  const format = { ...f, ctrlStart: true, ctrlEnd: true, ctrlEvery: 1 };
  const rows = arrange([a, b, control], format);
  expect(rows.map(r => r.type)).toEqual(['Control', 'Sample', 'Control', 'Sample', 'Control']);
  expect(new Set(rows.map(r => r.sampleId)).size).toBe(5);
  expect(arrange(rows, format)).toEqual(rows);
  expect(arrange(rows, f).at(-1)?.id).toBe(control.id);
  expect(arrange([], format)).toEqual([]);
});

test('volume defaults and derived results preserve original fields', () => {
  const format = { ...f, prep: 'DissolvedAndDilution' as const, volumes: { volume: 10, taken: 2, final: 20 } };
  const [row] = arrange([{ ...a, values: { weight: '5' } }], format);
  expect(cellValue(row, 'factor', format)).toBe('20');
  expect(cellValue(row, 'concentration', format)).toBe('0.05');
  expect(cellValue(row, 'factor', { ...format, prep: 'Dilution' })).toBe('10');
  expect(cellValue(row, 'factor', { ...format, prep: 'DissolvedSolid' })).toBe('2');
  expect(cellValue(row, 'factor', f)).toBe('1');
  row.values!.taken = '0';
  expect(cellValue(row, 'factor', format)).toBe('');
});

test('manual and automatic naming, validation and group edits', () => {
  expect(newSample([b], f, 4).sampleId).toBe(a.sampleId);
  expect(newSample([a], { ...f, auto: false }, 4).sampleId).toBe('');
  const tableFormat = { ...f, replicates: 2 };
  const m = { tableFormat, samples: arrange([a, b], tableFormat), accessories: { cellChanger: false } };
  expect(sampleIssues(m)).toEqual([]);
  updateCell(m, a.id, 'sampleId', b.sampleId);
  expect(sampleIssues(m)[0].message).toContain('Duplicate');
  expect(m.samples[1].sampleId).toBe(b.sampleId);
  m.samples[0].status = 'Completed';
  updateCell(m, a.id, 'comments', 'changed');
  expect(m.samples[0].comments).toBe('');
});

test('column names, choices and numeric display', () => {
  const c = { kind: 'Text Selection' as const, name: ' TYPE ', key: 'custom', choices: [] };
  expect(formatError({ ...f, columns: [...f.columns, c] })).toContain('unique');
  expect(formatError({ ...f, columns: [{ ...c, name: 'Batch' }] })).toContain('choice');
  expect(formatValue({ ...c, numeric: true, precision: 'Significant figures', digits: 2 }, '1.234')).toBe('1.2');
});
