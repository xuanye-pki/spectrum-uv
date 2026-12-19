import { describe, expect, it } from 'vitest';
import {
  createMethodSeed,
  getValidationIssuesWithPendingDraft,
  makeEquationVarDraftKey,
  useWorkbenchStore,
} from '@/store/useWorkbenchStore';
import { validateMethodRecord } from '@/schemas/methodSchema';
import type { ReferenceSpectrumRecord } from '@/schemas/processingSchema';
import {
  analyzeEquationTargetTable,
  buildEquationStudioShadowMethod,
  buildEquationVariables,
  createDefaultProcessStep,
  duplicateProcessStep,
  findDownstreamEquationDependents,
  getAllowedProcessTypes,
  getProcessingTabsForMethod,
  inferEquationTargetTable,
  makeUniqueSpectrumName,
  parseTwoColumnSpectrumText,
  processingIssues,
  resolveStepContext,
  syncEquationColumns,
  validateEquationStudioApply,
} from '@/utils/processingChain';
import {
  bracketEdit,
  EQUATION_FUNCTIONS,
  evaluateConditionRule,
  evaluateEquationPreview,
  extractReferencedSpectrumNames,
  getActiveFunctionHint,
  getEquationCompletions,
  renameEquationReferences,
  validateEquationSyntax,
} from '@/utils/equationEngine';
import {
  buildReferenceSpectrumChartOption,
  buildSpectrumChartOption,
  computeEquationPreviewRows,
  computeMethodSpectra,
  executeProcessingPipeline,
  resampleLinear,
  resolveReferenceSpectrumPoints,
  resolveReferenceYs,
} from '@/utils/spectrumEngine';
import {
  collectReservedVariableMap,
  REFERENCE_SPECTRUM_LIBRARY,
} from '@/utils/processingChain';
import { evaluateEquationDetailed, interpolateSpectrumY } from '@/utils/equationEngine';

describe('UV-Touch processing method-type & dual-chain parity', () => {
  it('maps pre/post tabs and allowed operators identically to UV-Touch for all 6 method types', () => {
    expect(getProcessingTabsForMethod('Scan').map((t) => [t.chain, t.label])).toEqual([
      ['preProcessChain', 'Processing'],
    ]);
    expect(getAllowedProcessTypes('Scan', 'preProcessChain')).toHaveLength(10);

    expect(getProcessingTabsForMethod('ScanningQuant').map((t) => [t.chain, t.label])).toEqual([
      ['preProcessChain', 'Pre-Processing'],
      ['postProcessChain', 'Post-Processing'],
    ]);
    const sqPre = getAllowedProcessTypes('ScanningQuant', 'preProcessChain');
    expect(sqPre).toHaveLength(7);
    expect(sqPre).not.toContain('ConvertX');
    expect(sqPre).not.toContain('Interpolate');
    expect(sqPre).not.toContain('PeakTable');
    expect(getAllowedProcessTypes('ScanningQuant', 'postProcessChain')).toEqual(['Equation']);

    expect(getProcessingTabsForMethod('WavelengthProgram').map((t) => t.chain)).toEqual(['preProcessChain']);
    expect(getAllowedProcessTypes('WavelengthProgram', 'preProcessChain')).toEqual(['Equation']);

    expect(getProcessingTabsForMethod('WavelengthQuant').map((t) => [t.chain, t.label])).toEqual([
      ['postProcessChain', 'Processing'],
    ]);
    expect(getAllowedProcessTypes('WavelengthQuant', 'postProcessChain')).toEqual(['Equation']);

    expect(getProcessingTabsForMethod('TimeDrive').map((t) => t.chain)).toEqual([
      'preProcessChain',
      'postProcessChain',
    ]);
    expect(getAllowedProcessTypes('TimeDrive', 'preProcessChain')).not.toContain('Difference');
    expect(getAllowedProcessTypes('TimeDrive', 'preProcessChain')).toHaveLength(9);

    expect(getProcessingTabsForMethod('ThermalDenaturation').map((t) => t.chain)).toEqual(['preProcessChain']);
    expect(getAllowedProcessTypes('ThermalDenaturation', 'preProcessChain')).not.toContain('ConvertX');
    expect(getAllowedProcessTypes('ThermalDenaturation', 'preProcessChain')).toHaveLength(9);
  });

  it('propagates ConvertX and ConvertY units and converted X ranges to downstream steps', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;
    m.dataCollection.ordinateType = 'Absorbance';

    const convertX = createDefaultProcessStep('ConvertX', m, 'preProcessChain', 0);
    if (convertX.type === 'ConvertX') convertX.params.abscissa = 'cm-1';
    const convertY = createDefaultProcessStep('ConvertY', m, 'preProcessChain', 1);
    if (convertY.type === 'ConvertY') convertY.params.ordinate = '%T';
    const smooth = createDefaultProcessStep('Smooth', m, 'preProcessChain', 2);

    m.preProcessChain = [convertX, convertY, smooth];

    const ctxAfter = resolveStepContext(m, 'preProcessChain', 2);
    expect(ctxAfter.xUnit).toBe('cm-1');
    expect(ctxAfter.yUnit).toBe('%T');
    expect(ctxAfter.xRange[0]).toBe(25000);
    expect(ctxAfter.xRange[1]).toBe(50000);
  });
});

describe('P1 Correctness regressions (AST, named spectra, pipeline order, disabled deps, references)', () => {
  it('rejects malformed expressions like "1 2", "1+", wrong arity, and bare spectrum roots', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const vars = buildEquationVariables(m, 'postProcessChain', 0);

    expect(validateEquationSyntax('1 2', vars).length).toBeGreaterThan(0);
    expect(validateEquationSyntax('1+', vars).length).toBeGreaterThan(0);
    expect(validateEquationSyntax('Yval([All])', vars).length).toBeGreaterThan(0);
    expect(validateEquationSyntax('[All]', vars).length).toBeGreaterThan(0);

    const ctx = { spectrum: [{ x: 260, y: 0.5 }], numericVars: {} };
    expect(evaluateEquationPreview('1 2', ctx)).toBeNull();
    expect(evaluateEquationPreview('1+', ctx)).toBeNull();
  });

  it('distinguishes [Sample] vs [Blank] spectra and resolves numeric sub-column variables', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const eq = createDefaultProcessStep('Equation', m, 'postProcessChain', 0);
    if (eq.type === 'Equation') {
      eq.params.name = 'BlankSubtracted';
      eq.params.variableName = 'BlankSubtracted';
      eq.params.content = 'Yval([Sample], 260) - Yval([Blank], 260)';
      eq.params.equationResult.columnName = 'BlankSubtracted';
    }
    const eqStd = createDefaultProcessStep('Equation', m, 'postProcessChain', 1);
    if (eqStd.type === 'Equation') {
      eqStd.params.name = 'StdMeanConc';
      eqStd.params.variableName = 'StdMeanConc';
      eqStd.params.content = 'Mean([Concentration.Standard])';
      eqStd.params.equationResult.columnName = 'StdMeanConc';
    }
    const eqStdRow = createDefaultProcessStep('Equation', m, 'postProcessChain', 2);
    if (eqStdRow.type === 'Equation') {
      eqStdRow.params.name = 'StdRowConc';
      eqStdRow.params.variableName = 'StdRowConc';
      eqStdRow.params.content = '[Concentration.Standard]';
      eqStdRow.params.equationResult.columnName = 'StdRowConc';
    }
    m.postProcessChain = [eq, eqStd, eqStdRow];

    const rows = computeEquationPreviewRows(m, 'postProcessChain');
    const sampleRow = rows.find((r) => r.sampleType === 'Sample');
    const stdRow = rows.find((r) => r.sampleType === 'Standard');
    expect(sampleRow).toBeDefined();
    expect(stdRow).toBeDefined();
    expect(sampleRow!.equations[0].rawNumber).not.toBeNull();
    expect(sampleRow!.equations[0].rawNumber!).toBeGreaterThan(0.2);

    // Mean([Concentration.Standard]) resolves to exact mean of 10, 50, 100 = 53.3333...
    expect(sampleRow!.equations[1].rawNumber).toBeCloseTo(53.3333, 2);
    // Bare [Concentration.Standard] returns per-row scalar on Standard rows and null on non-Standard rows
    expect(stdRow!.equations[2].rawNumber).toBeCloseTo(10, 4);
    expect(sampleRow!.equations[2].rawNumber).toBeNull();
  });

  it('executes equations strictly in pipeline order and applies upToStepId to equations', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;

    const eq1 = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eq1.type === 'Equation') {
      eq1.params.name = 'PeakA';
      eq1.params.variableName = 'PeakA';
      eq1.params.content = 'Ymax([All])';
      eq1.params.equationResult.columnName = 'PeakA';
    }
    const convY = createDefaultProcessStep('ConvertY', m, 'preProcessChain', 1);
    if (convY.type === 'ConvertY') convY.params.ordinate = '%T';

    const eq2 = createDefaultProcessStep('Equation', m, 'preProcessChain', 2);
    if (eq2.type === 'Equation') {
      eq2.params.name = 'PeakT';
      eq2.params.variableName = 'PeakT';
      eq2.params.content = 'Ymax([All])';
      eq2.params.equationResult.columnName = 'PeakT';
    }

    m.preProcessChain = [eq1];
    const withoutConv = executeProcessingPipeline(m, 'preProcessChain');
    const peakABefore = withoutConv.equationRows[4].equations[0].rawNumber!;

    m.preProcessChain = [eq1, convY, eq2];
    const withConv = executeProcessingPipeline(m, 'preProcessChain');
    const peakAAfter = withConv.equationRows[4].equations[0].rawNumber!;
    const peakTAfter = withConv.equationRows[4].equations[1].rawNumber!;

    // Appending ConvertY AFTER eq1 must NOT alter eq1's Absorbance result
    expect(peakAAfter).toBeCloseTo(peakABefore, 5);
    expect(peakAAfter).toBeLessThan(2);
    // eq2 placed AFTER ConvertY sees %T (0..100)
    expect(peakTAfter).toBeGreaterThan(10);

    // upToStepId stops before eq2
    const upToEq1 = executeProcessingPipeline(m, 'preProcessChain', { upToStepId: eq1.id });
    expect(upToEq1.equationRows[4].equations).toHaveLength(1);
    expect(upToEq1.yUnit).toBe('A');
  });

  it('flags disabled upstream equation dependencies and drops disabled equation columns', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    const eq1 = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eq1.type === 'Equation') {
      eq1.params.name = 'Eq1';
      eq1.params.variableName = 'Eq1';
      eq1.params.content = 'Yval([All], 260)';
      eq1.params.equationResult.columnName = 'Eq1_Col';
    }
    const eq2 = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (eq2.type === 'Equation') {
      eq2.params.name = 'Eq2';
      eq2.params.variableName = 'Eq2';
      eq2.params.content = '[Eq1] + 1';
      eq2.params.equationResult.columnName = 'Eq2_Col';
    }
    m.preProcessChain = [eq1, eq2];
    syncEquationColumns(m);
    expect(processingIssues(m)).toHaveLength(0);
    expect(findDownstreamEquationDependents(m, 'preProcessChain', eq1.id).map((d) => d.id)).toEqual([eq2.id]);

    // Disable eq1 -> eq2 immediately fails validation and eq1 column is removed
    eq1.enabled = false;
    syncEquationColumns(m);
    expect(m.tableFormat.columns.some((c) => c.name === 'Eq1_Col')).toBe(false);
    expect(m.tableFormat.columns.some((c) => c.name === 'Eq2_Col')).toBe(true);
    expect(processingIssues(m).some((i) => i.message.includes('disabled step'))).toBe(true);
  });

  it('uses the exact imported reference spectrum points during Arithmetic and Difference execution', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;

    const customRef: ReferenceSpectrumRecord = {
      id: 'ref_custom_flat_05',
      name: 'Flat_0.5A.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      rangeLabel: '200 – 400 nm',
      ordinate: 'A',
      capturedAt: '2026-12-19 09:00',
      simulated: false,
      profile: 'blank',
      points: [
        { x: 200, y: 0.5 },
        { x: 400, y: 0.5 },
      ],
    };

    const diff = createDefaultProcessStep('Difference', m, 'preProcessChain', 0);
    if (diff.type === 'Difference') {
      diff.params.referenceId = customRef.id;
      diff.params.referenceName = customRef.name;
      diff.params.autoFactor = false;
      diff.params.factor = 1.0;
    }
    m.preProcessChain = [diff];

    const out = computeMethodSpectra(m, { referenceSpectra: [customRef] });
    // Every point should equal raw - 0.5 exactly (not raw - blank profile)
    expect(out.processed[0].y).toBeCloseTo(out.raw[0].y - 0.5, 4);
    expect(out.processed[70].y).toBeCloseTo(out.raw[70].y - 0.5, 4);
  });
});

