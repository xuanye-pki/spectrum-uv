import type { EChartsOption } from 'echarts';
import { i18n } from '@/i18n';
import type { MethodRecord, OrdinateType } from '@/schemas/methodSchema';
import type {
  AbscissaUnit,
  ConditionFillTone,
  PeakTableParams,
  ProcessChainKey,
  ProcessOrdinateUnit,
  ProcessStep,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import { colors, spacing, typography, type DensityMode, type ThemeMode } from '@/theme/designTokens';
import {
  ABSCISSA_SHORT_UNIT,
  ABSCISSA_UNIT_LABELS,
  analyzeEquationTargetTable,
  buildEquationVariables,
  collectReservedVariableNames,
  convertAbscissaValue,
  findReferenceSpectrum,
  formatDecimalNumber,
  getBaseXContext,
  getReferenceSpectrumBounds,
  isThresholdAOrdinate,
  mapCollectionOrdinate,
  ORDINATE_UNIT_LABELS,
  REFERENCE_SPECTRUM_LIBRARY,
} from '@/utils/processingChain';
import {
  evaluateConditionRule,
  evaluateEquationDetailed,
  interpolateSpectrumY,
  type AlignedNumericVector,
  type AlignedSpectrumVector,
  type EvaluatedConditionFormat,
} from '@/utils/equationEngine';
import { activeColumns, cellValue } from '@/utils/sampleTable';

export interface SpectrumPoint {
  x: number;
  y: number;
}

export interface DetectedFeature {
  x: number;
  y: number;
  kind: 'Peak' | 'Base';
}

export interface EquationPreviewCell {
  stepId: string;
  columnName: string;
  unit: string;
  textColor: string;
  rawNumber: number | null;
  displayText: string;
  errorReason?: string;
  format: EvaluatedConditionFormat;
}

export interface EquationPreviewRow {
  sampleId: string;
  sampleType: string;
  wavelengthValues: Record<number, number>;
  equations: EquationPreviewCell[];
  rowFillTone: ConditionFillTone;
}

export interface PipelineStepError {
  stepId: string;
  stepName: string;
  message: string;
}

export interface StepPreviewMeta {
  stepId: string;
  summary: string;
  detail?: string;
  referenceName?: string;
  referenceSource?: ReferenceSpectrumRecord['source'];
  referencePoints?: SpectrumPoint[];
  referenceXUnit?: AbscissaUnit;
  referenceYUnit?: ProcessOrdinateUnit;
  normalizeTarget?: number;
  normalizeReference?: number;
  normalizeFactor?: number;
  differenceFactor?: number;
  originalXRange?: [number, number];
  originalXUnit?: AbscissaUnit;
  originalYUnit?: ProcessOrdinateUnit;
  convertedXRange?: [number, number];
  convertedXUnit?: AbscissaUnit;
  convertedYUnit?: ProcessOrdinateUnit;
  intervalDelta?: number;
}

export interface ComputedSpectra {
  raw: SpectrumPoint[];
  processed: SpectrumPoint[];
  peaks: DetectedFeature[];
  peakThreshold: number | null;
  peakParams: PeakTableParams | null;
  xUnit: AbscissaUnit;
  yUnit: ProcessOrdinateUnit;
  rawXUnit: AbscissaUnit;
  rawYUnit: ProcessOrdinateUnit;
  rawStart: number;
  rawEnd: number;
  rawCompatible: boolean;
  start: number;
  end: number;
  stepErrors: PipelineStepError[];
  hasImportedReference: boolean;
  stepMetaById: Record<string, StepPreviewMeta>;
}

export interface SampleSpectrumRecord {
  rowId: string;
  sampleId: string;
  sampleType: string;
  raw: SpectrumPoint[];
  processed: SpectrumPoint[];
  peaks: DetectedFeature[];
}

export interface TaskChartSeriesInput {
  rowKey: string;
  label: string;
  sampleType: string;
  raw: SpectrumPoint[];
  processed: SpectrumPoint[];
  wavelengthValues?: Record<number, number>;
}

export interface TaskResultsChartMode {
  kind: 'taskResults';
  seriesList: TaskChartSeriesInput[];
  selectedRowKey: string | null;
  showAllOverlay: boolean;
  showRaw: boolean;
  xUnit: AbscissaUnit;
  yUnit: ProcessOrdinateUnit;
  rawCompatible: boolean;
  peakThreshold: number | null;
  peaks: DetectedFeature[];
  highlightedPeak: DetectedFeature | null;
  discrete?: boolean;
  wavelengths?: number[];
}

export interface PipelineExecutionResult extends ComputedSpectra {
  equationRows: EquationPreviewRow[];
  sampleSpectra: SampleSpectrumRecord[];
}

export interface ComputeSpectraOptions {
  upToStepId?: string;
  referenceSpectra?: ReferenceSpectrumRecord[];
  highlightedPeak?: DetectedFeature | null;
  activeStepId?: string | null;
}

function formatCollectionOrdinateAxisName(ordinate: OrdinateType): string {
  return i18n.t(`common:chart.ordinateAxis.${ordinate}`);
}

export function generateReferenceCurve(
  xs: number[],
  profile: ReferenceSpectrumRecord['profile'] = 'blank'
): number[] {
  if (xs.length === 0) return [];
  let minX = xs[0];
  let maxX = xs[0];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] < minX) minX = xs[i];
    if (xs[i] > maxX) maxX = xs[i];
  }
  const span = Math.max(1e-6, maxX - minX);
  return xs.map((x, idx) => {
    const t = (x - minX) / span;
    switch (profile) {
      case 'blank':
        return Number((0.045 + 0.03 * Math.exp(-t * 4) + 0.004 * Math.sin(idx * 1.1)).toFixed(4));
      case 'solvent':
        return Number((0.08 + 0.16 * Math.exp(-t * 5.2) + 0.02 * Math.exp(-Math.pow((t - 0.5) / 0.12, 2))).toFixed(4));
      case 'dnaStandard':
        return Number((0.05 + 0.65 * Math.exp(-Math.pow((t - 0.3) / 0.065, 2)) + 0.34 * Math.exp(-Math.pow((t - 0.44) / 0.075, 2))).toFixed(4));
      case 'proteinStandard':
        return Number((0.04 + 0.52 * Math.exp(-Math.pow((t - 0.42) / 0.07, 2)) + 0.18 * Math.exp(-Math.pow((t - 0.22) / 0.05, 2))).toFixed(4));
      case 'dichromate':
        return Number((0.05 + 0.48 * Math.exp(-Math.pow((t - 0.28) / 0.08, 2)) + 0.62 * Math.exp(-Math.pow((t - 0.72) / 0.09, 2))).toFixed(4));
    }
  });
}

/**
 * Preserves raw imported data points verbatim for Equation spectral functions
 * (Yval, Ymax, Area, PeakX, etc.) so narrow peaks are never lost to grid resampling.
 * For simulated reference records, generates points strictly across the record's own declared [minX, maxX].
 */
export function resolveReferenceSpectrumPoints(
  record: ReferenceSpectrumRecord,
  _fallbackXs?: number[]
): SpectrumPoint[] {
  if (record.points && record.points.length >= 2) {
    return record.points;
  }
  const { minX, maxX } = getReferenceSpectrumBounds(record);
  const count = 160;
  const xs = Array.from({ length: count + 1 }, (_, i) =>
    Number((minX + ((maxX - minX) * i) / count).toFixed(4))
  );
  const ys = generateReferenceCurve(xs, record.profile);
  return xs.map((x, k) => ({ x, y: ys[k] }));
}

export function resolveReferenceYs(
  xs: number[],
  refId: string | null | undefined,
  refName: string | undefined,
  library: ReferenceSpectrumRecord[] = REFERENCE_SPECTRUM_LIBRARY
): number[] | null {
  const { record } = findReferenceSpectrum(refId, refName, library);
  if (!record) return null;
  const pts = resolveReferenceSpectrumPoints(record);
  const out = xs.map((x) => {
    const v = interpolateSpectrumY(pts, x);
    return Number.isFinite(v) ? Number(v.toFixed(5)) : NaN;
  });
  return out.every(Number.isFinite) ? out : null;
}

function resolveValidatedReferenceYs(
  xs: number[],
  refId: string | null | undefined,
  refName: string | undefined,
  expectedXUnit: AbscissaUnit,
  expectedYUnit: ProcessOrdinateUnit,
  library: ReferenceSpectrumRecord[]
): { ok: true; ys: number[]; record: ReferenceSpectrumRecord } | { ok: false; error: string } {
  if (!refId && !refName?.trim()) {
    return { ok: false, error: 'Reference spectrum is required' };
  }
  const found = findReferenceSpectrum(refId, refName, library);
  if (found.ambiguous) {
    return { ok: false, error: `Multiple reference spectra share the name "${refName}"` };
  }
  const rec = found.record;
  if (!rec) {
    return { ok: false, error: 'Reference spectrum unavailable' };
  }
  if (rec.ordinate !== expectedYUnit) {
    return {
      ok: false,
      error: `Reference spectrum unit (${rec.ordinate}) is incompatible with current ordinate (${expectedYUnit})`,
    };
  }
  const bounds = getReferenceSpectrumBounds(rec);
  if (bounds.xUnit !== expectedXUnit) {
    return {
      ok: false,
      error: `Reference spectrum abscissa (${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) is incompatible with current axis (${ABSCISSA_SHORT_UNIT[expectedXUnit]})`,
    };
  }
  if (xs.length >= 2) {
    const curMin = Math.min(xs[0], xs[xs.length - 1]);
    const curMax = Math.max(xs[0], xs[xs.length - 1]);
    if (bounds.minX > curMin + 1e-6 || bounds.maxX < curMax - 1e-6) {
      return {
        ok: false,
        error: `Reference spectrum range (${bounds.minX}–${bounds.maxX} ${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) does not cover spectrum range (${curMin}–${curMax} ${ABSCISSA_SHORT_UNIT[expectedXUnit]})`,
      };
    }
  }
  const ys = resolveReferenceYs(xs, rec.id, undefined, library);
  if (!ys) {
    return { ok: false, error: 'Reference spectrum data unavailable for current abscissa range' };
  }
  return { ok: true, ys, record: rec };
}

function convertYValue(val: number, from: ProcessOrdinateUnit, to: ProcessOrdinateUnit): number {
  if (from === to) return val;
  if ((from === 'A' || from === 'Energy') && to === '%T') {
    return 100 * Math.pow(10, -Math.max(-2, Math.min(5, val)));
  }
  if (from === '%T' && to === 'A') {
    return -Math.log10(Math.max(1e-4, val / 100));
  }
  let rFrac = 0.5;
  if (from === '%R') rFrac = Math.max(1e-4, Math.min(1, val / 100));
  else if (from === 'log(1/R)') rFrac = Math.max(1e-4, Math.min(1, Math.pow(10, -val)));
  else if (from === 'K-M') {
    const k = Math.max(0, val);
    rFrac = Math.max(1e-4, Math.min(1, 1 + k - Math.sqrt(k * k + 2 * k)));
  } else if (from === 'Energy') {
    rFrac = Math.max(1e-4, Math.min(1, val / 100));
  } else {
    rFrac = Math.max(1e-4, Math.min(1, Math.pow(10, -Math.max(0, val))));
  }

  if (to === '%R') return rFrac * 100;
  if (to === 'log(1/R)') return -Math.log10(rFrac);
  if (to === 'K-M') return ((1 - rFrac) ** 2) / (2 * rFrac);
  if (to === '%T') return rFrac * 100;
  if (to === 'A') return -Math.log10(rFrac);
  return val;
}

