import { expect, test } from 'vitest';
import { TableFormatSchema, type SampleRow } from '../src/schemas/methodSchema';
import {
  activeColumns,
  arrange,
  cellValue,
  defaultFormat,
  formatError,
  formatValue,
  groups,
  isColumnProtected,
  newSample,
  prepOptions,
  sampleIssues,
  updateCell,
} from '../src/utils/sampleTable';
import {
  applySampleTablePaste,
  parseClipboardTable,
  planSampleTablePaste,
} from '../src/utils/samplePaste';
import { createMethodSeed, useWorkbenchStore } from '../src/store/useWorkbenchStore';
import { commitSampleCell, commitSamplePaste } from '../src/components/workbench/sampleEditing';

const f = defaultFormat('Scan');
const a = newSample([], f, 4);
const b = newSample([a], f, 4);
const control: SampleRow = { ...newSample([a, b], f, 4), type: 'Control', concentration: '50' };

test('Description follows Type and is independent of Comments', () => {
  expect(f.columns.slice(0, 3).map(c => c.key)).toEqual(['sampleId', 'type', 'description']);
  expect(f.columns[2]).toMatchObject({ name: 'Description', kind: 'System', numeric: false });
  const row = { ...a, comments: 'Keep this note' };
  expect(cellValue(row, 'description', f)).toBe('');
  updateCell({ samples: [row], tableFormat: f }, row.id, 'description', 'Buffer');
  expect(cellValue(row, 'description', f)).toBe('Buffer');
  expect(row.comments).toBe('Keep this note');
});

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

test('invalid precision cannot break preview or be applied', () => {
  for (const precision of ['Decimal places', 'Significant figures'] as const) {
    for (const digits of [-1, 101, 1.5, NaN]) {
      const column = { ...f.columns[0], numeric: true, precision, digits };
      expect(formatValue(column, '1.25')).toBe('1.25');
      expect(formatError({ ...f, columns: [column] })).toBeTruthy();
    }
  }
});

test('concentration visibility and required checks follow preparation', () => {
  for (const type of ['TimeDrive', 'Scan', 'ScanningQuant'] as const) {
    const tableFormat = defaultFormat(type);
    const method = { tableFormat, samples: [{ ...control, concentration: '' }], accessories: { cellChanger: false } };
    expect(activeColumns(tableFormat, false).some(c => c.key === 'concentration')).toBe(type === 'ScanningQuant');
    expect(sampleIssues(method)).toHaveLength(type === 'ScanningQuant' ? 1 : 0);
  }
});

test('zero volume and weight are invalid and issues identify the exact cell', () => {
  const tableFormat = { ...f, prep: 'DissolvedSolid' as const };
  expect(TableFormatSchema.safeParse({ ...tableFormat, volumes: { volume: 0 } }).success).toBe(false);
  const row = { ...a, values: { weight: '0', volume: '0' } };
  const issues = sampleIssues({ tableFormat, samples: [row], accessories: { cellChanger: false } });
  expect(issues.map(issue => issue.sampleCell)).toEqual(['weight', 'volume'].map(column => ({ rowId: a.id, column })));
});

test('hidden choices still validate and controls count blank and replicate rows', () => {
  const tableFormat = { ...f, columns: [...f.columns, {
    key: 'lot', name: 'Lot', kind: 'Text Selection' as const, choices: ['A'], hidden: true,
  }] };
  const samples = [{ ...a, values: { lot: 'B' } }];
  expect(sampleIssues({ tableFormat, samples, accessories: { cellChanger: false } })[0].sampleCell?.column).toBe('lot');
  const rows = arrange([{ ...a, type: 'Blank' }, b], { ...f, ctrlStart: true, ctrlEvery: 2, replicates: 2 });
  expect(rows.map(row => row.type)).toEqual(['Control', 'Blank', 'Sample', 'Control', 'Sample']);
});

test('parseClipboardTable parses Excel TSV, quoted CSV, and strips trailing blank lines', () => {
  expect(parseClipboardTable('S1\tSample\t2.5\r\nS2\tControl\t1\r\n')).toEqual([
    ['S1', 'Sample', '2.5'],
    ['S2', 'Control', '1'],
  ]);
  expect(parseClipboardTable('Sample ID,Comments\nS1,"Lot A, ""verified"""\nS2,"Line 1\nLine 2"\n')).toEqual([
    ['Sample ID', 'Comments'],
    ['S1', 'Lot A, "verified"'],
    ['S2', 'Line 1\nLine 2'],
  ]);
  expect(parseClipboardTable('Alpha\nBeta\r\n')).toEqual([['Alpha'], ['Beta']]);
  expect(parseClipboardTable('\r\n')).toEqual([]);
});

