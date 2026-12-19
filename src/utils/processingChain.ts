import type {
  MethodRecord,
  MethodType,
  OrdinateType,
  SampleColumn,
  ValidationIssue,
  WorkbenchSection,
} from '@/schemas/methodSchema';
import type {
  AbscissaUnit,
  DecimalFormat,
  EquationStep,
  EquationTargetTable,
  FavoriteEquation,
  ProcessChainKey,
  ProcessOrdinateUnit,
  ProcessStep,
  ProcessStepType,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import {
  EQUATION_FUNCTIONS,
  type EquationVariableDef,
  type EquationVariableGranularity,
  type EquationVariableScope,
  type ExprNode,
  findVariableReferencesInExpression,
  parseEquationAst,
  renameEquationReferences,
  validateEquationSyntax,
} from '@/utils/equationEngine';
import { activeColumns } from '@/utils/sampleTable';

export interface ProcessingTabSpec {
  section: Extract<WorkbenchSection, 'processing' | 'postProcessing'>;
  chain: ProcessChainKey;
  label: string;
}

export interface StepChainContext {
  xUnit: AbscissaUnit;
  xRange: [number, number];
  yUnit: ProcessOrdinateUnit;
  isTimeAxis: boolean;
  isDiscrete: boolean;
}

export const ALL_PROCESS_TYPES: ProcessStepType[] = [
  'Smooth',
  'Derivative',
  'Normalize',
  'Arithmetic',
  'Difference',
  'ConvertX',
  'ConvertY',
  'Interpolate',
  'PeakTable',
  'Equation',
];

export const PROCESS_STEP_META: Record<
  ProcessStepType,
  { label: string; group: 'Spectral Transforms' | 'Extraction & Calculation' }
> = {
  Smooth: { label: 'Smooth', group: 'Spectral Transforms' },
  Derivative: { label: 'Derivative', group: 'Spectral Transforms' },
  Normalize: { label: 'Normalize', group: 'Spectral Transforms' },
  Arithmetic: { label: 'Arithmetic', group: 'Spectral Transforms' },
  Difference: { label: 'Difference', group: 'Spectral Transforms' },
  ConvertX: { label: 'Convert X', group: 'Spectral Transforms' },
  ConvertY: { label: 'Convert Y', group: 'Spectral Transforms' },
  Interpolate: { label: 'Interpolate', group: 'Spectral Transforms' },
  PeakTable: { label: 'Peak Table', group: 'Extraction & Calculation' },
  Equation: { label: 'Equation', group: 'Extraction & Calculation' },
};

export const ABSCISSA_UNIT_LABELS: Record<AbscissaUnit, string> = {
  nm: 'Nanometers (nm)',
  'cm-1': 'Wavenumber (cm⁻¹)',
  um: 'Microns (µm)',
  A: 'Angstrom (Å)',
  s: 'Seconds (s)',
  min: 'Minutes (min)',
  h: 'Hours (h)',
  C: 'Temperature (°C)',
};

export const ABSCISSA_SHORT_UNIT: Record<AbscissaUnit, string> = {
  nm: 'nm',
  'cm-1': 'cm⁻¹',
  um: 'µm',
  A: 'Å',
  s: 's',
  min: 'min',
  h: 'h',
  C: '°C',
};

export const CONVERT_X_DEFAULT_DELTA: Record<AbscissaUnit, number> = {
  'cm-1': 100,
  um: 0.001,
  nm: 1,
  A: 10,
  h: 0.001,
  min: 0.1,
  s: 10,
  C: 1,
};

export const ORDINATE_UNIT_LABELS: Record<ProcessOrdinateUnit, string> = {
  A: 'Absorbance (A)',
  '%T': 'Transmittance (%T)',
  '%R': 'Reflectance (%R)',
  'K-M': 'Kubelka-Munk (K-M)',
  'log(1/R)': 'log(1/R)',
  Energy: 'Energy',
  Unknown: 'Unknown',
};

export const CONVERT_Y_TARGETS: ProcessOrdinateUnit[] = ['%T', 'A', 'K-M', '%R', 'log(1/R)'];

export const CONVERT_Y_ALLOWED_FROM: Record<ProcessOrdinateUnit, ProcessOrdinateUnit[]> = {
  A: ['A', '%T'],
  '%T': ['A', '%T'],
  '%R': ['K-M', '%R', 'log(1/R)'],
  'K-M': ['K-M', '%R'],
  'log(1/R)': ['%R', 'log(1/R)'],
  Energy: ['%T', 'A', 'K-M', '%R', 'log(1/R)'],
  Unknown: ['%T', 'A', 'K-M', '%R', 'log(1/R)'],
};

export function formatSpectrumRangeLabel(
  minX: number,
  maxX: number,
  unit: AbscissaUnit = 'nm'
): string {
  const fmt = (n: number) =>
    Math.abs(n - Math.round(n)) < 1e-4 ? String(Math.round(n)) : Number(n.toFixed(2)).toString();
  return `${fmt(minX)} – ${fmt(maxX)} ${ABSCISSA_SHORT_UNIT[unit]}`;
}

export function getReferenceSpectrumBounds(
  rec: ReferenceSpectrumRecord
): { minX: number; maxX: number; xUnit: AbscissaUnit } {
  const xUnit: AbscissaUnit = rec.abscissaUnit ?? 'nm';
  if (rec.points && rec.points.length >= 2) {
    const first = rec.points[0].x;
    const last = rec.points[rec.points.length - 1].x;
    return { minX: Math.min(first, last), maxX: Math.max(first, last), xUnit };
  }
  const lo = rec.minX ?? 200;
  const hi = rec.maxX ?? 400;
  return { minX: Math.min(lo, hi), maxX: Math.max(lo, hi), xUnit };
}

export type SpectrumParseResult =
  | { ok: true; points: Array<{ x: number; y: number }> }
  | { ok: false; error: string };

/**
 * Explicit allowlist check for abscissa (Wavelength in nm or generic unitless X)
 * and ordinate (Absorbance in A or generic unitless Y).
 * Rejects any unrecognized or non-nm / non-A unit header instead of silently coercing it.
 */
function normalizeHeaderCell(raw: string): string {
  return raw
    .trim()
    .replace(/^["']|["']$/g, '')
    .replace(/\u03BC|\u00B5/g, 'µ') // normalize Greek mu & micro sign
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function isAllowedAbscissaHeader(raw: string): boolean {
  const norm = normalizeHeaderCell(raw);
  // Generic unitless X / Wavelength labels (no parenthetical/bracketed foreign unit)
  if (
    /^(?:x|x[-_\s]?axis|abscissa|wavelength|wl|lambda|λ)$/.test(norm)
  ) {
    return true;
  }
  // Explicit nanometer headers: "nm", "wavelength (nm)", "wavelength [nm]", "wavelength / nm", "wavelength_nm", "x (nm)", "λ (nm)"
  if (
    /^(?:(?:x|x[-_\s]?axis|abscissa|wavelength|wl|lambda|λ)\s*(?:[\(\[\s/_,-]\s*)?)?(?:nm|nanometers?|nanometres?)\s*[\)\]]?$/.test(
      norm
    )
  ) {
    return true;
  }
  return false;
}

function isAllowedOrdinateHeader(raw: string): boolean {
  const norm = normalizeHeaderCell(raw);
  // Generic unitless Y / Absorbance labels
  if (/^(?:y|y[-_\s]?axis|ordinate|a|abs\.?|absorbance|au|od)$/.test(norm)) {
    return true;
  }
  // Explicit Absorbance unit headers: "Absorbance (A)", "Absorbance [AU]", "Y (A)", "A (abs)", "Absorbance / A", "Abs_A"
  if (
    /^(?:(?:y|y[-_\s]?axis|ordinate|a|abs\.?|absorbance|od)\s*(?:[\(\[\s/_,-]\s*)?)(?:a|abs\.?|absorbance|au|od)\s*[\)\]]?$/.test(
      norm
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Strict parser for two-column CSV/TSV/TXT reference spectrum files (nm / Absorbance).
 * Uses an explicit unit allowlist on headers, rejects missing numeric cells (which JS Number('')
 * would coerce to 0), non-numeric data rows, duplicate abscissa values, and files with fewer than 2 points.
 */
export function parseTwoColumnSpectrumText(text: string): SpectrumParseResult {
  const cleanText = text.replace(/^\uFEFF/, '');
  const rawLines = cleanText.split(/\r?\n/);
  const pts: Array<{ x: number; y: number }> = [];
  const seenX = new Set<number>();
  let checkedHeader = false;

  const splitRow = (line: string): string[] => {
    if (line.includes(',')) return line.split(',');
    if (line.includes(';')) return line.split(';');
    if (line.includes('\t')) return line.split('\t');
    return line.split(/\s+/);
  };

  for (let i = 0; i < rawLines.length; i++) {
    const lineNo = i + 1;
    const line = rawLines[i].trim();
    if (!line || line.startsWith('#')) continue;

    const cols = splitRow(line).map((c) => c.trim());
    if (cols.length < 2) {
      return { ok: false, error: `Line ${lineNo}: expected at least two columns (X, Y)` };
    }

    const xStr = cols[0];
    const yStr = cols[1];

    // Allow a single non-numeric header row ONLY if both headers match the explicit nm / Absorbance (or generic X,Y) allowlist
    if (!checkedHeader) {
      checkedHeader = true;
      const xIsNum = xStr !== '' && Number.isFinite(Number(xStr));
      const yIsNum = yStr !== '' && Number.isFinite(Number(yStr));
      if (!xIsNum && !yIsNum && xStr !== '' && yStr !== '') {
        if (!isAllowedAbscissaHeader(xStr)) {
          return {
            ok: false,
            error: `Unsupported abscissa unit/header "${xStr}": import requires Wavelength (nm) or generic X`,
          };
        }
        if (!isAllowedOrdinateHeader(yStr)) {
          return {
            ok: false,
            error: `Unsupported ordinate unit/header "${yStr}": import requires Absorbance (A) or generic Y`,
          };
        }
        continue;
      }
    }

    if (xStr === '' || yStr === '') {
      return { ok: false, error: `Line ${lineNo}: missing numeric value` };
    }

    const x = Number(xStr);
    const y = Number(yStr);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { ok: false, error: `Line ${lineNo}: invalid numeric value ("${xStr}", "${yStr}")` };
    }

    if (seenX.has(x)) {
      return { ok: false, error: `Line ${lineNo}: duplicate abscissa coordinate (${x})` };
    }
    seenX.add(x);
    pts.push({ x, y });
  }

  if (pts.length < 2) {
    return { ok: false, error: 'File requires at least two valid numeric X,Y rows (.csv / .tsv / .txt)' };
  }

  return { ok: true, points: pts.sort((a, b) => a.x - b.x) };
}

/**
 * Generates a unique display name when importing a reference spectrum file whose name
 * already exists in the library (e.g., "ref.csv" -> "ref (2).csv").
 */
export function makeUniqueSpectrumName(
  desiredName: string,
  library: ReferenceSpectrumRecord[]
): string {
  const existing = new Set(library.map((r) => r.name.trim().toLowerCase()));
  const clean = desiredName.trim() || 'Reference.csv';
  if (!existing.has(clean.toLowerCase())) return clean;

  const dotIdx = clean.lastIndexOf('.');
  const stem = dotIdx > 0 ? clean.slice(0, dotIdx) : clean;
  const ext = dotIdx > 0 ? clean.slice(dotIdx) : '';
  let n = 2;
  while (existing.has(`${stem} (${n})${ext}`.toLowerCase())) {
    n++;
  }
  return `${stem} (${n})${ext}`;
}

export function findReferenceSpectrum(
  refId: string | null | undefined,
  refName: string | undefined,
  library: ReferenceSpectrumRecord[] = REFERENCE_SPECTRUM_LIBRARY
): { record: ReferenceSpectrumRecord | null; ambiguous: boolean } {
  if (refId) {
    const byId = library.find((r) => r.id === refId);
    return { record: byId ?? null, ambiguous: false };
  }
  if (refName?.trim()) {
    const lower = refName.trim().toLowerCase();
    const matches = library.filter((r) => r.name.toLowerCase() === lower);
    if (matches.length === 1) return { record: matches[0], ambiguous: false };
    if (matches.length > 1) return { record: null, ambiguous: true };
  }
  return { record: null, ambiguous: false };
}

export const REFERENCE_SPECTRUM_LIBRARY: ReferenceSpectrumRecord[] = [
  {
    id: 'ref_blank_te',
    name: 'TE_Buffer_Blank_200_400',
    source: 'CurrentMethod',
    category: 'Correction',
    methodType: 'Scan',
    abscissaUnit: 'nm',
    minX: 200,
    maxX: 400,
    rangeLabel: formatSpectrumRangeLabel(200, 400, 'nm'),
    ordinate: 'A',
    capturedAt: '2026-12-18 09:15',
    simulated: true,
    profile: 'blank',
  },
  {
    id: 'ref_solvent_meoh',
    name: 'Methanol_HPLC_Solvent_Ref',
    source: 'SavedTask',
    category: 'SampleResultData',
    methodType: 'Scan',
    abscissaUnit: 'nm',
    minX: 190,
    maxX: 600,
    rangeLabel: formatSpectrumRangeLabel(190, 600, 'nm'),
    ordinate: 'A',
    capturedAt: '2026-12-16 14:22',
    simulated: true,
    profile: 'solvent',
  },
  {
    id: 'ref_dna_std50',
    name: 'dsDNA_Std_50ng_uL_Master',
    source: 'SavedTask',
    category: 'Calibration',
    methodType: 'ScanningQuant',
    abscissaUnit: 'nm',
    minX: 200,
    maxX: 400,
    rangeLabel: formatSpectrumRangeLabel(200, 400, 'nm'),
    ordinate: 'A',
    capturedAt: '2026-12-15 11:08',
    simulated: true,
    profile: 'dnaStandard',
  },
  {
    id: 'ref_bsa_std',
    name: 'BSA_Protein_1mg_mL_Ref',
    source: 'SavedTask',
    category: 'SampleResultData',
    methodType: 'Scan',
    abscissaUnit: 'nm',
    minX: 220,
    maxX: 400,
    rangeLabel: formatSpectrumRangeLabel(220, 400, 'nm'),
    ordinate: 'A',
    capturedAt: '2026-12-12 16:40',
    simulated: true,
    profile: 'proteinStandard',
  },
  {
    id: 'ref_usp857_k2cr2o7',
    name: 'USP857_K2Cr2O7_Certified.sp',
    source: 'ImportedFile',
    category: 'SampleResultData',
    methodType: 'Scan',
    abscissaUnit: 'nm',
    minX: 220,
    maxX: 380,
    rangeLabel: formatSpectrumRangeLabel(220, 380, 'nm'),
    ordinate: 'A',
    capturedAt: '2026-12-10 08:30',
    simulated: true,
    profile: 'dichromate',
  },
];

export const DEFAULT_FAVORITE_EQUATIONS: FavoriteEquation[] = [
  {
    id: 'fav_dna_260_280',
    name: 'DNA Purity (A260/A280)',
    variableName: 'Purity_260_280',
    content: 'Yval([All], 260) / Yval([All], 280)',
    equationResult: {
      columnName: 'Purity_260_280',
      unit: 'ratio',
      color: '#167C80',
      decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 2 },
    },
    condition: {
      condition: 'Purity_260_280',
      operator: 'Between',
      value1: '1.80',
      value2: '2.00',
      trueAction: { actionType: 'AddText', extra: '(Pass)', applyToRow: false, fillColor: 'positive' },
      falseAction: { actionType: 'AddText', extra: '(Check)', applyToRow: false, fillColor: 'caution' },
    },
  },
  {
    id: 'fav_dna_260_230',
    name: 'Salt Carryover (A260/A230)',
    variableName: 'Purity_260_230',
    content: 'Yval([All], 260) / Yval([All], 230)',
    equationResult: {
      columnName: 'Purity_260_230',
      unit: 'ratio',
      color: '#3971C1',
      decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 2 },
    },
    condition: {
      condition: 'Purity_260_230',
      operator: '>=',
      value1: '2.00',
      value2: '',
      trueAction: { actionType: 'StyleChangeOnly', extra: '', applyToRow: false, fillColor: 'positive' },
      falseAction: { actionType: 'AddText', extra: '(Salt)', applyToRow: false, fillColor: 'negative' },
    },
  },
  {
    id: 'fav_baseline_corr',
    name: 'Turbidity Corrected A280',
    variableName: 'A280_Corr',
    content: 'Yval([All], 280) - Yval([All], 320)',
    equationResult: {
      columnName: 'A280_Corr',
      unit: 'A',
      color: '#20242D',
      decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
    },
    condition: {
      condition: '',
      operator: '<>',
      value1: '',
      value2: '',
      trueAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: '' },
      falseAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: '' },
    },
  },
];

export function getProcessingTabsForMethod(methodType: MethodType): ProcessingTabSpec[] {
  switch (methodType) {
    case 'Scan':
    case 'WavelengthProgram':
    case 'ThermalDenaturation':
      return [{ section: 'processing', chain: 'preProcessChain', label: 'Processing' }];
    case 'ScanningQuant':
      return [
        { section: 'processing', chain: 'preProcessChain', label: 'Pre-Processing' },
        { section: 'postProcessing', chain: 'postProcessChain', label: 'Post-Processing' },
      ];
    case 'WavelengthQuant':
      return [{ section: 'postProcessing', chain: 'postProcessChain', label: 'Processing' }];
    case 'TimeDrive':
      return [
        { section: 'processing', chain: 'preProcessChain', label: 'Processing' },
        { section: 'postProcessing', chain: 'postProcessChain', label: 'Post-Processing' },
      ];
  }
}

export function getAllowedProcessTypes(methodType: MethodType, chain: ProcessChainKey): ProcessStepType[] {
  if (chain === 'postProcessChain') {
    return ['Equation'];
  }
  switch (methodType) {
    case 'Scan':
      return [...ALL_PROCESS_TYPES];
    case 'ScanningQuant':
      return ['Equation', 'Arithmetic', 'ConvertY', 'Derivative', 'Difference', 'Normalize', 'Smooth'];
    case 'WavelengthProgram':
    case 'WavelengthQuant':
      return ['Equation'];
    case 'TimeDrive':
      return ALL_PROCESS_TYPES.filter((t) => t !== 'Difference');
    case 'ThermalDenaturation':
      return ALL_PROCESS_TYPES.filter((t) => t !== 'ConvertX');
  }
}

export function mapCollectionOrdinate(ordinate: OrdinateType): ProcessOrdinateUnit {
  switch (ordinate) {
    case 'Absorbance':
      return 'A';
    case 'Transmittance':
      return '%T';
    case 'Reflectance':
      return '%R';
    case 'E1':
    case 'E2':
      return 'Energy';
  }
}

export function isThresholdAOrdinate(unit: ProcessOrdinateUnit): boolean {
  return unit === 'A' || unit === 'log(1/R)';
}

export function getThresholdRange(unit: ProcessOrdinateUnit): [number, number] {
  if (unit === 'A' || unit === 'log(1/R)') return [0.00001, 10];
  if (unit === '%T' || unit === '%R' || unit === 'Energy') return [0.00001, 100];
  return [0.000001, 1000000];
}

export function convertAbscissaValue(value: number, from: AbscissaUnit, to: AbscissaUnit): number {
  if (from === to || value === 0) return value;
  const timeUnits: AbscissaUnit[] = ['s', 'min', 'h'];
  if (timeUnits.includes(from) && timeUnits.includes(to)) {
    const seconds = from === 'h' ? value * 3600 : from === 'min' ? value * 60 : value;
    const out = to === 'h' ? seconds / 3600 : to === 'min' ? seconds / 60 : seconds;
    return Number(out.toPrecision(8));
  }
  const waveUnits: AbscissaUnit[] = ['nm', 'cm-1', 'um', 'A'];
  if (waveUnits.includes(from) && waveUnits.includes(to)) {
    const nm =
      from === 'cm-1'
        ? 1e7 / value
        : from === 'um'
          ? value * 1000
          : from === 'A'
            ? value * 0.1
            : value;
    const out =
      to === 'cm-1'
        ? 1e7 / nm
        : to === 'um'
          ? nm / 1000
          : to === 'A'
            ? nm * 10
            : nm;
    return Number(out.toFixed(4));
  }
  return value;
}

export function getBaseXContext(method: MethodRecord): {
  xUnit: AbscissaUnit;
  xRange: [number, number];
  isTimeAxis: boolean;
  isDiscrete: boolean;
} {
  if (method.methodType === 'TimeDrive') {
    const unit = method.timeDrive.unit as AbscissaUnit;
    const duration =
      unit === 'h'
        ? method.timeDrive.durationSeconds / 3600
        : unit === 'min'
          ? method.timeDrive.durationSeconds / 60
          : method.timeDrive.durationSeconds;
    return { xUnit: unit, xRange: [0, Number(duration.toPrecision(8))], isTimeAxis: true, isDiscrete: false };
  }
  if (method.methodType === 'ThermalDenaturation') {
    const starts = method.ramps.map((r) => Math.min(r.start, r.end));
    const ends = method.ramps.map((r) => Math.max(r.start, r.end));
    return {
      xUnit: 'C',
      xRange: [starts.length ? Math.min(...starts) : 25, ends.length ? Math.max(...ends) : 95],
      isTimeAxis: false,
      isDiscrete: false,
    };
  }
  if (method.methodType === 'WavelengthProgram' || method.methodType === 'WavelengthQuant') {
    const wls = method.dataCollection.wavelengths;
    const min = wls.length ? Math.min(...wls) : 200;
    const max = wls.length ? Math.max(...wls) : 400;
    return { xUnit: 'nm', xRange: [min, max], isTimeAxis: false, isDiscrete: true };
  }
  return {
    xUnit: 'nm',
    xRange: [method.dataCollection.start, method.dataCollection.end],
    isTimeAxis: false,
    isDiscrete: false,
  };
}

export function resolveStepContext(
  method: MethodRecord,
  chain: ProcessChainKey,
  stepIndex: number
): StepChainContext {
  const base = getBaseXContext(method);
  let xUnit: AbscissaUnit = base.xUnit;
  let xRange: [number, number] = [...base.xRange];
  let yUnit: ProcessOrdinateUnit = mapCollectionOrdinate(method.dataCollection.ordinateType);

  const preSteps = method.preProcessChain;
  const limit = chain === 'preProcessChain' ? Math.min(stepIndex, preSteps.length) : preSteps.length;

  for (let i = 0; i < limit; i++) {
    const step = preSteps[i];
    if (!step.enabled) continue;
    if (step.type === 'ConvertX') {
      const target = step.params.abscissa;
      if (target !== xUnit) {
        const a = convertAbscissaValue(xRange[0], xUnit, target);
        const b = convertAbscissaValue(xRange[1], xUnit, target);
        xRange = [Math.min(a, b), Math.max(a, b)];
        xUnit = target;
      }
    } else if (step.type === 'ConvertY') {
      yUnit = step.params.ordinate;
    } else if (step.type === 'Interpolate') {
      if (Number.isFinite(step.params.start) && Number.isFinite(step.params.end) && step.params.start !== step.params.end) {
        xRange = [Math.min(step.params.start, step.params.end), Math.max(step.params.start, step.params.end)];
      }
    }
  }

  return {
    xUnit,
    xRange,
    yUnit,
    isTimeAxis: base.isTimeAxis,
    isDiscrete: base.isDiscrete,
  };
}

export function getNextEquationName(method: Pick<MethodRecord, 'preProcessChain' | 'postProcessChain'>): string {
  const used = new Set<string>();
  for (const s of [...method.preProcessChain, ...method.postProcessChain]) {
    if (s.type === 'Equation') {
      used.add(s.params.name.trim().toLowerCase());
      used.add(s.params.variableName.trim().toLowerCase());
    }
  }
  let n = 1;
  while (used.has(`equation${n}`)) n++;
  return `Equation${n}`;
}

export function createDefaultProcessStep(
  type: ProcessStepType,
  method: MethodRecord,
  chain: ProcessChainKey,
  insertIndex?: number
): ProcessStep {
  const steps = method[chain];
  const idx = insertIndex ?? steps.length;
  const ctx = resolveStepContext(method, chain, idx);
  const [minX, maxX] = ctx.xRange;
  const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  switch (type) {
    case 'Smooth':
      return {
        id,
        type: 'Smooth',
        name: 'Smooth',
        enabled: true,
        params: {
          smoothType: 'SavitzkyGolay',
          width: 9,
          overRange: false,
          start: minX,
          end: maxX,
        },
      };
    case 'Derivative':
      return {
        id,
        type: 'Derivative',
        name: 'Derivative',
        enabled: true,
        params: {
          order: 1,
          width: 9,
          method: 'SavitzkyGolay',
        },
      };
    case 'Normalize':
      return {
        id,
        type: 'Normalize',
        name: 'Normalize',
        enabled: true,
        params: {
          value: 1.0,
          flag: 'MaximumOrdinate',
          start: minX,
          end: maxX,
          abscissaPoint: Number(((minX + maxX) / 2).toFixed(1)),
          zeroPoint: 'Off',
          manualVal: minX,
        },
      };
    case 'Arithmetic':
      return {
        id,
        type: 'Arithmetic',
        name: 'Arithmetic',
        enabled: true,
        params: {
          operator: '+',
          hasParameter: true,
          parameter: 0.1,
          referenceId: null,
          referenceName: '',
        },
      };
    case 'Difference': {
      const compatRef =
        REFERENCE_SPECTRUM_LIBRARY.find((r) => {
          const b = getReferenceSpectrumBounds(r);
          return b.xUnit === ctx.xUnit && r.ordinate === ctx.yUnit && b.minX <= minX + 1e-6 && b.maxX >= maxX - 1e-6;
        }) ?? REFERENCE_SPECTRUM_LIBRARY[0];
      return {
        id,
        type: 'Difference',
        name: 'Difference',
        enabled: true,
        params: {
          referenceId: compatRef.id,
          referenceName: compatRef.name,
          autoFactor: true,
          factor: 1.0,
        },
      };
    }
    case 'ConvertX': {
      const target: AbscissaUnit = ctx.isTimeAxis ? (ctx.xUnit === 's' ? 'min' : 'h') : ctx.xUnit === 'nm' ? 'cm-1' : 'nm';
      return {
        id,
        type: 'ConvertX',
        name: 'Convert X',
        enabled: true,
        params: {
          abscissa: target,
          delta: CONVERT_X_DEFAULT_DELTA[target],
        },
      };
    }
    case 'ConvertY': {
      const allowed = CONVERT_Y_ALLOWED_FROM[ctx.yUnit] ?? ['%T', 'A'];
      const target = allowed.find((u) => u !== ctx.yUnit) ?? allowed[0] ?? '%T';
      return {
        id,
        type: 'ConvertY',
        name: 'Convert Y',
        enabled: true,
        params: {
          ordinate: target,
        },
      };
    }
    case 'Interpolate':
      return {
        id,
        type: 'Interpolate',
        name: 'Interpolate',
        enabled: true,
        params: {
          start: minX,
          end: maxX,
          delta: ctx.isTimeAxis ? 0.5 : 1.0,
        },
      };
    case 'PeakTable':
      return {
        id,
        type: 'PeakTable',
        name: 'Peak Table',
        enabled: true,
        params: {
          ordinate: ctx.yUnit,
          thresholdA: 0.1,
          thresholdT: 1.0,
          start: minX,
          end: maxX,
          peaks: true,
          bases: false,
          displayType: 'AllPeaks',
          topXPeaks: 10,
          actualDataPoint: false,
          abscissaDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 1 },
          ordinateDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
        },
      };
    case 'Equation': {
      const eqName = getNextEquationName(method);
      const colKey = `eq_${id}`;
      return {
        id,
        type: 'Equation',
        name: eqName,
        enabled: true,
        params: {
          favoriteId: null,
          name: eqName,
          variableName: eqName,
          content: '',
          spectra: [],
          columnKey: colKey,
          targetTable: 'SampleResult',
          equationResult: {
            columnName: eqName,
            unit: '',
            color: '#20242D',
            decimalSetting: { mode: 'SignificantFigure', significantFigure: 4, decimalPlace: 2 },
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
  }
}

function makeUniqueSuffixName(base: string, usedLower: Set<string>, separator = ' '): string {
  const clean = base.trim() || 'Copy';
  const stripped = clean.replace(/(?:[\s_-]+Copy(?:\s+\d+)?|\d+)$/i, '').trim() || clean;
  let candidate = `${stripped}${separator}Copy`;
  let counter = 2;
  while (usedLower.has(candidate.toLowerCase())) {
    candidate = `${stripped}${separator}Copy${separator === '_' ? '_' : ' '}${counter}`;
    counter++;
  }
  return candidate;
}

/**
 * Clones a processing step with a fresh immutable ID.
 * Returns null for singleton PeakTable steps.
 * For Equation steps, guarantees unique name, variableName, columnKey, and columnName.
 */
export function duplicateProcessStep(step: ProcessStep, method: MethodRecord): ProcessStep | null {
  if (step.type === 'PeakTable') return null;
  const id = `p_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cloned = JSON.parse(JSON.stringify(step)) as ProcessStep;
  cloned.id = id;

  if (cloned.type === 'Equation') {
    const allEqs = [...method.preProcessChain, ...method.postProcessChain].filter(
      (s): s is EquationStep => s.type === 'Equation'
    );
    const usedEqNames = new Set(allEqs.map((s) => s.params.name.trim().toLowerCase()).filter(Boolean));
    const usedVarNames = new Set<string>([
      ...collectReservedVariableNames(method),
      ...allEqs.map((s) => s.params.variableName.trim().toLowerCase()).filter(Boolean),
    ]);
    const usedColNames = new Set<string>([
      ...method.tableFormat.columns.map((c) => c.name.trim().toLowerCase()).filter(Boolean),
      ...allEqs.map((s) => s.params.equationResult.columnName.trim().toLowerCase()).filter(Boolean),
    ]);

    const origVar = cloned.params.variableName.trim();
    const nextEqName = makeUniqueSuffixName(cloned.params.name || origVar || 'Equation', usedEqNames, ' ');
    const nextVarName = makeUniqueSuffixName(origVar || 'Equation', usedVarNames, '_');
    const nextColName = makeUniqueSuffixName(
      cloned.params.equationResult.columnName || nextEqName,
      usedColNames,
      ' '
    );

    cloned.name = nextEqName;
    cloned.params.favoriteId = null;
    cloned.params.name = nextEqName;
    cloned.params.variableName = nextVarName;
    cloned.params.columnKey = `eq_${id}`;
    cloned.params.equationResult.columnName = nextColName;
    if (origVar && cloned.params.condition.condition.trim().toLowerCase() === origVar.toLowerCase()) {
      cloned.params.condition.condition = nextVarName;
    }
  }

  return cloned;
}

export function formatDecimalNumber(value: number, fmt: DecimalFormat): string {
  if (!Number.isFinite(value)) return '—';
  if (fmt.mode === 'DecimalPlace') {
    const dp = Math.max(0, Math.min(15, fmt.decimalPlace));
    return value.toFixed(dp);
  }
  const sf = Math.max(1, Math.min(15, fmt.significantFigure));
  return Number(value.toPrecision(sf)).toString();
}

export function formatProcessStepSummary(step: ProcessStep, ctx: StepChainContext): string {
  const xShort = ABSCISSA_SHORT_UNIT[ctx.xUnit];
  switch (step.type) {
    case 'Smooth': {
      const algo =
        step.params.smoothType === 'SavitzkyGolay'
          ? 'SG'
          : step.params.smoothType === 'Triangular'
            ? 'Triangular'
            : 'Block Avg';
      const base = `${algo} · ${step.params.width} pts`;
      return step.params.overRange
        ? `${base} · ${step.params.start}–${step.params.end} ${xShort}`
        : base;
    }
    case 'Derivative': {
      const ord = ['1st', '2nd', '3rd', '4th'][step.params.order - 1] ?? `${step.params.order}th`;
      return `${ord} order · ${step.params.width} pts`;
    }
    case 'Normalize': {
      const on =
        step.params.flag === 'MaximumOrdinate'
          ? `Max [${step.params.start}–${step.params.end} ${xShort}]`
          : `@ ${step.params.abscissaPoint} ${xShort}`;
      const zero =
        step.params.zeroPoint === 'Off'
          ? 'Zero: Off'
          : step.params.zeroPoint === 'Autozero'
            ? 'Zero: Min'
            : `Zero: ${step.params.manualVal}`;
      return `To ${step.params.value} ${ctx.yUnit} · ${on} · ${zero}`;
    }
    case 'Arithmetic': {
      const isUnary = ['log', 'ln', 'sqr', 'sqrt'].includes(step.params.operator);
      if (isUnary) return `${step.params.operator}(Sample)`;
      const rhs = step.params.hasParameter
        ? step.params.parameter ?? '—'
        : step.params.referenceName || 'Select spectrum';
      return `Sample ${step.params.operator} ${rhs}`;
    }
    case 'Difference': {
      const fac = step.params.autoFactor ? 'Auto' : `×${step.params.factor ?? '—'}`;
      return `${step.params.referenceName || 'No spectrum'} · Factor: ${fac}`;
    }
    case 'ConvertX':
      return `${xShort} → ${ABSCISSA_SHORT_UNIT[step.params.abscissa]} · Δ ${step.params.delta}`;
    case 'ConvertY':
      return `${ctx.yUnit} → ${step.params.ordinate}`;
    case 'Interpolate':
      return `${step.params.start}–${step.params.end} ${xShort} · Δ ${step.params.delta}`;
    case 'PeakTable': {
      const th = isThresholdAOrdinate(ctx.yUnit) ? step.params.thresholdA : step.params.thresholdT;
      const targets =
        step.params.peaks && step.params.bases
          ? 'Peaks & Bases'
          : step.params.peaks
            ? 'Peaks'
            : step.params.bases
              ? 'Bases'
              : 'None';
      const disp = step.params.displayType === 'AllPeaks' ? 'All' : `Top ${step.params.topXPeaks}`;
      return `${targets} · ${disp} · ≥ ${th} ${ctx.yUnit}`;
    }
    case 'Equation': {
      const expr = step.params.content.trim();
      const col = step.params.equationResult.columnName.trim();
      const unit = step.params.equationResult.unit.trim();
      const colText = col ? `${col}${unit ? ` (${unit})` : ''}` : step.params.variableName;
      return expr ? `${colText} = ${expr}` : `${colText} · No formula`;
    }
  }
}

type TableDomain =
  | 'none'
  | 'reference'
  | 'all'
  | 'sample'
  | 'standard'
  | 'sampleReplicate'
  | 'standardReplicate';

interface TargetEvalState {
  domain: TableDomain;
  granularity: EquationVariableGranularity;
  valueKind: 'number' | 'spectrum';
  hasResult: boolean;
  pending: boolean;
  conflictReason?: string;
}

export interface EquationTargetAnalysis {
  targetTable: EquationTargetTable;
  conflictReason?: string;
}

const REDUCTION_FUNCTIONS = new Set(['mean', 'sd', 'rms', 'correl', 'gradient', 'index']);
const SPECTRAL_RESULT_FUNCTIONS = new Set([
  'area', 'yval', 'peakx', 'ymax', 'ymin', 'xymax', 'xymin', 'height', 'maxht',
  'xval', 'yshift', 'interval', 'npts', 'start', 'end', 'tcalc', 'ri', 'rcoeff',
  'metad', 'trend',
]);

function targetTableToState(table: EquationTargetTable): TargetEvalState {
  switch (table) {
    case 'Sample':
      return { domain: 'sample', granularity: 'vector', valueKind: 'number', hasResult: false, pending: false };
    case 'Standard':
      return { domain: 'standard', granularity: 'vector', valueKind: 'number', hasResult: false, pending: false };
    case 'SampleReplicate':
      return { domain: 'sampleReplicate', granularity: 'nestedVector', valueKind: 'number', hasResult: true, pending: false };
    case 'StandardReplicate':
      return { domain: 'standardReplicate', granularity: 'nestedVector', valueKind: 'number', hasResult: true, pending: false };
    case 'SampleResult':
      return { domain: 'sample', granularity: 'vector', valueKind: 'number', hasResult: true, pending: false };
    case 'StandardResult':
      return { domain: 'standard', granularity: 'vector', valueKind: 'number', hasResult: true, pending: false };
    case 'SampleCustom':
      return { domain: 'sample', granularity: 'scalar', valueKind: 'number', hasResult: true, pending: false };
    case 'StandardCustom':
      return { domain: 'standard', granularity: 'scalar', valueKind: 'number', hasResult: true, pending: false };
    case 'Pending':
      return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: true };
  }
}

function inferFallbackVariableState(rawName: string): TargetEvalState {
  const lower = rawName.trim().toLowerCase();
  if (lower === 'all') {
    return { domain: 'all', granularity: 'vector', valueKind: 'spectrum', hasResult: true, pending: false };
  }
  if (lower === 'sample' || lower === 'sample tag') {
    return { domain: 'sample', granularity: 'vector', valueKind: 'spectrum', hasResult: true, pending: false };
  }
  if (lower === 'standard') {
    return { domain: 'standard', granularity: 'vector', valueKind: 'spectrum', hasResult: true, pending: false };
  }
  if (lower === 'blank' || lower === 'control') {
    return { domain: 'reference', granularity: 'vector', valueKind: 'spectrum', hasResult: true, pending: false };
  }
  if (
    /^standard (?:replicates|measurements)$/.test(lower) ||
    /\.standard (?:replicates|measurements)$/.test(lower)
  ) {
    return {
      domain: 'standardReplicate',
      granularity: 'nestedVector',
      valueKind: lower.includes('.') ? 'number' : 'spectrum',
      hasResult: !lower.includes('.'),
      pending: false,
    };
  }
  if (
    /^standard (?:replicate\s*\d+|measurement\s*\d+)$/.test(lower) ||
    /\.standard (?:replicate\s*\d+|measurement\s*\d+)$/.test(lower)
  ) {
    return {
      domain: 'standardReplicate',
      granularity: 'vector',
      valueKind: lower.includes('.') ? 'number' : 'spectrum',
      hasResult: !lower.includes('.'),
      pending: false,
    };
  }
  if (
    /^(?:replicates|measurements)$/.test(lower) ||
    /\.(?:replicates|measurements)$/.test(lower)
  ) {
    return {
      domain: 'sampleReplicate',
      granularity: 'nestedVector',
      valueKind: lower.includes('.') ? 'number' : 'spectrum',
      hasResult: !lower.includes('.'),
      pending: false,
    };
  }
  if (
    /^(?:replicate\d+|measurement\d+)$/.test(lower) ||
    /\.(?:replicate\d+|measurement\d+)$/.test(lower)
  ) {
    return {
      domain: 'sampleReplicate',
      granularity: 'vector',
      valueKind: lower.includes('.') ? 'number' : 'spectrum',
      hasResult: !lower.includes('.'),
      pending: false,
    };
  }
  if (lower.startsWith('quant.') || lower.startsWith('rate.')) {
    return { domain: 'all', granularity: 'vector', valueKind: 'number', hasResult: true, pending: false };
  }
  if (lower.endsWith('.standard')) {
    const prefix = lower.slice(0, -'.standard'.length);
    const isSingleRow = /^(?:std|standard|s)\d+/.test(prefix);
    return {
      domain: 'standard',
      granularity: isSingleRow ? 'scalar' : 'vector',
      valueKind: isSingleRow ? 'spectrum' : 'number',
      hasResult: isSingleRow,
      pending: false,
    };
  }
  if (lower.endsWith('.sample')) {
    const prefix = lower.slice(0, -'.sample'.length);
    const isSingleRow = /^(?:s|smp|sample)\d+/.test(prefix);
    return {
      domain: 'sample',
      granularity: isSingleRow ? 'scalar' : 'vector',
      valueKind: isSingleRow ? 'spectrum' : 'number',
      hasResult: isSingleRow,
      pending: false,
    };
  }
  if (lower.endsWith('.blank') || lower.endsWith('.control')) {
    return { domain: 'reference', granularity: 'vector', valueKind: 'number', hasResult: false, pending: false };
  }
  return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: true };
}

function variableDefToState(v: EquationVariableDef): TargetEvalState {
  if (!v.available) {
    return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: true };
  }
  if (v.scope === 'equation' && v.targetTable) {
    return targetTableToState(v.targetTable);
  }
  const valueKind = v.kind === 'Spectrum' ? 'spectrum' : 'number';
  const hasResult = v.sourceKind === 'spectral' || v.sourceKind === 'result' || valueKind === 'spectrum';
  const granularity: EquationVariableGranularity = v.granularity ?? 'vector';
  switch (v.scope) {
    case 'all':
      return { domain: 'all', granularity, valueKind, hasResult, pending: false };
    case 'sample':
    case 'sampleTag':
      return { domain: 'sample', granularity, valueKind, hasResult, pending: false };
    case 'singleSample':
      return { domain: 'sample', granularity: 'scalar', valueKind, hasResult: true, pending: false };
    case 'standard':
      return { domain: 'standard', granularity, valueKind, hasResult, pending: false };
    case 'singleStandard':
      return { domain: 'standard', granularity: 'scalar', valueKind, hasResult: true, pending: false };
    case 'blank':
    case 'control':
      return { domain: 'reference', granularity, valueKind, hasResult, pending: false };
    case 'sampleReplicate':
      return { domain: 'sampleReplicate', granularity, valueKind, hasResult, pending: false };
    case 'standardReplicate':
      return { domain: 'standardReplicate', granularity, valueKind, hasResult, pending: false };
    default:
      return inferFallbackVariableState(v.name);
  }
}

function mergeTargetStates(a: TargetEvalState, b: TargetEvalState): TargetEvalState {
  if (a.pending || b.pending) {
    return {
      domain: 'none',
      granularity: 'scalar',
      valueKind: 'number',
      hasResult: false,
      pending: true,
      conflictReason: a.conflictReason ?? b.conflictReason,
    };
  }
  const hasResult = a.hasResult || b.hasResult;

  if (a.domain === 'none') return { ...b, valueKind: 'number', hasResult };
  if (b.domain === 'none') return { ...a, valueKind: 'number', hasResult };

  // Broadcast scalar onto vector / nestedVector cleanly
  if (a.granularity === 'scalar' && b.granularity !== 'scalar') {
    return { ...b, valueKind: 'number', hasResult };
  }
  if (b.granularity === 'scalar' && a.granularity !== 'scalar') {
    return { ...a, valueKind: 'number', hasResult };
  }

  // Blank/Control act as reference operands when combined with primary domains
  if (a.domain === 'reference' && b.domain !== 'reference') {
    return { ...b, valueKind: 'number', hasResult };
  }
  if (b.domain === 'reference' && a.domain !== 'reference') {
    return { ...a, valueKind: 'number', hasResult };
  }

  if (a.domain === b.domain) {
    const gran: EquationVariableGranularity =
      a.granularity === 'nestedVector' || b.granularity === 'nestedVector'
        ? 'nestedVector'
        : a.granularity === 'vector' || b.granularity === 'vector'
          ? 'vector'
          : 'scalar';
    return { domain: a.domain, granularity: gran, valueKind: 'number', hasResult, pending: false };
  }

  // Sample + All live on the same Sample table family
  if ((a.domain === 'sample' && b.domain === 'all') || (a.domain === 'all' && b.domain === 'sample')) {
    return { domain: 'sample', granularity: a.granularity, valueKind: 'number', hasResult, pending: false };
  }

  // Incompatible non-scalar domains (e.g., Standard vector + Sample vector, or StandardReplicate + SampleReplicate)
  return {
    domain: 'none',
    granularity: 'scalar',
    valueKind: 'number',
    hasResult: false,
    pending: true,
    conflictReason: `Expression combines incompatible variable scopes (${a.domain} and ${b.domain}); reduce one operand to a scalar with Mean/SD/RMS`,
  };
}

/**
 * AST-driven target table analysis across all 8 UV-Touch target tables plus 'Pending',
 * explicitly flagging incompatible scope combinations so validation rejects them.
 */
export function analyzeEquationTargetTable(
  content: string,
  variables?: EquationVariableDef[]
): EquationTargetAnalysis {
  const trimmed = content.trim();
  if (!trimmed) return { targetTable: 'Pending' };

  const { ast, diagnostics } = parseEquationAst(trimmed);
  if (!ast || diagnostics.length > 0) return { targetTable: 'Pending' };

  const byLower = variables ? new Map(variables.map((v) => [v.name.toLowerCase(), v])) : null;

  const evalState = (node: ExprNode): TargetEvalState => {
    switch (node.type) {
      case 'number':
      case 'string':
        return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: false };
      case 'variable': {
        if (byLower) {
          const found = byLower.get(node.name.toLowerCase());
          if (!found) {
            return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: true };
          }
          return variableDefToState(found);
        }
        return inferFallbackVariableState(node.name);
      }
      case 'unary':
        return { ...evalState(node.operand), valueKind: 'number' };
      case 'binary':
        return mergeTargetStates(evalState(node.left), evalState(node.right));
      case 'call': {
        const lower = node.name.toLowerCase();
        const argStates = node.args.map(evalState);
        if (argStates.length === 0) {
          return { domain: 'none', granularity: 'scalar', valueKind: 'number', hasResult: false, pending: false };
        }
        const firstPending = argStates.find((s) => s.pending);
        if (firstPending) {
          return {
            domain: 'none',
            granularity: 'scalar',
            valueKind: 'number',
            hasResult: false,
            pending: true,
            conflictReason: firstPending.conflictReason,
          };
        }

        if (SPECTRAL_RESULT_FUNCTIONS.has(lower)) {
          const first = argStates[0];
          let merged: TargetEvalState = {
            ...first,
            valueKind: 'number',
            hasResult: true,
          };
          for (let i = 1; i < argStates.length; i++) {
            merged = mergeTargetStates(merged, argStates[i]);
          }
          if (merged.pending) return merged;
          // Yval([NumericVector], index) extracts a single element just like Index([NumericVector], index)
          if (lower === 'yval' && first.valueKind !== 'spectrum' && first.granularity !== 'scalar') {
            const nextGran: EquationVariableGranularity =
              merged.granularity === 'nestedVector' ? 'vector' : 'scalar';
            return {
              domain: merged.domain,
              granularity: nextGran,
              valueKind: 'number',
              hasResult: true,
              pending: false,
            };
          }
          return { ...merged, valueKind: 'number', hasResult: true };
        }

        if (REDUCTION_FUNCTIONS.has(lower)) {
          let combined = argStates[0];
          for (let i = 1; i < argStates.length; i++) {
            combined = mergeTargetStates(combined, argStates[i]);
          }
          if (combined.pending) return combined;

          // Mean([All]) / Mean([Sample], x1, x2) / SD([All]) / RMS([All]) / Index([Sample], k) on a Spectrum variable
          // reduces or samples each spectrum -> preserves spectrum granularity (per-sample vector or scalar for single spectrum)
          if (
            argStates[0].valueKind === 'spectrum' &&
            (argStates.length === 1 ||
              (lower === 'mean' && argStates.length <= 3) ||
              (lower === 'index' && argStates.length === 2))
          ) {
            return {
              ...combined,
              valueKind: 'number',
              hasResult: true,
            };
          }
          // Correl/Gradient across two spectra computes one scalar per sample or replicate
          if ((lower === 'correl' || lower === 'gradient') && argStates[0].valueKind === 'spectrum') {
            return {
              ...combined,
              valueKind: 'number',
              hasResult: true,
            };
          }
          // Reduction on nested replicate vector -> replicate summary vector; on flat vector -> scalar custom summary
          const nextGran: EquationVariableGranularity =
            combined.granularity === 'nestedVector' ? 'vector' : 'scalar';
          return {
            domain: combined.domain,
            granularity: nextGran,
            valueKind: 'number',
            hasResult: true,
            pending: false,
          };
        }

        let merged = argStates[0];
        for (let i = 1; i < argStates.length; i++) {
          merged = mergeTargetStates(merged, argStates[i]);
        }
        return { ...merged, valueKind: 'number' };
      }
    }
  };

  const root = evalState(ast);
  if (root.pending) return { targetTable: 'Pending', conflictReason: root.conflictReason };

  if (root.granularity === 'scalar') {
    const isStd = root.domain === 'standard' || root.domain === 'standardReplicate';
    return { targetTable: isStd ? 'StandardCustom' : 'SampleCustom' };
  }

  if (root.domain === 'standardReplicate') return { targetTable: 'StandardReplicate' };
  if (root.domain === 'sampleReplicate') return { targetTable: 'SampleReplicate' };

  if (root.domain === 'standard') {
    return { targetTable: root.hasResult ? 'StandardResult' : 'Standard' };
  }

  return { targetTable: root.hasResult ? 'SampleResult' : 'Sample' };
}

export function inferEquationTargetTable(
  content: string,
  variables?: EquationVariableDef[]
): EquationTargetTable {
  return analyzeEquationTargetTable(content, variables).targetTable;
}

/**
 * Finds all downstream Equation steps referencing `sourceStep`'s variableName via the shared AST finder.
 */
export function findDownstreamEquationDependents(
  method: MethodRecord,
  sourceChain: ProcessChainKey,
  sourceStepId: string
): EquationStep[] {
  const sourceStep = method[sourceChain].find((s) => s.id === sourceStepId);
  if (!sourceStep || sourceStep.type !== 'Equation') return [];
  const rawName = sourceStep.params.variableName.trim();
  const varName = rawName.toLowerCase();
  if (!varName) return [];

  const dependents: EquationStep[] = [];

  const scan = (steps: ProcessStep[], startIdx: number) => {
    for (let i = startIdx; i < steps.length; i++) {
      const s = steps[i];
      if (s.type !== 'Equation') continue;
      const cond = s.params.condition;
      if (
        findVariableReferencesInExpression(s.params.content, rawName).length > 0 ||
        cond.condition.trim().toLowerCase() === varName ||
        cond.value1.trim().toLowerCase() === varName ||
        cond.value2.trim().toLowerCase() === varName
      ) {
        dependents.push(s);
      }
    }
  };

  if (sourceChain === 'preProcessChain') {
    const idx = method.preProcessChain.findIndex((s) => s.id === sourceStepId);
    if (idx >= 0) {
      scan(method.preProcessChain, idx + 1);
      scan(method.postProcessChain, 0);
    }
  } else {
    const idx = method.postProcessChain.findIndex((s) => s.id === sourceStepId);
    if (idx >= 0) scan(method.postProcessChain, idx + 1);
  }

  return dependents;
}

/**
 * Builds all non-Equation system/method variables independently of user-authored Equation steps.
 * This guarantees Pre-Processing Equations can NEVER shadow or filter out Quant.* / Rate.* / Sample variables.
 */
function buildSystemEquationVariables(
  method: MethodRecord,
  curSequence: number,
  includeAllModeOutputs = false
): EquationVariableDef[] {
  const vars: EquationVariableDef[] = [];
  const isQuant = method.methodType === 'ScanningQuant' || method.methodType === 'WavelengthQuant';
  const isTime = method.methodType === 'TimeDrive';
  const preLen = method.preProcessChain.length;

  const pushVar = (v: EquationVariableDef) => {
    if (!vars.some((x) => x.name.toLowerCase() === v.name.toLowerCase())) {
      vars.push(v);
    }
  };

  // Built-in spectrum vectors
  pushVar({ name: 'All', kind: 'Spectrum', group: 'Spectra', description: 'All sample spectra', available: true, sequence: -1, scope: 'all', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
  pushVar({ name: 'Sample', kind: 'Spectrum', group: 'Spectra', description: 'All Sample spectra', available: true, sequence: -1, scope: 'sample', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
  pushVar({ name: 'Control', kind: 'Spectrum', group: 'Spectra', description: 'All Control spectra', available: true, sequence: -1, scope: 'control', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
  pushVar({ name: 'Blank', kind: 'Spectrum', group: 'Spectra', description: 'All Blank spectra', available: true, sequence: -1, scope: 'blank', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
  if (isQuant) {
    pushVar({ name: 'Standard', kind: 'Spectrum', group: 'Spectra', description: 'All Standard spectra', available: true, sequence: -1, scope: 'standard', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
  }

  const cols = activeColumns(method.tableFormat, method.accessories.cellChanger);
  const tagChoices: string[] = [];
  for (const col of cols) {
    if (col.kind === 'Sample Tag' && col.choices?.length) {
      pushVar({ name: 'Sample Tag', kind: 'Spectrum', group: 'Sample Tags', description: 'Spectra grouped by sample tag', available: true, sequence: -1, scope: 'sampleTag', granularity: 'vector', sourceKind: 'spectral', previewSupported: true });
      for (const choice of col.choices) {
        const clean = choice.trim();
        if (clean) {
          tagChoices.push(clean);
          pushVar({
            name: clean,
            kind: 'Spectrum',
            group: 'Sample Tags',
            description: `Spectra tagged "${clean}"`,
            available: true,
            sequence: -1,
            scope: 'sampleTag',
            granularity: 'vector',
            sourceKind: 'spectral',
            previewSupported: true,
          });
        }
      }
    }
  }

  // Replicates / Measurements spectrum groups (preview requires full replicate run expansion in Results Workspace)
  const repCount = method.tableFormat.replicates;
  const repLabel = method.tableFormat.mode === 'Replicates' ? 'Replicate' : 'Measurement';
  if (repCount > 1) {
    pushVar({
      name: `${repLabel}s`,
      kind: 'Spectrum',
      group: 'Replicates',
      description: `All ${repLabel}s grouped by Sample ID`,
      available: true,
      sequence: -1,
      scope: 'sampleReplicate',
      granularity: 'nestedVector',
      sourceKind: 'spectral',
      previewSupported: false,
    });
    for (let r = 1; r <= repCount; r++) {
      pushVar({
        name: `${repLabel}${r}`,
        kind: 'Spectrum',
        group: 'Replicates',
        description: `${repLabel} ${r} spectra`,
        available: true,
        sequence: -1,
        scope: 'sampleReplicate',
        granularity: 'vector',
        sourceKind: 'spectral',
        previewSupported: false,
      });
    }
    if (isQuant) {
      pushVar({
        name: `Standard ${repLabel}s`,
        kind: 'Spectrum',
        group: 'Replicates',
        description: `All Standard ${repLabel}s grouped by Sample ID`,
        available: true,
        sequence: -1,
        scope: 'standardReplicate',
        granularity: 'nestedVector',
        sourceKind: 'spectral',
        previewSupported: false,
      });
      for (let r = 1; r <= repCount; r++) {
        pushVar({
          name: `Standard ${repLabel}${r}`,
          kind: 'Spectrum',
          group: 'Replicates',
          description: `Standard ${repLabel} ${r} spectra`,
          available: true,
          sequence: -1,
          scope: 'standardReplicate',
          granularity: 'vector',
          sourceKind: 'spectral',
          previewSupported: false,
        });
      }
    }
    const seenIds = new Set<string>();
    for (const row of method.samples) {
      const sid = row.sampleId.trim();
      if (!sid || seenIds.has(sid)) continue;
      if (row.type === 'Sample' || row.type === 'Standard') {
        seenIds.add(sid);
        const suffix = row.type === 'Standard' ? `.Standard ${repLabel}s` : `.${repLabel}s`;
        pushVar({
          name: `${sid}${suffix}`,
          kind: 'Spectrum',
          group: 'Replicates',
          description: `${row.type} ${repLabel.toLowerCase()}s for ${sid}`,
          available: true,
          sequence: -1,
          scope: row.type === 'Standard' ? 'standardReplicate' : 'sampleReplicate',
          granularity: 'nestedVector',
          sourceKind: 'spectral',
          previewSupported: false,
        });
      }
    }
  }

  const addNumericColumnSubVars = (colName: string, seq: number, available: boolean) => {
    pushVar({ name: `${colName}.Sample`, kind: 'Number', group: 'Sample Columns', description: `${colName} for Samples`, available, sequence: seq, scope: 'sample', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: true });
    pushVar({ name: `${colName}.Control`, kind: 'Number', group: 'Sample Columns', description: `${colName} for Controls`, available, sequence: seq, scope: 'control', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: true });
    pushVar({ name: `${colName}.Blank`, kind: 'Number', group: 'Sample Columns', description: `${colName} for Blanks`, available, sequence: seq, scope: 'blank', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: true });
    if (isQuant) {
      pushVar({ name: `${colName}.Standard`, kind: 'Number', group: 'Sample Columns', description: `${colName} for Standards`, available, sequence: seq, scope: 'standard', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: true });
    }
    for (const tag of tagChoices) {
      pushVar({ name: `${colName}.${tag}`, kind: 'Number', group: 'Sample Columns', description: `${colName} for tag "${tag}"`, available, sequence: seq, scope: 'sampleTag', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: true });
    }
    if (repCount > 1) {
      for (let r = 1; r <= repCount; r++) {
        pushVar({ name: `${colName}.${repLabel}${r}`, kind: 'Number', group: 'Sample Columns', description: `${colName} (${repLabel} ${r})`, available, sequence: seq, scope: 'sampleReplicate', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: false });
      }
      pushVar({ name: `${colName}.${repLabel}s`, kind: 'Number', group: 'Sample Columns', description: `${colName} grouped by ${repLabel.toLowerCase()}`, available, sequence: seq, scope: 'sampleReplicate', granularity: 'nestedVector', sourceKind: 'inputColumn', previewSupported: false });
      if (isQuant) {
        for (let r = 1; r <= repCount; r++) {
          pushVar({ name: `${colName}.Standard ${repLabel}${r}`, kind: 'Number', group: 'Sample Columns', description: `${colName} (Standard ${repLabel} ${r})`, available, sequence: seq, scope: 'standardReplicate', granularity: 'vector', sourceKind: 'inputColumn', previewSupported: false });
        }
        pushVar({ name: `${colName}.Standard ${repLabel}s`, kind: 'Number', group: 'Sample Columns', description: `${colName} for Standard ${repLabel.toLowerCase()}s`, available, sequence: seq, scope: 'standardReplicate', granularity: 'nestedVector', sourceKind: 'inputColumn', previewSupported: false });
      }
    }
  };

  // Numeric Sample Table columns + full UV-Touch sub-variables
  for (const col of cols) {
    if (col.numeric && col.kind !== 'Equation') {
      pushVar({
        name: col.name,
        kind: 'Number',
        group: 'Sample Columns',
        description: col.unit ? `Sample column (${col.unit})` : 'Sample numeric column',
        available: true,
        sequence: -1,
        scope: 'all',
        granularity: 'vector',
        sourceKind: 'inputColumn',
        previewSupported: true,
      });
      addNumericColumnSubVars(col.name, -1, true);
    }
  }

  // Individual sample rows
  for (const row of method.samples) {
    const sid = row.sampleId.trim();
    if (!sid) continue;
    const rowScope: EquationVariableScope = row.type === 'Standard' ? 'singleStandard' : 'singleSample';
    pushVar({
      name: `${sid}.${row.type}`,
      kind: 'Spectrum',
      group: 'Individual Samples',
      description: row.description || `${row.type} row`,
      available: true,
      sequence: -1,
      scope: rowScope,
      granularity: 'scalar',
      sourceKind: 'spectral',
      previewSupported: true,
    });
  }

  // Quant / Rate intermediate outputs (sequence = preLen + 1, available in Post-Processing)
  const midSeq = preLen + 1;
  const postAvailable = midSeq < curSequence;
  if (isQuant) {
    const quantVars: Array<[string, string]> = [
      ['Quant.Concentration', `Calculated ${method.quant.componentName} (${method.quant.unit})`],
      ['Quant.Ordinate', 'Quantification ordinate response'],
      ['Quant.MassFraction', 'Calculated mass fraction'],
    ];
    for (const [name, desc] of quantVars) {
      pushVar({
        name,
        kind: 'Number',
        group: 'Quant Results',
        description: desc,
        available: postAvailable,
        unavailableReason: postAvailable ? undefined : 'later',
        sequence: midSeq,
        scope: 'all',
        granularity: 'vector',
        sourceKind: 'result',
        previewSupported: true,
      });
    }
  }
  if (isTime) {
    const slopeVars: Array<[string, string]> = [
      ['Rate.AnalyticalSlope', 'Analysis region slope'],
      ['Rate.UncorrectedSlope', 'Uncorrected slope'],
      ['Rate.BaselineSlope', 'Baseline slope'],
      ['Rate.Activity', `${method.timeDrive.enzymeName} activity (${method.timeDrive.enzymeUnit})`],
    ];
    const epVars: Array<[string, string]> = [
      ['Rate.Absorbance', 'Endpoint absorbance'],
      ['Rate.Concentration', `${method.timeDrive.substrateName} (${method.timeDrive.substrateUnit})`],
    ];
    if (includeAllModeOutputs || method.timeDrive.analysis === 'Slope') {
      for (const [name, desc] of slopeVars) {
        pushVar({
          name,
          kind: 'Number',
          group: 'Rate Results',
          description: desc,
          available: postAvailable,
          unavailableReason: postAvailable ? undefined : 'later',
          sequence: midSeq,
          scope: 'all',
          granularity: 'vector',
          sourceKind: 'result',
          previewSupported: true,
        });
      }
    }
    if (includeAllModeOutputs || method.timeDrive.analysis === 'Endpoint') {
      for (const [name, desc] of epVars) {
        pushVar({
          name,
          kind: 'Number',
          group: 'Rate Results',
          description: desc,
          available: postAvailable,
          unavailableReason: postAvailable ? undefined : 'later',
          sequence: midSeq,
          scope: 'all',
          granularity: 'vector',
          sourceKind: 'result',
          previewSupported: true,
        });
      }
    }
  }

  return vars;
}

/**
 * Collects all non-Equation reserved variable identifiers with their source labels,
 * computed strictly from system/method metadata (never affected by user Equation steps).
 */
export function collectReservedVariableMap(method: MethodRecord): Map<string, string> {
  const reserved = new Map<string, string>([
    ['and', 'reserved logical keyword'],
    ['or', 'reserved logical keyword'],
    ['not', 'reserved logical keyword'],
  ]);
  for (const fn of EQUATION_FUNCTIONS) {
    reserved.set(fn.name.toLowerCase(), `built-in function ${fn.name}()`);
  }
  const sysVars = buildSystemEquationVariables(method, Number.MAX_SAFE_INTEGER, true);
  for (const v of sysVars) {
    const key = v.name.trim().toLowerCase();
    if (!reserved.has(key)) {
      reserved.set(key, `${v.group} variable "${v.name}"`);
    }
  }
  return reserved;
}

export function collectReservedVariableNames(method: MethodRecord): Set<string> {
  return new Set(collectReservedVariableMap(method).keys());
}

/**
 * Single source of truth for validating an Equation's variableName draft against
 * system reserved variables (Quant.*, Rate.*, Sample columns, built-in spectra/functions)
 * and sibling enabled Equations.
 */
export function validateEquationVariableName(
  method: MethodRecord,
  stepId: string,
  rawName: string
): string | null {
  const clean = rawName.trim();
  if (!clean) return 'Variable name is required';
  const reservedMap = collectReservedVariableMap(method);
  const lower = clean.toLowerCase();
  if (reservedMap.has(lower)) {
    return `Conflicts with ${reservedMap.get(lower)}`;
  }
  for (const chainKey of ['preProcessChain', 'postProcessChain'] as const) {
    for (const s of method[chainKey]) {
      if (s.type === 'Equation' && s.id !== stepId && s.enabled) {
        if (s.params.variableName.trim().toLowerCase() === lower) {
          return `Duplicate variable name "${clean}"`;
        }
      }
    }
  }
  return null;
}

/**
 * Full UV-Touch variable set (including .Sample/.Control/.Blank/.Standard, Sample Tag groups,
 * Replicate/Measurement groups, individual samples, Quant/Rate outputs, and sequence-scoped Equations).
 * System variables are registered first so user equations can never shadow or hide them.
 */
export function buildEquationVariables(
  method: MethodRecord,
  chain: ProcessChainKey,
  stepIndex: number
): EquationVariableDef[] {
  const preLen = method.preProcessChain.length;
  const curSequence = chain === 'preProcessChain' ? stepIndex + 1 : preLen + 2 + stepIndex;
  const vars = buildSystemEquationVariables(method, curSequence, false);
  const reserved = collectReservedVariableNames(method);

  const pushEqVar = (v: EquationVariableDef) => {
    const key = v.name.trim().toLowerCase();
    if (reserved.has(key)) return;
    if (!vars.some((x) => x.name.toLowerCase() === key)) {
      vars.push(v);
    }
  };

  // Pre-processing Equation variables (respecting enabled state, sequence & inferred target table)
  method.preProcessChain.forEach((step, idx) => {
    if (step.type !== 'Equation') return;
    const seq = idx + 1;
    const vName = step.params.variableName.trim();
    if (!vName) return;
    const isEarlier = seq < curSequence;
    const available = isEarlier && step.enabled;
    const inferred = available ? inferEquationTargetTable(step.params.content, vars) : 'Pending';
    pushEqVar({
      name: vName,
      kind: 'Number',
      group: 'Equations',
      description: `Pre step ${idx + 1} (${step.params.name || vName})`,
      available,
      unavailableReason: !isEarlier ? 'later' : !step.enabled ? 'disabled' : undefined,
      sequence: seq,
      scope: 'equation',
      granularity: inferred === 'SampleCustom' || inferred === 'StandardCustom' ? 'scalar' : 'vector',
      sourceKind: 'equation',
      targetTable: inferred,
      previewSupported: inferred !== 'Pending' && inferred !== 'SampleReplicate' && inferred !== 'StandardReplicate',
    });
  });

  // Post-processing Equation variables
  method.postProcessChain.forEach((step, idx) => {
    if (step.type !== 'Equation') return;
    const seq = preLen + 2 + idx;
    const vName = step.params.variableName.trim();
    if (!vName) return;
    const isEarlier = seq < curSequence;
    const available = isEarlier && step.enabled;
    const inferred = available ? inferEquationTargetTable(step.params.content, vars) : 'Pending';
    pushEqVar({
      name: vName,
      kind: 'Number',
      group: 'Equations',
      description: `Post step ${idx + 1} (${step.params.name || vName})`,
      available,
      unavailableReason: !isEarlier ? 'later' : !step.enabled ? 'disabled' : undefined,
      sequence: seq,
      scope: 'equation',
      granularity: inferred === 'SampleCustom' || inferred === 'StandardCustom' ? 'scalar' : 'vector',
      sourceKind: 'equation',
      targetTable: inferred,
      previewSupported: inferred !== 'Pending' && inferred !== 'SampleReplicate' && inferred !== 'StandardReplicate',
    });
  });

  return vars;
}

/**
 * Syncs only ENABLED Equation steps into method.tableFormat.columns.
 * Disabling or deleting an Equation step removes its active result column.
 */
export function syncEquationColumns(method: MethodRecord): void {
  const activeEntries: Array<{ step: EquationStep; chain: ProcessChainKey; index: number }> = [];
  method.preProcessChain.forEach((step, index) => {
    if (step.type === 'Equation' && step.enabled) {
      activeEntries.push({ step, chain: 'preProcessChain', index });
    }
  });
  method.postProcessChain.forEach((step, index) => {
    if (step.type === 'Equation' && step.enabled) {
      activeEntries.push({ step, chain: 'postProcessChain', index });
    }
  });

  const validKeys = new Set(activeEntries.map((e) => e.step.params.columnKey));

  const nextColumns: SampleColumn[] = method.tableFormat.columns.filter(
    (col) => col.kind !== 'Equation' || validKeys.has(col.key)
  );

  for (const { step, chain, index } of activeEntries) {
    const vars = buildEquationVariables(method, chain, index);
    step.params.targetTable = inferEquationTargetTable(step.params.content, vars);
    const res = step.params.equationResult;
    const colName = res.columnName.trim() || step.params.name.trim() || step.params.variableName.trim() || 'Equation';
    const colDef: SampleColumn = {
      key: step.params.columnKey,
      name: colName,
      kind: 'Equation',
      numeric: true,
      unit: res.unit.trim(),
      precision: res.decimalSetting.mode === 'DecimalPlace' ? 'Decimal places' : 'Significant figures',
      digits:
        res.decimalSetting.mode === 'DecimalPlace'
          ? Math.min(9, Math.max(0, res.decimalSetting.decimalPlace))
          : Math.min(9, Math.max(1, res.decimalSetting.significantFigure)),
    };
    const existingIdx = nextColumns.findIndex((c) => c.key === step.params.columnKey);
    if (existingIdx >= 0) {
      nextColumns[existingIdx] = { ...nextColumns[existingIdx], ...colDef };
    } else {
      nextColumns.push(colDef);
    }
  }

  method.tableFormat.columns = nextColumns;
}

export function processingIssues(
  method: MethodRecord,
  referenceSpectra: ReferenceSpectrumRecord[] = REFERENCE_SPECTRUM_LIBRARY
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const tabs = getProcessingTabsForMethod(method.methodType);

  const seenEqNames = new Set<string>();
  const seenVarNames = new Set<string>();
  const reservedVarMap = collectReservedVariableMap(method);
  const nonEqColNames = new Set(
    method.tableFormat.columns
      .filter((c) => c.kind !== 'Equation')
      .map((c) => c.name.trim().toLowerCase())
  );
  const seenEqColNames = new Set<string>();

  for (const tab of tabs) {
    const steps = method[tab.chain];
    const allowedTypes = getAllowedProcessTypes(method.methodType, tab.chain);
    let peakTableCount = 0;

    steps.forEach((step, idx) => {
      const push = (
        field: string,
        message: string,
        equationSubTab?: 'formula' | 'column' | 'conditional',
        selection?: { selectionStart?: number; selectionLength?: number }
      ) => {
        issues.push({
          section: tab.section,
          fieldId: `proc-${step.id}-${field}`,
          equationSubTab,
          selectionStart: selection?.selectionStart,
          selectionLength: selection?.selectionLength,
          message: `${tab.label} #${idx + 1} (${step.name}): ${message}`,
        });
      };

      if (!allowedTypes.includes(step.type)) {
        push('type', `${step.type} is not allowed in ${tab.label} for ${method.methodType}`);
      }

      if (step.type === 'PeakTable') {
        peakTableCount++;
        if (peakTableCount > 1) {
          push('type', 'Only one Peak Table step is allowed per processing chain');
        }
      }

      // Disabled steps do not execute, so skip runtime parameter validation on them
      if (!step.enabled) return;

      const ctx = resolveStepContext(method, tab.chain, idx);
      const [minX, maxX] = ctx.xRange;
      const inRange = (val: number) => Number.isFinite(val) && val >= minX - 1e-6 && val <= maxX + 1e-6;

      switch (step.type) {
        case 'Smooth': {
          if (step.params.overRange) {
            if (!inRange(step.params.start) || !inRange(step.params.end)) {
              push('start', `Smooth range must stay within ${minX}–${maxX} ${ABSCISSA_SHORT_UNIT[ctx.xUnit]}`);
            } else if (step.params.start === step.params.end) {
              push('end', 'Smooth start and end cannot be equal');
            }
          }
          break;
        }
        case 'Normalize': {
          if (!Number.isFinite(step.params.value) || step.params.value < 0.001 || step.params.value > 100) {
            push('value', 'Normalize target value must be 0.001–100');
          }
          if (step.params.flag === 'MaximumOrdinate') {
            if (!inRange(step.params.start)) push('start', `Start must be within ${minX}–${maxX}`);
            if (!inRange(step.params.end)) push('end', `End must be within ${minX}–${maxX}`);
          } else if (!inRange(step.params.abscissaPoint)) {
            push('abscissaPoint', `Abscissa point must be within ${minX}–${maxX}`);
          }
          if (step.params.zeroPoint === 'Manualzero' && !inRange(step.params.manualVal)) {
            push('manualVal', `Manual zero position must be within ${minX}–${maxX}`);
          }
          break;
        }
        case 'Arithmetic': {
          const isUnary = ['log', 'ln', 'sqr', 'sqrt'].includes(step.params.operator);
          if (!isUnary) {
            if (step.params.hasParameter) {
              const p = step.params.parameter;
              if (p === null || !Number.isFinite(p) || Math.abs(p) < 0.000001 || Math.abs(p) > 10000) {
                push('parameter', 'Constant must be in [-10000, -0.000001] or [0.000001, 10000]');
              }
            } else if (!step.params.referenceName.trim() && !step.params.referenceId) {
              push('reference', 'Select a reference spectrum or switch to Constant');
            } else {
              const found = findReferenceSpectrum(step.params.referenceId, step.params.referenceName, referenceSpectra);
              if (found.ambiguous) {
                push('reference', `Multiple reference spectra share the name "${step.params.referenceName}"; re-select`);
              } else if (!found.record) {
                push('reference', 'Reference spectrum unavailable');
              } else if (found.record.ordinate !== ctx.yUnit) {
                push(
                  'reference',
                  `Reference spectrum unit (${found.record.ordinate}) is incompatible with current ordinate (${ctx.yUnit})`
                );
              } else {
                const bounds = getReferenceSpectrumBounds(found.record);
                if (bounds.xUnit !== ctx.xUnit) {
                  push(
                    'reference',
                    `Reference spectrum abscissa (${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) is incompatible with current axis (${ABSCISSA_SHORT_UNIT[ctx.xUnit]})`
                  );
                } else if (bounds.minX > minX + 1e-6 || bounds.maxX < maxX - 1e-6) {
                  push(
                    'reference',
                    `Reference spectrum range (${bounds.minX}–${bounds.maxX} ${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) does not cover method range (${minX}–${maxX} ${ABSCISSA_SHORT_UNIT[ctx.xUnit]})`
                  );
                }
              }
            }
          }
          break;
        }
        case 'Difference': {
          if (!step.params.referenceName.trim() && !step.params.referenceId) {
            push('reference', 'Reference spectrum is required');
          } else {
            const found = findReferenceSpectrum(step.params.referenceId, step.params.referenceName, referenceSpectra);
            if (found.ambiguous) {
              push('reference', `Multiple reference spectra share the name "${step.params.referenceName}"; re-select`);
            } else if (!found.record) {
              push('reference', 'Reference spectrum unavailable');
            } else if (found.record.ordinate !== ctx.yUnit) {
              push(
                'reference',
                `Reference spectrum unit (${found.record.ordinate}) is incompatible with current ordinate (${ctx.yUnit})`
              );
            } else {
              const bounds = getReferenceSpectrumBounds(found.record);
              if (bounds.xUnit !== ctx.xUnit) {
                push(
                  'reference',
                  `Reference spectrum abscissa (${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) is incompatible with current axis (${ABSCISSA_SHORT_UNIT[ctx.xUnit]})`
                );
              } else if (bounds.minX > minX + 1e-6 || bounds.maxX < maxX - 1e-6) {
                push(
                  'reference',
                  `Reference spectrum range (${bounds.minX}–${bounds.maxX} ${ABSCISSA_SHORT_UNIT[bounds.xUnit]}) does not cover method range (${minX}–${maxX} ${ABSCISSA_SHORT_UNIT[ctx.xUnit]})`
                );
              }
            }
          }
          if (!step.params.autoFactor) {
            const f = step.params.factor;
            if (f === null || !Number.isFinite(f) || f < 0.0001 || f > 10000) {
              push('factor', 'Manual factor must be 0.0001–10000');
            }
          }
          break;
        }
        case 'ConvertX': {
          if (!Number.isFinite(step.params.delta) || step.params.delta < 0.0001 || step.params.delta > 10000) {
            push('delta', 'Data interval must be 0.0001–10000');
          }
          const timeUnits: AbscissaUnit[] = ['s', 'min', 'h'];
          const isTargetTime = timeUnits.includes(step.params.abscissa);
          if (ctx.isTimeAxis !== isTargetTime) {
            push('abscissa', 'Target abscissa unit is incompatible with method axis');
          }
          break;
        }
        case 'ConvertY': {
          const allowed = CONVERT_Y_ALLOWED_FROM[ctx.yUnit] ?? [];
          if (!allowed.includes(step.params.ordinate)) {
            push('ordinate', `Cannot convert from ${ctx.yUnit} to ${step.params.ordinate}`);
          }
          break;
        }
        case 'Interpolate': {
          if (!inRange(step.params.start)) {
            push('start', `Interpolation start must be within ${minX}–${maxX} ${ABSCISSA_SHORT_UNIT[ctx.xUnit]}`);
          }
          if (!inRange(step.params.end)) {
            push('end', `Interpolation end must be within ${minX}–${maxX} ${ABSCISSA_SHORT_UNIT[ctx.xUnit]}`);
          }
          const span = Math.abs(step.params.end - step.params.start);
          if (span <= 0) {
            push('end', 'Interpolation start and end cannot be equal');
          } else if (!Number.isFinite(step.params.delta) || step.params.delta < 0.01 || step.params.delta > 1000) {
            push('delta', 'Interpolation interval must be 0.01–1000');
          } else if (step.params.delta > span) {
            push('delta', `Interpolation interval (${step.params.delta}) exceeds range span (${span})`);
          }
          break;
        }
        case 'PeakTable': {
          if (!step.params.peaks && !step.params.bases) {
            push('peaks', 'Select at least Peaks or Bases');
          }
          if (!inRange(step.params.start)) {
            push('start', `Peak Table start must be within ${minX}–${maxX}`);
          }
          if (!inRange(step.params.end)) {
            push('end', `Peak Table end must be within ${minX}–${maxX}`);
          }
          const [thMin, thMax] = getThresholdRange(ctx.yUnit);
          const thVal = isThresholdAOrdinate(ctx.yUnit) ? step.params.thresholdA : step.params.thresholdT;
          if (!Number.isFinite(thVal) || thVal < thMin || thVal > thMax) {
            push('threshold', `Threshold must be ${thMin}–${thMax} ${ctx.yUnit}`);
          }
          if (step.params.displayType === 'TopX' && (step.params.topXPeaks < 1 || step.params.topXPeaks > 199)) {
            push('topXPeaks', 'Top X peaks must be an integer from 1 to 199');
          }
          break;
        }
        case 'Equation': {
          const eqName = step.params.name.trim();
          const varName = step.params.variableName.trim();
          const colName = step.params.equationResult.columnName.trim();
          if (!eqName) push('name', 'Equation name is required', 'formula');
          else if (seenEqNames.has(eqName.toLowerCase())) push('name', `Duplicate equation name "${eqName}"`, 'formula');
          else seenEqNames.add(eqName.toLowerCase());

          if (!varName) push('variableName', 'Variable name is required', 'formula');
          else if (reservedVarMap.has(varName.toLowerCase())) {
            const sourceLabel = reservedVarMap.get(varName.toLowerCase());
            push('variableName', `Variable name "${varName}" conflicts with ${sourceLabel}`, 'formula');
          } else if (seenVarNames.has(varName.toLowerCase())) {
            push('variableName', `Duplicate variable name "${varName}"`, 'formula');
          } else seenVarNames.add(varName.toLowerCase());

          if (!colName) push('columnName', 'Result column name is required', 'column');
          else if (nonEqColNames.has(colName.toLowerCase()) || seenEqColNames.has(colName.toLowerCase())) {
            push('columnName', `Column name "${colName}" is already in use`, 'column');
          } else {
            seenEqColNames.add(colName.toLowerCase());
          }

          const vars = buildEquationVariables(method, tab.chain, idx);
          const validCondVars = new Set<string>(
            vars.filter((v) => v.available && v.kind === 'Number').map((v) => v.name.trim().toLowerCase())
          );
          if (varName) validCondVars.add(varName.toLowerCase());
          const isValidCondOperand = (raw: string): boolean => {
            const trimmed = raw.trim();
            if (!trimmed) return true;
            if (Number.isFinite(Number(trimmed))) return true;
            return validCondVars.has(trimmed.toLowerCase());
          };

          const cond = step.params.condition;
          const condTarget = cond.condition.trim();
          const condV1 = cond.value1.trim();
          const condV2 = cond.value2.trim();
          const hasCondition = condTarget.length > 0 && condV1.length > 0;
          if (condTarget && !isValidCondOperand(condTarget)) {
            push('condition', `Conditional target variable "${condTarget}" is unknown or unavailable`, 'conditional');
          }
          if (condTarget && !condV1) {
            push('condition-v1', 'Criterion 1 is required when a conditional target is set', 'conditional');
          }
          if (condV1 && !isValidCondOperand(condV1)) {
            push('condition-v1', `Conditional criterion "${condV1}" is not a valid number or available variable`, 'conditional');
          }
          if (hasCondition && (cond.operator === 'Between' || cond.operator === 'NotBetween')) {
            if (!condV2) {
              push('condition-v2', `Criterion 2 is required for "${cond.operator}"`, 'conditional');
            } else if (!isValidCondOperand(condV2)) {
              push('condition-v2', `Conditional criterion 2 "${condV2}" is not a valid number or available variable`, 'conditional');
            }
          }
          if (!step.params.content.trim() && !hasCondition) {
            push('content', 'Enter a formula expression or configure a conditional rule', 'formula');
          }

          if (step.params.content.trim()) {
            const syntaxIssues = validateEquationSyntax(step.params.content, vars, {
              refBindings: step.params.spectra,
              referenceSpectra,
            });
            for (const diag of syntaxIssues) {
              push('content', diag.message, 'formula', {
                selectionStart: diag.start,
                selectionLength: diag.length,
              });
            }
            if (syntaxIssues.length === 0) {
              const targetAnalysis = analyzeEquationTargetTable(step.params.content, vars);
              if (targetAnalysis.conflictReason) {
                push('content', targetAnalysis.conflictReason, 'formula');
              }
            }
          }
          break;
        }
      }
    });
  }

  return issues;
}