function savitzkyGolayWeights(width: number, polyOrder: number, derivOrder: number): number[] {
  const w = Math.max(5, width % 2 === 1 ? width : width + 1);
  const half = Math.floor(w / 2);
  const deg = Math.min(w - 1, Math.max(polyOrder, derivOrder));
  const m = deg + 1;

  const ata: number[][] = Array.from({ length: m }, () => Array(m).fill(0));
  for (let k = -half; k <= half; k++) {
    for (let r = 0; r < m; r++) {
      for (let c = 0; c < m; c++) {
        ata[r][c] += Math.pow(k, r + c);
      }
    }
  }

  const inv: number[][] = Array.from({ length: m }, (_, i) =>
    Array.from({ length: m }, (_, j) => (i === j ? 1 : 0))
  );
  for (let col = 0; col < m; col++) {
    let pivot = col;
    for (let r = col + 1; r < m; r++) {
      if (Math.abs(ata[r][col]) > Math.abs(ata[pivot][col])) pivot = r;
    }
    [ata[col], ata[pivot]] = [ata[pivot], ata[col]];
    [inv[col], inv[pivot]] = [inv[pivot], inv[col]];
    const div = ata[col][col] || 1e-12;
    for (let c = 0; c < m; c++) {
      ata[col][c] /= div;
      inv[col][c] /= div;
    }
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const factor = ata[r][col];
      for (let c = 0; c < m; c++) {
        ata[r][c] -= factor * ata[col][c];
        inv[r][c] -= factor * inv[col][c];
      }
    }
  }

  let factorial = 1;
  for (let f = 2; f <= derivOrder; f++) factorial *= f;

  const weights: number[] = [];
  for (let k = -half; k <= half; k++) {
    let sum = 0;
    for (let j = 0; j < m; j++) {
      sum += inv[derivOrder][j] * Math.pow(k, j);
    }
    weights.push(sum * factorial);
  }
  return weights;
}

/**
 * Monotonic linear resampling that strictly respects [lo, hi] bounds and exact delta
 * (up to 10,000 points for scientific fidelity; display decimation happens separately at chart time).
 */
export function resampleLinear(
  points: SpectrumPoint[],
  start: number,
  end: number,
  delta: number
): SpectrumPoint[] {
  if (points.length < 2 || !Number.isFinite(delta) || delta <= 0) return points;
  const sorted = [...points].sort((a, b) => a.x - b.x);
  const lo = Math.min(start, end);
  const hi = Math.max(start, end);
  if (hi <= lo) return points;

  const maxComputePoints = 10000;
  const expectedSteps = Math.floor((hi - lo) / delta);
  const step = expectedSteps > maxComputePoints ? (hi - lo) / maxComputePoints : delta;

  const xs: number[] = [];
  for (let i = 0; i <= maxComputePoints; i++) {
    const x = lo + i * step;
    if (x >= hi - 1e-9) break;
    xs.push(x);
  }
  if (xs.length === 0 || hi - xs[xs.length - 1] > 1e-9) {
    xs.push(hi);
  }

  return xs.map((x) => ({
    x: Number(x.toFixed(4)),
    y: Number(interpolateSpectrumY(sorted, x).toFixed(5)),
  }));
}

function decimateForChart(points: SpectrumPoint[], maxDisplay = 600): SpectrumPoint[] {
  if (points.length <= maxDisplay) return points;
  const stride = (points.length - 1) / (maxDisplay - 1);
  const out: SpectrumPoint[] = [];
  for (let i = 0; i < maxDisplay; i++) {
    out.push(points[Math.round(i * stride)]);
  }
  return out;
}

export function generateSampleBaseCurve(
  m: MethodRecord,
  scale: number,
  phaseOffset = 0,
  isBlankRow = false
): SpectrumPoint[] {
  const base = getBaseXContext(m);
  const yUnit = mapCollectionOrdinate(m.dataCollection.ordinateType);
  const [start, end] = base.xRange;
  if (!(end > start)) return [];

  const count = 140;
  const raw: SpectrumPoint[] = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const x = start + (end - start) * t;
    let absY: number;

    if (isBlankRow) {
      absY = Math.max(0.005, 0.028 + 0.02 * Math.exp(-t * 3.5) + 0.003 * Math.sin(i * 1.4));
    } else if (m.methodType === 'TimeDrive') {
      const rise = 0.72 * scale * (1 - Math.exp(-t * 3.1));
      const noise = 0.014 * Math.sin(i * 1.9 + phaseOffset) + 0.008 * Math.cos(i * 3.7);
      absY = Math.max(0.02, 0.12 + rise + noise);
    } else if (m.methodType === 'ThermalDenaturation') {
      const tm = 0.56;
      const sigmoid = 1 / (1 + Math.exp(-(t - tm) / 0.065));
      const noise = 0.012 * Math.sin(i * 2.1 + phaseOffset) + 0.006 * Math.cos(i * 4.3);
      absY = Math.max(0.05, 0.42 + 0.34 * scale * sigmoid + noise);
    } else {
      const p1 = 0.86 * scale * Math.exp(-Math.pow((t - 0.3) / 0.065, 2));
      const p2 = 0.46 * scale * Math.exp(-Math.pow((t - 0.44) / 0.075, 2));
      const p3 = 0.24 * scale * Math.exp(-Math.pow((t - 0.68) / 0.05, 2));
      const noise = 0.026 * Math.sin(i * 1.85 + phaseOffset) + 0.014 * Math.cos(i * 3.6);
      absY = Math.max(0.02, 0.06 + p1 + p2 + p3 + noise);
    }

    const y = yUnit === 'A' ? absY : convertYValue(absY, 'A', yUnit);
    raw.push({ x: Number(x.toFixed(4)), y: Number(y.toFixed(5)) });
  }

  return raw;
}