test('planSampleTablePaste maps visible columns, validates cells, skips read-only/hidden, and appends overflow rows', () => {
  const method = createMethodSeed({ id: 901, methodType: 'Scan', name: 'Paste_Scan' });
  // Hide Description so visible columns are: sampleId, type, factor, cell, status, comments
  method.tableFormat.columns = method.tableFormat.columns.map((c) =>
    c.key === 'description' ? { ...c, hidden: true } : c
  );

  const tsv = [
    'Row6_Edit\tsample\t3.5\t4\tCompleted\tFirst pasted',
    'Row7_Edit\tcontrol\tbad_num\t99\tPending\tSecond pasted',
    'Row8_New\tSample\t2.25\t2\tPending\tAppended row',
  ].join('\r\n') + '\r\n';

  const plan = planSampleTablePaste(method, tsv, {
    startRowIndex: 5,
    startColKey: 'sampleId',
    readOnly: false,
  });

  expect(plan.headerMatched).toBe(false);
  expect(plan.newRowCount).toBe(1);
  // status column is skipped as read-only across all 3 rows
  expect(plan.skippedReadOnly).toBe(3);
  // Row 7 has invalid factor ('bad_num') and invalid cell ('99')
  expect(plan.errors.map((e) => [e.row, e.column])).toEqual([
    [7, 'Factor'],
    [7, 'Cell'],
  ]);

  applySampleTablePaste(method, plan);
  expect(method.samples).toHaveLength(8);
  expect(method.samples[5]).toMatchObject({
    sampleId: 'Row6_Edit',
    type: 'Sample',
    factor: 3.5,
    cell: '4',
    status: 'Pending',
    comments: 'First pasted',
  });
  expect(method.samples[6]).toMatchObject({
    sampleId: 'Row7_Edit',
    type: 'Control',
    factor: 1, // invalid paste rejected; original preserved
    cell: '7', // invalid paste rejected; original preserved
    comments: 'Second pasted',
  });
  expect(method.samples[7]).toMatchObject({
    sampleId: 'Row8_New',
    type: 'Sample',
    factor: 2.25,
    cell: '2',
    comments: 'Appended row',
  });
});

test('planSampleTablePaste detects CSV header rows and protected columns (protected and isDataProtection)', () => {
  const method = createMethodSeed({ id: 902, methodType: 'ScanningQuant', name: 'Protected_Quant' });
  method.tableFormat.columns.push(
    { key: 'batch', name: 'Batch', kind: 'Data Entry', isDataProtection: true },
    { key: 'lot', name: 'Lot', kind: 'Data Entry', protected: true }
  );
  expect(isColumnProtected(method.tableFormat.columns.find((c) => c.key === 'batch')!)).toBe(true);
  expect(isColumnProtected(method.tableFormat.columns.find((c) => c.key === 'lot')!)).toBe(true);
  expect(isColumnProtected(method.tableFormat.columns.find((c) => c.key === 'comments')!)).toBe(false);

  const csv = [
    'Sample ID *,Batch,Comments',
    'New_CSV_1,B-01,"Note, A"',
    'New_CSV_2,B-02,"Note, B"',
  ].join('\n');

  const plan = planSampleTablePaste(method, csv, {
    startRowIndex: null,
    startColKey: null,
    readOnly: false,
  });

  expect(plan.headerMatched).toBe(true);
  expect(plan.newRowCount).toBe(2);
  expect(plan.protectedEdits).toHaveLength(2);
  expect(plan.protectedEdits.map((e) => e.nextValue)).toEqual(['B-01', 'B-02']);
});

