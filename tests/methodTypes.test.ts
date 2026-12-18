import { expect, test } from 'vitest';
import { displayDuration, estimatedPoints, formatWavelengths, validateMethodRecord } from '../src/schemas/methodSchema';
import { createMethodSeed, useWorkbenchStore } from '../src/store/useWorkbenchStore';
import { calibration, fitPolynomial, rampCurve } from '../src/utils/methodCurves';

test('time drive uses elapsed seconds, instrument bounds and active analysis only', () => {
  const m = createMethodSeed({ methodType: 'TimeDrive', instrumentSubType: 'Lambda 35 Peak' });
  Object.assign(m.timeDrive, { unit: 'min', durationSeconds: 60, interval: 0.05, response: 0.05 });
  m.dataCollection.interval = 0;
  expect(estimatedPoints(m.timeDrive)).toBe(1201);
  expect(validateMethodRecord(m)).toEqual([]);
  m.instrumentSubType = 'Lambda 365';
  expect(validateMethodRecord(m).map(i => i.fieldId)).toEqual(['td-interval']);
  Object.assign(m.timeDrive, { interval: 1, response: 2, end: 61 });
  expect(validateMethodRecord(m).map(i => i.fieldId)).toEqual(['td-response', 'td-end']);
  m.timeDrive.analysis = 'None';
  expect(validateMethodRecord(m).map(i => i.fieldId)).toEqual(['td-response']);
});

test('temperature program includes waits, holds, cooling and repeats', () => {
  const m = createMethodSeed({ methodType: 'ThermalDenaturation' });
  const row = m.ramps[0];
  Object.assign(row, { wait: 1, hold: 2, rate: 2, cycles: 2 });
  expect(rampCurve(m.ramps)).toEqual([[0,25],[1,25],[36,95],[38,95],[73,25],[74,25],[109,95],[111,95]]);
  row.interval = row.tolerance;
  expect(rampCurve(m.ramps)).toEqual([]);
  expect(validateMethodRecord(m)[0].fieldId).toBe('ramp-0-tolerance');
});

test('fit respects degree, zero intercept and duplicate levels', () => {
  expect(fitPolynomial([[1,2],[1,3]], 1, false)).toBeNull();
  expect(fitPolynomial([[1,2],[2,8]], 2, true)?.[2]).toBeCloseTo(2);
  const result = fitPolynomial([[0,1],[1,10],[2,49],[3,142]], 3, false);
  [1,2,3,4].forEach((v, i) => expect(result?.[i]).toBeCloseTo(v));
});

test('calibration requires actual responses and updates after exclusions', () => {
  const m = createMethodSeed();
  expect(calibration(m).fit).toBeNull();
  m.responses = { s2: 0.1, s3: 0.5, s4: 1 };
  expect(calibration(m).fit?.r2).toBeCloseTo(1);
  m.quant.curveType = 'Quadratic';
  m.samples[1].status = 'Excluded';
  expect(calibration(m).fit).toBeNull();
  m.quant.calibrationType = 'Factor';
  expect(calibration(m).fit?.predict(100)).toBe(2);
});

test('undo and redo retain type-specific settings', () => {
  const store = useWorkbenchStore.getState;
  store().createBlankMethod({ name: 'Timing', methodType: 'TimeDrive', instrumentSubType: 'Lambda 35 Peak', folderId: 'f_stab_kin' });
  store().mutateActiveMethod(m => { m.timeDrive.durationSeconds = 120; });
  store().undo();
  expect(store().methods[0].timeDrive.durationSeconds).toBe(600);
  store().redo();
  expect(store().methods[0].timeDrive.durationSeconds).toBe(120);
});