export function applySpectralStep(
  points: SpectrumPoint[],
  step: Exclude<ProcessStep, { type: 'Equation' } | { type: 'PeakTable' }>,
  xUnit: AbscissaUnit,
  yUnit: ProcessOrdinateUnit,
  refLibrary: ReferenceSpectrumRecord[]
): {
  points: SpectrumPoint[];
  xUnit: AbscissaUnit;
  yUnit: ProcessOrdinateUnit;
  breaksRawCompatibility: boolean;
  meta?: StepPreviewMeta;
  usedImportedReference?: boolean;
  error?: string;
} {
  let processed = points;
  let nextXUnit = xUnit;
  let nextYUnit = yUnit;
  let breaksRawCompatibility = false;
  let meta: StepPreviewMeta | undefined;
  let usedImportedReference = false;
  const xShort = ABSCISSA_SHORT_UNIT[xUnit];
  const inMinX = points.length ? Math.min(points[0].x, points[points.length - 1].x) : 0;
  const inMaxX = points.length ? Math.max(points[0].x, points[points.length - 1].x) : 0;

  switch (step.type) {
    case 'Smooth': {
      const w = Math.max(5, step.params.width % 2 === 1 ? step.params.width : step.params.width + 1);
      const half = Math.floor(w / 2);
      const lo = Math.min(step.params.start, step.params.end);
      const hi = Math.max(step.params.start, step.params.end);
      const weights =
        step.params.smoothType === 'SavitzkyGolay'
          ? savitzkyGolayWeights(w, 2, 0)
          : step.params.smoothType === 'Triangular'
            ? Array.from({ length: w }, (_, idx) => half + 1 - Math.abs(idx - half))
            : Array(w).fill(1);
      const weightSum = weights.reduce((a, b) => a + b, 0) || 1;
      const normWeights =
        step.params.smoothType === 'SavitzkyGolay' ? weights : weights.map((v) => v / weightSum);

      processed = processed.map((pt, idx) => {
        if (step.params.overRange && (pt.x < lo || pt.x > hi)) return pt;
        let sum = 0;
        for (let k = -half; k <= half; k++) {
          const j = Math.max(0, Math.min(processed.length - 1, idx + k));
          sum += processed[j].y * normWeights[k + half];
        }
        return { x: pt.x, y: Number(sum.toFixed(5)) };
      });
      const algoLabel =
        step.params.smoothType === 'SavitzkyGolay'
          ? 'Savitzky-Golay'
          : step.params.smoothType === 'Triangular'
            ? 'Triangular'
            : 'Block Average';
      meta = {
        stepId: step.id,
        summary: `${algoLabel} · ${w} pts`,
        detail: step.params.overRange ? `Applied over ${lo}–${hi} ${xShort}` : `Full range (${inMinX}–${inMaxX} ${xShort})`,
      };
      break;
    }
    case 'Derivative': {
      const w = Math.max(5, step.params.width % 2 === 1 ? step.params.width : step.params.width + 1);
      const half = Math.floor(w / 2);
      const order = step.params.order;
      const weights = savitzkyGolayWeights(w, Math.max(order + 1, 3), order);
      const dx = processed.length >= 2 ? Math.max(1e-4, Math.abs(processed[1].x - processed[0].x)) : 1;
      const scale = Math.pow(dx, order);
      processed = processed.map((pt, idx) => {
        let sum = 0;
        for (let k = -half; k <= half; k++) {
          const j = Math.max(0, Math.min(processed.length - 1, idx + k));
          sum += processed[j].y * weights[k + half];
        }
        return { x: pt.x, y: Number((sum / scale).toFixed(6)) };
      });
      breaksRawCompatibility = true;
      const ordLabel = ['1st', '2nd', '3rd', '4th'][order - 1] ?? `${order}th`;
      meta = {
        stepId: step.id,
        summary: `${ordLabel} derivative · ${w} pts`,
        detail: `Original ${yUnit} curve hidden (derivative scale differs)`,
      };
      break;
    }
    case 'Normalize': {
      const target = Number.isFinite(step.params.value) && step.params.value > 0 ? step.params.value : 1;
      const lo = Math.min(step.params.start, step.params.end);
      const hi = Math.max(step.params.start, step.params.end);
      let zeroOffset = 0;
      if (step.params.zeroPoint === 'Autozero') {
        zeroOffset = Math.min(...processed.map((p) => p.y));
      } else if (step.params.zeroPoint === 'Manualzero') {
        const nearest = processed.reduce(
          (best, p) => (Math.abs(p.x - step.params.manualVal) < Math.abs(best.x - step.params.manualVal) ? p : best),
          processed[0]
        );
        zeroOffset = nearest.y;
      }
      const shifted = processed.map((p) => ({ x: p.x, y: p.y - zeroOffset }));
      let refVal = 1;
      if (step.params.flag === 'MaximumOrdinate') {
        const inRange = shifted.filter((p) => p.x >= lo && p.x <= hi);
        const pool = inRange.length ? inRange : shifted;
        refVal = Math.max(...pool.map((p) => p.y));
      } else {
        const nearest = shifted.reduce(
          (best, p) =>
            Math.abs(p.x - step.params.abscissaPoint) < Math.abs(best.x - step.params.abscissaPoint) ? p : best,
          shifted[0]
        );
        refVal = nearest.y;
      }
      const factor = Math.abs(refVal) > 1e-9 ? target / refVal : 1;
      processed = shifted.map((p) => ({ x: p.x, y: Number((p.y * factor).toFixed(5)) }));
      const basisLabel =
        step.params.flag === 'MaximumOrdinate'
          ? `Max in ${lo}–${hi} ${xShort}`
          : `At ${step.params.abscissaPoint} ${xShort}`;
      meta = {
        stepId: step.id,
        summary: `Target ${target} ${yUnit} · Ref ${refVal.toFixed(4)} ${yUnit} · Scale ×${factor.toFixed(3)}`,
        detail:
          step.params.zeroPoint === 'Off'
            ? `${basisLabel} · Zero offset: Off`
            : `${basisLabel} · Zero offset: ${zeroOffset.toFixed(4)} ${yUnit}`,
        normalizeTarget: target,
        normalizeReference: refVal,
        normalizeFactor: factor,
      };
      break;
    }
    case 'Arithmetic': {
      const op = step.params.operator;
      const isUnary = ['log', 'ln', 'sqr', 'sqrt'].includes(op);
      if (isUnary) {
        processed = processed.map((p) => {
          let next = p.y;
          if (op === 'log') next = Math.log10(Math.max(1e-6, p.y));
          else if (op === 'ln') next = Math.log(Math.max(1e-6, p.y));
          else if (op === 'sqr') next = p.y * p.y;
          else if (op === 'sqrt') next = Math.sqrt(Math.max(0, p.y));
          return { x: p.x, y: Number(next.toFixed(5)) };
        });
        meta = {
          stepId: step.id,
          summary: `${op}(Sample)`,
        };
      } else if (step.params.hasParameter) {
        const c = step.params.parameter;
        if (c !== null && Number.isFinite(c) && c !== 0) {
          processed = processed.map((p) => {
            let next = p.y;
            if (op === '+') next = p.y + c;
            else if (op === '-') next = p.y - c;
            else if (op === '*') next = p.y * c;
            else if (op === '/') next = p.y / c;
            return { x: p.x, y: Number(next.toFixed(5)) };
          });
        }
        meta = {
          stepId: step.id,
          summary: `Sample ${op} ${c ?? '—'} (Constant)`,
        };
      } else {
        const refRes = resolveValidatedReferenceYs(
          processed.map((p) => p.x),
          step.params.referenceId,
          step.params.referenceName,
          nextXUnit,
          nextYUnit,
          refLibrary
        );
        if (!refRes.ok) {
          return {
            points: processed,
            xUnit: nextXUnit,
            yUnit: nextYUnit,
            breaksRawCompatibility,
            error: refRes.error,
          };
        }
        const refYs = refRes.ys;
        const refPts = processed.map((p, idx) => ({ x: p.x, y: refYs[idx] ?? 0 }));
        usedImportedReference = refRes.record.source === 'ImportedFile';
        processed = processed.map((p, idx) => {
          const r = refYs[idx] ?? 0;
          let next = p.y;
          if (op === '+') next = p.y + r;
          else if (op === '-') next = p.y - r;
          else if (op === '*') next = p.y * r;
          else if (op === '/') next = Math.abs(r) > 1e-6 ? p.y / r : p.y;
          return { x: p.x, y: Number(next.toFixed(5)) };
        });
        meta = {
          stepId: step.id,
          summary: `Sample ${op} ${refRes.record.name}`,
          detail: `Reference source: ${refRes.record.source === 'ImportedFile' ? 'Imported file' : 'Simulated library'}`,
          referenceName: refRes.record.name,
          referenceSource: refRes.record.source,
          referencePoints: refPts,
          referenceXUnit: nextXUnit,
          referenceYUnit: nextYUnit,
        };
      }
      break;
    }
    case 'Difference': {
      const refRes = resolveValidatedReferenceYs(
        processed.map((p) => p.x),
        step.params.referenceId,
        step.params.referenceName,
        nextXUnit,
        nextYUnit,
        refLibrary
      );
      if (!refRes.ok) {
        return {
          points: processed,
          xUnit: nextXUnit,
          yUnit: nextYUnit,
          breaksRawCompatibility,
          error: refRes.error,
        };
      }
      const refYs = refRes.ys;
      const refPts = processed.map((p, idx) => ({ x: p.x, y: refYs[idx] ?? 0 }));
      usedImportedReference = refRes.record.source === 'ImportedFile';
      let fac = step.params.factor ?? 1;
      if (step.params.autoFactor) {
        let num = 0;
        let den = 0;
        for (let i = 0; i < processed.length; i++) {
          num += processed[i].y * refYs[i];
          den += refYs[i] * refYs[i];
        }
        fac = den > 1e-9 ? Math.min(5, Math.max(0.1, num / den)) : 1;
      }
      processed = processed.map((p, idx) => ({
        x: p.x,
        y: Number((p.y - fac * refYs[idx]).toFixed(5)),
      }));
      meta = {
        stepId: step.id,
        summary: `Sample − ${fac.toFixed(3)} × ${refRes.record.name}`,
        detail: `${step.params.autoFactor ? 'Auto factor' : 'Manual factor'} · ${refRes.record.source === 'ImportedFile' ? 'Imported file' : 'Simulated library'}`,
        referenceName: refRes.record.name,
        referenceSource: refRes.record.source,
        referencePoints: refPts,
        referenceXUnit: nextXUnit,
        referenceYUnit: nextYUnit,
        differenceFactor: fac,
      };
      break;
    }
    case 'ConvertX': {
      const target = step.params.abscissa;
      const prevUnit = nextXUnit;
      if (target !== nextXUnit) {
        const converted = processed
          .map((p) => ({ x: convertAbscissaValue(p.x, nextXUnit, target), y: p.y }))
          .sort((a, b) => a.x - b.x);
        processed = resampleLinear(
          converted,
          converted[0].x,
          converted[converted.length - 1].x,
          Math.max(0.0001, step.params.delta)
        );
        nextXUnit = target;
        breaksRawCompatibility = true;
      }
      const outMinX = processed.length ? Math.min(processed[0].x, processed[processed.length - 1].x) : inMinX;
      const outMaxX = processed.length ? Math.max(processed[0].x, processed[processed.length - 1].x) : inMaxX;
      const outShort = ABSCISSA_SHORT_UNIT[nextXUnit];
      meta = {
        stepId: step.id,
        summary: `${outMinX.toFixed(1)}–${outMaxX.toFixed(1)} ${outShort} · Δ ${step.params.delta} ${outShort}`,
        detail: `Original: ${inMinX.toFixed(1)}–${inMaxX.toFixed(1)} ${ABSCISSA_SHORT_UNIT[prevUnit]} (raw overlay hidden)`,
        originalXRange: [inMinX, inMaxX],
        originalXUnit: prevUnit,
        convertedXRange: [outMinX, outMaxX],
        convertedXUnit: nextXUnit,
        intervalDelta: step.params.delta,
      };
      break;
    }
    case 'ConvertY': {
      const target = step.params.ordinate;
      const prevY = nextYUnit;
      if (target !== nextYUnit) {
        processed = processed.map((p) => ({
          x: p.x,
          y: Number(convertYValue(p.y, nextYUnit, target).toFixed(5)),
        }));
        nextYUnit = target;
        breaksRawCompatibility = true;
      }
      meta = {
        stepId: step.id,
        summary: `${prevY} → ${nextYUnit}`,
        detail:
          prevY !== nextYUnit
            ? `Original ${prevY} overlay hidden (incompatible ordinate units)`
            : `Ordinate unchanged (${nextYUnit})`,
        originalYUnit: prevY,
        convertedYUnit: nextYUnit,
      };
      break;
    }
    case 'Interpolate': {
      const inLen = processed.length;
      processed = resampleLinear(processed, step.params.start, step.params.end, step.params.delta);
      const outMinX = processed.length ? Math.min(processed[0].x, processed[processed.length - 1].x) : step.params.start;
      const outMaxX = processed.length ? Math.max(processed[0].x, processed[processed.length - 1].x) : step.params.end;
      meta = {
        stepId: step.id,
        summary: `${outMinX}–${outMaxX} ${xShort} · Δ ${step.params.delta} ${xShort}`,
        detail: `Resampled ${inLen} → ${processed.length} pts (source ${inMinX}–${inMaxX} ${xShort})`,
        originalXRange: [inMinX, inMaxX],
        originalXUnit: xUnit,
        convertedXRange: [outMinX, outMaxX],
        convertedXUnit: xUnit,
        intervalDelta: step.params.delta,
      };
      break;
    }
  }

  return { points: processed, xUnit: nextXUnit, yUnit: nextYUnit, breaksRawCompatibility, meta, usedImportedReference };
}

export function detectPeaksAndBases(
  processed: SpectrumPoint[],
  params: PeakTableParams,
  yUnit: ProcessOrdinateUnit
): { peaks: DetectedFeature[]; threshold: number } {
  const th = isThresholdAOrdinate(yUnit) ? params.thresholdA : params.thresholdT;
  const lo = Math.min(params.start, params.end);
  const hi = Math.max(params.start, params.end);
  const found: DetectedFeature[] = [];

  for (let i = 2; i < processed.length - 2; i++) {
    const cur = processed[i];
    if (cur.x < lo || cur.x > hi) continue;

    const isMax =
      params.peaks &&
      cur.y >= th &&
      cur.y >= processed[i - 1].y &&
      cur.y >= processed[i + 1].y &&
      cur.y > processed[i - 2].y &&
      cur.y > processed[i + 2].y;

    const isMin =
      params.bases &&
      cur.y <= processed[i - 1].y &&
      cur.y <= processed[i + 1].y &&
      cur.y < processed[i - 2].y &&
      cur.y < processed[i + 2].y;

    if (isMax || isMin) {
      let px = cur.x;
      let py = cur.y;
      if (!params.actualDataPoint) {
        const yL = processed[i - 1].y;
        const yC = cur.y;
        const yR = processed[i + 1].y;
        const denom = yL - 2 * yC + yR;
        if (Math.abs(denom) > 1e-9) {
          const deltaIdx = (0.5 * (yL - yR)) / denom;
          const stepX = (processed[i + 1].x - processed[i - 1].x) / 2;
          px = cur.x + Math.max(-0.5, Math.min(0.5, deltaIdx)) * stepX;
          py = yC - 0.25 * (yL - yR) * deltaIdx;
        }
      }
      found.push({
        x: Number(px.toFixed(4)),
        y: Number(py.toFixed(5)),
        kind: isMax ? 'Peak' : 'Base',
      });
    }
  }

  found.sort((a, b) => (b.kind === a.kind ? b.y - a.y : a.kind === 'Peak' ? -1 : 1));
  return {
    peaks: params.displayType === 'TopX' ? found.slice(0, Math.max(1, params.topXPeaks)) : found,
    threshold: th,
  };
}