test('ES Data Protection intercepts single-cell edit and batch paste with ESign, Audit Trail, and single Undo', () => {
  const initialState = useWorkbenchStore.getState();
  const baseMethod = createMethodSeed({ id: 950, methodType: 'ScanningQuant', name: 'ES_Sample_Method' });
  baseMethod.tableFormat.columns.push({
    key: 'batch',
    name: 'Batch',
    kind: 'Data Entry',
    isDataProtection: true,
  });

  useWorkbenchStore.setState({
    methods: [baseMethod, ...initialState.methods.filter((m) => m.id !== 950)],
    openTabs: [...initialState.openTabs.filter((t) => t !== 950), 950],
    activeTab: 950,
    history: { ...initialState.history, 950: { undo: [], redo: [] } },
    eSignRequest: null,
  });

  try {
    const protectedCol = baseMethod.tableFormat.columns.find((c) => c.key === 'batch')!;
    const auditBefore = useWorkbenchStore.getState().auditLogs.length;

    // 1. Single-cell edit on protected column -> Cancel keeps original value and writes no audit entry
    commitSampleCell(baseMethod, baseMethod.samples[0], protectedCol, 'B-100');
    expect(useWorkbenchStore.getState().eSignRequest?.actionLabel).toBe('Edit protected data');
    expect(useWorkbenchStore.getState().methods.find((m) => m.id === 950)?.samples[0].values?.batch).toBeUndefined();
    useWorkbenchStore.getState().closeESign();
    expect(useWorkbenchStore.getState().methods.find((m) => m.id === 950)?.samples[0].values?.batch).toBeUndefined();
    expect(useWorkbenchStore.getState().auditLogs.length).toBe(auditBefore);

    // 2. Single-cell edit -> Confirm commits change and records signer + reason in Audit Trail
    commitSampleCell(baseMethod, baseMethod.samples[0], protectedCol, 'B-101');
    const req1 = useWorkbenchStore.getState().eSignRequest;
    expect(req1).not.toBeNull();
    useWorkbenchStore.getState().closeESign();
    req1!.onConfirm('QA batch update', 'qa_lead_01');

    const afterSingle = useWorkbenchStore.getState().methods.find((m) => m.id === 950)!;
    expect(afterSingle.samples[0].values?.batch).toBe('B-101');
    expect(useWorkbenchStore.getState().auditLogs[0]).toMatchObject({
      action: 'EDIT_SAMPLE',
      target: 'ES_Sample_Method',
      user: 'qa_lead_01',
    });
    expect(useWorkbenchStore.getState().auditLogs[0].detail).toContain('B-101');
    expect(useWorkbenchStore.getState().auditLogs[0].detail).toContain('QA batch update');
    expect(useWorkbenchStore.getState().history[950].undo).toHaveLength(1);

    // 3. Batch paste touching protected column -> Cancel leaves table unchanged; Confirm commits in ONE Undo step
    const plan = planSampleTablePaste(afterSingle, 'Batch\nB-201\nB-202', {
      startRowIndex: 1,
      startColKey: 'batch',
      readOnly: false,
    });
    commitSamplePaste(afterSingle, plan);
    const req2 = useWorkbenchStore.getState().eSignRequest;
    expect(req2?.actionLabel).toBe('Edit protected data');
    expect(useWorkbenchStore.getState().methods.find((m) => m.id === 950)?.samples[1].values?.batch).toBeUndefined();

    useWorkbenchStore.getState().closeESign();
    req2!.onConfirm('Batch paste sign-off', 'supervisor_lab01');

    const afterPaste = useWorkbenchStore.getState().methods.find((m) => m.id === 950)!;
    expect(afterPaste.samples[1].values?.batch).toBe('B-201');
    expect(afterPaste.samples[2].values?.batch).toBe('B-202');
    expect(useWorkbenchStore.getState().history[950].undo).toHaveLength(2);
    expect(useWorkbenchStore.getState().auditLogs[0].detail).toContain('Batch paste sign-off');

    // Single Undo reverts BOTH pasted rows atomically
    useWorkbenchStore.getState().undo();
    const afterUndo = useWorkbenchStore.getState().methods.find((m) => m.id === 950)!;
    expect(afterUndo.samples[1].values?.batch).toBeUndefined();
    expect(afterUndo.samples[2].values?.batch).toBeUndefined();
    expect(afterUndo.samples[0].values?.batch).toBe('B-101');
  } finally {
    useWorkbenchStore.setState({
      methods: initialState.methods,
      openTabs: initialState.openTabs,
      activeTab: initialState.activeTab,
      history: initialState.history,
      auditLogs: initialState.auditLogs,
      eSignRequest: null,
      toast: null,
    });
  }
});
