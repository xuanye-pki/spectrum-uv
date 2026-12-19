import { expect, test } from 'vitest';
import { displayDuration, estimateCycleTiming, estimatedPoints, formatWavelengths, validateMethodRecord } from '../src/schemas/methodSchema';
import { createMethodSeed, useWorkbenchStore } from '../src/store/useWorkbenchStore';
import { calibration, fitPolynomial, rampCurve } from '../src/utils/methodCurves';
import { buildSpectrumChartOption, computeMethodSpectra } from '../src/utils/spectrumEngine';
import { colors } from '../src/theme/designTokens';

test.each(['WavelengthProgram', 'WavelengthQuant'] as const)('%s preview tooltip follows the theme', methodType => {
  const method = createMethodSeed({ methodType });
  for (const mode of ['light', 'dark'] as const) {
    const palette = colors[mode];
    expect(buildSpectrumChartOption(method, 'acquisition', mode).tooltip).toMatchObject({
      backgroundColor: palette.surface,
      borderColor: palette.borderStrong,
      textStyle: { color: palette.onSurface },
    });
  }
});

test('cycle timing includes the last scan but no trailing wait', () => {
  const dc = createMethodSeed().dataCollection;
  Object.assign(dc, { cycleCount: 3, cycleASAP: false, cycleInterval: 40, cycleTimeUnit: 's' });
  expect(estimateCycleTiming(dc, 25)).toEqual({ totalSeconds: 105, lowerBound: false });
  dc.cycleTimeUnit = 'min';
  dc.cycleInterval = 1.5;
  expect(estimateCycleTiming(dc, 25)).toEqual({ totalSeconds: 205, lowerBound: false });
  dc.cycleInterval = 0;
  expect(estimateCycleTiming(dc, 25)).toBeNull();
  dc.cycleCount = 1;
  expect(estimateCycleTiming(dc, 25)?.totalSeconds).toBe(25);
  dc.cycleCount = 3;
  dc.cycleASAP = true;
  expect(estimateCycleTiming(dc, 6.25)).toEqual({ totalSeconds: 18.75, lowerBound: false });
  expect(estimateCycleTiming(dc, NaN)).toBeNull();
  dc.cycleCount = 1.5;
  expect(estimateCycleTiming(dc, 25)).toBeNull();
});

test.each([10, 25])('a %s second period cannot add idle time to a 25 second scan', interval => {
  const dc = createMethodSeed().dataCollection;
  Object.assign(dc, { cycleCount: 3, cycleASAP: false, cycleInterval: interval, cycleTimeUnit: 's' });
  expect(estimateCycleTiming(dc, 25)).toEqual({ totalSeconds: 75, lowerBound: true });
});

test('scan previews retain narrow ranges and never fabricate an invalid spectrum', () => {
  const method = createMethodSeed({ methodType: 'Scan' });
  Object.assign(method.dataCollection, { start: 1000, end: 1005 });
  expect(buildSpectrumChartOption(method, 'acquisition').xAxis).toMatchObject({ min: 1000, max: 1005 });
  method.dataCollection.end = 990;
  expect(computeMethodSpectra(method).raw).toEqual([]);
});

test('only scans validate the speed-dependent interval and report it once', () => {
  const method = createMethodSeed({ methodType: 'Scan', instrumentSubType: 'Lambda 35 Peak' });
  const intervals = () => validateMethodRecord(method).filter(i => i.fieldId === 'dc-interval');
  method.dataCollection.interval = 0;
  expect(intervals()).toHaveLength(1);
  method.dataCollection.interval = 0.1;
  expect(intervals()).toHaveLength(1);
  method.methodType = 'WavelengthProgram';
  expect(intervals()).toEqual([]);
});

test('save confirmation rechecks acquisition errors before writing a copy', () => {
  const store = useWorkbenchStore.getState;
  const original = store();
  try {
    const method = createMethodSeed({ methodType: 'Scan' });
    useWorkbenchStore.setState({ activeTab: method.id, methods: [method] });
    store().openSaveDialog(true);
    expect(store().saveDialogOpen).toBe(true);
    store().mutateActiveMethod(m => { m.dataCollection.end = m.dataCollection.start; });
    store().confirmSaveDialog({ name: 'Copy', description: '', folderId: method.folderId, isSaveAs: true });
    expect(store().methods).toHaveLength(1);
    expect(store().methods[0].dirty).toBe(true);
    expect(store()).toMatchObject({ saveDialogOpen: false, rightDockTab: 'validation' });
  } finally {
    useWorkbenchStore.setState(original);
  }
});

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

test('method input errors point to individual controls and skip inactive expiration', () => {
  const method = createMethodSeed({ methodType: 'ScanningQuant' });
  method.correction.neverExpire = false;
  method.expirationDraft = '';
  method.quantDrafts = { signalEnd: '', stdTolLimit: '-2', basePoint2: '185' };
  method.quant.componentName = '  ';
  const fields = () => validateMethodRecord(method).map(issue => issue.fieldId);
  expect(fields()).toEqual(expect.arrayContaining([
    'baseline-expiration', 'q-sig-end', 'q-std-tol', 'q-base-2', 'q-component',
  ]));
  method.correction.neverExpire = true;
  expect(fields()).not.toContain('baseline-expiration');
  method.correction.neverExpire = false;
  method.dataCollection.ordinateType = 'E1';
  expect(fields()).not.toContain('baseline-expiration');
});
