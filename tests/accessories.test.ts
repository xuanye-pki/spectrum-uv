import { expect, test } from 'vitest';
import { createMethodSeed, useWorkbenchStore } from '../src/store/useWorkbenchStore';
import { capabilities, cellModels, syncAccessories } from '../src/utils/accessories';
import { validateMethodRecord } from '../src/schemas/methodSchema';
import { sampleIssues, updateCell } from '../src/utils/sampleTable';

test('undo and redo keep switch, columns and values in one edit', () => {
  const store = useWorkbenchStore.getState;
  store().createBlankMethod({ name: 'Tray', methodType: 'TimeDrive', instrumentSubType: 'Lambda 365', folderId: 'f_stab_kin' });
  store().mutateActiveMethod(m => { m.accessories.autoSampler = true; });
  const current = () => store().methods[0];
  expect(current().tableFormat.columns.some(c => c.key === 'asProbeDepth')).toBe(true);
  store().undo();
  expect(current().accessories.autoSampler).toBe(false);
  expect(current().tableFormat.columns.some(c => c.key === 'asProbeDepth')).toBe(false);
  store().redo();
  expect(current().accessories.autoSampler).toBe(true);
  expect(current().samples.every(row => row.values?.asProbeDepth === 'Default')).toBe(true);
});

test('Peak exposes only sampler and eight-cell changer, stirrer is exclusive to 365+', () => {
  const peak = createMethodSeed({ instrumentSubType: 'Lambda 35 Peak' });
  Object.assign(peak.accessories, { peltier: true, stirrer: true, sipper: true, cellCount: 5 });
  syncAccessories(peak);
  expect(peak.accessories).toMatchObject({ peltier: false, stirrer: false, sipper: false, cellCount: 8 });
  expect(Object.keys(capabilities).filter(model => capabilities[model as keyof typeof capabilities].available.includes('stirrer'))).toEqual(['Lambda 365+']);
});

test.each(['Lambda 365', 'Lambda 365+'] as const)('%s filters models and preserves a compatible six-cell selection', instrumentSubType => {
  const m = createMethodSeed({ instrumentSubType });
  expect(cellModels(m)).toEqual([5, 8]);
  m.accessories.cellChanger = false;
  m.accessories.peltier = true;
  syncAccessories(m);
  expect(m.accessories).toMatchObject({ cellChanger: true, cellCount: 1 });
  expect(m.samples.every(row => row.cell === '1')).toBe(true);
  expect(cellModels(m)).toEqual([1, 6]);
  const single = structuredClone(m);
  m.accessories.cellCount = 6;
  syncAccessories(m, single);
  expect(m.accessories.settings.cellChanger.positions).toEqual([1, 2, 3, 4, 5, 6]);
  syncAccessories(m, structuredClone(m));
  expect(m.accessories.cellCount).toBe(6);
  const before = structuredClone(m);
  m.accessories.cellChanger = false;
  syncAccessories(m, before);
  expect(m.accessories).toMatchObject({ cellChanger: false, cellCount: 8, peltier: false });
  expect(cellModels(m)).toEqual([5, 8]);
});

test('fixed autozero can use a physical cell excluded from the sample sequence', () => {
  const m = createMethodSeed({ instrumentSubType: 'Lambda 45' });
  Object.assign(m.accessories.settings.cellChanger, { every: false, zero: 2, positions: [1, 3] });
  syncAccessories(m);
  expect(m.accessories.settings.cellChanger.zero).toBe(2);
  expect(m.samples.every(r => ['1', '3'].includes(r.cell))).toBe(true);
  expect(validateMethodRecord(m)).toEqual([]);
});

test('direct save opens validation when an accessory error blocks saving', () => {
  const store = useWorkbenchStore.getState;
  store().createBlankMethod({ name: 'Invalid pump', methodType: 'TimeDrive', instrumentSubType: 'Lambda 365', folderId: 'f_stab_kin' });
  store().mutateActiveMethod(m => {
    m.accessories.sipper = true;
    m.accessories.settings.sipper.speed = 200;
  });
  store().setRightDockTab('visual');
  store().setRightDockOpen(false);
  store().saveCurrentMethodDirect();
  expect(store()).toMatchObject({ rightDockOpen: true, rightDockTab: 'validation', saveDialogOpen: false });
  expect(store().methods[0].dirty).toBe(true);
});