function averageSpectra(list: SpectrumPoint[][]): SpectrumPoint[] {
  if (list.length === 0) return [];
  if (list.length === 1) return list[0];
  const len = list[0].length;
  return Array.from({ length: len }, (_, i) => ({
    x: list[0][i].x,
    y: Number((list.reduce((sum, s) => sum + (s[i]?.y ?? 0), 0) / list.length).toFixed(5)),
  }));
}

function averageDiscreteMaps(maps: Array<Map<number, number>>): Map<number, number> {
  const out = new Map<number, number>();
  if (maps.length === 0) return out;
  for (const wl of maps[0].keys()) {
    const avg = maps.reduce((s, m) => s + (m.get(wl) ?? 0), 0) / maps.length;
    out.set(wl, Number(avg.toFixed(5)));
  }
  return out;
}

/**
 * Single sequential pipeline executor that runs Pre-Processing and (optionally) Post-Processing
 * strictly in pipeline order across all sample rows, evaluating every Equation AT ITS EXACT STEP
 * using named sample/blank/standard/reference spectra and upToStepId scoping.
 */
export function executeProcessingPipeline(
  m: MethodRecord,
  chain: ProcessChainKey,
  options: ComputeSpectraOptions = {}
): PipelineExecutionResult {
  const refLibrary = options.referenceSpectra ?? REFERENCE_SPECTRUM_LIBRARY;
  const base = getBaseXContext(m);
  const baseYUnit = mapCollectionOrdinate(m.dataCollection.ordinateType);
  const isDiscrete = m.methodType === 'WavelengthProgram' || m.methodType === 'WavelengthQuant';
  const wls = isDiscrete ? m.dataCollection.wavelengths : [];
  // Compute across ALL sample rows so statistics, named samples, tags, and standards are never truncated by preview paging
  const rows = m.samples;
  const reservedVarNames = collectReservedVariableNames(m);
  const rawMain = generateSampleBaseCurve(m, 1.0, 0, false);

  const sampleScales = rows.map((row, idx) =>
    row.type === 'Blank'
      ? 0.04
      : row.type === 'Standard'
        ? 0.45 + (idx % 4) * 0.25
        : row.type === 'Control'
          ? 0.92
          : 0.78 + (idx % 5) * 0.14
  );

  // Per-row current spectra & discrete wavelength readings
  let currentMain = rawMain.map((p) => ({ ...p }));
  let rowSpectra = rows.map((row, idx) =>
    generateSampleBaseCurve(m, sampleScales[idx], idx * 0.35, row.type === 'Blank')
  );
  const rawRowSpectra = rowSpectra.map((pts) => pts.map((p) => ({ ...p })));
  const rowDiscrete: Array<Map<number, number>> = rows.map((row, idx) => {
    const map = new Map<number, number>();
    const sc = sampleScales[idx];
    for (const wl of wls) {
      const val =
        row.type === 'Blank'
          ? Number((0.008 + (wl % 17) * 0.0004).toFixed(4))
          : Number(
              (
                sc *
                (0.28 +
                  0.68 * Math.exp(-Math.pow((wl - 260) / 28, 2)) +
                  0.34 * Math.exp(-Math.pow((wl - 280) / 34, 2)) +
                  0.52 * Math.exp(-Math.pow((wl - 562) / 45, 2)) +
                  0.56 * Math.exp(-Math.pow((wl - 350) / 35, 2)))
              ).toFixed(4)
            );
      map.set(wl, val);
    }
    return map;
  });

  // Base numeric sample columns & sub-column aligned vectors (keyed by sample row identity; NaN preserved for missing rows)
  const allActiveCols = activeColumns(m.tableFormat, m.accessories.cellChanger);
  const cols = allActiveCols.filter((c) => c.numeric && c.kind !== 'Equation');
  const tagCols = allActiveCols.filter((c) => c.kind === 'Sample Tag' && c.choices?.length);
  const rowKeys = rows.map((r, idx) => r.id || `row_${idx}`);
  const globalAlignedVectors: Record<string, AlignedNumericVector> = {};

  for (const col of cols) {
    const allKeys: string[] = [];
    const allVals: number[] = [];
    const byType: Record<string, { keys: string[]; values: number[] }> = {
      Sample: { keys: [], values: [] },
      Standard: { keys: [], values: [] },
      Control: { keys: [], values: [] },
      Blank: { keys: [], values: [] },
    };
    const byTag: Record<string, { keys: string[]; values: number[] }> = {};

    rows.forEach((row, idx) => {
      const key = rowKeys[idx];
      const raw = cellValue(row, col.key, m.tableFormat).trim();
      const num = raw !== '' ? Number(raw) : NaN;
      const cleanVal = Number.isFinite(num) ? num : NaN;

      allKeys.push(key);
      allVals.push(cleanVal);

      if (byType[row.type]) {
        byType[row.type].keys.push(key);
        byType[row.type].values.push(cleanVal);
      }
      for (const tCol of tagCols) {
        const tagVal = cellValue(row, tCol.key, m.tableFormat).trim();
        if (tagVal) {
          const entry = (byTag[tagVal] ??= { keys: [], values: [] });
          entry.keys.push(key);
          entry.values.push(cleanVal);
        }
      }
    });

    if (allKeys.length > 0) {
      globalAlignedVectors[col.name] = { keys: allKeys, values: allVals, scope: 'all' };
    }
    for (const [tName, entry] of Object.entries(byType)) {
      if (entry.keys.length > 0) {
        globalAlignedVectors[`${col.name}.${tName}`] = {
          keys: entry.keys,
          values: entry.values,
          scope: tName.toLowerCase(),
        };
      }
    }
    for (const [tagName, entry] of Object.entries(byTag)) {
      if (entry.keys.length > 0) {
        globalAlignedVectors[`${col.name}.${tagName}`] = {
          keys: entry.keys,
          values: entry.values,
          scope: `tag:${tagName.toLowerCase()}`,
        };
      }
    }
  }

  // Per-row scalar numeric variables (strictly this row's own values — group vectors remain in globalNumericVectors)
  const rowNumericVars: Array<Record<string, number>> = rows.map((row, idx) => {
    const sc = sampleScales[idx];
    const baseVars: Record<string, number> = {};
    for (const col of cols) {
      const raw = cellValue(row, col.key, m.tableFormat).trim();
      const num = raw !== '' ? Number(raw) : NaN;
      if (Number.isFinite(num)) {
        baseVars[col.name] = num;
        baseVars[`${col.name}.${row.type}`] = num;
        for (const tCol of tagCols) {
          const tagVal = cellValue(row, tCol.key, m.tableFormat).trim();
          if (tagVal) {
            baseVars[`${col.name}.${tagVal}`] = num;
          }
        }
      }
    }
    // Quant & Rate intermediate values become populated before postProcessChain
    baseVars['__quant_conc'] = Number(row.concentration) || Number((sc * 55).toFixed(2));
    baseVars['__quant_ord'] = Number((sc * 0.62).toFixed(4));
    baseVars['__quant_mass'] = Number((sc * 0.985).toFixed(4));
    baseVars['__rate_anal'] = Number((sc * 0.0124).toFixed(5));
    baseVars['__rate_uncorr'] = Number((sc * 0.0131).toFixed(5));
    baseVars['__rate_base'] = 0.0007;
    baseVars['__rate_act'] = Number((sc * 124.5).toFixed(2));
    baseVars['__rate_abs'] = Number((sc * 0.71).toFixed(4));
    baseVars['__rate_conc'] = Number((sc * 42.3).toFixed(2));
    return baseVars;
  });

  const rowEqCells: EquationPreviewCell[][] = rows.map(() => []);
  const rowFillTones: ConditionFillTone[] = rows.map(() => '');

  let xUnit: AbscissaUnit = base.xUnit;
  let yUnit: ProcessOrdinateUnit = baseYUnit;
  let rawCompatible = true;
  let hasImportedReference = false;
  let peaks: DetectedFeature[] = [];
  let peakThreshold: number | null = null;
  let peakParams: PeakTableParams | null = null;
  const stepErrors: PipelineStepError[] = [];
  const stepMetaById: Record<string, StepPreviewMeta> = {};
  let chainHalted = false;

  const evaluateEquationStepAtCurrentState = (
    step: Extract<ProcessStep, { type: 'Equation' }>,
    stepChain: ProcessChainKey,
    stepIdx: number,
    includeInDisplay: boolean
  ) => {
    const pushBlankCells = (reason?: string) => {
      if (!includeInDisplay) return;
      rows.forEach((_, i) => {
        rowEqCells[i].push({
          stepId: step.id,
          columnName: step.params.equationResult.columnName || step.params.name,
          unit: step.params.equationResult.unit,
          textColor: step.params.equationResult.color,
          rawNumber: null,
          displayText: '—',
          errorReason: reason,
          format: { matched: false, active: false, displayText: '—', fillTone: '', applyToRow: false },
        });
      });
    };

    // If an upstream spectral step failed (e.g. missing/unavailable reference spectrum), do not compute misleading values
    if (chainHalted) {
      pushBlankCells('Blocked by upstream processing step error.');
      return;
    }

    // Refuse to evaluate equations with incompatible variable scopes (Pending due to conflict)
    const stepVars = buildEquationVariables(m, stepChain, stepIdx);
    const targetAnalysis = analyzeEquationTargetTable(step.params.content, stepVars);
    if (targetAnalysis.conflictReason) {
      stepErrors.push({
        stepId: step.id,
        stepName: step.name,
        message: targetAnalysis.conflictReason,
      });
      pushBlankCells(targetAnalysis.conflictReason);
      return;
    }

    // Build named spectra snapshot at THIS exact moment in the pipeline
    const byType = (type: string) =>
      rowSpectra.filter((_, i) => rows[i]?.type === type);
    const discreteByType = (type: string) =>
      rowDiscrete.filter((_, i) => rows[i]?.type === type);

    const sampleSpec = averageSpectra(byType('Sample'));
    const blankSpec = averageSpectra(byType('Blank'));
    const controlSpec = averageSpectra(byType('Control'));
    const stdSpec = averageSpectra(byType('Standard'));

    const sampleDisc = averageDiscreteMaps(discreteByType('Sample'));
    const blankDisc = averageDiscreteMaps(discreteByType('Blank'));
    const controlDisc = averageDiscreteMaps(discreteByType('Control'));
    const stdDisc = averageDiscreteMaps(discreteByType('Standard'));

    const sharedSpectra: Record<string, SpectrumPoint[]> = {
      Sample: sampleSpec.length ? sampleSpec : currentMain,
      Blank: blankSpec,
      Control: controlSpec,
      Standard: stdSpec,
    };
    const sharedDiscrete: Record<string, Map<number, number>> = {
      Sample: sampleDisc,
      Blank: blankDisc,
      Control: controlDisc,
      Standard: stdDisc,
    };

    // Sample-identity-aligned spectrum vectors so nested stats like Mean(Yval([Sample], 260))
    // evaluate identically to multi-step Equations (Equation1 = Yval([Sample], 260); Mean([Equation1]))
    const buildSpectrumVectorForRows = (
      indices: number[],
      scope: string
    ): AlignedSpectrumVector => ({
      scope,
      entries: indices.map((idx) => ({
        key: rowKeys[idx],
        points: rowSpectra[idx] ?? currentMain,
        discrete: isDiscrete && wls.length ? rowDiscrete[idx] : undefined,
      })),
    });

    const indicesByType = (type: string) =>
      rows.map((r, idx) => (r.type === type ? idx : -1)).filter((idx) => idx >= 0);

    const sharedSpectraVectors: Record<string, AlignedSpectrumVector> = {
      All: buildSpectrumVectorForRows(rows.map((_, idx) => idx), 'all'),
      Sample: buildSpectrumVectorForRows(indicesByType('Sample'), 'sample'),
      Blank: buildSpectrumVectorForRows(indicesByType('Blank'), 'blank'),
      Control: buildSpectrumVectorForRows(indicesByType('Control'), 'control'),
      Standard: buildSpectrumVectorForRows(indicesByType('Standard'), 'standard'),
    };

    // Sample Tag grouped spectra
    for (const tCol of tagCols) {
      for (const choice of tCol.choices ?? []) {
        const clean = choice.trim();
        if (!clean) continue;
        const matchedIdx = rows
          .map((r, i) => (cellValue(r, tCol.key, m.tableFormat).trim() === clean ? i : -1))
          .filter((i) => i >= 0);
        if (matchedIdx.length > 0) {
          sharedSpectra[clean] = averageSpectra(matchedIdx.map((i) => rowSpectra[i]));
          sharedSpectraVectors[clean] = buildSpectrumVectorForRows(
            matchedIdx,
            `tag:${clean.toLowerCase()}`
          );
          if (isDiscrete) {
            sharedDiscrete[clean] = averageDiscreteMaps(matchedIdx.map((i) => rowDiscrete[i]));
          }
        }
      }
    }

    // Individual sample rows: SampleID.Type
    rows.forEach((r, i) => {
      const sid = r.sampleId.trim();
      if (sid) {
        sharedSpectra[`${sid}.${r.type}`] = rowSpectra[i];
        if (isDiscrete) {
          sharedDiscrete[`${sid}.${r.type}`] = rowDiscrete[i];
        }
      }
    });

    // Reference spectra: preserve RAW imported points verbatim (no resampling!) so narrow peaks are never lost.
    // Expose uniquely named library entries by default, then apply explicit step.params.spectra bindings by spectrumId.
    const xs = currentMain.map((p) => p.x);
    const nameCounts = new Map<string, number>();
    for (const ref of refLibrary) {
      const key = ref.name.toLowerCase();
      nameCounts.set(key, (nameCounts.get(key) ?? 0) + 1);
    }
    const metadataByVar: Record<string, Record<string, number>> = {};
    for (const ref of refLibrary) {
      if ((nameCounts.get(ref.name.toLowerCase()) ?? 0) !== 1) continue;
      sharedSpectra[ref.name] = resolveReferenceSpectrumPoints(ref, xs);
      // Imported/library reference spectra do not carry the active method's instrument slit/speed metadata
      metadataByVar[ref.name] = {};
    }
    for (const binding of step.params.spectra) {
      const rec = refLibrary.find((r) => r.id === binding.spectrumId);
      if (rec) {
        sharedSpectra[binding.name] = resolveReferenceSpectrumPoints(rec, xs);
        metadataByVar[binding.name] = {};
        if (rec.source === 'ImportedFile') {
          hasImportedReference = true;
        }
      } else {
        delete sharedSpectra[binding.name];
        delete metadataByVar[binding.name];
        stepErrors.push({
          stepId: step.id,
          stepName: step.name,
          message: `Reference spectrum "${binding.name}" is unavailable`,
        });
      }
    }

    const metadata = {
      slit: m.dataCollection.slitWidth,
      speed: m.dataCollection.scanSpeed,
      interval: m.dataCollection.interval,
      start: currentMain[0]?.x ?? base.xRange[0],
      end: currentMain[currentMain.length - 1]?.x ?? base.xRange[1],
      npts: currentMain.length,
    };

    const varKey = step.params.variableName.trim();
    const canExportVar = Boolean(varKey) && !reservedVarNames.has(varKey.toLowerCase());
    const isScalarTarget =
      targetAnalysis.targetTable === 'SampleCustom' || targetAnalysis.targetTable === 'StandardCustom';
    let capturedExprVector: AlignedNumericVector | undefined;

    rows.forEach((row, i) => {
      const rowSpec = rowSpectra[i] ?? currentMain;
      const rowDisc = rowDiscrete[i];
      const rowSpectraByVar: Record<string, SpectrumPoint[]> = {
        ...sharedSpectra,
        All: rowSpec,
        Sample: row.type === 'Sample' ? rowSpec : sharedSpectra.Sample,
        Standard: row.type === 'Standard' ? rowSpec : sharedSpectra.Standard,
        Blank: row.type === 'Blank' ? rowSpec : sharedSpectra.Blank,
        Control: row.type === 'Control' ? rowSpec : sharedSpectra.Control,
      };
      const rowDiscreteByVar: Record<string, Map<number, number>> | undefined =
        isDiscrete && wls.length
          ? {
              ...sharedDiscrete,
              All: rowDisc,
              Sample: row.type === 'Sample' ? rowDisc : sharedDiscrete.Sample,
              Standard: row.type === 'Standard' ? rowDisc : sharedDiscrete.Standard,
              Blank: row.type === 'Blank' ? rowDisc : sharedDiscrete.Blank,
              Control: row.type === 'Control' ? rowDisc : sharedDiscrete.Control,
            }
          : undefined;
      for (const tCol of tagCols) {
        const tagVal = cellValue(row, tCol.key, m.tableFormat).trim();
        if (tagVal && tagVal in sharedSpectra) {
          rowSpectraByVar[tagVal] = rowSpec;
          if (rowDiscreteByVar) {
            rowDiscreteByVar[tagVal] = rowDisc;
          }
        }
      }

      const detail = evaluateEquationDetailed(step.params.content, {
        currentRowKey: rowKeys[i],
        spectrum: rowSpec,
        spectraByVar: rowSpectraByVar,
        spectraVectorByVar: sharedSpectraVectors,
        discretePoints: isDiscrete && wls.length ? rowDisc : undefined,
        discreteByVar: rowDiscreteByVar,
        numericVars: rowNumericVars[i],
        alignedVectors: globalAlignedVectors,
        metadata,
        metadataByVar,
      });
      const val = detail.value;
      if (!capturedExprVector && detail.resultType === 'NumericVector' && detail.vector) {
        capturedExprVector = detail.vector;
      }

      if (val !== null) {
        if (canExportVar) {
          rowNumericVars[i][varKey] = val;
        }
      }

      if (!includeInDisplay) return;
      const formatted =
        val !== null ? formatDecimalNumber(val, step.params.equationResult.decimalSetting) : '—';
      // Invalid or non-applicable results must never trigger Pass/Fail conditional formatting
      const condFmt =
        val !== null
          ? evaluateConditionRule(
              step.params.condition,
              formatted,
              varKey ? { ...rowNumericVars[i], [varKey]: val } : rowNumericVars[i]
            )
          : { matched: false, active: false, displayText: '—', fillTone: '' as ConditionFillTone, applyToRow: false };
      if (condFmt.applyToRow && condFmt.fillTone && !rowFillTones[i]) {
        rowFillTones[i] = condFmt.fillTone;
      }
      rowEqCells[i].push({
        stepId: step.id,
        columnName: step.params.equationResult.columnName || step.params.name,
        unit: step.params.equationResult.unit,
        textColor: step.params.equationResult.color,
        rawNumber: val,
        displayText: condFmt.displayText,
        errorReason: val === null ? detail.reason : undefined,
        format: condFmt,
      });
    });

    // Only export true NumericVector equations into globalAlignedVectors.
    // Scalar summary equations (SampleCustom / StandardCustom) remain scalars in rowNumericVars
    // so downstream stats like SD([MeanEq]) match nested SD(Mean(...)) instead of seeing repeated rows.
    if (canExportVar && !isScalarTarget && capturedExprVector) {
      globalAlignedVectors[varKey] = capturedExprVector;
    }
  };

  // 1. Execute preProcessChain sequentially
  let stopped = false;
  for (let preIdx = 0; preIdx < m.preProcessChain.length; preIdx++) {
    const step = m.preProcessChain[preIdx];
    if (step.enabled) {
      if (step.type === 'Equation') {
        evaluateEquationStepAtCurrentState(step, 'preProcessChain', preIdx, chain === 'preProcessChain');
      } else if (step.type === 'PeakTable') {
        if (!chainHalted) {
          peakParams = step.params;
          const det = detectPeaksAndBases(currentMain, step.params, yUnit);
          peaks = det.peaks;
          peakThreshold = det.threshold;
          const pkCount = peaks.filter((pk) => pk.kind === 'Peak').length;
          const baseCount = peaks.filter((pk) => pk.kind === 'Base').length;
          stepMetaById[step.id] = {
            stepId: step.id,
            summary: `${pkCount} peak(s)${step.params.bases ? ` · ${baseCount} base(s)` : ''} · Threshold ≥ ${det.threshold} ${yUnit}`,
            detail: `Range ${step.params.start}–${step.params.end} ${ABSCISSA_SHORT_UNIT[xUnit]} · Click a row to highlight on chart`,
          };
        }
      } else if (!chainHalted) {
        const resMain = applySpectralStep(currentMain, step, xUnit, yUnit, refLibrary);
        if (resMain.error) {
          stepErrors.push({ stepId: step.id, stepName: step.name, message: resMain.error });
          chainHalted = true;
        } else {
          currentMain = resMain.points;
          rowSpectra = rowSpectra.map((rs) => applySpectralStep(rs, step, xUnit, yUnit, refLibrary).points);
          xUnit = resMain.xUnit;
          yUnit = resMain.yUnit;
          if (resMain.breaksRawCompatibility) rawCompatible = false;
          if (resMain.usedImportedReference) hasImportedReference = true;
          if (resMain.meta) stepMetaById[step.id] = resMain.meta;
        }
      }
    }
    if (chain === 'preProcessChain' && options.upToStepId && step.id === options.upToStepId) {
      stopped = true;
      break;
    }
  }

  // 2. Expose Quant / Rate intermediate outputs before Post-Processing (scalars + full vectors)
  if (!stopped && chain === 'postProcessChain') {
    const quantRateMap: Array<[string, string]> = [
      ['Quant.Concentration', '__quant_conc'],
      ['Quant.Ordinate', '__quant_ord'],
      ['Quant.MassFraction', '__quant_mass'],
      ['Rate.AnalyticalSlope', '__rate_anal'],
      ['Rate.UncorrectedSlope', '__rate_uncorr'],
      ['Rate.BaselineSlope', '__rate_base'],
      ['Rate.Activity', '__rate_act'],
      ['Rate.Absorbance', '__rate_abs'],
      ['Rate.Concentration', '__rate_conc'],
    ];
    for (const [pubKey, internalKey] of quantRateMap) {
      const vec: number[] = rows.map(() => NaN);
      for (let i = 0; i < rows.length; i++) {
        const num = rowNumericVars[i][internalKey];
        if (Number.isFinite(num)) {
          rowNumericVars[i][pubKey] = num;
          vec[i] = num;
        }
      }
      if (vec.some(Number.isFinite)) {
        globalAlignedVectors[pubKey] = {
          keys: rowKeys,
          values: vec,
          scope: 'all',
        };
      }
    }

    for (let postIdx = 0; postIdx < m.postProcessChain.length; postIdx++) {
      const step = m.postProcessChain[postIdx];
      if (step.enabled && step.type === 'Equation') {
        evaluateEquationStepAtCurrentState(step, 'postProcessChain', postIdx, true);
      }
      if (options.upToStepId && step.id === options.upToStepId) {
        break;
      }
    }
  }

  const equationRows: EquationPreviewRow[] = rows.map((row, idx) => {
    const wavelengthValues: Record<number, number> = {};
    for (const [wl, val] of rowDiscrete[idx].entries()) {
      wavelengthValues[wl] = val;
    }
    return {
      sampleId: row.sampleId || `Row ${idx + 1}`,
      sampleType: row.type,
      wavelengthValues,
      equations: rowEqCells[idx],
      rowFillTone: rowFillTones[idx],
    };
  });

  const rawStart = rawMain.length ? Math.min(rawMain[0].x, rawMain[rawMain.length - 1].x) : base.xRange[0];
  const rawEnd = rawMain.length ? Math.max(rawMain[0].x, rawMain[rawMain.length - 1].x) : base.xRange[1];
  const finalStart = currentMain.length ? Math.min(currentMain[0].x, currentMain[currentMain.length - 1].x) : base.xRange[0];
  const finalEnd = currentMain.length ? Math.max(currentMain[0].x, currentMain[currentMain.length - 1].x) : base.xRange[1];

  const sampleSpectra: SampleSpectrumRecord[] = rows.map((row, idx) => {
    const procPts = rowSpectra[idx] ?? [];
    const rowPeaks = peakParams && procPts.length > 0 ? detectPeaksAndBases(procPts, peakParams, yUnit).peaks : [];
    return {
      rowId: rowKeys[idx],
      sampleId: row.sampleId || `Row ${idx + 1}`,
      sampleType: row.type,
      raw: rawRowSpectra[idx] ?? [],
      processed: procPts,
      peaks: rowPeaks,
    };
  });

  return {
    raw: rawMain,
    processed: currentMain,
    peaks,
    peakThreshold,
    peakParams,
    xUnit,
    yUnit,
    rawXUnit: base.xUnit,
    rawYUnit: baseYUnit,
    rawStart,
    rawEnd,
    rawCompatible,
    start: finalStart,
    end: finalEnd,
    stepErrors,
    hasImportedReference,
    stepMetaById,
    equationRows,
    sampleSpectra,
  };
}