describe('All 47 Equation functions, resampling boundaries & validation', () => {
  it('evaluates all 10 previously missing functions cleanly in addition to core functions', () => {
    expect(EQUATION_FUNCTIONS).toHaveLength(47);
    const linearSpec = [
      { x: 200, y: 0.2 },
      { x: 250, y: 0.4 },
      { x: 300, y: 0.6 },
      { x: 350, y: 0.8 },
    ];
    const blankSpec = [
      { x: 200, y: 0.1 },
      { x: 250, y: 0.2 },
      { x: 300, y: 0.3 },
      { x: 350, y: 0.4 },
    ];
    const ctx = {
      spectrum: linearSpec,
      spectraByVar: { All: linearSpec, Sample: linearSpec, Blank: blankSpec },
      numericVars: {},
      numericVectors: { Conc: [10, 20, 30, 40] },
      metadata: { slit: 1.0 },
    };

    expect(evaluateEquationPreview('XVal([All], 0.5, 200, 350)', ctx)).toBeCloseTo(275, 2);
    expect(evaluateEquationPreview('YShift([All], 275, 50)', ctx)).toBeCloseTo(0.5, 2);
    expect(evaluateEquationPreview('Trend([All], 200, 350)', ctx)).toBeCloseTo(0.004, 4);
    expect(evaluateEquationPreview('RCoeff([All], 200, 350)', ctx)).toBeCloseTo(1.0, 4);
    expect(evaluateEquationPreview('Correl([Sample], [Blank])', ctx)).toBeCloseTo(1.0, 4);
    expect(evaluateEquationPreview('Gradient([Blank], [Sample])', ctx)).toBeCloseTo(2.0, 4);
    expect(evaluateEquationPreview('Index([Conc], 3)', ctx)).toBe(30);
    expect(evaluateEquationPreview('MetaD([All], "slit")', ctx)).toBe(1.0);
    expect(evaluateEquationPreview('Tcalc([All], 400, 800, 1.5, 3, 0)', ctx)).toBeCloseTo(0.8, 3);
    expect(evaluateEquationPreview('Ri([All], 400, 800, 0.8, 3, 0)', ctx)).toBeCloseTo(1.5, 3);

    const hint = getActiveFunctionHint('Area([All], 250, 270)', 'Area([All], 250'.length);
    expect(hint?.fn.name).toBe('Area');
    expect(hint?.parameterIndex).toBe(1);
  });

  it('keeps resampleLinear strictly monotonic and within [lo, hi] even when delta > span', () => {
    const pts = [
      { x: 200, y: 0.2 },
      { x: 200.5, y: 0.3 },
      { x: 201, y: 0.4 },
    ];
    const resampled = resampleLinear(pts, 200, 201, 5);
    expect(resampled.map((p) => p.x)).toEqual([200, 201]);

    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;
    const interp = createDefaultProcessStep('Interpolate', m, 'preProcessChain', 0);
    if (interp.type === 'Interpolate') {
      interp.params.start = 200;
      interp.params.end = 201;
      interp.params.delta = 5;
    }
    m.preProcessChain = [interp];
    expect(processingIssues(m).some((i) => i.message.includes('exceeds range span'))).toBe(true);
  });

  it('supports bracket pairing, variable scoping, rename propagation, conditional tones & validation', () => {
    expect(bracketEdit('[', 'Yval(', { start: 5, end: 5 })).toEqual({ start: 5, end: 5, text: '[]', caret: 6 });

    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const postVars = buildEquationVariables(m, 'postProcessChain', 0);
    expect(postVars.some((v) => v.name === 'Quant.Concentration' && v.available)).toBe(true);
    expect(postVars.some((v) => v.name === 'Concentration.Control' && v.available)).toBe(true);
    expect(postVars.some((v) => v.name === 'Concentration.Blank' && v.available)).toBe(true);

    const preVars = buildEquationVariables(m, 'preProcessChain', 0);
    expect(preVars.some((v) => v.name === 'Quant.Concentration' && v.available)).toBe(false);

    const varItems = getEquationCompletions('Yval([Al', { start: 8, end: 8 }, postVars);
    expect(varItems.some((c) => c.text === '[All]')).toBe(true);

    const preEq = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (preEq.type === 'Equation') {
      preEq.params.name = 'BaseRatio';
      preEq.params.variableName = 'BaseRatio';
      preEq.params.content = 'Yval([All], 260)';
    }
    m.preProcessChain.unshift(preEq);
    const postEq = m.postProcessChain[0];
    if (postEq.type === 'Equation') {
      postEq.params.content = '[BaseRatio] * 2';
      postEq.params.condition.condition = 'BaseRatio';
    }
    const count = renameEquationReferences(m, 'BaseRatio', 'A260_Raw', 'preProcessChain', preEq.id);
    expect(count).toBe(2);

    const fmt = evaluateConditionRule(
      {
        condition: 'Ratio',
        operator: 'Between',
        value1: '1.8',
        value2: '2.0',
        trueAction: { actionType: 'AddText', extra: '(Pass)', applyToRow: false, fillColor: 'positive' },
        falseAction: { actionType: 'ReplaceWithText', extra: 'FAIL', applyToRow: true, fillColor: 'negative' },
      },
      '1.92',
      { Ratio: 1.92 }
    );
    expect(fmt.matched).toBe(true);
    expect(fmt.fillTone).toBe('positive');
    expect(fmt.displayText).toBe('1.92 (Pass)');

    // Singleton PeakTable & invalid ConvertY
    const scanM = createMethodSeed({ methodType: 'Scan' });
    scanM.preProcessChain.push(createDefaultProcessStep('PeakTable', scanM, 'preProcessChain', scanM.preProcessChain.length));
    expect(processingIssues(scanM).some((i) => i.message.includes('Only one Peak Table'))).toBe(true);

    const convY = createDefaultProcessStep('ConvertY', scanM, 'preProcessChain', 0);
    if (convY.type === 'ConvertY') convY.params.ordinate = 'K-M';
    scanM.preProcessChain.unshift(convY);
    expect(validateMethodRecord(scanM).some((i) => i.message.includes('Cannot convert from A to K-M'))).toBe(true);
  });

  it('binds reference spectra by spectrumId across same-name records and rejects unavailable references without blank fallback', () => {
    const ref1: ReferenceSpectrumRecord = {
      id: 'ref_dup_1',
      name: 'ref.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      rangeLabel: '200 – 400 nm',
      ordinate: 'A',
      capturedAt: '2026-12-19 10:00',
      simulated: false,
      profile: 'solvent',
      points: [
        { x: 200, y: 1 },
        { x: 400, y: 1 },
      ],
    };
    const ref2: ReferenceSpectrumRecord = {
      ...ref1,
      id: 'ref_dup_2',
      points: [
        { x: 200, y: 2 },
        { x: 400, y: 2 },
      ],
    };
    const dupLib = [ref1, ref2];

    expect(makeUniqueSpectrumName('ref.csv', [ref1])).toBe('ref (2).csv');

    // Bound by spectrumId -> must resolve ref_dup_2 (y = 2), NOT ref_dup_1 (y = 1)
    const m = createMethodSeed({ methodType: 'Scan' });
    const eq = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eq.type === 'Equation') {
      eq.params.name = 'RefCheck';
      eq.params.variableName = 'RefCheck';
      eq.params.content = 'Yval("ref.csv", 260)';
      eq.params.spectra = [{ spectrumId: 'ref_dup_2', name: 'ref.csv', source: 'ImportedFile' }];
    }
    m.preProcessChain = [eq];
    expect(processingIssues(m, dupLib)).toEqual([]);
    const boundRes = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: dupLib });
    expect(boundRes.equationRows[0].equations[0].rawNumber).toBeCloseTo(2, 4);

    // Unbound duplicate name -> ambiguous diagnostic & null result
    if (eq.type === 'Equation') eq.params.spectra = [];
    expect(processingIssues(m, dupLib).some((i) => i.message.includes('Multiple reference spectra'))).toBe(true);
    const ambRes = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: dupLib });
    expect(ambRes.equationRows[0].equations[0].rawNumber).toBeNull();

    // Missing reference spectrum must return null (NEVER silent blank fallback) and block pipeline
    expect(resolveReferenceYs([200, 260, 400], 'ref_deleted_id', 'ghost.csv', dupLib)).toBeNull();

    const diff = createDefaultProcessStep('Difference', m, 'preProcessChain', 0);
    if (diff.type === 'Difference') {
      diff.params.referenceId = 'ref_deleted_id';
      diff.params.referenceName = 'ghost.csv';
    }
    const downstreamEq = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (downstreamEq.type === 'Equation') {
      downstreamEq.params.name = 'AfterDiff';
      downstreamEq.params.variableName = 'AfterDiff';
      downstreamEq.params.content = 'Ymax([All])';
    }
    m.preProcessChain = [diff, downstreamEq];
    expect(processingIssues(m, dupLib).some((i) => i.message.includes('Reference spectrum unavailable'))).toBe(true);
    const halted = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: dupLib });
    expect(halted.stepErrors.some((e) => e.message.includes('Reference spectrum unavailable'))).toBe(true);
    expect(halted.equationRows[0].equations[0].rawNumber).toBeNull();
  });

  it('strictly rejects missing values, invalid numbers, and duplicate abscissa in CSV spectrum import', () => {
    const missing = parseTwoColumnSpectrumText('x,y\n200,\n400,\n');
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.error).toContain('missing numeric value');

    const badNum = parseTwoColumnSpectrumText('x,y\n200,0.5\n300,NaN\n');
    expect(badNum.ok).toBe(false);

    const dupX = parseTwoColumnSpectrumText('200,0.5\n200,0.6\n300,0.7\n');
    expect(dupX.ok).toBe(false);
    if (!dupX.ok) expect(dupX.error).toContain('duplicate abscissa');

    const tooFew = parseTwoColumnSpectrumText('x,y\n200,0.5\n');
    expect(tooFew.ok).toBe(false);

    const valid = parseTwoColumnSpectrumText('# comment\nWavelength,Absorbance\n400,0.12\n200,0.85\n300,0.44\n');
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.points).toEqual([
        { x: 200, y: 0.85 },
        { x: 300, y: 0.44 },
        { x: 400, y: 0.12 },
      ]);
    }
  });

  it('evaluates Yval from processed continuous spectrum in Scan mode even when wavelengths array is populated', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    // Reproduce the default leftover discrete wavelengths array on a Scan method
    m.dataCollection.wavelengths = [260, 280, 320];

    const eq = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eq.type === 'Equation') {
      eq.params.name = 'Y260';
      eq.params.variableName = 'Y260';
      eq.params.content = 'Yval([All], 260)';
    }
    m.preProcessChain = [eq];
    const beforeConv = executeProcessingPipeline(m, 'preProcessChain').equationRows[0].equations[0].rawNumber;

    const convY = createDefaultProcessStep('ConvertY', m, 'preProcessChain', 0);
    if (convY.type === 'ConvertY') convY.params.ordinate = '%T';
    m.preProcessChain = [convY, eq];
    const afterConv = executeProcessingPipeline(m, 'preProcessChain').equationRows[0].equations[0].rawNumber;

    expect(beforeConv).not.toBeNull();
    expect(afterConv).not.toBeNull();
    // Absorbance (~0.01-1.0) converted to %T must jump into the ~10-100 %T range
    expect(afterConv!).toBeGreaterThan(10);
    expect(Math.abs(afterConv! - beforeConv!)).toBeGreaterThan(5);
  });

  it('infers all 8 UV-Touch target tables plus Pending from AST & variable metadata and marks non-previewable replicate vars', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    m.tableFormat.prep = 'DissolvedSolid';
    m.tableFormat.replicates = 2;
    m.tableFormat.mode = 'Replicates';

    const vars = buildEquationVariables(m, 'postProcessChain', 0);
    expect(vars.find((v) => v.name === 'Replicates')?.previewSupported).toBe(false);
    expect(vars.find((v) => v.name === 'Factor.Replicate1')?.previewSupported).toBe(false);
    expect(vars.find((v) => v.name === 'All')?.previewSupported).toBe(true);

    // All 8 UV-Touch target tables
    expect(inferEquationTargetTable('[Factor.Sample] * 2', vars)).toBe('Sample');
    expect(inferEquationTargetTable('[Concentration.Standard]', vars)).toBe('Standard');
    expect(inferEquationTargetTable('[Factor.Replicate1]', vars)).toBe('SampleReplicate');
    expect(inferEquationTargetTable('[Concentration.Standard Replicates]', vars)).toBe('StandardReplicate');
    expect(inferEquationTargetTable('Yval([All], 260)', vars)).toBe('SampleResult');
    expect(inferEquationTargetTable('Yval([Standard], 260)', vars)).toBe('StandardResult');
    expect(inferEquationTargetTable('Mean([Concentration.Sample])', vars)).toBe('SampleCustom');
    expect(inferEquationTargetTable('Mean([Concentration.Standard])', vars)).toBe('StandardCustom');

    // Measurements mode (mode === 'Measurements')
    m.tableFormat.mode = 'Measurements';
    const measVars = buildEquationVariables(m, 'postProcessChain', 0);
    expect(inferEquationTargetTable('[Factor.Measurements]', measVars)).toBe('SampleReplicate');

    // Indirect equation target table propagation
    const eq1 = createDefaultProcessStep('Equation', m, 'postProcessChain', 0);
    if (eq1.type === 'Equation') {
      eq1.params.name = 'StdSignal';
      eq1.params.variableName = 'StdSignal';
      eq1.params.content = 'Yval([Standard], 260)';
    }
    const eq2 = createDefaultProcessStep('Equation', m, 'postProcessChain', 1);
    if (eq2.type === 'Equation') {
      eq2.params.name = 'StdDoubled';
      eq2.params.variableName = 'StdDoubled';
      eq2.params.content = '[StdSignal] * 2';
    }
    m.postProcessChain = [eq1, eq2];
    syncEquationColumns(m);
    if (eq1.type === 'Equation' && eq2.type === 'Equation') {
      expect(eq1.params.targetTable).toBe('StandardResult');
      expect(eq2.params.targetTable).toBe('StandardResult');
    }

    // Incompatible mixed scopes and invalid expressions -> Pending + validation error
    expect(inferEquationTargetTable('[Concentration.Standard] + [Factor.Sample]', vars)).toBe('Pending');
    expect(analyzeEquationTargetTable('[Concentration.Standard] + [Factor.Sample]', vars).conflictReason).toBeTruthy();
    expect(inferEquationTargetTable('1+', vars)).toBe('Pending');

    // Replicate1 (vector) vs Replicates (nestedVector) aggregation granularity
    expect(inferEquationTargetTable('Mean([Factor.Replicate1])', vars)).toBe('SampleCustom');
    expect(inferEquationTargetTable('Mean([Factor.Replicates])', vars)).toBe('SampleReplicate');
    expect(inferEquationTargetTable('Mean(Mean([Factor.Replicates]))', vars)).toBe('SampleCustom');
    expect(inferEquationTargetTable('Mean([Concentration.Standard Replicate1])', vars)).toBe('StandardCustom');
    expect(inferEquationTargetTable('Mean([Concentration.Standard Replicates])', vars)).toBe('StandardReplicate');
    expect(inferEquationTargetTable('Mean(Mean([Concentration.Standard Replicates]))', vars)).toBe('StandardCustom');
  });

  it('preserves raw reference spectrum narrow peaks without resampling and rejects out-of-range queries', () => {
    const narrowRef: ReferenceSpectrumRecord = {
      id: 'ref_narrow_peak',
      name: 'n.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      rangeLabel: '200 – 400 nm',
      ordinate: 'A',
      capturedAt: '2026-12-19 10:20',
      simulated: false,
      profile: 'solvent',
      points: [
        { x: 200, y: 0 },
        { x: 260.9, y: 0 },
        { x: 261, y: 1 },
        { x: 261.1, y: 0 },
        { x: 400, y: 0 },
      ],
    };

    const m = createMethodSeed({ methodType: 'Scan' });
    const eqPeak = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eqPeak.type === 'Equation') {
      eqPeak.params.name = 'NarrowPeak';
      eqPeak.params.variableName = 'NarrowPeak';
      eqPeak.params.content = 'Yval("n.csv", 261)';
      eqPeak.params.equationResult.columnName = 'NarrowPeak';
      eqPeak.params.spectra = [{ spectrumId: narrowRef.id, name: 'n.csv', source: 'ImportedFile' }];
    }
    const eqOor = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (eqOor.type === 'Equation') {
      eqOor.params.name = 'OutOfRange';
      eqOor.params.variableName = 'OutOfRange';
      eqOor.params.content = 'Yval("n.csv", 500)';
      eqOor.params.equationResult.columnName = 'OutOfRange';
      eqOor.params.spectra = [{ spectrumId: narrowRef.id, name: 'n.csv', source: 'ImportedFile' }];
    }
    m.preProcessChain = [eqPeak, eqOor];

    expect(processingIssues(m, [narrowRef])).toEqual([]);
    const res = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: [narrowRef] });
    expect(res.equationRows[0].equations[0].rawNumber).toBeCloseTo(1, 5);
    expect(res.equationRows[0].equations[1].rawNumber).toBeNull();

    // Unit mismatch & X-range mismatch on Difference must fail validation and block downstream
    const pctTRef: ReferenceSpectrumRecord = { ...narrowRef, id: 'ref_pct_t', name: 't.csv', ordinate: '%T' };
    const shortRangeRef: ReferenceSpectrumRecord = {
      ...narrowRef,
      id: 'ref_short',
      name: 'short.csv',
      points: [
        { x: 250, y: 0.1 },
        { x: 350, y: 0.2 },
      ],
    };
    const mUnit = createMethodSeed({ methodType: 'Scan' });
    mUnit.dataCollection.start = 200;
    mUnit.dataCollection.end = 400;
    const diffUnit = createDefaultProcessStep('Difference', mUnit, 'preProcessChain', 0);
    if (diffUnit.type === 'Difference') {
      diffUnit.params.referenceId = pctTRef.id;
      diffUnit.params.referenceName = pctTRef.name;
    }
    mUnit.preProcessChain = [diffUnit];
    expect(processingIssues(mUnit, [pctTRef]).some((i) => i.message.includes('incompatible with current ordinate'))).toBe(true);
    expect(executeProcessingPipeline(mUnit, 'preProcessChain', { referenceSpectra: [pctTRef] }).stepErrors.length).toBe(1);

    if (diffUnit.type === 'Difference') {
      diffUnit.params.referenceId = shortRangeRef.id;
      diffUnit.params.referenceName = shortRangeRef.name;
    }
    expect(processingIssues(mUnit, [shortRangeRef]).some((i) => i.message.includes('does not cover'))).toBe(true);
    expect(executeProcessingPipeline(mUnit, 'preProcessChain', { referenceSpectra: [shortRangeRef] }).stepErrors.length).toBe(1);
  });

  it('computes exact vector statistics (Mean, SD, RMS) and includes all rows beyond the 8-row preview slice', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.samples = [
      { id: 'r1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 6, cell: '1', status: 'Pending', description: '', comments: '' },
      { id: 'r2', sampleId: 'S2', type: 'Sample', concentration: '', factor: 7, cell: '2', status: 'Pending', description: '', comments: '' },
      { id: 'r3', sampleId: 'B1', type: 'Blank', concentration: '', factor: 1, cell: '3', status: 'Pending', description: '', comments: '' },
    ];
    const mkEq = (idx: number, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
      }
      return s;
    };
    m.preProcessChain = [
      mkEq(0, 'MeanF', 'Mean([Factor.Sample])'),
      mkEq(1, 'SdF', 'SD([Factor.Sample])'),
      mkEq(2, 'RmsF', 'RMS([Factor.Sample])'),
    ];
    const res = executeProcessingPipeline(m, 'preProcessChain');
    expect(res.equationRows[0].equations[0].rawNumber).toBeCloseTo(6.5, 5);
    expect(res.equationRows[0].equations[1].rawNumber).toBeCloseTo(0.707107, 5);
    expect(res.equationRows[0].equations[2].rawNumber).toBeCloseTo(6.519202, 5);

    // 9 samples: [1,1,1,1,1,1,1,1,10] -> exact mean = 18 / 9 = 2 (NOT 1 from 8-row truncation)
    const m9 = createMethodSeed({ methodType: 'Scan' });
    m9.samples = Array.from({ length: 9 }, (_, i) => ({
      id: `s_${i + 1}`,
      sampleId: `Sample_${i + 1}`,
      type: 'Sample' as const,
      concentration: '',
      factor: i === 8 ? 10 : 1,
      cell: String(i + 1),
      status: 'Pending' as const,
      description: '',
      comments: '',
    }));
    m9.preProcessChain = [
      mkEq(0, 'MeanAll9', 'Mean([Factor.Sample])'),
      mkEq(1, 'NinthSpec', 'Yval([Sample_9.Sample], 260)'),
    ];
    const res9 = executeProcessingPipeline(m9, 'preProcessChain');
    expect(res9.equationRows).toHaveLength(9);
    expect(res9.equationRows[0].equations[0].rawNumber).toBeCloseTo(2, 5);
    expect(res9.equationRows[0].equations[1].rawNumber).not.toBeNull();
  });

  it('blocks variable name shadowing, unselected/mismatched reference spectra, non-A CSV headers, and handles AST case-insensitive rename', () => {
    // 1. Variable name conflict with sample column "Factor"
    const mShadow = createMethodSeed({ methodType: 'Scan' });
    mShadow.samples = [
      { id: 'r1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 2, cell: '1', status: 'Pending', description: '', comments: '' },
    ];
    const eqShadow = createDefaultProcessStep('Equation', mShadow, 'preProcessChain', 0);
    if (eqShadow.type === 'Equation') {
      eqShadow.params.name = 'OverrideFactor';
      eqShadow.params.variableName = 'Factor';
      eqShadow.params.content = '99';
      eqShadow.params.equationResult.columnName = 'OverrideFactor';
    }
    const eqUse = createDefaultProcessStep('Equation', mShadow, 'preProcessChain', 1);
    if (eqUse.type === 'Equation') {
      eqUse.params.name = 'Doubled';
      eqUse.params.variableName = 'Doubled';
      eqUse.params.content = '[Factor] * 2';
      eqUse.params.equationResult.columnName = 'Doubled';
    }
    mShadow.preProcessChain = [eqShadow, eqUse];
    expect(processingIssues(mShadow).some((i) => i.message.includes('conflicts with Sample Columns'))).toBe(true);
    // Runtime defense-in-depth: sample Factor (2 * 2 = 4) must not be shadowed to 198
    const shadowRes = executeProcessingPipeline(mShadow, 'preProcessChain');
    expect(shadowRes.equationRows[0].equations[1].rawNumber).toBeCloseTo(4, 5);

    // 2. Unselected reference spectrum in Difference must halt downstream equation
    const mEmptyRef = createMethodSeed({ methodType: 'Scan' });
    const diffEmpty = createDefaultProcessStep('Difference', mEmptyRef, 'preProcessChain', 0);
    if (diffEmpty.type === 'Difference') {
      diffEmpty.params.referenceId = null;
      diffEmpty.params.referenceName = '';
    }
    const afterEmpty = createDefaultProcessStep('Equation', mEmptyRef, 'preProcessChain', 1);
    if (afterEmpty.type === 'Equation') {
      afterEmpty.params.name = 'AfterEmptyDiff';
      afterEmpty.params.variableName = 'AfterEmptyDiff';
      afterEmpty.params.content = 'Yval([All], 260)';
    }
    mEmptyRef.preProcessChain = [diffEmpty, afterEmpty];
    expect(processingIssues(mEmptyRef).some((i) => i.message.includes('Reference spectrum is required'))).toBe(true);
    const emptyRefRes = executeProcessingPipeline(mEmptyRef, 'preProcessChain');
    expect(emptyRefRes.stepErrors.some((e) => e.message.includes('Reference spectrum is required'))).toBe(true);
    expect(emptyRefRes.equationRows[0].equations[0].rawNumber).toBeNull();

    // 3. CSV header declaring %T or wavenumber must be rejected
    const pctT = parseTwoColumnSpectrumText('Wavelength,%T\n200,80\n400,90\n');
    expect(pctT.ok).toBe(false);
    if (!pctT.ok) expect(pctT.error).toContain('Unsupported ordinate unit');

    const cm1 = parseTwoColumnSpectrumText('Wavenumber (cm-1),Absorbance\n25000,0.4\n50000,0.8\n');
    expect(cm1.ok).toBe(false);
    if (!cm1.ok) expect(cm1.error).toContain('Unsupported abscissa unit');

    // 4. Case-insensitive & whitespace-tolerant AST dependency & rename propagation
    const mRename = createMethodSeed({ methodType: 'Scan' });
    const eqA = createDefaultProcessStep('Equation', mRename, 'preProcessChain', 0);
    if (eqA.type === 'Equation') {
      eqA.params.name = 'AlphaEq';
      eqA.params.variableName = 'Alpha';
      eqA.params.content = 'Yval([All], 260)';
      eqA.params.equationResult.columnName = 'AlphaCol';
    }
    const eqB = createDefaultProcessStep('Equation', mRename, 'preProcessChain', 1);
    if (eqB.type === 'Equation') {
      eqB.params.name = 'UseAlpha';
      eqB.params.variableName = 'UseAlpha';
      eqB.params.content = '[alpha] + [ Alpha ] + 1';
      eqB.params.equationResult.columnName = 'UseAlphaCol';
      eqB.params.condition.condition = 'ALPHA';
      eqB.params.condition.value1 = '0.5';
    }
    mRename.preProcessChain = [eqA, eqB];
    expect(findDownstreamEquationDependents(mRename, 'preProcessChain', eqA.id)).toHaveLength(1);
    if (eqA.type === 'Equation') eqA.params.variableName = 'Beta';
    const updatedRefs = renameEquationReferences(mRename, 'Alpha', 'Beta', 'preProcessChain', eqA.id);
    expect(updatedRefs).toBe(3);
    if (eqB.type === 'Equation') {
      expect(eqB.params.content).toBe('[Beta] + [Beta] + 1');
      expect(eqB.params.condition.condition).toBe('Beta');
    }
    expect(processingIssues(mRename)).toEqual([]);

    // 5. Incompatible scope combination must fail validation & block execution
    const mConflict = createMethodSeed({ methodType: 'ScanningQuant' });
    mConflict.tableFormat.prep = 'DissolvedSolid';
    const eqBadScope = createDefaultProcessStep('Equation', mConflict, 'postProcessChain', 0);
    if (eqBadScope.type === 'Equation') {
      eqBadScope.params.name = 'BadMix';
      eqBadScope.params.variableName = 'BadMix';
      eqBadScope.params.content = '[Concentration.Standard] + [Factor.Sample]';
      eqBadScope.params.equationResult.columnName = 'BadMixCol';
    }
    mConflict.postProcessChain = [eqBadScope];
    expect(processingIssues(mConflict).some((i) => i.message.includes('incompatible variable scopes'))).toBe(true);
    const conflictRes = executeProcessingPipeline(mConflict, 'postProcessChain');
    expect(conflictRes.stepErrors.some((e) => e.message.includes('incompatible variable scopes'))).toBe(true);
    expect(conflictRes.equationRows[0].equations[0].rawNumber).toBeNull();

    // 6. Stale spectrum binding extraction helper
    expect(Array.from(extractReferencedSpectrumNames('Yval("a.csv", 260) + 1') ?? [])).toEqual(['a.csv']);
    expect(Array.from(extractReferencedSpectrumNames('1 + 2') ?? [])).toEqual([]);
  });
});