test('linked shutdown drops inactive errors and undo restores the draft', () => {
  const store = useWorkbenchStore.getState;
  store().createBlankMethod({ name: 'Linked', methodType: 'TimeDrive', instrumentSubType: 'Lambda 365', folderId: 'f_stab_kin' });
  store().mutateActiveMethod(m => {
    m.accessories.peltier = true;
    m.accessoryDrafts = { target: { key: 'peltier', raw: '300', message: 'Invalid target' } };
  });
  const issues = () => validateMethodRecord(store().methods[0]).filter(i => i.section === 'accessories');
  expect(issues()).toHaveLength(1);
  store().mutateActiveMethod(m => { m.accessories.cellChanger = false; });
  expect(issues()).toEqual([]);
  store().undo();
  expect(issues()[0].message).toBe('Invalid target');
});

test('validate effective settings, including correction span, pump and model constraints', () => {
  const m = createMethodSeed({ instrumentSubType: 'Lambda 45' });
  const errors = () => validateMethodRecord(m).filter(i => i.section === 'accessories');
  const a = m.accessories;
  a.sipper = true;
  a.settings.sipper.speed = 200;
  expect(errors()).toEqual([]);
  m.instrumentSubType = 'Lambda 365';
  expect(errors()).toHaveLength(1);
  a.sipper = false;
  a.peltier = true;
  syncAccessories(m);
  const p = a.settings.peltier;
  p.correction.interval = 61;
  expect(errors()).toEqual([]);
  p.predicted = true;
  expect(errors()[0].message).toContain('Interval');
  p.correction.interval = 0.001;
  p.correction.tolerance = 0.001;
  p.correction.rate = -1;
  expect(errors()).toEqual([]);
  p.correction.precise = true;
  expect(errors()).toHaveLength(1);
  p.correction.precise = false;
  p.correction.end = p.correction.start;
  expect(errors()[0].message).toContain('End');
  p.predicted = false;
  a.cellCount = 8;
  expect(errors()[0].message).toContain('model');
});

test('routine controller adds target only in control mode and leaves changer alone', () => {
  const m = createMethodSeed({ instrumentSubType: 'Lambda 45' });
  m.accessories.cellChanger = false;
  m.accessories.peltier = true;
  syncAccessories(m);
  expect(m.accessories.cellChanger).toBe(false);
  expect(m.samples[0].values?.targetTemp).toBe('Default');
  updateCell(m, m.samples[0].id, 'targetTemp', '101');
  expect(sampleIssues(m)[0].message).toContain('out of range');
  Object.assign(m.accessories.settings.peltier, { external: true, control: false });
  syncAccessories(m);
  expect(m.samples[0].values?.targetTemp).toBeUndefined();
  expect(m.tableFormat.columns.some(c => c.key === 'targetTemp')).toBe(false);
});

test('tray, return and pump fields follow settings without overwriting overrides or measured rows', () => {
  const m = createMethodSeed();
  m.samples[0].status = 'Completed';
  const measured = structuredClone(m.samples[0]);
  const a = m.accessories;
  a.autoSampler = a.sipper = true;
  a.settings.cellChanger.positions = [1, 3];
  syncAccessories(m);
  const row = m.samples[1];
  expect(row.cell).toBe('3');
  expect(Object.keys(row.values!)).toHaveLength(9);
  expect(row.values).toMatchObject({ asSampleCell: '3', asReturnCell: 'Rinse Port', sipperFill: 'Default' });
  updateCell(m, row.id, 'sipperFill', '9');
  Object.assign(a.settings.autoSampler, { zero: 3, flush: false });
  a.settings.sipper.fill = 12;
  syncAccessories(m);
  expect(row.values).toMatchObject({ asReturnCell: 'Original', sipperFill: '9' });
  expect(row.values?.asSampleCell).not.toBe('3');
  expect(m.tableFormat.columns.find(c => c.key === 'sipperFill')?.override?.value).toBe(12);
  expect(sampleIssues(m)).toEqual([]);
  a.autoSampler = false;
  syncAccessories(m);
  expect(row.values?.asSampleCell).toBeUndefined();
  expect(row.values?.sipperFill).toBe('9');
  expect(m.samples[0]).toEqual(measured);
});
