import type {
  MeasuredSampleTemperature,
  PeltierTelemetrySnapshot,
  TemperatureControllerKind,
  TemperatureMonitorChannel,
} from '@/contracts';
import type { MethodRecord, SampleRow, SampleType } from '@/schemas/methodSchema';
import type {
  AbscissaUnit,
  ConditionFillTone,
  DecimalFormat,
  EquationStep,
  EquationTargetTable,
  PeakTableParams,
  ProcessChainKey,
  ProcessOrdinateUnit,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import { capabilities } from '@/utils/accessories';
import {
  evaluateConditionRule,
  evaluateEquationDetailed,
  type EvaluatedConditionFormat,
} from '@/utils/equationEngine';
import {
  analyzeEquationTargetTable,
  buildEquationVariables,
  formatDecimalNumber,
  REFERENCE_SPECTRUM_LIBRARY,
} from '@/utils/processingChain';
import {
  applySpectralStep,
  detectPeaksAndBases,
  executeProcessingPipeline,
  generateSampleBaseCurve,
  type DetectedFeature,
  type EquationPreviewCell,
  type SpectrumPoint,
} from '@/utils/spectrumEngine';

export const RESULT_TABLE_KEYS = [
  'SampleResult',
  'StandardResult',
  'SampleReplicate',
  'StandardReplicate',
  'SampleCustom',
  'StandardCustom',
] as const;

export type ResultTableKey = (typeof RESULT_TABLE_KEYS)[number];

export interface ResultTableSpec {
  key: ResultTableKey;
  label: string;
  shortLabel: string;
  domain: 'sample' | 'standard';
  kind: 'result' | 'replicate' | 'custom';
}

export const RESULT_TABLE_SPECS: readonly ResultTableSpec[] = [
  { key: 'SampleResult', label: 'Sample Results', shortLabel: 'SampleResult', domain: 'sample', kind: 'result' },
  { key: 'StandardResult', label: 'Standard Results', shortLabel: 'StandardResult', domain: 'standard', kind: 'result' },
  { key: 'SampleReplicate', label: 'Sample Replicates', shortLabel: 'SampleReplicate', domain: 'sample', kind: 'replicate' },
  { key: 'StandardReplicate', label: 'Standard Replicates', shortLabel: 'StandardReplicate', domain: 'standard', kind: 'replicate' },
  { key: 'SampleCustom', label: 'Sample Custom', shortLabel: 'SampleCustom', domain: 'sample', kind: 'custom' },
  { key: 'StandardCustom', label: 'Standard Custom', shortLabel: 'StandardCustom', domain: 'standard', kind: 'custom' },
] as const;

export interface RoutedEquationColumn {
  stepId: string;
  chain: ProcessChainKey;
  stepIndex: number;
  columnKey: string;
  columnName: string;
  variableName: string;
  unit: string;
  formula: string;
  textColor: string;
  decimalSetting: DecimalFormat;
  rawTargetTable: EquationTargetTable;
  targetTable: ResultTableKey;
}

export interface UnroutedEquationInfo {
  stepId: string;
  chain: ProcessChainKey;
  name: string;
  variableName: string;
  formula: string;
  conflictReason?: string;
}

export interface RoutedEquationTableMap {
  byTable: Record<ResultTableKey, RoutedEquationColumn[]>;
  all: RoutedEquationColumn[];
  pending: UnroutedEquationInfo[];
}

export interface TaskEquationCellValue {
  stepId: string;
  columnKey: string;
  columnName: string;
  unit: string;
  textColor: string;
  rawNumber: number | null;
  displayText: string;
  errorReason?: string;
  format: EvaluatedConditionFormat;
}

export interface TaskResultRow {
  rowKey: string;
  sourceSampleRowId: string;
  sampleId: string;
  sampleType: SampleType;
  cell: string;
  status: 'Complete' | 'Aborted' | 'Pending';
  replicateIndex?: number;
  replicateCount?: number;
  concentration: number | null;
  factor: number;
  quantConcentration: number | null;
  quantOrdinate: number | null;
  rateSlope: number | null;
  rateActivity: number | null;
  wavelengthValues: Record<number, number>;
  temperature: MeasuredSampleTemperature | null;
  equations: Record<string, TaskEquationCellValue>;
  rowFillTone: ConditionFillTone;
  peakCount: number;
}

export interface TaskCustomSummaryRow {
  rowKey: string;
  stepId: string;
  targetTable: 'SampleCustom' | 'StandardCustom';
  metricName: string;
  variableName: string;
  formula: string;
  rawNumber: number | null;
  displayText: string;
  unit: string;
  textColor: string;
  format: EvaluatedConditionFormat;
  errorReason?: string;
  linkedRowKey: string | null;
}

export interface TaskSpectrumEntry {
  rowKey: string;
  label: string;
  sampleId: string;
  sampleType: SampleType;
  replicateIndex?: number;
  raw: SpectrumPoint[];
  processed: SpectrumPoint[];
  peaks: DetectedFeature[];
  wavelengthValues: Record<number, number>;
}

export interface TaskTemperatureContext {
  controllerKind: TemperatureControllerKind | null;
  enabled: boolean;
  targetTempC: number | null;
  monitor: TemperatureMonitorChannel;
  showBlock: boolean;
  showProbe1: boolean;
  showProbe2: boolean;
  showPredicted: boolean;
  showExternalProbe: boolean;
}

export interface TaskResultBundle {
  routedEquations: RoutedEquationTableMap;
  tables: {
    SampleResult: TaskResultRow[];
    StandardResult: TaskResultRow[];
    SampleReplicate: TaskResultRow[];
    StandardReplicate: TaskResultRow[];
    SampleCustom: TaskCustomSummaryRow[];
    StandardCustom: TaskCustomSummaryRow[];
  };
  spectraByRowKey: Record<string, TaskSpectrumEntry>;
  orderedSpectrumKeys: string[];
  xUnit: AbscissaUnit;
  yUnit: ProcessOrdinateUnit;
  rawCompatible: boolean;
  isDiscrete: boolean;
  wavelengths: number[];
  peakThreshold: number | null;
  peakParams: PeakTableParams | null;
  temperatureContext: TaskTemperatureContext;
  peltierSnapshot: PeltierTelemetrySnapshot | null;
}

/**
 * Maps canonical UV-Touch `EquationTargetTable` values produced by `analyzeEquationTargetTable`
 * onto the 6 result workspace tables (`SampleResult`, `StandardResult`, `SampleReplicate`,
 * `StandardReplicate`, `SampleCustom`, `StandardCustom`).
 */
export function mapTargetTableToResultTable(target: EquationTargetTable): ResultTableKey | null {
  switch (target) {
    case 'Sample':
    case 'SampleResult':
      return 'SampleResult';
    case 'Standard':
    case 'StandardResult':
      return 'StandardResult';
    case 'SampleReplicate':
      return 'SampleReplicate';
    case 'StandardReplicate':
      return 'StandardReplicate';
    case 'SampleCustom':
      return 'SampleCustom';
    case 'StandardCustom':
      return 'StandardCustom';
    case 'Pending':
      return null;
  }
}

/**
 * Directly consumes `analyzeEquationTargetTable` for every enabled Equation step across
 * `preProcessChain` and `postProcessChain` to determine its destination among the 6 result tables.
 */
export function routeMethodEquationsToResultTables(method: MethodRecord): RoutedEquationTableMap {
  const byTable: Record<ResultTableKey, RoutedEquationColumn[]> = {
    SampleResult: [],
    StandardResult: [],
    SampleReplicate: [],
    StandardReplicate: [],
    SampleCustom: [],
    StandardCustom: [],
  };
  const all: RoutedEquationColumn[] = [];
  const pending: UnroutedEquationInfo[] = [];

  const chains: ProcessChainKey[] = ['preProcessChain', 'postProcessChain'];
  for (const chain of chains) {
    method[chain].forEach((step, stepIndex) => {
      if (step.type !== 'Equation' || !step.enabled) return;
      const vars = buildEquationVariables(method, chain, stepIndex);
      const analysis = analyzeEquationTargetTable(step.params.content, vars);
      const mapped = mapTargetTableToResultTable(analysis.targetTable);

      if (!mapped) {
        pending.push({
          stepId: step.id,
          chain,
          name: step.params.name || step.name,
          variableName: step.params.variableName,
          formula: step.params.content,
          conflictReason: analysis.conflictReason,
        });
        return;
      }

      const columnName =
        step.params.equationResult.columnName.trim() ||
        step.params.name.trim() ||
        step.params.variableName.trim() ||
        'Equation';

      const routed: RoutedEquationColumn = {
        stepId: step.id,
        chain,
        stepIndex,
        columnKey: step.params.columnKey,
        columnName,
        variableName: step.params.variableName.trim(),
        unit: step.params.equationResult.unit.trim(),
        formula: step.params.content.trim(),
        textColor: step.params.equationResult.color,
        decimalSetting: step.params.equationResult.decimalSetting,
        rawTargetTable: analysis.targetTable,
        targetTable: mapped,
      };
      byTable[mapped].push(routed);
      all.push(routed);
    });
  }

  return { byTable, all, pending };
}

export function resolveTemperatureContext(method: MethodRecord): TaskTemperatureContext {
  const cap = capabilities[method.instrumentSubType];
  const controllerKind = cap.temperature;
  const peltier = method.accessories.settings.peltier;
  const enabled = Boolean(method.accessories.peltier && controllerKind !== null);

  if (!enabled || !controllerKind) {
    return {
      controllerKind,
      enabled: false,
      targetTempC: null,
      monitor: peltier.monitor,
      showBlock: false,
      showProbe1: false,
      showProbe2: false,
      showPredicted: false,
      showExternalProbe: false,
    };
  }

  if (controllerKind === 'PTCK') {
    return {
      controllerKind: 'PTCK',
      enabled: true,
      targetTempC: method.accessories.tempTarget,
      monitor: peltier.monitor,
      showBlock: true,
      showProbe1: peltier.probe1 || peltier.monitor === 'Probe 1',
      showProbe2: peltier.probe2 || peltier.monitor === 'Probe 2',
      showPredicted: true,
      showExternalProbe: peltier.probe1 || peltier.probe2,
    };
  }

  return {
    controllerKind: 'Routine',
    enabled: true,
    targetTempC: peltier.control ? method.accessories.tempTarget : null,
    monitor: 'Block',
    showBlock: true,
    showProbe1: false,
    showProbe2: false,
    showPredicted: false,
    showExternalProbe: peltier.external,
  };
}

function deterministicOffset(seed: number, scale: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  const frac = s - Math.floor(s);
  return (frac * 2 - 1) * scale;
}

function buildMeasuredSampleTemperature(
  method: MethodRecord,
  ctx: TaskTemperatureContext,
  sampleId: string,
  rowIndex: number,
  replicateIndex: number,
  capturedAt: string
): MeasuredSampleTemperature | null {
  if (!ctx.enabled || !ctx.controllerKind) return null;

  const baseTarget =
    method.methodType === 'ThermalDenaturation' && method.ramps.length > 0
      ? Number(((method.ramps[0].start + method.ramps[0].end) / 2).toFixed(2))
      : ctx.targetTempC ?? 25.0;

  const seed = rowIndex * 17 + replicateIndex * 31 + method.id;
  const blockTempC = Number((baseTarget + deterministicOffset(seed, 0.14)).toFixed(2));

  if (ctx.controllerKind === 'PTCK') {
    const probeOffset = ctx.monitor === 'Block' ? -0.18 : 0.04;
    const probeTemp = Number((blockTempC + probeOffset + deterministicOffset(seed + 3, 0.08)).toFixed(2));
    const actualTempC = ctx.monitor === 'Block' ? blockTempC : probeTemp;
    const calcTempC = Number((actualTempC - 0.07 + deterministicOffset(seed + 7, 0.05)).toFixed(2));

    return {
      sampleId,
      controllerKind: 'PTCK',
      actualTempC,
      calcTempC,
      monitor: ctx.monitor,
      blockTempC,
      externalProbeTempC: ctx.showExternalProbe ? probeTemp : null,
      capturedAt,
    };
  }

  const extProbe = ctx.showExternalProbe
    ? Number((blockTempC - 0.12 + deterministicOffset(seed + 5, 0.09)).toFixed(2))
    : null;

  return {
    sampleId,
    controllerKind: 'Routine',
    actualTempC: blockTempC,
    calcTempC: null,
    monitor: 'Block',
    blockTempC,
    externalProbeTempC: extProbe,
    capturedAt,
  };
}

function buildPeltierTelemetrySnapshot(
  ctx: TaskTemperatureContext,
  lastTemp: MeasuredSampleTemperature | null,
  timestamp: string
): PeltierTelemetrySnapshot | null {
  if (!ctx.enabled || !ctx.controllerKind) return null;
  const blockTemp = lastTemp?.blockTempC ?? ctx.targetTempC ?? 25.0;
  const probe1 = ctx.showProbe1 ? (lastTemp?.externalProbeTempC ?? Number((blockTemp - 0.15).toFixed(2))) : null;
  const probe2 = ctx.showProbe2 ? Number((blockTemp - 0.22).toFixed(2)) : null;

  return {
    controllerKind: ctx.controllerKind,
    statusDesc: 'Holding',
    targetTempC: ctx.targetTempC,
    monitor: ctx.monitor,
    isBlockOn: true,
    blockTempC: blockTemp,
    isProbe1On: ctx.showProbe1,
    probe1TempC: probe1,
    isProbe2On: ctx.showProbe2,
    probe2TempC: probe2,
    predictedTempC: ctx.controllerKind === 'PTCK' ? (lastTemp?.calcTempC ?? Number((blockTemp - 0.06).toFixed(2))) : null,
    externalProbeTempC: lastTemp?.externalProbeTempC ?? null,
    unit: '°C',
    timestamp,
  };
}

function findEquationStep(
  method: MethodRecord,
  col: RoutedEquationColumn
): EquationStep | null {
  const step = method[col.chain][col.stepIndex];
  if (step && step.type === 'Equation' && step.id === col.stepId) return step;
  const fallback = method[col.chain].find((s) => s.id === col.stepId);
  return fallback && fallback.type === 'Equation' ? fallback : null;
}

function toTaskEquationCell(
  col: RoutedEquationColumn,
  previewCell: EquationPreviewCell | undefined
): TaskEquationCellValue {
  if (!previewCell) {
    return {
      stepId: col.stepId,
      columnKey: col.columnKey,
      columnName: col.columnName,
      unit: col.unit,
      textColor: col.textColor,
      rawNumber: null,
      displayText: '—',
      format: { matched: false, active: false, displayText: '—', fillTone: '', applyToRow: false },
    };
  }
  return {
    stepId: col.stepId,
    columnKey: col.columnKey,
    columnName: col.columnName,
    unit: col.unit,
    textColor: col.textColor,
    rawNumber: previewCell.rawNumber,
    displayText: previewCell.displayText,
    errorReason: previewCell.errorReason,
    format: previewCell.format,
  };
}

function processSingleCurve(
  method: MethodRecord,
  rawPoints: SpectrumPoint[],
  baseXUnit: AbscissaUnit,
  baseYUnit: ProcessOrdinateUnit,
  refLibrary: ReferenceSpectrumRecord[]
): { processed: SpectrumPoint[]; xUnit: AbscissaUnit; yUnit: ProcessOrdinateUnit } {
  let pts = rawPoints.map((p) => ({ ...p }));
  let xUnit = baseXUnit;
  let yUnit = baseYUnit;

  for (const step of method.preProcessChain) {
    if (!step.enabled || step.type === 'Equation' || step.type === 'PeakTable') continue;
    const res = applySpectralStep(pts, step, xUnit, yUnit, refLibrary);
    if (res.error) break;
    pts = res.points;
    xUnit = res.xUnit;
    yUnit = res.yUnit;
  }

  return { processed: pts, xUnit, yUnit };
}

function sampleScaleForRow(row: SampleRow, idx: number): number {
  if (row.type === 'Blank') return 0.04;
  if (row.type === 'Standard') return 0.45 + (idx % 4) * 0.25;
  if (row.type === 'Control') return 0.92;
  return 0.78 + (idx % 5) * 0.14;
}

export interface BuildTaskResultOptions {
  referenceSpectra?: ReferenceSpectrumRecord[];
  capturedAt?: string;
  rowStatus?: 'Complete' | 'Aborted' | 'Pending';
}

/**
 * Executes a method's dual processing chains and builds the complete 6-table Task Result Bundle
 * (`SampleResult`, `StandardResult`, `SampleReplicate`, `StandardReplicate`, `SampleCustom`,
 * `StandardCustom`), per-sample/replicate spectra, PeakTable features, and measured temperatures.
 */
export function buildTaskExecutionResult(
  method: MethodRecord,
  options: BuildTaskResultOptions = {}
): TaskResultBundle {
  const refLibrary = options.referenceSpectra ?? REFERENCE_SPECTRUM_LIBRARY;
  const capturedAt = options.capturedAt ?? new Date().toISOString();
  const rowStatus = options.rowStatus ?? 'Complete';
  const routedEquations = routeMethodEquationsToResultTables(method);
  const temperatureContext = resolveTemperatureContext(method);

  const prePipeline = executeProcessingPipeline(method, 'preProcessChain', { referenceSpectra: refLibrary });
  const postPipeline = executeProcessingPipeline(method, 'postProcessChain', { referenceSpectra: refLibrary });

  const isDiscrete = method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant';
  const wavelengths = isDiscrete ? [...method.dataCollection.wavelengths] : [];
  const isQuant = method.methodType === 'ScanningQuant' || method.methodType === 'WavelengthQuant';
  const isTimeDrive = method.methodType === 'TimeDrive';
  const replicateCount = Math.max(1, method.tableFormat.replicates);

  // Merge pre & post equation cells by sample index and stepId
  const eqCellByRowAndStep = method.samples.map((_, idx) => {
    const map = new Map<string, EquationPreviewCell>();
    for (const cell of prePipeline.equationRows[idx]?.equations ?? []) {
      map.set(cell.stepId, cell);
    }
    for (const cell of postPipeline.equationRows[idx]?.equations ?? []) {
      map.set(cell.stepId, cell);
    }
    return map;
  });

  const sampleResultRows: TaskResultRow[] = [];
  const standardResultRows: TaskResultRow[] = [];
  const sampleReplicateRows: TaskResultRow[] = [];
  const standardReplicateRows: TaskResultRow[] = [];
  const spectraByRowKey: Record<string, TaskSpectrumEntry> = {};
  const orderedSpectrumKeys: string[] = [];

  let latestTemp: MeasuredSampleTemperature | null = null;
  const repLabel = method.tableFormat.mode === 'Replicates' ? 'Replicate' : 'Measurement';

  // Helper to evaluate replicate-targeted equations against a replicate's own spectrum
  const evaluateReplicateEquations = (
    cols: RoutedEquationColumn[],
    repSpectrum: SpectrumPoint[],
    repDiscrete: Map<number, number> | undefined,
    repIdx: number,
    row: SampleRow,
    isStandard: boolean
  ): { cells: Record<string, TaskEquationCellValue>; rowFillTone: ConditionFillTone } => {
    const cells: Record<string, TaskEquationCellValue> = {};
    let rowFillTone: ConditionFillTone = '';
    const numericVars: Record<string, number> = {
      Factor: Number.isFinite(row.factor) ? row.factor : 1,
    };
    const concNum = Number(row.concentration);
    if (Number.isFinite(concNum)) {
      numericVars.Concentration = concNum;
    }

    const spectraByVar: Record<string, SpectrumPoint[]> = {
      All: repSpectrum,
      Sample: repSpectrum,
      Standard: repSpectrum,
      Replicates: repSpectrum,
      Measurements: repSpectrum,
      'Standard Replicates': repSpectrum,
      'Standard Measurements': repSpectrum,
      [`${repLabel}${repIdx}`]: repSpectrum,
      [`Standard ${repLabel}${repIdx}`]: repSpectrum,
    };
    if (row.sampleId.trim()) {
      const sid = row.sampleId.trim();
      spectraByVar[`${sid}.${repLabel}s`] = repSpectrum;
      spectraByVar[`${sid}.Standard ${repLabel}s`] = repSpectrum;
      spectraByVar[`${sid}.${row.type}`] = repSpectrum;
    }

    const discreteByVar: Record<string, Map<number, number>> | undefined =
      repDiscrete && repDiscrete.size > 0
        ? {
            All: repDiscrete,
            Sample: repDiscrete,
            Standard: repDiscrete,
            Replicates: repDiscrete,
            Measurements: repDiscrete,
            'Standard Replicates': repDiscrete,
            'Standard Measurements': repDiscrete,
            [`${repLabel}${repIdx}`]: repDiscrete,
            [`Standard ${repLabel}${repIdx}`]: repDiscrete,
          }
        : undefined;

    for (const col of cols) {
      const step = findEquationStep(method, col);
      if (!step) continue;
      // Rewrite nested replicate group variable references cleanly onto this replicate's spectrum
      const detail = evaluateEquationDetailed(step.params.content, {
        currentRowKey: `${row.id}_rep${repIdx}`,
        spectrum: repSpectrum,
        spectraByVar,
        discretePoints: repDiscrete,
        discreteByVar,
        numericVars,
        metadata: {
          slit: method.dataCollection.slitWidth,
          speed: method.dataCollection.scanSpeed,
          interval: method.dataCollection.interval,
          start: repSpectrum[0]?.x ?? prePipeline.start,
          end: repSpectrum[repSpectrum.length - 1]?.x ?? prePipeline.end,
          npts: repSpectrum.length,
        },
      });
      const val = detail.value;
      if (val !== null && col.variableName) {
        numericVars[col.variableName] = val;
      }
      const formatted = val !== null ? formatDecimalNumber(val, col.decimalSetting) : '—';
      const condFmt =
        val !== null
          ? evaluateConditionRule(
              step.params.condition,
              formatted,
              col.variableName ? { ...numericVars, [col.variableName]: val } : numericVars
            )
          : { matched: false, active: false, displayText: '—', fillTone: '' as ConditionFillTone, applyToRow: false };

      if (condFmt.applyToRow && condFmt.fillTone && !rowFillTone) {
        rowFillTone = condFmt.fillTone;
      }
      // Standard vs Sample scoping sanity
      if ((isStandard && col.targetTable === 'StandardReplicate') || (!isStandard && col.targetTable === 'SampleReplicate')) {
        cells[col.stepId] = {
          stepId: col.stepId,
          columnKey: col.columnKey,
          columnName: col.columnName,
          unit: col.unit,
          textColor: col.textColor,
          rawNumber: val,
          displayText: condFmt.displayText,
          errorReason: val === null ? detail.reason : undefined,
          format: condFmt,
        };
      }
    }

    return { cells, rowFillTone };
  };

  method.samples.forEach((row, idx) => {
    const isStandard = row.type === 'Standard';
    const rowKey = `${isStandard ? 'std' : 'smp'}::${row.id || idx}`;
    const specRecord = prePipeline.sampleSpectra[idx];
    const eqMap = eqCellByRowAndStep[idx];
    const sc = sampleScaleForRow(row, idx);
    const wavelengthValues = prePipeline.equationRows[idx]?.wavelengthValues ?? {};
    const temp = buildMeasuredSampleTemperature(method, temperatureContext, row.sampleId, idx, 0, capturedAt);
    if (temp) latestTemp = temp;

    const targetCols = isStandard
      ? routedEquations.byTable.StandardResult
      : routedEquations.byTable.SampleResult;

    const equations: Record<string, TaskEquationCellValue> = {};
    let rowFillTone: ConditionFillTone = '';
    for (const col of targetCols) {
      const cell = toTaskEquationCell(col, eqMap.get(col.stepId));
      equations[col.stepId] = cell;
      if (cell.format.applyToRow && cell.format.fillTone && !rowFillTone) {
        rowFillTone = cell.format.fillTone;
      }
    }

    const parsedConc = row.concentration.trim() !== '' && Number.isFinite(Number(row.concentration))
      ? Number(row.concentration)
      : null;

    const resultRow: TaskResultRow = {
      rowKey,
      sourceSampleRowId: row.id,
      sampleId: row.sampleId || `Row ${idx + 1}`,
      sampleType: row.type,
      cell: row.cell || '—',
      status: rowStatus,
      replicateCount,
      concentration: parsedConc,
      factor: row.factor,
      quantConcentration: isQuant ? (parsedConc ?? Number((sc * 55).toFixed(2))) : null,
      quantOrdinate: isQuant ? Number((sc * 0.62).toFixed(4)) : null,
      rateSlope: isTimeDrive ? Number((sc * 0.0124).toFixed(5)) : null,
      rateActivity: isTimeDrive ? Number((sc * 124.5).toFixed(2)) : null,
      wavelengthValues,
      temperature: temp,
      equations,
      rowFillTone,
      peakCount: specRecord?.peaks.length ?? 0,
    };

    if (isStandard) {
      standardResultRows.push(resultRow);
    } else {
      sampleResultRows.push(resultRow);
    }

    spectraByRowKey[rowKey] = {
      rowKey,
      label: resultRow.sampleId,
      sampleId: resultRow.sampleId,
      sampleType: row.type,
      raw: specRecord?.raw ?? [],
      processed: specRecord?.processed ?? [],
      peaks: specRecord?.peaks ?? [],
      wavelengthValues,
    };
    orderedSpectrumKeys.push(rowKey);

    // Replicate expansion for SampleReplicate and StandardReplicate
    for (let rep = 1; rep <= replicateCount; rep++) {
      const repRowKey = `${isStandard ? 'stdrep' : 'smprep'}::${row.id || idx}::r${rep}`;
      const jitter = replicateCount > 1 ? deterministicOffset(idx * 23 + rep * 11 + method.id, 0.025) : 0;
      const repRaw =
        replicateCount === 1 && specRecord
          ? specRecord.raw
          : generateSampleBaseCurve(method, Math.max(0.02, sc * (1 + jitter)), idx * 0.35 + rep * 0.19, row.type === 'Blank');
      const repProcessedInfo =
        replicateCount === 1 && specRecord
          ? { processed: specRecord.processed, xUnit: prePipeline.xUnit, yUnit: prePipeline.yUnit }
          : processSingleCurve(method, repRaw, prePipeline.rawXUnit, prePipeline.rawYUnit, refLibrary);
      const repPeaks =
        prePipeline.peakParams && repProcessedInfo.processed.length > 0
          ? detectPeaksAndBases(repProcessedInfo.processed, prePipeline.peakParams, repProcessedInfo.yUnit).peaks
          : [];

      const repWls: Record<number, number> = {};
      const repDiscMap = new Map<number, number>();
      for (const wl of wavelengths) {
        const baseVal = wavelengthValues[wl] ?? 0;
        const val = Number((baseVal * (1 + jitter)).toFixed(4));
        repWls[wl] = val;
        repDiscMap.set(wl, val);
      }

      const repTemp = buildMeasuredSampleTemperature(method, temperatureContext, row.sampleId, idx, rep, capturedAt);
      const repCols = isStandard
        ? routedEquations.byTable.StandardReplicate
        : routedEquations.byTable.SampleReplicate;
      const repEval = evaluateReplicateEquations(
        repCols,
        repProcessedInfo.processed,
        isDiscrete ? repDiscMap : undefined,
        rep,
        row,
        isStandard
      );

      const repRow: TaskResultRow = {
        rowKey: repRowKey,
        sourceSampleRowId: row.id,
        sampleId: row.sampleId || `Row ${idx + 1}`,
        sampleType: row.type,
        cell: row.cell || '—',
        status: rowStatus,
        replicateIndex: rep,
        replicateCount,
        concentration: parsedConc,
        factor: row.factor,
        quantConcentration: isQuant ? Number(((parsedConc ?? sc * 55) * (1 + jitter * 0.4)).toFixed(2)) : null,
        quantOrdinate: isQuant ? Number((sc * 0.62 * (1 + jitter)).toFixed(4)) : null,
        rateSlope: isTimeDrive ? Number((sc * 0.0124 * (1 + jitter)).toFixed(5)) : null,
        rateActivity: isTimeDrive ? Number((sc * 124.5 * (1 + jitter)).toFixed(2)) : null,
        wavelengthValues: repWls,
        temperature: repTemp,
        equations: repEval.cells,
        rowFillTone: repEval.rowFillTone,
        peakCount: repPeaks.length,
      };

      if (isStandard) {
        standardReplicateRows.push(repRow);
      } else {
        sampleReplicateRows.push(repRow);
      }

      spectraByRowKey[repRowKey] = {
        rowKey: repRowKey,
        label: `${repRow.sampleId} #${rep}`,
        sampleId: repRow.sampleId,
        sampleType: row.type,
        replicateIndex: rep,
        raw: repRaw,
        processed: repProcessedInfo.processed,
        peaks: repPeaks,
        wavelengthValues: repWls,
      };
    }
  });

  // Build SampleCustom and StandardCustom summary rows from routed scalar equations
  const buildCustomRows = (
    targetTable: 'SampleCustom' | 'StandardCustom',
    fallbackRowKey: string | null
  ): TaskCustomSummaryRow[] => {
    const cols = routedEquations.byTable[targetTable];
    return cols.map((col) => {
      // Find first sample row that produced a finite value for this scalar equation
      let matchedCell: EquationPreviewCell | undefined;
      for (let i = 0; i < eqCellByRowAndStep.length; i++) {
        const candidate = eqCellByRowAndStep[i].get(col.stepId);
        if (candidate && candidate.rawNumber !== null) {
          matchedCell = candidate;
          break;
        }
        if (!matchedCell && candidate) {
          matchedCell = candidate;
        }
      }
      const cell = toTaskEquationCell(col, matchedCell);
      return {
        rowKey: `custom::${targetTable}::${col.stepId}`,
        stepId: col.stepId,
        targetTable,
        metricName: col.columnName,
        variableName: col.variableName,
        formula: col.formula,
        rawNumber: cell.rawNumber,
        displayText: cell.displayText,
        unit: col.unit,
        textColor: col.textColor,
        format: cell.format,
        errorReason: cell.errorReason,
        linkedRowKey: fallbackRowKey,
      };
    });
  };

  const firstSampleKey = sampleResultRows.find((r) => r.sampleType === 'Sample')?.rowKey ?? sampleResultRows[0]?.rowKey ?? null;
  const firstStandardKey = standardResultRows[0]?.rowKey ?? null;

  const sampleCustomRows = buildCustomRows('SampleCustom', firstSampleKey);
  const standardCustomRows = buildCustomRows('StandardCustom', firstStandardKey);
  const peltierSnapshot = buildPeltierTelemetrySnapshot(temperatureContext, latestTemp, capturedAt);

  return {
    routedEquations,
    tables: {
      SampleResult: sampleResultRows,
      StandardResult: standardResultRows,
      SampleReplicate: sampleReplicateRows,
      StandardReplicate: standardReplicateRows,
      SampleCustom: sampleCustomRows,
      StandardCustom: standardCustomRows,
    },
    spectraByRowKey,
    orderedSpectrumKeys,
    xUnit: prePipeline.xUnit,
    yUnit: prePipeline.yUnit,
    rawCompatible: prePipeline.rawCompatible,
    isDiscrete,
    wavelengths,
    peakThreshold: prePipeline.peakThreshold,
    peakParams: prePipeline.peakParams,
    temperatureContext,
    peltierSnapshot,
  };
}