export function computeMethodSpectra(
  m: MethodRecord,
  options: ComputeSpectraOptions = {}
): ComputedSpectra {
  return executeProcessingPipeline(m, 'preProcessChain', options);
}

export function computeEquationPreviewRows(
  m: MethodRecord,
  chain: ProcessChainKey,
  options: ComputeSpectraOptions = {}
): EquationPreviewRow[] {
  return executeProcessingPipeline(m, chain, options).equationRows;
}

export function buildSpectrumChartOption(
  m: MethodRecord,
  mode:
    | 'acquisition'
    | 'quant'
    | 'processing'
    | {
        kind: 'ramp' | 'calibration';
        line: number[][];
        points?: number[][];
      }
    | TaskResultsChartMode,
  themeMode: ThemeMode = 'light',
  options: ComputeSpectraOptions = {}
): EChartsOption {
  const dc = m.dataCollection;
  const q = m.quant;
  const palette = colors[themeMode];
  const isDark = themeMode === 'dark';

  const primaryCurve = isDark ? colors.series.tealDark : colors.series.teal;
  const rawCurve = isDark ? colors.series.slateDark : colors.series.slate;
  const changeoverColor = isDark ? colors.series.amberDark : colors.series.amber;
  const baselineColor = isDark ? colors.series.blueDark : colors.series.blue;
  const thresholdColor = isDark ? colors.series.violetDark : colors.series.violet;
  const peakMarkerColor = isDark ? colors.series.roseDark : colors.series.rose;

  const axisText = {
    color: palette.textSecondary,
    fontFamily: typography.chartLabel.fontFamily,
    fontSize: typography.chartLabel.fontSize,
  };
  const axisLine = { lineStyle: { color: palette.borderStrong } };
  const splitLine = { lineStyle: { color: palette.border, width: spacing.chart.gridLine } };

  if (typeof mode === 'object' && mode.kind === 'taskResults') {
    const seriesCycle = isDark
      ? [
          colors.series.tealDark,
          colors.series.blueDark,
          colors.series.violetDark,
          colors.series.amberDark,
          colors.series.roseDark,
          colors.series.slateDark,
        ]
      : [
          colors.series.teal,
          colors.series.blue,
          colors.series.violet,
          colors.series.amber,
          colors.series.rose,
          colors.series.slate,
        ];

    const selectedEntry =
      mode.seriesList.find((item) => item.rowKey === mode.selectedRowKey) ?? mode.seriesList[0] ?? null;

    if (mode.discrete && mode.wavelengths && mode.wavelengths.length > 0) {
      const wls = [...mode.wavelengths].sort((a, b) => a - b);
      const visibleItems = mode.showAllOverlay
        ? mode.seriesList.slice(0, 8)
        : selectedEntry
          ? [selectedEntry]
          : [];
      const discSeries: EChartsOption['series'] = visibleItems.map((entry, idx) => {
        const isSel = selectedEntry ? entry.rowKey === selectedEntry.rowKey : idx === 0;
        const curveColor = isSel ? primaryCurve : seriesCycle[(idx + 1) % seriesCycle.length];
        return {
          id: `sample::${entry.rowKey}`,
          name: entry.label,
          type: 'line',
          symbol: 'circle',
          symbolSize: isSel ? 8 : 5,
          z: isSel ? 6 : 2,
          data: wls.map((wl) => ({
            name: entry.rowKey,
            value: [wl, entry.wavelengthValues?.[wl] ?? 0],
          })),
          lineStyle: {
            width: isSel ? spacing.chart.selectedLine : 1.25,
            color: curveColor,
            opacity: isSel ? 1 : 0.48,
          },
          itemStyle: {
            color: curveColor,
            opacity: isSel ? 1 : 0.6,
          },
        };
      });

      const minWl = Math.min(...wls);
      const maxWl = Math.max(...wls);
      const pad = Math.max(5, (maxWl - minWl) * 0.1);
      return {
        animation: false,
        backgroundColor: 'transparent',
        tooltip: {
          trigger: 'axis',
          confine: true,
          backgroundColor: palette.surface,
          borderColor: palette.borderStrong,
          textStyle: { ...axisText, color: palette.onSurface },
          valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '—')),
        },
        legend: {
          type: 'scroll',
          top: 0,
          left: 0,
          itemWidth: 14,
          itemHeight: 8,
          itemGap: 10,
          textStyle: { fontSize: 11, fontFamily: typography.chartLabel.fontFamily, color: palette.textSecondary },
        },
        grid: { left: 62, right: 16, top: 38, bottom: 40 },
        xAxis: {
          type: 'value',
          name: i18n.t('common:chart.wavelengthNm'),
          nameLocation: 'middle',
          nameGap: 24,
          nameTextStyle: axisText,
          min: minWl - pad,
          max: maxWl + pad,
          axisLabel: axisText,
          axisLine,
          splitLine,
        },
        yAxis: {
          type: 'value',
          scale: true,
          name: ORDINATE_UNIT_LABELS[mode.yUnit],
          nameLocation: 'middle',
          nameGap: 46,
          nameRotate: 90,
          nameTextStyle: axisText,
          axisLabel: axisText,
          axisLine: { ...axisLine, show: true },
          splitLine,
        },
        series: discSeries,
      };
    }

    if (!selectedEntry || selectedEntry.processed.length === 0) {
      return { animation: false, series: [] };
    }

    const visibleItems = mode.showAllOverlay
      ? mode.seriesList.slice(0, 8)
      : [selectedEntry];
    if (mode.showAllOverlay && !visibleItems.some((item) => item.rowKey === selectedEntry.rowKey)) {
      visibleItems.push(selectedEntry);
    }

    let minX = Number.POSITIVE_INFINITY;
    let maxX = Number.NEGATIVE_INFINITY;
    for (const item of visibleItems) {
      for (const pt of item.processed) {
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) {
      minX = 200;
      maxX = 400;
    }

    const taskMarkLines: Array<Record<string, unknown>> = [];
    if (mode.peakThreshold !== null) {
      taskMarkLines.push({
        yAxis: mode.peakThreshold,
        lineStyle: { color: thresholdColor, type: 'dotted', width: spacing.chart.line },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: i18n.t('common:chart.thresholdLabel', { value: mode.peakThreshold, unit: mode.yUnit }),
          color: thresholdColor,
          fontSize: 11,
        },
      });
    }
    if (mode.highlightedPeak) {
      taskMarkLines.push({
        xAxis: mode.highlightedPeak.x,
        lineStyle: { color: palette.accent, type: 'dashed', width: spacing.chart.selectedLine },
        label: { show: false },
      });
    }

    const taskSeries: EChartsOption['series'] = [];

    if (mode.showRaw && mode.rawCompatible && selectedEntry.raw.length > 0) {
      const decRaw = decimateForChart(selectedEntry.raw);
      taskSeries.push({
        id: `raw::${selectedEntry.rowKey}`,
        name: i18n.t('common:chart.rawSuffix', { label: selectedEntry.label }),
        type: 'line',
        data: decRaw.map((p) => [p.x, p.y]),
        showSymbol: false,
        z: 1,
        lineStyle: { width: spacing.chart.line, type: 'dashed', color: rawCurve },
        itemStyle: { color: rawCurve },
      });
    }

    visibleItems.forEach((entry, idx) => {
      const isSel = entry.rowKey === selectedEntry.rowKey;
      const curveColor = isSel ? primaryCurve : seriesCycle[(idx + 1) % seriesCycle.length];
      const decProc = decimateForChart(entry.processed);
      taskSeries.push({
        id: `sample::${entry.rowKey}`,
        name: entry.label,
        type: 'line',
        data: decProc.map((p) => [p.x, p.y]),
        showSymbol: false,
        triggerLineEvent: true,
        z: isSel ? 6 : 2,
        lineStyle: {
          width: isSel ? spacing.chart.selectedLine : 1.25,
          color: curveColor,
          opacity: isSel ? 1 : 0.42,
        },
        itemStyle: { color: curveColor },
        markLine:
          isSel && taskMarkLines.length > 0
            ? { symbol: 'none', silent: true, data: taskMarkLines as never }
            : undefined,
      });
    });

    if (mode.peaks.length > 0) {
      const isHighlighted = (p: DetectedFeature) =>
        Boolean(
          mode.highlightedPeak &&
            mode.highlightedPeak.kind === p.kind &&
            Math.abs(mode.highlightedPeak.x - p.x) < 1e-6 &&
            Math.abs(mode.highlightedPeak.y - p.y) < 1e-6
        );

      const indexedPeaks = mode.peaks.map((peak, index) => ({ peak, index }));
      const peakPts = indexedPeaks.filter(({ peak }) => peak.kind === 'Peak' && !isHighlighted(peak));
      const basePts = indexedPeaks.filter(({ peak }) => peak.kind === 'Base' && !isHighlighted(peak));

      if (peakPts.length > 0) {
        taskSeries.push({
          id: 'peaks::markers',
          name: i18n.t('common:chart.peaks'),
          type: 'scatter',
          z: 8,
          data: peakPts.map(({ peak, index }) => ({
            name: `peak:${index}`,
            value: [peak.x, peak.y],
          })),
          symbolSize: spacing.chart.marker * 2.2,
          itemStyle: { color: peakMarkerColor, borderColor: palette.surface, borderWidth: 1.5 },
          label: {
            show: true,
            position: 'top',
            formatter: (params: unknown) => {
              const val = (params as { value: [number, number] }).value;
              return `${val[0].toFixed(1)}`;
            },
            fontSize: 11,
            fontFamily: typography.chartLabel.fontFamily,
            color: palette.onSurface,
          },
        });
      }

      if (basePts.length > 0) {
        taskSeries.push({
          id: 'bases::markers',
          name: i18n.t('common:chart.bases'),
          type: 'scatter',
          symbol: 'diamond',
          z: 8,
          data: basePts.map(({ peak, index }) => ({
            name: `peak:${index}`,
            value: [peak.x, peak.y],
          })),
          symbolSize: spacing.chart.marker * 2.2,
          itemStyle: { color: baselineColor, borderColor: palette.surface, borderWidth: 1.5 },
          label: {
            show: true,
            position: 'bottom',
            formatter: (params: unknown) => {
              const val = (params as { value: [number, number] }).value;
              return `${val[0].toFixed(1)}`;
            },
            fontSize: 11,
            fontFamily: typography.chartLabel.fontFamily,
            color: palette.textSecondary,
          },
        });
      }

      if (mode.highlightedPeak) {
        const pk = mode.highlightedPeak;
        const pkIdx = mode.peaks.findIndex(
          (item) => item.kind === pk.kind && Math.abs(item.x - pk.x) < 1e-6 && Math.abs(item.y - pk.y) < 1e-6
        );
        taskSeries.push({
          id: 'peaks::selected',
          name: i18n.t('common:chart.selectedFeature', { kind: pk.kind }),
          type: 'scatter',
          symbol: pk.kind === 'Base' ? 'diamond' : 'circle',
          data: [{ name: `peak:${pkIdx}`, value: [pk.x, pk.y] }],
          symbolSize: spacing.chart.marker * 3.2,
          z: 10,
          itemStyle: {
            color: palette.accent,
            borderColor: palette.surface,
            borderWidth: 2,
          },
          label: {
            show: true,
            position: pk.kind === 'Base' ? 'bottom' : 'top',
            distance: 6,
            formatter: `${pk.x.toFixed(1)} ${ABSCISSA_SHORT_UNIT[mode.xUnit]} (${pk.y.toFixed(3)})`,
            fontSize: 11,
            fontWeight: 600,
            fontFamily: typography.chartLabel.fontFamily,
            color: palette.accent,
          },
        });
      }
    }

    return {
      animation: false,
      backgroundColor: 'transparent',
      tooltip: {
        trigger: 'axis',
        confine: true,
        backgroundColor: palette.surface,
        borderColor: palette.borderStrong,
        textStyle: {
          color: palette.onSurface,
          fontFamily: typography.chartLabel.fontFamily,
          fontSize: typography.chartLabel.fontSize,
        },
        valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '—')),
      },
      legend: {
        type: 'scroll',
        top: 0,
        left: 0,
        itemWidth: 14,
        itemHeight: 8,
        itemGap: 10,
        pageIconSize: 10,
        textStyle: {
          fontSize: 11,
          fontFamily: typography.chartLabel.fontFamily,
          color: palette.textSecondary,
        },
      },
      grid: { left: 62, right: 16, top: 38, bottom: 40 },
      xAxis: {
        type: 'value',
        name: ABSCISSA_UNIT_LABELS[mode.xUnit],
        nameLocation: 'middle',
        nameGap: 24,
        nameTextStyle: axisText,
        min: minX,
        max: maxX,
        axisLabel: axisText,
        axisLine,
        splitLine,
      },
      yAxis: {
        type: 'value',
        scale: true,
        name: ORDINATE_UNIT_LABELS[mode.yUnit],
        nameLocation: 'middle',
        nameGap: 46,
        nameRotate: 90,
        nameTextStyle: axisText,
        axisLabel: axisText,
        axisLine: { ...axisLine, show: true },
        splitLine,
      },
      series: taskSeries,
    };
  }

  if (typeof mode === 'object') {
    const ramp = mode.kind === 'ramp';
    const axis = {
      axisLabel: axisText,
      nameTextStyle: axisText,
      axisLine,
      splitLine,
      nameLocation: 'middle' as const,
    };
    return {
      animation: false,
      grid: { top: 16, left: 76, right: 26, bottom: 54 },
      tooltip: { trigger: 'item', renderMode: 'richText', backgroundColor: palette.surface, textStyle: axisText },
      xAxis: {
        ...axis,
        type: 'value',
        name: ramp ? i18n.t('common:chart.timeMin') : i18n.t('common:chart.concentration', { unit: q.unit }),
        nameGap: 32,
      },
      yAxis: {
        ...axis,
        type: 'value',
        scale: true,
        name: ramp ? i18n.t('common:chart.temperatureC') : i18n.t('common:chart.response'),
        nameGap: 52,
      },
      series: [
        { type: 'line', data: mode.line, showSymbol: ramp, color: primaryCurve },
        { type: 'scatter', data: mode.points ?? [], color: baselineColor },
      ],
    };
  }

  if (mode === 'acquisition' && (m.methodType === 'WavelengthProgram' || m.methodType === 'WavelengthQuant')) {
    if (!dc.wavelengths.length) return { animation: false, series: [] };
    const min = Math.min(...dc.wavelengths);
    const max = Math.max(...dc.wavelengths);
    const padding = Math.max(1, (max - min) * 0.08);
    return {
      animation: false,
      grid: { top: 24, bottom: 54, left: 26, right: 26 },
      tooltip: {
        trigger: 'item',
        confine: true,
        renderMode: 'richText',
        formatter: '{b}',
        backgroundColor: palette.surface,
        borderColor: palette.borderStrong,
        textStyle: { ...axisText, color: palette.onSurface },
      },
      xAxis: {
        type: 'value',
        name: 'Wavelength (nm)',
        nameLocation: 'middle',
        nameGap: 32,
        min: min - padding,
        max: max + padding,
        axisLine,
        splitLine,
        axisLabel: { ...axisText, hideOverlap: true, showMinLabel: false, showMaxLabel: false },
        nameTextStyle: axisText,
      },
      yAxis: { type: 'value', min: 0, max: 1, show: false },
      series: [
        {
          type: 'scatter',
          color: primaryCurve,
          symbolSize: 9,
          label: { ...axisText, show: true, position: 'top', formatter: '{b}' },
          labelLayout: { hideOverlap: true },
          data: dc.wavelengths.map((wl, index) => ({
            name: wl + ' nm',
            value: [wl, dc.wavelengths.length === 1 ? 0.5 : 0.8 - (index % 4) * 0.21],
          })),
        },
      ],
    };
  }

  const computed = computeMethodSpectra(m, mode === 'processing' ? options : {});
  const { raw, processed, peaks, peakThreshold, xUnit, yUnit, rawCompatible, start, end } = computed;
  if (!processed.length) return { animation: false, series: [] };

  const displayRaw = decimateForChart(raw);
  const displayProcessed = decimateForChart(processed);

  const markLineData: Array<Record<string, unknown>> = [];
  const markAreaData: Array<[Record<string, unknown>, Record<string, unknown>]> = [];

  if (mode === 'acquisition' && dc.isUVLamp && dc.isVisibleLamp && xUnit === 'nm') {
    if (dc.lampChangeOverWavelength >= start && dc.lampChangeOverWavelength <= end) {
      markLineData.push({
        xAxis: dc.lampChangeOverWavelength,
        lineStyle: { color: changeoverColor, type: 'dashed', width: spacing.chart.line },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: i18n.t('common:chart.switchLabel', { wavelength: dc.lampChangeOverWavelength }),
          color: changeoverColor,
          fontSize: 11,
        },
      });
    }
  }

  if (mode === 'quant') {
    const s1 = Math.max(start, Math.min(end, q.signalStart));
    const s2 =
      q.ordinateMode === 'Wavelength' ? Math.min(end, s1 + 2) : Math.max(start, Math.min(end, q.signalEnd));
    markAreaData.push([
      {
        name: q.ordinateMode,
        xAxis: Math.min(s1, s2),
        itemStyle: { color: isDark ? 'rgba(107, 160, 232, 0.20)' : 'rgba(57, 113, 193, 0.14)' },
      },
      { xAxis: Math.max(s1, s2) },
    ]);
    if (q.baselineMode === 'OnePoint') {
      markLineData.push({
        xAxis: q.basePoint1,
        lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
        label: {
          position: 'insideEndTop',
          distance: 4,
          formatter: i18n.t('common:chart.baseLabel', { wavelength: q.basePoint1 }),
          color: baselineColor,
          fontSize: 11,
        },
      });
    } else if (q.baselineMode === 'TwoPoint') {
      markLineData.push(
        {
          xAxis: q.basePoint1,
          lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
          label: {
            position: 'insideEndTop',
            distance: 4,
            formatter: i18n.t('common:chart.base1Label', { wavelength: q.basePoint1 }),
            color: baselineColor,
            fontSize: 11,
          },
        },
        {
          xAxis: q.basePoint2,
          lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
          label: {
            position: 'insideEndTop',
            distance: 4,
            formatter: i18n.t('common:chart.base2Label', { wavelength: q.basePoint2 }),
            color: baselineColor,
            fontSize: 11,
          },
        }
      );
    }
  }

  if (mode === 'processing' && peakThreshold !== null) {
    markLineData.push({
      yAxis: peakThreshold,
      lineStyle: { color: thresholdColor, type: 'dotted', width: spacing.chart.line },
      label: {
        position: 'insideEndTop',
        distance: 4,
        formatter: i18n.t('common:chart.thresholdLabel', { value: peakThreshold, unit: yUnit }),
        color: thresholdColor,
        fontSize: 11,
      },
    });
  }

  const activeMeta =
    mode === 'processing' && options.activeStepId ? computed.stepMetaById[options.activeStepId] : undefined;

  if (mode === 'processing' && activeMeta?.normalizeTarget !== undefined) {
    markLineData.push({
      yAxis: activeMeta.normalizeTarget,
      lineStyle: { color: baselineColor, type: 'dashed', width: spacing.chart.line },
      label: {
        position: 'insideEndTop',
        distance: 4,
        formatter: i18n.t('common:chart.targetLabel', { value: activeMeta.normalizeTarget, unit: yUnit }),
        color: baselineColor,
        fontSize: 11,
      },
    });
  }

  if (mode === 'processing' && options.highlightedPeak) {
    const pk = options.highlightedPeak;
    markLineData.push({
      xAxis: pk.x,
      lineStyle: { color: palette.accent, type: 'dashed', width: spacing.chart.selectedLine },
      label: { show: false },
    });
  }

  const series: EChartsOption['series'] = [];
  if (rawCompatible || mode !== 'processing') {
    series.push({
      name: i18n.t('common:chart.rawSpectrum'),
      type: 'line',
      // Keep raw dashes visible where the preview curves coincide.
      z: mode === 'processing' ? 2 : 3,
      data: displayRaw.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: spacing.chart.line, type: 'dashed', color: rawCurve },
      itemStyle: { color: rawCurve },
      smooth: false,
    });
  }

  if (
    mode === 'processing' &&
    activeMeta?.referencePoints &&
    activeMeta.referencePoints.length > 0 &&
    activeMeta.referenceXUnit === xUnit &&
    activeMeta.referenceYUnit === yUnit
  ) {
    const displayRef = decimateForChart(activeMeta.referencePoints);
    series.push({
      name: i18n.t('common:chart.refSeries', { name: activeMeta.referenceName ?? i18n.t('common:chart.spectrumFallback') }),
      type: 'line',
      data: displayRef.map((p) => [p.x, p.y]),
      showSymbol: false,
      lineStyle: { width: spacing.chart.line, type: 'dotted', color: changeoverColor },
      itemStyle: { color: changeoverColor },
      smooth: false,
    });
  }

  series.push({
    name: mode === 'processing' ? i18n.t('common:chart.processedSpectrum') : i18n.t('common:chart.referenceSpectrum'),
    type: 'line',
    data: displayProcessed.map((p) => [p.x, p.y]),
    showSymbol: false,
    lineStyle: { width: spacing.chart.selectedLine, color: primaryCurve },
    itemStyle: { color: primaryCurve },
    markLine: markLineData.length > 0 ? { symbol: 'none', silent: true, data: markLineData as never } : undefined,
    markArea: markAreaData.length > 0 ? { silent: true, data: markAreaData as never } : undefined,
  });

  if (mode === 'processing' && peaks.length > 0) {
    const isHighlighted = (p: DetectedFeature) =>
      Boolean(
        options.highlightedPeak &&
          options.highlightedPeak.kind === p.kind &&
          Math.abs(options.highlightedPeak.x - p.x) < 1e-6 &&
          Math.abs(options.highlightedPeak.y - p.y) < 1e-6
      );
    const peakPoints = peaks.filter((p) => p.kind === 'Peak' && !isHighlighted(p));
    const basePoints = peaks.filter((p) => p.kind === 'Base' && !isHighlighted(p));
    if (peakPoints.length > 0) {
      series.push({
        name: i18n.t('common:chart.peaks'),
        type: 'scatter',
        data: peakPoints.map((p) => [p.x, p.y]),
        symbolSize: spacing.chart.marker * 2,
        itemStyle: { color: peakMarkerColor, borderColor: palette.surface, borderWidth: 1.5 },
        label: {
          show: true,
          position: 'top',
          formatter: (params: unknown) => {
            const val = (params as { value: [number, number] }).value;
            return `${val[0].toFixed(1)}`;
          },
          fontSize: 11,
          fontFamily: typography.chartLabel.fontFamily,
          color: palette.onSurface,
        },
      });
    }
    if (basePoints.length > 0) {
      series.push({
        name: i18n.t('common:chart.bases'),
        type: 'scatter',
        symbol: 'diamond',
        data: basePoints.map((p) => [p.x, p.y]),
        symbolSize: spacing.chart.marker * 2,
        itemStyle: { color: baselineColor, borderColor: palette.surface, borderWidth: 1.5 },
        label: {
          show: true,
          position: 'bottom',
          formatter: (params: unknown) => {
            const val = (params as { value: [number, number] }).value;
            return `${val[0].toFixed(1)}`;
          },
          fontSize: 11,
          fontFamily: typography.chartLabel.fontFamily,
          color: palette.textSecondary,
        },
      });
    }
    if (options.highlightedPeak) {
      const pk = options.highlightedPeak;
      series.push({
        name: i18n.t('common:chart.selectedFeature', { kind: pk.kind }),
        type: 'scatter',
        symbol: pk.kind === 'Base' ? 'diamond' : 'circle',
        data: [[pk.x, pk.y]],
        symbolSize: spacing.chart.marker * 3.2,
        z: 10,
        itemStyle: {
          color: palette.accent,
          borderColor: palette.surface,
          borderWidth: 2,
        },
        label: {
          show: true,
          position: pk.kind === 'Base' ? 'bottom' : 'top',
          distance: 6,
          formatter: `${pk.x.toFixed(1)} ${ABSCISSA_SHORT_UNIT[xUnit]} (${pk.y.toFixed(3)})`,
          fontSize: 11,
          fontWeight: 600,
          fontFamily: typography.chartLabel.fontFamily,
          color: palette.accent,
        },
      });
    }
  }

  const xAxisName = mode === 'processing' ? ABSCISSA_UNIT_LABELS[xUnit] : i18n.t('common:chart.wavelengthNm');
  const yAxisName =
    mode === 'processing'
      ? ORDINATE_UNIT_LABELS[yUnit]
      : formatCollectionOrdinateAxisName(dc.ordinateType);

  return {
    animation: false,
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: palette.surface,
      borderColor: palette.borderStrong,
      textStyle: {
        color: palette.onSurface,
        fontFamily: typography.chartLabel.fontFamily,
        fontSize: typography.chartLabel.fontSize,
      },
      valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '—')),
    },
    legend: {
      type: 'scroll',
      top: 0,
      left: 0,
      itemWidth: 14,
      itemHeight: 8,
      itemGap: 10,
      pageIconSize: 10,
      textStyle: {
        fontSize: 11,
        fontFamily: typography.chartLabel.fontFamily,
        color: palette.textSecondary,
      },
    },
    grid: {
      left: 62,
      right: 16,
      top: 38,
      bottom: 40,
    },
    xAxis: {
      type: 'value',
      name: xAxisName,
      nameLocation: 'middle',
      nameGap: 24,
      nameTextStyle: axisText,
      min: start,
      max: end,
      axisLabel: axisText,
      axisLine,
      splitLine,
    },
    yAxis: {
      type: 'value',
      scale: true,
      name: yAxisName,
      nameLocation: 'middle',
      nameGap: 46,
      nameRotate: 90,
      nameTextStyle: axisText,
      axisLabel: axisText,
      axisLine: { ...axisLine, show: true },
      splitLine,
    },
    series,
  };
}