export interface EquationStudioShadowResult {
  shadowMethod: MethodRecord;
  effectiveStep: EquationStep;
  variableError: string | null;
  renamedCount: number;
  downstreamDependents: EquationStep[];
}

/**
 * Builds an isolated shadow MethodRecord for Equation Studio preview & validation
 * without mutating the workbench store or polluting Undo history.
 */
export function buildEquationStudioShadowMethod(
  method: MethodRecord,
  chain: ProcessChainKey,
  draftStep: EquationStep,
  varNameInput: string,
  varOrigin: string
): EquationStudioShadowResult {
  const shadowMethod = JSON.parse(JSON.stringify(method)) as MethodRecord;
  const idx = shadowMethod[chain].findIndex((s) => s.id === draftStep.id);
  const clonedDraft = JSON.parse(JSON.stringify(draftStep)) as EquationStep;
  if (idx >= 0) {
    shadowMethod[chain][idx] = clonedDraft;
  }

  const variableError = validateEquationVariableName(method, draftStep.id, varNameInput);
  const cleanVar = varNameInput.trim();
  const origin = varOrigin.trim();
  let renamedCount = 0;

  if (!variableError && cleanVar) {
    clonedDraft.params.variableName = cleanVar;
    if (origin && cleanVar !== origin) {
      renamedCount = renameEquationReferences(shadowMethod, origin, cleanVar, chain, draftStep.id);
    }
  } else {
    clonedDraft.params.variableName = varNameInput;
  }

  syncEquationColumns(shadowMethod);
  const downstreamDependents = findDownstreamEquationDependents(shadowMethod, chain, draftStep.id);
  const effectiveStep =
    (idx >= 0 ? (shadowMethod[chain][idx] as EquationStep) : null) ?? clonedDraft;

  return {
    shadowMethod,
    effectiveStep,
    variableError,
    renamedCount,
    downstreamDependents,
  };
}