describe('Round 4 acceptance regressions (EQ-401..EQ-409 & REF-401..REF-404)', () => {
  it('EQ-401/402/403: preserves vector semantics across compound arithmetic, unary negation, and element-wise math', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.tableFormat.prep = 'Factor';
    m.samples = [
      { id: 'b1', sampleId: 'Blank 1', type: 'Blank', concentration: '', factor: 1, cell: '1', status: 'Pending', description: '', comments: '' },
      { id: 's1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 6, cell: '2', status: 'Pending', description: '', comments: '' },
      { id: 's2', sampleId: 'S2', type: 'Sample', concentration: '', factor: 7, cell: '3', status: 'Pending', description: '', comments: '' },
    ];

    const formulas: Array<[string, string, number]> = [
      ['MeanPlus1', 'Mean([Factor.Sample] + 1)', 7.5],
      ['SdTimes2', 'SD([Factor.Sample] * 2)', 1.41421356],
      ['MeanNeg', 'Mean(-[Factor.Sample])', -6.5],
      ['RmsTimes2', 'RMS([Factor.Sample] * 2)', 13.0384048],
      ['MeanSqrt', 'Mean(Sqrt([Factor.Sample]))', (Math.sqrt(6) + Math.sqrt(7)) / 2],
    ];

    m.preProcessChain = formulas.map(([name, content], idx) => {
      const step = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      if (step.type === 'Equation') {
        step.params.name = name;
        step.params.variableName = name;
        step.params.content = content;
        step.params.equationResult.columnName = name;
      }
      return step;
    });

    expect(processingIssues(m)).toEqual([]);
    const res = executeProcessingPipeline(m, 'preProcessChain');
    // Must produce identical exact statistical values on EVERY row (Blank and Sample alike)
    for (const row of res.equationRows) {
      formulas.forEach(([, , expected], idx) => {
        expect(row.equations[idx].rawNumber).toBeCloseTo(expected, 5);
      });
    }
  });

  it('EQ-404: aligns two vectors strictly by sample identity when missing values occur on different rows', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.tableFormat.columns.push(
      { key: 'colA', name: 'ColA', kind: 'Data Entry', numeric: true, unit: '' },
      { key: 'colB', name: 'ColB', kind: 'Data Entry', numeric: true, unit: '' }
    );
    // Leave missing values on opposite rows so naive filter-before-index would mispair S2 (2) with S3 (30)
    m.samples = [
      { id: 's1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 1, cell: '1', status: 'Pending', description: '', comments: '', values: { colA: '1', colB: '10' } },
      { id: 's2', sampleId: 'S2', type: 'Sample', concentration: '', factor: 1, cell: '2', status: 'Pending', description: '', comments: '', values: { colA: '2', colB: '' } },
      { id: 's3', sampleId: 'S3', type: 'Sample', concentration: '', factor: 1, cell: '3', status: 'Pending', description: '', comments: '', values: { colA: '', colB: '30' } },
      { id: 's4', sampleId: 'S4', type: 'Sample', concentration: '', factor: 1, cell: '4', status: 'Pending', description: '', comments: '', values: { colA: '4', colB: '40' } },
    ];

    const eqSum = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eqSum.type === 'Equation') {
      eqSum.params.name = 'AlignedMeanSum';
      eqSum.params.variableName = 'AlignedMeanSum';
      eqSum.params.content = 'Mean([ColA.Sample] + [ColB.Sample])';
      eqSum.params.equationResult.columnName = 'AlignedMeanSum';
    }
    const eqGrad = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (eqGrad.type === 'Equation') {
      eqGrad.params.name = 'AlignedGrad';
      eqGrad.params.variableName = 'AlignedGrad';
      eqGrad.params.content = 'Gradient([ColA.Sample], [ColB.Sample])';
      eqGrad.params.equationResult.columnName = 'AlignedGrad';
    }
    m.preProcessChain = [eqSum, eqGrad];

    const res = executeProcessingPipeline(m, 'preProcessChain');
    // Only S1 (1+10=11) and S4 (4+40=44) have both values -> Mean = 27.5, Gradient = (40-10)/(4-1) = 10
    expect(res.equationRows[0].equations[0].rawNumber).toBeCloseTo(27.5, 5);
    expect(res.equationRows[0].equations[1].rawNumber).toBeCloseTo(10, 5);
  });

  it('EQ-405: blocks Pre-Processing equations from shadowing Quant.* system variables (including case variants)', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const preEq = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (preEq.type === 'Equation') {
      preEq.params.name = 'FakeQuant';
      preEq.params.variableName = 'Quant.Concentration';
      preEq.params.content = '42';
      preEq.params.equationResult.columnName = 'FakeQuantCol';
    }
    const preEqCase = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (preEqCase.type === 'Equation') {
      preEqCase.params.name = 'FakeQuantLower';
      preEqCase.params.variableName = 'quant.ordinate';
      preEqCase.params.content = '99';
      preEqCase.params.equationResult.columnName = 'FakeQuantLowerCol';
    }
    m.preProcessChain = [preEq, preEqCase];

    const issues = processingIssues(m);
    expect(issues.some((i) => i.message.includes('Quant.Concentration') && i.message.includes('conflicts with Quant Results'))).toBe(true);
    expect(issues.some((i) => i.message.includes('quant.ordinate') && i.message.includes('conflicts with Quant Results'))).toBe(true);

    // Variable catalog in Post-Processing must still classify Quant.Concentration under Quant Results, NOT Equations
    const postVars = buildEquationVariables(m, 'postProcessChain', 0);
    const quantVar = postVars.find((v) => v.name.toLowerCase() === 'quant.concentration');
    expect(quantVar?.group).toBe('Quant Results');
    expect(quantVar?.available).toBe(true);
  });

  it('EQ-406: blocks Pre-Processing equations from shadowing Rate.* system variables in TimeDrive', () => {
    const m = createMethodSeed({ methodType: 'TimeDrive' });
    const reserved = collectReservedVariableMap(m);
    expect(reserved.has('rate.activity')).toBe(true);
    expect(reserved.has('rate.analyticalslope')).toBe(true);
    expect(reserved.has('rate.concentration')).toBe(true);

    const preEq = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (preEq.type === 'Equation') {
      preEq.params.name = 'FakeRate';
      preEq.params.variableName = 'rate.activity';
      preEq.params.content = '5';
      preEq.params.equationResult.columnName = 'FakeRateCol';
    }
    m.preProcessChain = [preEq];
    expect(processingIssues(m).some((i) => i.message.includes('conflicts with Rate Results'))).toBe(true);
  });

  it('EQ-407/408: propagates invalid (NaN) values through comparisons, logical ops, and suppresses Pass/Fail formatting', () => {
    const narrowRef: ReferenceSpectrumRecord = {
      id: 'ref_narrow_407',
      name: 'n.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      abscissaUnit: 'nm',
      minX: 200,
      maxX: 400,
      rangeLabel: '200 – 400 nm',
      ordinate: 'A',
      capturedAt: '2026-12-19 10:00',
      simulated: false,
      profile: 'solvent',
      points: [
        { x: 200, y: 0 },
        { x: 260.9, y: 0 },
        { x: 261, y: 1 },
        { x: 261.1, y: 0 },
        { x: 400, y: 0 },
      ],
    };

    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;

    const eqCmp = createDefaultProcessStep('Equation', m, 'preProcessChain', 0);
    if (eqCmp.type === 'Equation') {
      eqCmp.params.name = 'OutOfRangeCmp';
      eqCmp.params.variableName = 'OutOfRangeCmp';
      eqCmp.params.content = 'Yval("n.csv", 500) > 0';
      eqCmp.params.spectra = [{ spectrumId: narrowRef.id, name: narrowRef.name, source: narrowRef.source }];
      eqCmp.params.equationResult.columnName = 'OutOfRangeCmp';
      eqCmp.params.condition = {
        condition: 'OutOfRangeCmp',
        operator: '>=',
        value1: '0',
        value2: '',
        trueAction: { actionType: 'AddText', extra: '(Pass)', applyToRow: true, fillColor: 'positive' },
        falseAction: { actionType: 'AddText', extra: '(Fail)', applyToRow: true, fillColor: 'negative' },
      };
    }
    const eqLogic = createDefaultProcessStep('Equation', m, 'preProcessChain', 1);
    if (eqLogic.type === 'Equation') {
      eqLogic.params.name = 'OutOfRangeLogic';
      eqLogic.params.variableName = 'OutOfRangeLogic';
      eqLogic.params.content = 'Not (Yval("n.csv", 500) > 0)';
      eqLogic.params.spectra = [{ spectrumId: narrowRef.id, name: narrowRef.name, source: narrowRef.source }];
      eqLogic.params.equationResult.columnName = 'OutOfRangeLogic';
    }
    m.preProcessChain = [eqCmp, eqLogic];

    const res = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: [narrowRef] });
    const cmpCell = res.equationRows[0].equations[0];
    const logicCell = res.equationRows[0].equations[1];

    expect(cmpCell.rawNumber).toBeNull();
    expect(cmpCell.displayText).toBe('—');
    expect(cmpCell.errorReason).toContain('outside');
    expect(cmpCell.format.active).toBe(false);
    expect(cmpCell.format.fillTone).toBe('');
    expect(res.equationRows[0].rowFillTone).toBe('');
    expect(logicCell.rawNumber).toBeNull();

    // Direct detailed check for division by zero and Between with missing Criterion 2
    const divZero = evaluateEquationDetailed('(1 / 0) > 0', { spectrum: [], numericVars: {} });
    expect(divZero.value).toBeNull();
    expect(divZero.reason).toContain('Division by zero');

    const badBetween = evaluateConditionRule(
      {
        condition: 'X',
        operator: 'Between',
        value1: '1',
        value2: '',
        trueAction: { actionType: 'AddText', extra: 'Pass', applyToRow: false, fillColor: 'positive' },
        falseAction: { actionType: 'AddText', extra: 'Fail', applyToRow: false, fillColor: 'negative' },
      },
      '1.50',
      { X: 1.5 }
    );
    expect(badBetween.active).toBe(false);
    expect(badBetween.displayText).toBe('1.50');
  });

  it('REF-401/402/403: enforces explicit nm / Absorbance CSV header allowlist including Greek mu variants', () => {
    // Reject non-Absorbance & non-nm headers
    expect(parseTwoColumnSpectrumText('Wavelength,T (%)\n200,80\n400,90\n').ok).toBe(false);
    expect(parseTwoColumnSpectrumText('Wavelength,Transmission (%)\n200,80\n400,90\n').ok).toBe(false);
    expect(parseTwoColumnSpectrumText('Wavelength (\u03BCm),Absorbance\n0.2,0.5\n0.4,0.8\n').ok).toBe(false);
    expect(parseTwoColumnSpectrumText('Wavelength (\u00B5m),Absorbance\n0.2,0.5\n0.4,0.8\n').ok).toBe(false);
    expect(parseTwoColumnSpectrumText('Wavelength,Counts\n200,100\n400,200\n').ok).toBe(false);

    // Accept valid nm / Absorbance / generic X,Y / headerless numeric files
    expect(parseTwoColumnSpectrumText('Wavelength (nm),Absorbance (A)\n200,0.1\n400,0.5\n').ok).toBe(true);
    expect(parseTwoColumnSpectrumText('X,Y\n200,0.1\n400,0.5\n').ok).toBe(true);
    expect(parseTwoColumnSpectrumText('200\t0.1\n400\t0.5\n').ok).toBe(true);
    expect(parseTwoColumnSpectrumText('').ok).toBe(false);
  });

  it('REF-404 & simulated bounds: handles 25k-point CSV import cleanly and aligns simulated ranges with declared bounds', () => {
    const lines = ['Wavelength (nm),Absorbance (A)'];
    for (let i = 0; i <= 25000; i++) {
      const wl = Number((200 + i * 0.01).toFixed(2));
      const y = wl === 261 ? 1.0 : 0.05;
      lines.push(`${wl},${y}`);
    }
    const parsed = parseTwoColumnSpectrumText(lines.join('\n'));
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.points).toHaveLength(25001);
      expect(parsed.points[0].x).toBe(200);
      expect(parsed.points[parsed.points.length - 1].x).toBe(450);
      expect(interpolateSpectrumY(parsed.points, 261)).toBeCloseTo(1.0, 5);

      const largeRec: ReferenceSpectrumRecord = {
        id: 'ref_large',
        name: 'large.csv',
        source: 'ImportedFile',
        category: 'SampleResultData',
        methodType: 'Scan',
        abscissaUnit: 'nm',
        minX: parsed.points[0].x,
        maxX: parsed.points[parsed.points.length - 1].x,
        rangeLabel: '200 – 450 nm',
        ordinate: 'A',
        capturedAt: '2026-12-19 10:30',
        simulated: false,
        profile: 'solvent',
        points: parsed.points,
      };
      const opt = buildReferenceSpectrumChartOption(largeRec, 'light', 'standard');
      const seriesArr = opt.series as Array<{ data: number[][] }>;
      // Display series is decimated for smooth rendering while raw points stay intact
      expect(seriesArr[0].data.length).toBeLessThanOrEqual(500);
      expect((opt.xAxis as { min: number; max: number }).min).toBe(200);
      expect((opt.xAxis as { min: number; max: number }).max).toBe(450);
    }

    // Simulated library records must generate curves strictly across their declared minX..maxX
    for (const rec of REFERENCE_SPECTRUM_LIBRARY) {
      const pts = resolveReferenceSpectrumPoints(rec);
      expect(pts[0].x).toBe(rec.minX);
      expect(pts[pts.length - 1].x).toBe(rec.maxX);
      const opt = buildReferenceSpectrumChartOption(rec, 'dark', 'compact');
      expect((opt.xAxis as { min: number; max: number }).min).toBe(rec.minX);
      expect((opt.xAxis as { min: number; max: number }).max).toBe(rec.maxX);
    }
  });
});

