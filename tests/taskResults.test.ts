import { afterEach, describe, expect, it } from 'vitest';
import { EnumTaskStatus } from '@/contracts';
import type { ProcessStep } from '@/schemas/processingSchema';
import { resetWorkbenchServices } from '@/services';
import { createMethodSeed, useWorkbenchStore } from '@/store/useWorkbenchStore';
import { syncEquationColumns } from '@/utils/processingChain';
import { buildSpectrumChartOption } from '@/utils/spectrumEngine';
import {
  buildTaskExecutionResult,
  mapTargetTableToResultTable,
  resolveTemperatureContext,
  routeMethodEquationsToResultTables,
} from '@/utils/taskResults';

function makeEq(
  id: string,
  name: string,
  variableName: string,
  content: string,
  columnName = name,
  unit = 'A'
): ProcessStep {
  return {
    id,
    type: 'Equation',
    name,
    enabled: true,
    params: {
      favoriteId: null,
      name,
      variableName,
      content,
      spectra: [],
      columnKey: `eq_${id}`,
      targetTable: 'SampleResult',
      equationResult: {
        columnName,
        unit,
        color: '#20242D',
        decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
      },
      condition: {
        condition: '',
        operator: '<>',
        value1: '',
        value2: '',
        trueAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: 'positive' },
        falseAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: 'negative' },
      },
    },
  };
}

afterEach(() => {
  resetWorkbenchServices();
});