export interface EquationStudioValidationResult {
  ok: boolean;
  selfIssues: ValidationIssue[];
  downstreamIssues: ValidationIssue[];
  blockingIssues: ValidationIssue[];
}

/**
 * Validates an Equation Studio shadow draft before transactional Apply:
 * blocks when the edited step (if enabled) has errors OR introduces new errors in downstream steps.
 */
export function validateEquationStudioApply(
  baseMethod: MethodRecord,
  shadowMethod: MethodRecord,
  chain: ProcessChainKey,
  stepId: string,
  referenceSpectra: ReferenceSpectrumRecord[] = REFERENCE_SPECTRUM_LIBRARY
): EquationStudioValidationResult {
  const editedStep = shadowMethod[chain].find((s) => s.id === stepId);
  if (!editedStep || editedStep.type !== 'Equation' || !editedStep.enabled) {
    return { ok: true, selfIssues: [], downstreamIssues: [], blockingIssues: [] };
  }

  const prefix = `proc-${stepId}-`;
  const shadowIssues = processingIssues(shadowMethod, referenceSpectra);
  const selfIssues = shadowIssues.filter((i) => i.fieldId.startsWith(prefix));

  // Collect IDs of downstream steps (after stepId in same chain, plus postProcessChain if editing preProcessChain)
  const downstreamIds = new Set<string>();
  const srcIdx = shadowMethod[chain].findIndex((s) => s.id === stepId);
  if (srcIdx >= 0) {
    for (let i = srcIdx + 1; i < shadowMethod[chain].length; i++) {
      downstreamIds.add(shadowMethod[chain][i].id);
    }
    if (chain === 'preProcessChain') {
      for (const s of shadowMethod.postProcessChain) {
        downstreamIds.add(s.id);
      }
    }
  }

  const baseIssueKeys = new Set(
    processingIssues(baseMethod, referenceSpectra).map((i) => `${i.fieldId}::${i.message}`)
  );
  const downstreamIssues = shadowIssues.filter((i) => {
    let belongsDownstream = false;
    for (const did of downstreamIds) {
      if (i.fieldId.startsWith(`proc-${did}-`)) {
        belongsDownstream = true;
        break;
      }
    }
    if (!belongsDownstream) return false;
    return !baseIssueKeys.has(`${i.fieldId}::${i.message}`);
  });

  const blockingIssues = [...selfIssues, ...downstreamIssues];
  return {
    ok: blockingIssues.length === 0,
    selfIssues,
    downstreamIssues,
    blockingIssues,
  };
}