describe('Round 5 acceptance regressions (EQ-501..EQ-509 & unified draft save)', () => {
  it('EQ-501/502/503: nested spectral aggregates match multi-step intermediate equations identically', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;
    m.samples = [
      { id: 'b1', sampleId: 'Blank_1', type: 'Blank', concentration: '', factor: 1, cell: '1', status: 'Pending', description: '', comments: '' },
      { id: 's1', sampleId: 'Sample_1', type: 'Sample', concentration: '', factor: 1, cell: '2', status: 'Pending', description: '', comments: '' },
      { id: 's2', sampleId: 'Sample_2', type: 'Sample', concentration: '', factor: 1, cell: '3', status: 'Pending', description: '', comments: '' },
    ];

    const mkEq = (idx: number, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
      }
      return s;
    };

    m.preProcessChain = [
      mkEq(0, 'StepY260', 'Yval([Sample], 260)'),
      mkEq(1, 'MeanStep', 'Mean([StepY260])'),
      mkEq(2, 'MeanNested', 'Mean(Yval([Sample], 260))'),
      mkEq(3, 'SdStep', 'SD([StepY260])'),
      mkEq(4, 'SdNested', 'SD(Yval([Sample], 260))'),
      mkEq(5, 'StepRatio', 'Yval([Sample], 260) / Yval([Sample], 280)'),
      mkEq(6, 'MeanRatioStep', 'Mean([StepRatio])'),
      mkEq(7, 'MeanRatioNested', 'Mean(Yval([Sample], 260) / Yval([Sample], 280))'),
      mkEq(8, 'StepArea', 'Area([Sample], 250, 270)'),
      mkEq(9, 'SdAreaStep', 'SD([StepArea])'),
      mkEq(10, 'SdAreaNested', 'SD(Area([Sample], 250, 270))'),
    ];

    expect(processingIssues(m)).toEqual([]);
    const res = executeProcessingPipeline(m, 'preProcessChain');
    const s1Y = res.equationRows[1].equations[0].rawNumber!;
    const s2Y = res.equationRows[2].equations[0].rawNumber!;
    const expectedMean = (s1Y + s2Y) / 2;
    const expectedSd = Math.sqrt(((s1Y - expectedMean) ** 2 + (s2Y - expectedMean) ** 2) / 1);

    for (const row of res.equationRows) {
      // Mean(Yval([Sample], 260)) === Mean([StepY260]) === exact average of S1 & S2
      expect(row.equations[1].rawNumber).toBeCloseTo(expectedMean, 6);
      expect(row.equations[2].rawNumber).toBeCloseTo(expectedMean, 6);
      // SD(Yval([Sample], 260)) === SD([StepY260]) === exact sample SD of S1 & S2
      expect(row.equations[3].rawNumber).toBeCloseTo(expectedSd, 6);
      expect(row.equations[4].rawNumber).toBeCloseTo(expectedSd, 6);
      expect(row.equations[4].rawNumber!).toBeGreaterThan(0);
      // Nested spectral ratio & Area aggregates match intermediate step stats
      expect(row.equations[7].rawNumber).toBeCloseTo(row.equations[6].rawNumber!, 6);
      expect(row.equations[10].rawNumber).toBeCloseTo(row.equations[9].rawNumber!, 6);
      expect(row.equations[10].rawNumber!).toBeGreaterThan(0);
    }
  });

  it('EQ-504/505/506: rejects invalid/out-of-bounds range limits and coincident two-point baselines without silent fallback', () => {
    const constSpec = [
      { x: 250, y: 2 },
      { x: 260, y: 2 },
      { x: 270, y: 2 },
    ];
    const ctx = {
      spectrum: constSpec,
      spectraByVar: { 'n.csv': constSpec },
      numericVars: {},
    };

    // Valid baseline cases
    expect(evaluateEquationPreview('Area("n.csv", 250, 270)', ctx)).toBeCloseTo(40, 5);
    expect(evaluateEquationPreview('Area("n.csv", 250, 270, 260)', ctx)).toBeCloseTo(0, 5);

    // Invalid (NaN/Infinity) range limits must NOT fall back to full spectrum
    const areaDivZero = evaluateEquationDetailed('Area("n.csv", 1 / 0, 260)', ctx);
    expect(areaDivZero.value).toBeNull();
    expect(areaDivZero.reason).toBeDefined();

    const ymaxDivZero = evaluateEquationDetailed('Ymax("n.csv", 1 / 0, 260)', ctx);
    expect(ymaxDivZero.value).toBeNull();

    // Out-of-bounds range must NOT silently compute partial area (20)
    const areaOutOfBounds = evaluateEquationDetailed('Area("n.csv", 240, 260)', ctx);
    expect(areaOutOfBounds.value).toBeNull();
    expect(areaOutOfBounds.reason).toContain('outside');

    // Coincident two-point baseline must return invalid (NOT fall back to zero baseline 40)
    const areaSameBase = evaluateEquationDetailed('Area("n.csv", 250, 270, 260, 260)', ctx);
    expect(areaSameBase.value).toBeNull();
    expect(areaSameBase.reason).toBe('Baseline positions must be different.');

    const heightSameBase = evaluateEquationDetailed('Height("n.csv", 260, 255, 255)', ctx);
    expect(heightSameBase.value).toBeNull();
    expect(heightSameBase.reason).toBe('Baseline positions must be different.');

    const maxHtSameBase = evaluateEquationDetailed('MaxHt("n.csv", 250, 270, 260, 260)', ctx);
    expect(maxHtSameBase.value).toBeNull();
    expect(maxHtSameBase.reason).toBe('Baseline positions must be different.');
  });

  it('EQ-507/508/509: renames source self-condition, validates unknown condition variables, and integrates variable draft with save/undo', () => {
    const m = createMethodSeed({ id: 901, methodType: 'ScanningQuant', name: 'DNA_Purity_Test' });
    const purityStep = m.postProcessChain[0];
    expect(purityStep.type).toBe('Equation');

    // Capture baseline 7-row Pass/Check badges
    const beforeRows = executeProcessingPipeline(m, 'postProcessChain').equationRows;
    const beforeBadges = beforeRows.map((r) => [r.equations[0].displayText, r.equations[0].format.fillTone]);
    expect(beforeBadges.some(([txt]) => txt.includes('(Pass)'))).toBe(true);
    expect(beforeBadges.some(([txt]) => txt.includes('(Check)'))).toBe(true);

    // Rename Purity_260_280 -> Beta: self condition must update automatically
    if (purityStep.type === 'Equation') {
      const oldVar = purityStep.params.variableName;
      purityStep.params.variableName = 'Beta';
      const updated = renameEquationReferences(m, oldVar, 'Beta', 'postProcessChain', purityStep.id);
      expect(updated).toBe(1);
      expect(purityStep.params.condition.condition).toBe('Beta');
    }
    expect(processingIssues(m)).toEqual([]);

    const afterRows = executeProcessingPipeline(m, 'postProcessChain').equationRows;
    const afterBadges = afterRows.map((r) => [r.equations[0].displayText, r.equations[0].format.fillTone]);
    expect(afterBadges).toEqual(beforeBadges);

    // EQ-508: Unknown conditional target variable produces a conditional Validation Issue
    if (purityStep.type === 'Equation') {
      purityStep.params.condition.condition = 'GhostVar';
    }
    const condIssues = processingIssues(m);
    expect(condIssues.some((i) => i.equationSubTab === 'conditional' && i.message.includes('GhostVar'))).toBe(true);

    // EQ-509 & P1-05: Unified store draft flush on Save, block on invalid draft, and atomic Undo/Redo
    const store = useWorkbenchStore.getState();
    store.openMethodTab(101); // DNA_Purity_260_280
    const initialMethod = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    const targetEq = initialMethod.postProcessChain[0];
    expect(targetEq.type).toBe('Equation');

    // Invalid draft (Quant.Concentration) surfaces in Issues and blocks Save draft & Save As
    const draftKey = makeEquationVarDraftKey(101, 'postProcessChain', targetEq.id);
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: targetEq.id,
      draft: 'Quant.Concentration',
      origin: 'Purity_260_280',
      error: 'Conflicts with Quant Results variable "Quant.Concentration"',
    });
    const liveIssues = getValidationIssuesWithPendingDraft(
      useWorkbenchStore.getState().methods.find((x) => x.id === 101)!,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(liveIssues.some((i) => i.fieldId === `proc-${targetEq.id}-variableName`)).toBe(true);
    useWorkbenchStore.getState().openSaveDialog(true);
    expect(useWorkbenchStore.getState().saveDialogOpen).toBe(false);
    // Invalid draft is preserved (not silently reverted)
    expect(useWorkbenchStore.getState().equationVarDrafts[draftKey]?.draft).toBe('Quant.Concentration');

    // Valid draft ("Beta") committed automatically on direct Ctrl+S / saveCurrentMethodDirect
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: targetEq.id,
      draft: 'Beta',
      origin: 'Purity_260_280',
      error: null,
    });
    useWorkbenchStore.getState().saveCurrentMethodDirect();
    const savedMethod = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    const savedEq = savedMethod.postProcessChain[0];
    expect(savedMethod.dirty).toBe(false);
    expect(savedEq.type === 'Equation' && savedEq.params.variableName).toBe('Beta');
    expect(savedEq.type === 'Equation' && savedEq.params.condition.condition).toBe('Beta');

    // Single Undo restores both variableName and self-condition; single Redo reapplies both
    useWorkbenchStore.getState().undo();
    const undoneEq = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!.postProcessChain[0];
    expect(undoneEq.type === 'Equation' && undoneEq.params.variableName).toBe('Purity_260_280');
    expect(undoneEq.type === 'Equation' && undoneEq.params.condition.condition).toBe('Purity_260_280');

    useWorkbenchStore.getState().redo();
    const redoneEq = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!.postProcessChain[0];
    expect(redoneEq.type === 'Equation' && redoneEq.params.variableName).toBe('Beta');
    expect(redoneEq.type === 'Equation' && redoneEq.params.condition.condition).toBe('Beta');

    // Clean up store state back to original
    useWorkbenchStore.getState().undo();
  });

  it('EQ-601/602/603/604/609: aligns dynamic spectral function args by sample identity, handles missing rows, and rejects incompatible scopes', () => {
    const m = createMethodSeed({ id: 960, methodType: 'Scan', name: 'Dynamic_Spectral_Args' });
    m.samples = [
      { id: 's1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 260, cell: '1', status: 'Pending', description: '', comments: '', values: { WinEnd: '270' } },
      { id: 's2', sampleId: 'S2', type: 'Sample', concentration: '', factor: 280, cell: '2', status: 'Pending', description: '', comments: '', values: { WinEnd: '300' } },
      { id: 'std1', sampleId: 'STD_1', type: 'Standard', concentration: '10', factor: 250, cell: '3', status: 'Pending', description: '', comments: '', values: { WinEnd: '290' } },
    ];
    m.tableFormat = {
      ...m.tableFormat,
      columns: [
        ...m.tableFormat.columns,
        { key: 'WinEnd', name: 'WinEnd', kind: 'Data Entry', numeric: true, required: false },
      ],
    };

    const mkEq = (idx: number, id: string, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      s.id = id;
      s.name = name;
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
        s.params.equationResult.decimalSetting.decimalPlace = 6;
      }
      return s;
    };

    m.preProcessChain = [
      mkEq(0, 'e_ref260', 'Ref260', 'Yval([Sample], 260)'),
      mkEq(1, 'e_ref280', 'Ref280', 'Yval([Sample], 280)'),
      mkEq(2, 'e_dyn', 'DynYval', 'Yval([Sample], [Factor.Sample])'),
      mkEq(3, 'e_mean_split', 'MeanSplit', 'Mean([DynYval])'),
      mkEq(4, 'e_mean_nested', 'MeanNested', 'Mean(Yval([Sample], [Factor.Sample]))'),
      mkEq(5, 'e_area_dyn', 'DynArea', 'Area([Sample], [Factor.Sample], [WinEnd.Sample])'),
      mkEq(6, 'e_area_mean_split', 'AreaMeanSplit', 'Mean([DynArea])'),
      mkEq(7, 'e_area_mean_nested', 'AreaMeanNested', 'Mean(Area([Sample], [Factor.Sample], [WinEnd.Sample]))'),
      mkEq(8, 'e_mean_range_dyn', 'DynRangeMean', 'Mean([Sample], [Factor.Sample], [WinEnd.Sample])'),
      mkEq(9, 'e_bad_scope', 'BadScope', 'Yval([Sample], [Factor.Standard])'),
    ];

    const res = executeProcessingPipeline(m, 'preProcessChain');
    const [rS1, rS2, rStd] = res.equationRows;

    const s1At260 = rS1.equations[0].rawNumber!;
    const s2At280 = rS2.equations[1].rawNumber!;
    const expectedMean = (s1At260 + s2At280) / 2;

    // EQ-601: Each sample evaluates Yval at its own Factor wavelength; Standard row is non-applicable (null)
    expect(rS1.equations[2].rawNumber).toBeCloseTo(s1At260, 6);
    expect(rS2.equations[2].rawNumber).toBeCloseTo(s2At280, 6);
    expect(rStd.equations[2].rawNumber).toBeNull();

    // EQ-602 & EQ-603: Split Mean([DynYval]) and nested Mean(Yval([Sample], [Factor.Sample])) agree identically on EVERY row
    for (const row of [rS1, rS2, rStd]) {
      expect(row.equations[3].rawNumber).toBeCloseTo(expectedMean, 6);
      expect(row.equations[4].rawNumber).toBeCloseTo(expectedMean, 6);
    }

    // EQ-604: Dynamic integration ranges Area([Sample], [Factor.Sample], [WinEnd.Sample]) align per sample
    const areaS1 = rS1.equations[5].rawNumber!;
    const areaS2 = rS2.equations[5].rawNumber!;
    expect(areaS1).toBeGreaterThan(0);
    expect(areaS2).toBeGreaterThan(0);
    expect(areaS1).not.toBeCloseTo(areaS2, 3);
    expect(rStd.equations[5].rawNumber).toBeNull();
    const expectedAreaMean = (areaS1 + areaS2) / 2;
    expect(rS1.equations[6].rawNumber).toBeCloseTo(expectedAreaMean, 6);
    expect(rS1.equations[7].rawNumber).toBeCloseTo(expectedAreaMean, 6);
    expect(rS2.equations[7].rawNumber).toBeCloseTo(expectedAreaMean, 6);
    expect(rS1.equations[8].rawNumber).not.toBeNull();
    expect(rS2.equations[8].rawNumber).not.toBeNull();
    expect(rStd.equations[8].rawNumber).toBeNull();

    // Incompatible scope ([Sample] spectrum with [Factor.Standard]) is explicitly rejected at runtime
    expect(rS1.equations[9].rawNumber).toBeNull();
    expect(rS1.equations[9].errorReason).toContain('incompatible scopes');

    // EQ-609: Missing dynamic numeric value for S2 must yield null for S2 (never borrow S1's 260)
    m.samples[1].factor = undefined as unknown as number;
    const missingRes = executeProcessingPipeline(m, 'preProcessChain');
    const [mS1, mS2] = missingRes.equationRows;
    expect(mS1.equations[2].rawNumber).toBeCloseTo(s1At260, 6);
    expect(mS2.equations[2].rawNumber).toBeNull();
    // Mean of only 1 valid sample equals S1's value (both split and nested)
    expect(mS1.equations[3].rawNumber).toBeCloseTo(s1At260, 6);
    expect(mS1.equations[4].rawNumber).toBeCloseTo(s1At260, 6);
    expect(mS2.equations[4].rawNumber).toBeCloseTo(s1At260, 6);
  });

  it('EQ-605/606: aligns Standard, Blank, and Control row display with downstream stats and reference subtraction', () => {
    const m = createMethodSeed({ id: 961, methodType: 'ScanningQuant', name: 'Group_Scope_Consistency' });
    // Ensure we have Blank, multiple Standards, Control, and Samples
    m.samples = [
      { id: 'b1', sampleId: 'BLK_1', type: 'Blank', concentration: '', factor: 1, cell: '1', status: 'Pending', description: '', comments: '' },
      { id: 'b2', sampleId: 'BLK_2', type: 'Blank', concentration: '', factor: 1, cell: '2', status: 'Pending', description: '', comments: '' },
      { id: 'st1', sampleId: 'STD_10', type: 'Standard', concentration: '10', factor: 1, cell: '3', status: 'Pending', description: '', comments: '' },
      { id: 'st2', sampleId: 'STD_50', type: 'Standard', concentration: '50', factor: 1, cell: '4', status: 'Pending', description: '', comments: '' },
      { id: 'st3', sampleId: 'STD_100', type: 'Standard', concentration: '100', factor: 1, cell: '5', status: 'Pending', description: '', comments: '' },
      { id: 'c1', sampleId: 'CTL_1', type: 'Control', concentration: '', factor: 1, cell: '6', status: 'Pending', description: '', comments: '' },
      { id: 'sp1', sampleId: 'SMP_1', type: 'Sample', concentration: '', factor: 1, cell: '7', status: 'Pending', description: '', comments: '' },
      { id: 'sp2', sampleId: 'SMP_2', type: 'Sample', concentration: '', factor: 1, cell: '8', status: 'Pending', description: '', comments: '' },
    ];

    const mkEq = (idx: number, id: string, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      s.id = id;
      s.name = name;
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
        s.params.equationResult.decimalSetting.decimalPlace = 6;
      }
      return s;
    };

    m.preProcessChain = [
      mkEq(0, 'e_std', 'Std260', 'Yval([Standard], 260)'),
      mkEq(1, 'e_all', 'All260', 'Yval([All], 260)'),
      mkEq(2, 'e_sd_split', 'SdStdSplit', 'SD([Std260])'),
      mkEq(3, 'e_sd_nested', 'SdStdNested', 'SD(Yval([Standard], 260))'),
      mkEq(4, 'e_blk', 'Blk260', 'Yval([Blank], 260)'),
      mkEq(5, 'e_ctl', 'Ctl260', 'Yval([Control], 260)'),
      mkEq(6, 'e_smp', 'Smp260', 'Yval([Sample], 260)'),
      mkEq(7, 'e_sub_inline', 'SubInline', 'Yval([Sample], 260) - Yval([Blank], 260)'),
      mkEq(8, 'e_sub_split', 'SubSplit', '[Smp260] - [Blk260]'),
      mkEq(9, 'e_std_mean', 'StdMean', 'Mean(Yval([Standard], 260))'),
    ];

    const rows = executeProcessingPipeline(m, 'preProcessChain').equationRows;
    const byId = Object.fromEntries(rows.map((r) => [r.sampleId, r]));

    // EQ-605: Standard rows show their own individual response (matching [All]); non-Standard rows show null (—)
    const stdVals = ['STD_10', 'STD_50', 'STD_100'].map((id) => byId[id].equations[0].rawNumber!);
    const allStdVals = ['STD_10', 'STD_50', 'STD_100'].map((id) => byId[id].equations[1].rawNumber!);
    expect(stdVals[0]).toBeCloseTo(allStdVals[0], 6);
    expect(stdVals[1]).toBeCloseTo(allStdVals[1], 6);
    expect(stdVals[2]).toBeCloseTo(allStdVals[2], 6);
    expect(stdVals[0]).not.toBeCloseTo(stdVals[2], 3);
    expect(byId['SMP_1'].equations[0].rawNumber).toBeNull();
    expect(byId['BLK_1'].equations[0].rawNumber).toBeNull();

    // Downstream SD([Std260]) and SD(Yval([Standard], 260)) equal the exact SD of the displayed Standard values
    const meanStd = stdVals.reduce((a, b) => a + b, 0) / stdVals.length;
    const expectedSd = Math.sqrt(stdVals.reduce((a, v) => a + (v - meanStd) ** 2, 0) / (stdVals.length - 1));
    expect(byId['STD_10'].equations[2].rawNumber).toBeCloseTo(expectedSd, 6);
    expect(byId['STD_10'].equations[3].rawNumber).toBeCloseTo(expectedSd, 6);
    expect(byId['SMP_1'].equations[2].rawNumber).toBeCloseTo(expectedSd, 6);

    // Scalar summary Mean(Yval([Standard], 260)) displays uniformly across all rows
    for (const r of rows) {
      expect(r.equations[9].rawNumber).toBeCloseTo(meanStd, 6);
    }

    // EQ-606: Blank / Control / Sample show per-row values ONLY on member rows
    const blk1 = byId['BLK_1'].equations[4].rawNumber!;
    const blk2 = byId['BLK_2'].equations[4].rawNumber!;
    expect(blk1).toBeCloseTo(byId['BLK_1'].equations[1].rawNumber!, 6);
    expect(blk2).toBeCloseTo(byId['BLK_2'].equations[1].rawNumber!, 6);
    expect(byId['SMP_1'].equations[4].rawNumber).toBeNull();
    expect(byId['STD_10'].equations[4].rawNumber).toBeNull();

    expect(byId['CTL_1'].equations[5].rawNumber).toBeCloseTo(byId['CTL_1'].equations[1].rawNumber!, 6);
    expect(byId['SMP_1'].equations[5].rawNumber).toBeNull();

    expect(byId['SMP_1'].equations[6].rawNumber).toBeCloseTo(byId['SMP_1'].equations[1].rawNumber!, 6);
    expect(byId['STD_10'].equations[6].rawNumber).toBeNull();

    // Cross-group reference subtraction broadcasts Blank mean onto Sample rows identically inline and split
    const blankMean = (blk1 + blk2) / 2;
    for (const sid of ['SMP_1', 'SMP_2']) {
      const expected = byId[sid].equations[6].rawNumber! - blankMean;
      expect(byId[sid].equations[7].rawNumber).toBeCloseTo(expected, 6);
      expect(byId[sid].equations[8].rawNumber).toBeCloseTo(expected, 6);
    }
    expect(byId['BLK_1'].equations[7].rawNumber).toBeNull();
    expect(byId['STD_10'].equations[8].rawNumber).toBeNull();
  });

  it('EQ-607/608: keeps Target Table consistent for ranged Mean([Sample], x1, x2) and never wraps scalar equations into vectors', () => {
    const m = createMethodSeed({ id: 962, methodType: 'Scan', name: 'Granularity_Consistency' });
    const vars = buildEquationVariables(m, 'preProcessChain', 0);

    const mQuant = createMethodSeed({ id: 963, methodType: 'ScanningQuant', name: 'Quant_Granularity' });
    const quantVars = buildEquationVariables(mQuant, 'preProcessChain', 0);

    // EQ-607: Mean([Sample]) and ranged Mean([Sample], x1, x2) both infer SampleResult; Standard infers StandardResult
    expect(analyzeEquationTargetTable('Mean([Sample])', vars).targetTable).toBe('SampleResult');
    expect(analyzeEquationTargetTable('Mean([Sample], 200, 400)', vars).targetTable).toBe('SampleResult');
    expect(analyzeEquationTargetTable('Mean([Sample], 250, 270)', vars).targetTable).toBe('SampleResult');
    expect(analyzeEquationTargetTable('Mean([Standard], 200, 400)', quantVars).targetTable).toBe('StandardResult');
    expect(analyzeEquationTargetTable('Yval([Sample], [Concentration.Standard])', quantVars).conflictReason).toContain(
      'incompatible variable scopes'
    );
    // Cross-sample reduction of a numeric vector infers SampleCustom (scalar)
    expect(analyzeEquationTargetTable('Mean(Yval([Sample], 260))', vars).targetTable).toBe('SampleCustom');

    // EQ-608: Scalar intermediate equation Mean([Equation1]) must NOT be re-wrapped as a repeated vector for SD([Equation2])
    const mkEq = (idx: number, id: string, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      s.id = id;
      s.name = name;
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
      }
      return s;
    };
    m.preProcessChain = [
      mkEq(0, 'e1', 'Eq1', 'Yval([Sample], 260)'),
      mkEq(1, 'e2', 'Eq2', 'Mean([Eq1])'),
      mkEq(2, 'e3', 'Eq3', 'SD([Eq2])'),
      mkEq(3, 'e4', 'Eq4', 'SD(Mean(Yval([Sample], 260)))'),
    ];
    const rows = executeProcessingPipeline(m, 'preProcessChain').equationRows;
    expect(rows[0].equations[1].rawNumber).not.toBeNull();
    // Both split SD([Eq2]) and nested SD(Mean(Yval([Sample], 260))) fail with identical insufficient-data reason (NOT 0!)
    expect(rows[0].equations[2].rawNumber).toBeNull();
    expect(rows[0].equations[2].errorReason).toBe('SD requires at least 2 valid numeric values.');
    expect(rows[0].equations[3].rawNumber).toBeNull();
    expect(rows[0].equations[3].errorReason).toBe('SD requires at least 2 valid numeric values.');
  });

  it('P1-04: isolates equation variable drafts across equations, methods, close, delete, disable, clone, and Undo/Redo', () => {
    const store = useWorkbenchStore.getState();
    store.openMethodTab(101);
    const m101 = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    const eq1 = m101.postProcessChain[0];
    expect(eq1.type).toBe('Equation');

    // Add a second equation to method 101
    let eq2Id = '';
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      const eq2 = createDefaultProcessStep('Equation', m, 'postProcessChain', m.postProcessChain.length);
      if (eq2.type === 'Equation') {
        eq2.name = 'Second_Eq';
        eq2.params.name = 'Second_Eq';
        eq2.params.variableName = 'Second_Var';
        eq2.params.content = 'Yval([Sample], 280)';
      }
      eq2Id = eq2.id;
      m.postProcessChain.push(eq2);
    });

    const key1 = makeEquationVarDraftKey(101, 'postProcessChain', eq1.id);
    const key2 = makeEquationVarDraftKey(101, 'postProcessChain', eq2Id);

    // Put invalid draft on Eq1
    useWorkbenchStore.getState().setSelectedProcessId(eq1.id);
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: eq1.id,
      draft: 'Quant.Concentration',
      origin: 'Purity_260_280',
      error: 'Conflicts with Quant Results variable "Quant.Concentration"',
    });

    // Switch to Eq2 and edit Eq2 variable name -> Eq1 invalid draft MUST remain intact!
    useWorkbenchStore.getState().setSelectedProcessId(eq2Id);
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: eq2Id,
      draft: 'Beta2',
      origin: 'Second_Var',
      error: null,
    });
    expect(useWorkbenchStore.getState().equationVarDrafts[key1]?.draft).toBe('Quant.Concentration');
    expect(useWorkbenchStore.getState().equationVarDrafts[key2]?.draft).toBe('Beta2');

    // Flush Eq2 commits Beta2 while preserving Eq1 invalid draft
    const flushEq2 = useWorkbenchStore.getState().flushEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: eq2Id,
    });
    expect(flushEq2.ok).toBe(true);
    expect(useWorkbenchStore.getState().equationVarDrafts[key2]).toBeUndefined();
    expect(useWorkbenchStore.getState().equationVarDrafts[key1]?.draft).toBe('Quant.Concentration');

    // Save is still blocked because Eq1 has an unresolved invalid draft
    useWorkbenchStore.getState().saveCurrentMethodDirect();
    expect(useWorkbenchStore.getState().methods.find((x) => x.id === 101)!.dirty).toBe(true);

    // Undo on Eq2 rename does NOT wipe Eq1's invalid draft
    useWorkbenchStore.getState().undo();
    expect(useWorkbenchStore.getState().equationVarDrafts[key1]?.draft).toBe('Quant.Concentration');

    // Switching to another method isolates drafts by methodId
    useWorkbenchStore.getState().openMethodTab(102);
    const m102 = useWorkbenchStore.getState().methods.find((x) => x.id === 102)!;
    const m102Issues = getValidationIssuesWithPendingDraft(
      m102,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(m102Issues.some((i) => i.fieldId === `proc-${eq1.id}-variableName`)).toBe(false);
    expect(useWorkbenchStore.getState().equationVarDrafts[key1]?.draft).toBe('Quant.Concentration');

    // Cloning method 101 gives a fresh methodId without inheriting pending invalid drafts
    useWorkbenchStore.getState().createClonedMethod(101, 'Cloned_101');
    const cloned = useWorkbenchStore.getState().methods.find((x) => x.name === 'Cloned_101')!;
    expect(cloned.id).not.toBe(101);
    const clonedIssues = getValidationIssuesWithPendingDraft(
      cloned,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(clonedIssues.some((i) => i.message.includes('Quant.Concentration'))).toBe(false);

    // Closing cloned tab and returning to 101 still preserves Eq1 draft; disabling Eq1 suppresses blocking issue until re-enabled
    useWorkbenchStore.getState().closeMethodTab(cloned.id);
    useWorkbenchStore.getState().deleteMethod(cloned.id);
    useWorkbenchStore.getState().openMethodTab(101);
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      const target = m.postProcessChain.find((s) => s.id === eq1.id);
      if (target) target.enabled = false;
    });
    const issuesWhenDisabled = getValidationIssuesWithPendingDraft(
      useWorkbenchStore.getState().methods.find((x) => x.id === 101)!,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(issuesWhenDisabled.some((i) => i.fieldId === `proc-${eq1.id}-variableName`)).toBe(false);

    // Re-enable Eq1 -> invalid draft issue returns immediately
    useWorkbenchStore.getState().undo();
    const issuesWhenReEnabled = getValidationIssuesWithPendingDraft(
      useWorkbenchStore.getState().methods.find((x) => x.id === 101)!,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(issuesWhenReEnabled.some((i) => i.fieldId === `proc-${eq1.id}-variableName`)).toBe(true);

    // Clearing Eq1 draft (Escape) removes only Eq1 draft; deleting Eq2 removes any Eq2 draft cleanly
    useWorkbenchStore.getState().clearEquationVarDraft(101, 'postProcessChain', eq1.id);
    expect(useWorkbenchStore.getState().equationVarDrafts[key1]).toBeUndefined();
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: eq2Id,
      draft: 'Quant.Concentration',
      origin: 'Second_Var',
      error: 'Reserved',
    });
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      m.postProcessChain = m.postProcessChain.filter((s) => s.id !== eq2Id);
    });
    expect(useWorkbenchStore.getState().equationVarDrafts[key2]).toBeUndefined();

    // Restore method 101 clean state
    useWorkbenchStore.getState().undo();
    useWorkbenchStore.getState().undo();
  });

  it('EQ-701/702/703: Index on spectrum preserves per-sample vector semantics and aligns Target Table with Yval', () => {
    const m = createMethodSeed({ id: 970, methodType: 'Scan', name: 'Index_Spectrum_Parity' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;
    m.samples = [
      { id: 'b1', sampleId: 'Blank_1', type: 'Blank', concentration: '', factor: 6, cell: '1', status: 'Pending', description: '', comments: '' },
      { id: 's1', sampleId: 'S1', type: 'Sample', concentration: '', factor: 6, cell: '2', status: 'Pending', description: '', comments: '' },
      { id: 's2', sampleId: 'S2', type: 'Sample', concentration: '', factor: 12, cell: '3', status: 'Pending', description: '', comments: '' },
    ];

    const vars = buildEquationVariables(m, 'preProcessChain', 0);
    const mQuant = createMethodSeed({ id: 971, methodType: 'ScanningQuant', name: 'Index_Quant_Parity' });
    const quantVars = buildEquationVariables(mQuant, 'preProcessChain', 0);

    // EQ-701 & EQ-703: Target Table consistency across spectrum vs numeric-vector Index and Yval
    expect(analyzeEquationTargetTable('Index([Sample], 10)', vars).targetTable).toBe('SampleResult');
    expect(analyzeEquationTargetTable('Index([Standard], 10)', quantVars).targetTable).toBe('StandardResult');
    expect(analyzeEquationTargetTable('Index([Factor.Sample], 1)', vars).targetTable).toBe('SampleCustom');
    expect(analyzeEquationTargetTable('Yval([Factor.Sample], 1)', vars).targetTable).toBe('SampleCustom');

    const mkEq = (idx: number, id: string, name: string, content: string) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      s.id = id;
      s.name = name;
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
        s.params.equationResult.decimalSetting.decimalPlace = 6;
      }
      return s;
    };

    m.preProcessChain = [
      mkEq(0, 'e_idx', 'Idx10', 'Index([Sample], 10)'),
      mkEq(1, 'e_mean_split', 'MeanIdxSplit', 'Mean([Idx10])'),
      mkEq(2, 'e_mean_nested', 'MeanIdxNested', 'Mean(Index([Sample], 10))'),
      mkEq(3, 'e_idx_vec', 'IdxVec', 'Index([Factor.Sample], 1)'),
      mkEq(4, 'e_yval_vec', 'YvalVec', 'Yval([Factor.Sample], 1)'),
    ];

    const rows = executeProcessingPipeline(m, 'preProcessChain').equationRows;
    const [rBlank, rS1, rS2] = rows;

    // EQ-701: Per-sample spectrum indexing shows member values on Sample rows and null (—) on Blank row
    expect(rBlank.equations[0].rawNumber).toBeNull();
    const s1Val = rS1.equations[0].rawNumber!;
    const s2Val = rS2.equations[0].rawNumber!;
    expect(s1Val).not.toBeCloseTo(s2Val, 5);

    // EQ-702: Mean([Idx10]) and Mean(Index([Sample], 10)) both equal the exact cross-sample average on every row
    const expectedMean = (s1Val + s2Val) / 2;
    for (const r of rows) {
      expect(r.equations[1].rawNumber).toBeCloseTo(expectedMean, 6);
      expect(r.equations[2].rawNumber).toBeCloseTo(expectedMean, 6);
      // EQ-703: Index([Factor.Sample], 1) and Yval([Factor.Sample], 1) both return scalar 6
      expect(r.equations[3].rawNumber).toBe(6);
      expect(r.equations[4].rawNumber).toBe(6);
    }
  });

  it('EQ-704/705: MetaD reads geometric metadata from referenced spectrum points and rejects unavailable reference acquisition metadata', () => {
    const m = createMethodSeed({ id: 972, methodType: 'Scan', name: 'MetaD_Reference_Parity' });
    m.dataCollection.start = 200;
    m.dataCollection.end = 400;
    m.dataCollection.interval = 1;
    m.dataCollection.slitWidth = 2;
    m.dataCollection.scanSpeed = 480;

    const refRec: ReferenceSpectrumRecord = {
      id: 'ref_n_csv_704',
      name: 'n.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      profile: 'blank',
      ordinate: 'A',
      rangeLabel: '250–270 nm',
      capturedAt: '2026-12-19',
      points: [
        { x: 250, y: 2 },
        { x: 260, y: 2 },
        { x: 270, y: 2 },
      ],
    };

    const mkEq = (idx: number, id: string, name: string, content: string, bindRef = false) => {
      const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
      s.id = id;
      s.name = name;
      if (s.type === 'Equation') {
        s.params.name = name;
        s.params.variableName = name;
        s.params.content = content;
        s.params.equationResult.columnName = name;
        if (bindRef) {
          s.params.spectra = [{ spectrumId: refRec.id, name: refRec.name }];
        }
      }
      return s;
    };

    m.preProcessChain = [
      mkEq(0, 'm_npts', 'RefNpts', 'MetaD("n.csv", "Npts")', true),
      mkEq(1, 'm_start', 'RefStart', 'MetaD("n.csv", "Start")', true),
      mkEq(2, 'm_end', 'RefEnd', 'MetaD("n.csv", "End")', true),
      mkEq(3, 'm_int', 'RefInterval', 'MetaD("n.csv", "Interval")', true),
      mkEq(4, 'm_slit_ref', 'RefSlit', 'MetaD("n.csv", "Slit")', true),
      mkEq(5, 'm_speed_ref', 'RefSpeed', 'MetaD("n.csv", "Speed")', true),
      mkEq(6, 'm_slit_smp', 'SampleSlit', 'MetaD([Sample], "Slit")'),
      mkEq(7, 'm_npts_smp', 'SampleNpts', 'MetaD([Sample], "Npts")'),
    ];

    const rows = executeProcessingPipeline(m, 'preProcessChain', {
      referenceSpectra: [...REFERENCE_SPECTRUM_LIBRARY, refRec],
    }).equationRows;
    const sampleRow = rows.find((r) => r.sampleType === 'Sample')!;

    // EQ-704: Reference spectrum geometric metadata matches n.csv (3 pts, 250-270, interval 10) instead of main spectrum
    expect(sampleRow.equations[0].rawNumber).toBe(3);
    expect(sampleRow.equations[1].rawNumber).toBe(250);
    expect(sampleRow.equations[2].rawNumber).toBe(270);
    expect(sampleRow.equations[3].rawNumber).toBe(10);

    // EQ-705: Reference spectrum without Slit/Speed returns null with explicit unavailable reason (never borrows main method's 2/480)
    expect(sampleRow.equations[4].rawNumber).toBeNull();
    expect(sampleRow.equations[4].errorReason).toContain('Slit width is unavailable');
    expect(sampleRow.equations[5].rawNumber).toBeNull();
    expect(sampleRow.equations[5].errorReason).toContain('Scan speed is unavailable');

    // Main method's own sample spectrum still reads method acquisition metadata and its own point count cleanly
    expect(sampleRow.equations[6].rawNumber).toBe(2);
    expect(sampleRow.equations[7].rawNumber).toBe(141);
  });

  it('UI-701/702/703: saves valid drafts on disabled steps, preserves dormant invalid drafts, and resolves multi-step rename chains in one save', () => {
    // UI-701 & UI-702: Disabled step valid draft persists across save/close/reopen; invalid disabled draft stays dormant until re-enabled
    useWorkbenchStore.getState().openMethodTab(101);
    const m101 = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    const purityStep = m101.postProcessChain[0];
    expect(purityStep.type).toBe('Equation');

    // Disable step and enter valid variable name draft "Renamed_Disabled"
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      m.postProcessChain[0].enabled = false;
    });
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: purityStep.id,
      draft: 'Renamed_Disabled',
      origin: 'Purity_260_280',
      error: null,
    });
    useWorkbenchStore.getState().saveCurrentMethodDirect();
    const afterSave = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    expect(afterSave.dirty).toBe(false);
    expect(afterSave.postProcessChain[0].type === 'Equation' && afterSave.postProcessChain[0].params.variableName).toBe(
      'Renamed_Disabled'
    );

    // Close and reopen method tab -> persisted name stays "Renamed_Disabled"
    useWorkbenchStore.getState().closeMethodTab(101);
    useWorkbenchStore.getState().openMethodTab(101);
    const reopened = useWorkbenchStore.getState().methods.find((x) => x.id === 101)!;
    expect(reopened.postProcessChain[0].type === 'Equation' && reopened.postProcessChain[0].params.variableName).toBe(
      'Renamed_Disabled'
    );

    // Put invalid draft on disabled step -> save still succeeds, re-enabling immediately restores validation issue
    useWorkbenchStore.getState().setEquationVarDraft({
      methodId: 101,
      chain: 'postProcessChain',
      stepId: purityStep.id,
      draft: 'Quant.Concentration',
      origin: 'Renamed_Disabled',
      error: 'Conflicts with Quant Results variable "Quant.Concentration"',
    });
    useWorkbenchStore.getState().saveCurrentMethodDirect();
    expect(useWorkbenchStore.getState().methods.find((x) => x.id === 101)!.dirty).toBe(false);
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      m.postProcessChain[0].enabled = true;
    });
    const reEnabledIssues = getValidationIssuesWithPendingDraft(
      useWorkbenchStore.getState().methods.find((x) => x.id === 101)!,
      useWorkbenchStore.getState().referenceSpectra,
      useWorkbenchStore.getState().equationVarDrafts
    );
    expect(reEnabledIssues.some((i) => i.fieldId === `proc-${purityStep.id}-variableName`)).toBe(true);
    useWorkbenchStore.getState().clearEquationVarDraft(101, 'postProcessChain', purityStep.id);

    // Restore method 101 clean state
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      const s = m.postProcessChain[0];
      if (s.type === 'Equation') {
        s.enabled = true;
        s.params.variableName = 'Purity_260_280';
        s.params.condition.condition = 'Purity_260_280';
      }
    });
    useWorkbenchStore.getState().saveCurrentMethodDirect();

    // UI-703: 4-step chained rename VarA -> VarB -> VarC -> VarD -> VarE completes in a SINGLE save
    useWorkbenchStore.getState().createBlankMethod({
      instrumentSubType: 'Lambda 365+',
      methodType: 'Scan',
      name: 'Chain_Rename_Test',
      folderId: 'qc',
    });
    const chainMethod = useWorkbenchStore.getState().methods.find((x) => x.name === 'Chain_Rename_Test')!;
    const stepIds: string[] = [];
    useWorkbenchStore.getState().mutateActiveMethod((m) => {
      m.isNew = false;
      m.preProcessChain = ['VarA', 'VarB', 'VarC', 'VarD'].map((name, idx) => {
        const s = createDefaultProcessStep('Equation', m, 'preProcessChain', idx);
        if (s.type === 'Equation') {
          s.name = name;
          s.params.name = name;
          s.params.variableName = name;
          s.params.content = 'Yval([Sample], 260)';
          s.params.equationResult.columnName = name;
        }
        stepIds.push(s.id);
        return s;
      });
    });

    const targets = [
      { idx: 0, origin: 'VarA', draft: 'VarB' },
      { idx: 1, origin: 'VarB', draft: 'VarC' },
      { idx: 2, origin: 'VarC', draft: 'VarD' },
      { idx: 3, origin: 'VarD', draft: 'VarE' },
    ];
    for (const t of targets) {
      useWorkbenchStore.getState().setEquationVarDraft({
        methodId: chainMethod.id,
        chain: 'preProcessChain',
        stepId: stepIds[t.idx],
        draft: t.draft,
        origin: t.origin,
        error: null,
      });
    }

    // Single save resolves the entire 4-step chain without false save blocking
    useWorkbenchStore.getState().saveCurrentMethodDirect();
    const savedChain = useWorkbenchStore.getState().methods.find((x) => x.id === chainMethod.id)!;
    expect(savedChain.dirty).toBe(false);
    expect(
      savedChain.preProcessChain.map((s) => (s.type === 'Equation' ? s.params.variableName : ''))
    ).toEqual(['VarB', 'VarC', 'VarD', 'VarE']);

    // Clean up temporary method
    useWorkbenchStore.getState().closeMethodTab(chainMethod.id);
    useWorkbenchStore.getState().deleteMethod(chainMethod.id);
  });

  it('PL-02 & UX-01: duplicateProcessStep generates non-conflicting identifiers, forbids PeakTable duplication, and issues carry selection spans', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const origEq = m.postProcessChain[0];
    expect(origEq.type).toBe('Equation');

    const copy1 = duplicateProcessStep(origEq, m);
    expect(copy1).not.toBeNull();
    expect(copy1!.id).not.toBe(origEq.id);
    if (origEq.type === 'Equation' && copy1 && copy1.type === 'Equation') {
      expect(copy1.params.name).not.toBe(origEq.params.name);
      expect(copy1.params.variableName).not.toBe(origEq.params.variableName);
      expect(copy1.params.columnKey).not.toBe(origEq.params.columnKey);
      expect(copy1.params.equationResult.columnName).not.toBe(origEq.params.equationResult.columnName);
      expect(copy1.params.favoriteId).toBeNull();
      // Self-referencing conditional target updates to the cloned variableName
      expect(copy1.params.condition.condition).toBe(copy1.params.variableName);

      m.postProcessChain.push(copy1);
      syncEquationColumns(m);
      expect(processingIssues(m)).toEqual([]);

      // Second duplicate produces distinct non-conflicting identifiers again
      const copy2 = duplicateProcessStep(origEq, m);
      expect(copy2).not.toBeNull();
      if (copy2 && copy2.type === 'Equation') {
        expect(copy2.params.variableName).not.toBe(copy1.params.variableName);
        m.postProcessChain.push(copy2);
        syncEquationColumns(m);
        expect(processingIssues(m)).toEqual([]);
      }

      // Syntax error issue carries character selection offsets for jump-to-error highlighting
      copy1.params.content = '1+';
      const syntaxIssues = processingIssues(m).filter((i) => i.fieldId === `proc-${copy1.id}-content`);
      expect(syntaxIssues.length).toBeGreaterThan(0);
      expect(syntaxIssues[0].selectionStart).toBeDefined();
      expect(syntaxIssues[0].selectionLength).toBeDefined();
    }

    // Singleton PeakTable must never be duplicated
    const peakStep = createDefaultProcessStep('PeakTable', m, 'preProcessChain', 0);
    expect(duplicateProcessStep(peakStep, m)).toBeNull();
  });

  it('EQ-03: Equation Studio shadow draft cascades renames without mutating base method and blocks invalid Apply', () => {
    const m = createMethodSeed({ methodType: 'ScanningQuant' });
    const eq1 = m.postProcessChain[0];
    expect(eq1.type).toBe('Equation');
    if (eq1.type !== 'Equation') return;

    const eq2 = createDefaultProcessStep('Equation', m, 'postProcessChain', 1);
    expect(eq2.type).toBe('Equation');
    if (eq2.type !== 'Equation') return;
    eq2.params.name = 'Scaled Purity';
    eq2.params.variableName = 'Scaled_Purity';
    eq2.params.content = '[Purity_260_280] * 2';
    eq2.params.equationResult.columnName = 'Scaled_Purity';
    m.postProcessChain.push(eq2);
    syncEquationColumns(m);

    // Clone eq1 as a Studio draft and rename Purity_260_280 -> Purity_New while changing precision
    const draftStep = JSON.parse(JSON.stringify(eq1)) as typeof eq1;
    draftStep.params.equationResult.decimalSetting = {
      mode: 'DecimalPlace',
      significantFigure: 4,
      decimalPlace: 3,
    };

    const shadow = buildEquationStudioShadowMethod(
      m,
      'postProcessChain',
      draftStep,
      'Purity_New',
      'Purity_260_280'
    );

    // Base method remains completely untouched
    expect(eq1.params.variableName).toBe('Purity_260_280');
    expect(eq2.params.content).toBe('[Purity_260_280] * 2');

    // Shadow method updates self condition + downstream expression and evaluates cleanly
    expect(shadow.variableError).toBeNull();
    expect(shadow.renamedCount).toBe(2); // self condition + eq2 expression
    expect(shadow.downstreamDependents.map((d) => d.id)).toEqual([eq2.id]);
    const shadowEq2 = shadow.shadowMethod.postProcessChain[1];
    expect(shadowEq2.type === 'Equation' && shadowEq2.params.content).toBe('[Purity_New] * 2');
    expect(
      validateEquationStudioApply(m, shadow.shadowMethod, 'postProcessChain', eq1.id).ok
    ).toBe(true);

    // Invalid formula blocks Apply and reports self issue with character span
    draftStep.params.content = '1+';
    const invalidShadow = buildEquationStudioShadowMethod(
      m,
      'postProcessChain',
      draftStep,
      'Purity_New',
      'Purity_260_280'
    );
    const invalidCheck = validateEquationStudioApply(
      m,
      invalidShadow.shadowMethod,
      'postProcessChain',
      eq1.id
    );
    expect(invalidCheck.ok).toBe(false);
    expect(invalidCheck.selfIssues.length).toBeGreaterThan(0);
    expect(invalidCheck.selfIssues[0].selectionStart).toBeDefined();
  });

  it('PV-01: spectral pipeline exposes operator summaries, suppresses raw overlay on unit change, tracks imported provenance, and highlights selected peaks', () => {
    const m = createMethodSeed({ methodType: 'Scan' });
    const peakStep = m.preProcessChain.find((s) => s.type === 'PeakTable')!;
    const pipe = executeProcessingPipeline(m, 'preProcessChain');
    expect(pipe.peaks.length).toBeGreaterThan(0);
    expect(pipe.hasImportedReference).toBe(false);
    expect(pipe.stepMetaById[peakStep.id]?.summary).toContain('peak(s)');

    // Highlighted peak produces Selected Peak series on ECharts option
    const optHighlighted = buildSpectrumChartOption(m, 'processing', 'light', {
      highlightedPeak: pipe.peaks[0],
      activeStepId: peakStep.id,
    });
    const seriesNames = ((optHighlighted.series as Array<{ name?: string }>) ?? []).map((s) => s.name);
    expect(seriesNames).toContain('Raw Spectrum');
    expect(seriesNames).toContain('Selected Peak');

    // Normalize records ref value & scale factor
    const norm = createDefaultProcessStep('Normalize', m, 'preProcessChain', 1);
    m.preProcessChain = [norm];
    const normPipe = executeProcessingPipeline(m, 'preProcessChain');
    expect(normPipe.stepMetaById[norm.id]?.normalizeFactor).toBeGreaterThan(0);
    expect(normPipe.stepMetaById[norm.id]?.summary).toContain('Scale ×');

    // ConvertX hides incompatible Raw Spectrum overlay and records original range
    const convX = createDefaultProcessStep('ConvertX', m, 'preProcessChain', 0);
    m.preProcessChain = [convX];
    const convPipe = executeProcessingPipeline(m, 'preProcessChain');
    expect(convPipe.rawCompatible).toBe(false);
    expect(convPipe.stepMetaById[convX.id]?.originalXUnit).toBe('nm');
    expect(convPipe.stepMetaById[convX.id]?.convertedXUnit).toBe('cm-1');
    const convOpt = buildSpectrumChartOption(m, 'processing', 'light', { activeStepId: convX.id });
    const convSeriesNames = ((convOpt.series as Array<{ name?: string }>) ?? []).map((s) => s.name);
    expect(convSeriesNames).not.toContain('Raw Spectrum');

    // Difference with an Imported file reference marks hasImportedReference and overlays reference curve
    const importedRef: ReferenceSpectrumRecord = {
      id: 'ref_imported_test',
      name: 'Measured_Solvent.csv',
      source: 'ImportedFile',
      category: 'SampleResultData',
      methodType: 'Scan',
      abscissaUnit: 'nm',
      minX: 200,
      maxX: 400,
      rangeLabel: '200 – 400 nm',
      ordinate: 'A',
      capturedAt: '2026-12-19 12:00',
      simulated: false,
      profile: 'blank',
      points: [
        { x: 200, y: 0.05 },
        { x: 300, y: 0.04 },
        { x: 400, y: 0.03 },
      ],
    };
    const diff = createDefaultProcessStep('Difference', m, 'preProcessChain', 0);
    if (diff.type === 'Difference') {
      diff.params.referenceId = importedRef.id;
      diff.params.referenceName = importedRef.name;
    }
    m.preProcessChain = [diff];
    const lib = [importedRef, ...REFERENCE_SPECTRUM_LIBRARY];
    const diffPipe = executeProcessingPipeline(m, 'preProcessChain', { referenceSpectra: lib });
    expect(diffPipe.hasImportedReference).toBe(true);
    expect(diffPipe.stepMetaById[diff.id]?.referenceSource).toBe('ImportedFile');
    const diffOpt = buildSpectrumChartOption(m, 'processing', 'light', {
      referenceSpectra: lib,
      activeStepId: diff.id,
    });
    const diffSeriesNames = ((diffOpt.series as Array<{ name?: string }>) ?? []).map((s) => s.name);
    expect(diffSeriesNames).toContain('Ref: Measured_Solvent.csv');
  });
});