/**
 * Unified scientific chart adapter for Reference Spectrum preview dialogs.
 * Shares palette, typography tokens, axis labels, tooltip precision, animation: false,
 * and chart-only decimation with the main workbench preview charts.
 */
export function buildReferenceSpectrumChartOption(
  record: ReferenceSpectrumRecord | null,
  themeMode: ThemeMode = 'light',
  density: DensityMode = 'standard'
): EChartsOption {
  if (!record) return { animation: false, series: [] };

  const palette = colors[themeMode];
  const lineColor = themeMode === 'dark' ? colors.series.tealDark : colors.series.teal;
  const rawPts = resolveReferenceSpectrumPoints(record);
  if (rawPts.length === 0) return { animation: false, series: [] };

  const displayPts = decimateForChart(rawPts, 500);
  const { minX, maxX, xUnit } = getReferenceSpectrumBounds(record);
  const isCompact = density === 'compact';

  const axisText = {
    color: palette.textSecondary,
    fontFamily: typography.chartLabel.fontFamily,
    fontSize: typography.chartLabel.fontSize,
  };
  const axisLine = { lineStyle: { color: palette.borderStrong } };
  const splitLine = { lineStyle: { color: palette.border, width: spacing.chart.gridLine } };

  return {
    animation: false,
    backgroundColor: 'transparent',
    tooltip: {
      trigger: 'axis',
      confine: true,
      backgroundColor: palette.surface,
      borderColor: palette.borderStrong,
      textStyle: {
        color: palette.onSurface,
        fontFamily: typography.chartLabel.fontFamily,
        fontSize: axisText.fontSize,
      },
      valueFormatter: (val) => (typeof val === 'number' ? val.toFixed(4) : String(val ?? '—')),
    },
    grid: {
      left: isCompact ? 48 : 54,
      right: 12,
      top: 12,
      bottom: isCompact ? 34 : 38,
    },
    xAxis: {
      type: 'value',
      name: ABSCISSA_UNIT_LABELS[xUnit],
      nameLocation: 'middle',
      nameGap: isCompact ? 20 : 22,
      nameTextStyle: axisText,
      min: minX,
      max: maxX,
      axisLabel: axisText,
      axisLine,
      splitLine,
    },
    yAxis: {
      type: 'value',
      scale: true,
      name: ORDINATE_UNIT_LABELS[record.ordinate],
      nameLocation: 'middle',
      nameGap: isCompact ? 36 : 40,
      nameRotate: 90,
      nameTextStyle: axisText,
      axisLabel: axisText,
      axisLine: { ...axisLine, show: true },
      splitLine,
    },
    series: [
      {
        name: record.name,
        type: 'line',
        data: displayPts.map((p) => [p.x, p.y]),
        showSymbol: false,
        lineStyle: { width: spacing.chart.selectedLine, color: lineColor },
        itemStyle: { color: lineColor },
      },
    ],
  };
}