test('single standard fits the selected level through zero and Save As can omit readings', () => {
  const store = useWorkbenchStore.getState;
  store().createBlankMethod({ name: 'Quant', methodType: 'WavelengthQuant', instrumentSubType: 'Lambda 365', folderId: 'f_stab_kin' });
  store().mutateActiveMethod(m => {
    m.quant.calibrationType = 'SingleStandard';
    m.standardLevel = 50;
    m.responses = { s3: 2 };
  });
  expect(calibration(store().methods[0]).fit?.predict(100)).toBeCloseTo(4);
  store().confirmSaveDialog({ name: 'Copy', description: '', folderId: 'f_stab_kin', isSaveAs: true, saveCalibration: false });
  expect(store().methods[0].responses).toEqual({});
  expect(store().methods[1].responses).toEqual({ s3: 2 });
});

test.each(['DissolvedSolid', 'DissolvedAndDilution'] as const)(
  '%s uses computed concentrations for existing and new standards without losing manual values', prep => {
    const m = createMethodSeed();
    m.tableFormat.prep = prep;
    const rows = m.samples.filter(row => row.type === 'Standard');
    rows[2].concentration = '';
    rows.forEach((row, i) => {
      row.values = { weight: String(10 * (i + 1)), volume: '10', taken: '1', final: '10' };
      m.responses[row.id] = i + 1;
    });
    const scale = prep === 'DissolvedSolid' ? 1 : 0.1;
    const result = calibration(m);
    expect(result.points).toHaveLength(3);
    expect(result.fit?.predict(3 * scale)).toBeCloseTo(3);
    result.standards.forEach((row, i) => {
      expect(Number(row.concentration)).toBeCloseTo((i + 1) * scale);
      expect(result.levels[i]).toBeCloseTo((i + 1) * scale);
    });
    expect(rows.map(row => row.concentration)).toEqual(['10.0', '50.0', '']);
    m.quant.calibrationType = 'SingleStandard';
    m.standardLevel = 2 * scale;
    expect(calibration(m).standards.map(row => row.id)).toEqual([rows[1].id]);
    m.quant.calibrationType = 'MultiStandard';
    rows[0].values = {};
    expect(calibration(m).fit).toBeNull();
  }
);

test('unit display preserves elapsed seconds and all rate limits tolerate conversion noise', () => {
  const m = createMethodSeed({ methodType: 'TimeDrive' });
  const t = m.timeDrive;
  Object.assign(t, { unit: 'min', durationSeconds: 2.05 * 60, end: 123, baseline: true, baselineEnd: 123 });
  expect(displayDuration(t)).toBe(2.05);
  expect(validateMethodRecord(m)).toEqual([]);
  t.analysis = 'Endpoint';
  t.endpoint = 'Manual';
  t.manual = 123;
  expect(validateMethodRecord(m)).toEqual([]);
  t.manual = 123.001;
  expect(validateMethodRecord(m).map(issue => issue.fieldId)).toEqual(['td-manual']);
  t.unit = 'h';
  t.durationSeconds = t.manual = 363;
  expect(displayDuration(t)).toBeCloseTo(363 / 3600);
  expect(validateMethodRecord(m)).toEqual([]);
  t.unit = 's';
  expect(displayDuration(t)).toBe(363);
});

test.each([
  [0, 10, ['td-duration']],
  [-600, -10, ['td-interval', 'td-duration']],
  [600, 0, ['td-interval']],
  [600, -1, ['td-interval']],
] as const)('invalid time inputs (%s, %s) suppress points and isolate field errors', (durationSeconds, interval, fields) => {
  const m = createMethodSeed({ methodType: 'TimeDrive' });
  Object.assign(m.timeDrive, { durationSeconds, interval });
  expect(estimatedPoints(m.timeDrive)).toBeNaN();
  expect(validateMethodRecord(m).map(issue => issue.fieldId)).toEqual(fields);
});

test('wavelength summaries include every value and omit the unit when empty', () => {
  expect(formatWavelengths([260, 280])).toBe('260, 280 nm');
  expect(formatWavelengths([])).toBe('—');
});