describe('Task Results 6-Table Routing & Data Mapping', () => {
  it('maps all EquationTargetTable values onto the 6 canonical result tables', () => {
    expect(mapTargetTableToResultTable('Sample')).toBe('SampleResult');
    expect(mapTargetTableToResultTable('SampleResult')).toBe('SampleResult');
    expect(mapTargetTableToResultTable('Standard')).toBe('StandardResult');
    expect(mapTargetTableToResultTable('StandardResult')).toBe('StandardResult');
    expect(mapTargetTableToResultTable('SampleReplicate')).toBe('SampleReplicate');
    expect(mapTargetTableToResultTable('StandardReplicate')).toBe('StandardReplicate');
    expect(mapTargetTableToResultTable('SampleCustom')).toBe('SampleCustom');
    expect(mapTargetTableToResultTable('StandardCustom')).toBe('StandardCustom');
    expect(mapTargetTableToResultTable('Pending')).toBeNull();
  });

  it('routes equations across all 6 tables via analyzeEquationTargetTable and isolates Pending conflicts', () => {
    const method = createMethodSeed({ id: 901, methodType: 'ScanningQuant' });
    method.tableFormat.replicates = 2;
    method.tableFormat.mode = 'Replicates';
    method.postProcessChain = [
      makeEq('eq_sr', 'Sample Ratio', 'SampleRatio', 'Yval([All], 260) / Yval([All], 280)', 'SampleRatio', 'ratio'),
      makeEq('eq_stdr', 'Std A260', 'StdA260', 'Yval([Standard], 260)', 'StdA260', 'A'),
      makeEq('eq_srep', 'Rep A260', 'RepA260', 'Yval([Replicates], 260)', 'RepA260', 'A'),
      makeEq('eq_stdrep', 'Std Rep A260', 'StdRepA260', 'Yval([Standard Replicates], 260)', 'StdRepA260', 'A'),
      makeEq('eq_scust', 'Mean Sample A260', 'MeanSampleA260', 'Mean(Yval([Sample], 260))', 'MeanSampleA260', 'A'),
      makeEq('eq_stdcust', 'Mean Std A260', 'MeanStdA260', 'Mean(Yval([Standard], 260))', 'MeanStdA260', 'A'),
      makeEq('eq_conflict', 'Bad Scope Mix', 'BadMix', 'Yval([Sample], 260) + Yval([Standard], 260)', 'BadMix', 'A'),
    ];
    syncEquationColumns(method);

    const routed = routeMethodEquationsToResultTables(method);
    expect(routed.byTable.SampleResult.map((c) => c.stepId)).toEqual(['eq_sr']);
    expect(routed.byTable.StandardResult.map((c) => c.stepId)).toEqual(['eq_stdr']);
    expect(routed.byTable.SampleReplicate.map((c) => c.stepId)).toEqual(['eq_srep']);
    expect(routed.byTable.StandardReplicate.map((c) => c.stepId)).toEqual(['eq_stdrep']);
    expect(routed.byTable.SampleCustom.map((c) => c.stepId)).toEqual(['eq_scust']);
    expect(routed.byTable.StandardCustom.map((c) => c.stepId)).toEqual(['eq_stdcust']);
    expect(routed.pending).toHaveLength(1);
    expect(routed.pending[0].stepId).toBe('eq_conflict');
    expect(routed.pending[0].conflictReason).toMatch(/incompatible variable scopes/i);
  });

  it('builds 6 populated result tables, per-sample spectra, PeakTable features, and task chart options', () => {
    const method = createMethodSeed({ id: 902, methodType: 'ScanningQuant' });
    method.tableFormat.replicates = 2;
    method.tableFormat.mode = 'Replicates';
    method.preProcessChain.push({
      id: 'pk_1',
      type: 'PeakTable',
      name: 'Peak Table',
      enabled: true,
      params: {
        ordinate: 'A',
        thresholdA: 0.15,
        thresholdT: 1,
        start: 200,
        end: 400,
        peaks: true,
        bases: true,
        displayType: 'TopX',
        topXPeaks: 5,
        actualDataPoint: false,
        abscissaDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 1 },
        ordinateDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
      },
    });
    method.postProcessChain = [
      makeEq('eq_sr', 'Purity', 'Purity', 'Yval([All], 260) / Yval([All], 280)', 'Purity', 'ratio'),
      makeEq('eq_stdr', 'Std260', 'Std260', 'Yval([Standard], 260)', 'Std260', 'A'),
      makeEq('eq_srep', 'Rep260', 'Rep260', 'Yval([Replicates], 260)', 'Rep260', 'A'),
      makeEq('eq_stdrep', 'StdRep260', 'StdRep260', 'Yval([Standard Replicates], 260)', 'StdRep260', 'A'),
      makeEq('eq_scust', 'MeanSample260', 'MeanSample260', 'Mean(Yval([Sample], 260))', 'MeanSample260', 'A'),
      makeEq('eq_stdcust', 'MeanStd260', 'MeanStd260', 'Mean(Yval([Standard], 260))', 'MeanStd260', 'A'),
    ];
    syncEquationColumns(method);

    const bundle = buildTaskExecutionResult(method);

    // 7 default samples = 3 Standard + 4 non-Standard (Blank, Sample x2, Control)
    expect(bundle.tables.SampleResult).toHaveLength(4);
    expect(bundle.tables.StandardResult).toHaveLength(3);
    expect(bundle.tables.SampleReplicate).toHaveLength(8);
    expect(bundle.tables.StandardReplicate).toHaveLength(6);
    expect(bundle.tables.SampleCustom).toHaveLength(1);
    expect(bundle.tables.StandardCustom).toHaveLength(1);

    // Sample & Standard result equation values
    expect(bundle.tables.SampleResult[1].equations.eq_sr.rawNumber).not.toBeNull();
    expect(bundle.tables.StandardResult[0].equations.eq_stdr.rawNumber).not.toBeNull();

    // Replicate equation values evaluated per replicate spectrum
    expect(bundle.tables.SampleReplicate[2].equations.eq_srep.rawNumber).not.toBeNull();
    expect(bundle.tables.StandardReplicate[0].equations.eq_stdrep.rawNumber).not.toBeNull();

    // Custom scalar summaries carry finite values and linked spectrum keys
    expect(bundle.tables.SampleCustom[0].rawNumber).not.toBeNull();
    expect(bundle.tables.SampleCustom[0].linkedRowKey).toBeTruthy();
    expect(bundle.tables.StandardCustom[0].rawNumber).not.toBeNull();

    // Per-sample spectrum & peak detection linkage
    const sampleRow = bundle.tables.SampleResult.find((r) => r.sampleType === 'Sample')!;
    const spec = bundle.spectraByRowKey[sampleRow.rowKey];
    expect(spec.processed.length).toBeGreaterThan(20);
    expect(spec.peaks.length).toBeGreaterThan(0);

    // ECharts taskResults adapter builds linked series + highlighted peak
    const option = buildSpectrumChartOption(
      method,
      {
        kind: 'taskResults',
        seriesList: bundle.tables.SampleResult.map((r) => ({
          rowKey: r.rowKey,
          label: r.sampleId,
          sampleType: r.sampleType,
          raw: bundle.spectraByRowKey[r.rowKey].raw,
          processed: bundle.spectraByRowKey[r.rowKey].processed,
        })),
        selectedRowKey: sampleRow.rowKey,
        showAllOverlay: true,
        showRaw: true,
        xUnit: bundle.xUnit,
        yUnit: bundle.yUnit,
        rawCompatible: bundle.rawCompatible,
        peakThreshold: bundle.peakThreshold,
        peaks: spec.peaks,
        highlightedPeak: spec.peaks[0],
      },
      'dark'
    );
    expect(option.animation).toBe(false);
    expect(Array.isArray(option.series)).toBe(true);
    const seriesIds = (option.series as Array<{ id?: string }>).map((s) => s.id);
    expect(seriesIds).toContain(`sample::${sampleRow.rowKey}`);
    expect(seriesIds).toContain('peaks::selected');
  });

  it('populates measured temperature columns for PTCK and Routine Peltier, and reserves null for ambient', () => {
    // 1. PTCK (Lambda 365+)
    const ptckMethod = createMethodSeed({
      id: 903,
      instrumentSubType: 'Lambda 365+',
      methodType: 'ThermalDenaturation',
    });
    ptckMethod.accessories.peltier = true;
    ptckMethod.accessories.tempTarget = 55.0;
    ptckMethod.accessories.settings.peltier.monitor = 'Probe 1';
    ptckMethod.accessories.settings.peltier.probe1 = true;

    const ptckCtx = resolveTemperatureContext(ptckMethod);
    expect(ptckCtx.controllerKind).toBe('PTCK');
    expect(ptckCtx.enabled).toBe(true);
    const ptckBundle = buildTaskExecutionResult(ptckMethod);
    const ptckTemp = ptckBundle.tables.SampleResult[0].temperature;
    expect(ptckTemp?.controllerKind).toBe('PTCK');
    expect(ptckTemp?.actualTempC).not.toBeNull();
    expect(ptckTemp?.calcTempC).not.toBeNull();
    expect(ptckTemp?.monitor).toBe('Probe 1');
    expect(ptckTemp?.externalProbeTempC).not.toBeNull();

    // 2. Routine Peltier (Lambda 45)
    const routineMethod = createMethodSeed({
      id: 904,
      instrumentSubType: 'Lambda 45',
      methodType: 'Scan',
    });
    routineMethod.accessories.peltier = true;
    routineMethod.accessories.tempTarget = 37.0;
    routineMethod.accessories.settings.peltier.control = true;
    routineMethod.accessories.settings.peltier.external = true;

    const routineBundle = buildTaskExecutionResult(routineMethod);
    const routineTemp = routineBundle.tables.SampleResult[0].temperature;
    expect(routineTemp?.controllerKind).toBe('Routine');
    expect(routineTemp?.actualTempC).not.toBeNull();
    expect(routineTemp?.calcTempC).toBeNull();
    expect(routineTemp?.monitor).toBe('Block');
    expect(routineTemp?.externalProbeTempC).not.toBeNull();

    // 3. Ambient (Peltier off -> null, never 0)
    const ambientMethod = createMethodSeed({ id: 905, methodType: 'Scan' });
    ambientMethod.accessories.peltier = false;
    const ambientBundle = buildTaskExecutionResult(ambientMethod);
    expect(ambientBundle.temperatureContext.enabled).toBe(false);
    expect(ambientBundle.tables.SampleResult[0].temperature).toBeNull();
  });

  it('executes method-to-task closed loop via taskSlice & ITaskService including Review/Approve and Abort', async () => {
    const store = useWorkbenchStore.getState();
    const initialCount = store.tasks.length;
    const initialAudits = store.auditLogs.length;

    const res = await store.runMethodAsTask(101, {
      taskName: 'Unit_Test_DNA_Run',
      immediate: true,
    });
    expect(res.ok).toBe(true);
    expect(res.taskId).toBeDefined();

    const afterRun = useWorkbenchStore.getState();
    expect(afterRun.tasks.length).toBe(initialCount + 1);
    const created = afterRun.tasks.find((t) => t.id === res.taskId)!;
    expect(created.dto.name).toBe('Unit_Test_DNA_Run');
    expect(created.dto.status).toBe(EnumTaskStatus.Complete);
    expect(afterRun.auditLogs.length).toBeGreaterThan(initialAudits);

    await afterRun.updateTaskLifecycleStatus(created.id, EnumTaskStatus.Reviewed);
    expect(useWorkbenchStore.getState().tasks.find((t) => t.id === created.id)?.dto.status).toBe(
      EnumTaskStatus.Reviewed
    );

    await useWorkbenchStore.getState().updateTaskLifecycleStatus(created.id, EnumTaskStatus.Approved);
    expect(useWorkbenchStore.getState().tasks.find((t) => t.id === created.id)?.dto.status).toBe(
      EnumTaskStatus.Approved
    );

    // Launch non-immediate task and abort immediately
    const runningRes = await useWorkbenchStore.getState().runMethodAsTask(103, {
      taskName: 'Abortable_Scan_Run',
    });
    expect(runningRes.ok).toBe(true);
    expect(
      useWorkbenchStore.getState().tasks.find((t) => t.id === runningRes.taskId)?.dto.status
    ).toBe(EnumTaskStatus.InProgress);

    await useWorkbenchStore.getState().abortTask(runningRes.taskId!);
    expect(
      useWorkbenchStore.getState().tasks.find((t) => t.id === runningRes.taskId)?.dto.status
    ).toBe(EnumTaskStatus.Aborted);
    expect(useWorkbenchStore.getState().instrumentTelemetry.instrumentStatus).toBe('Ready');
  });
});
