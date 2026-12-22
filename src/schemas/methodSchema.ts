import { sampleIssues } from '../utils/sampleTable';
import { accessoryIssues, settingsSchema, type Accessory } from '../utils/accessories';
import {
  ProcessStepSchema,
  ProcessStepTypeSchema,
  type ProcessStep,
  type ProcessStepType,
  type ReferenceSpectrumRecord,
} from './processingSchema';
import { processingIssues } from '../utils/processingChain';
import { z } from 'zod';
import { i18n } from '@/i18n';

export { ProcessStepSchema, ProcessStepTypeSchema, type ProcessStep, type ProcessStepType };

export const MethodTypeSchema = z.enum([
  'Scan',
  'ScanningQuant',
  'WavelengthProgram',
  'WavelengthQuant',
  'TimeDrive',
  'ThermalDenaturation',
]);
export type MethodType = z.infer<typeof MethodTypeSchema>;

export const InstrumentSubTypeSchema = z.enum([
  'Lambda 365+',
  'Lambda 365',
  'Lambda 35 Peak',
  'Lambda 45',
]);
export type InstrumentSubType = z.infer<typeof InstrumentSubTypeSchema>;

export const MethodStatusSchema = z.enum(['Draft', 'Unlocked', 'Locked', 'Reviewed', 'Approved']);
export type MethodStatus = z.infer<typeof MethodStatusSchema>;

export const OrdinateTypeSchema = z.enum(['Absorbance', 'Transmittance', 'Reflectance', 'E1', 'E2']);
export type OrdinateType = z.infer<typeof OrdinateTypeSchema>;

export const SampleTypeSchema = z.enum(['Blank', 'Standard', 'Sample', 'Control']);
export type SampleType = z.infer<typeof SampleTypeSchema>;

export const SampleRowSchema = z.object({
  id: z.string(),
  sampleId: z.string(),
  groupId: z.string().optional(),
  groupOrder: z.number().optional(),
  repeat: z.number().optional(),
  generated: z.boolean().optional(),
  values: z.record(z.string(), z.string()).optional(),
  type: SampleTypeSchema,
  concentration: z.string(),
  factor: z.number(),
  cell: z.string(),
  status: z.enum(['Pending', 'Completed', 'Excluded', 'Imported']),
  description: z.string().default(''),
  comments: z.string(),
});
export type SampleRow = z.infer<typeof SampleRowSchema>;

export const DataCollectionSchema = z
  .object({
    start: z.number().min(190, 'Start wavelength must be at least 190 nm').max(1100, 'Start wavelength must be at most 1100 nm'),
    end: z.number().min(190, 'End wavelength must be at least 190 nm').max(1100, 'End wavelength must be at most 1100 nm'),
    ordinateType: OrdinateTypeSchema,
    slitWidth: z.number().positive(),
    scanSpeed: z.number().positive(),
    interval: z.number().positive(),
    isUVLamp: z.boolean(),
    isVisibleLamp: z.boolean(),
    lampChangeOverWavelength: z.number().min(290, 'Lamp changeover must be between 290 and 370 nm').max(370, 'Lamp changeover must be between 290 and 370 nm'),
    cycleCount: z.number().refine(n => Number.isInteger(n) && n >= 1 && n <= 999, 'Cycle count must be an integer from 1 to 999'),
    cycleASAP: z.boolean(),
    cycleInterval: z.number().min(1),
    cycleTimeUnit: z.enum(['s', 'min']),
    wavelengths: z.array(z.number().min(190).max(1100)),
  })
  .refine((d) => d.end > d.start, {
    message: 'End wavelength must be greater than start wavelength',
    path: ['end'],
  });
export type DataCollectionSettings = z.infer<typeof DataCollectionSchema>;

export const QuantSettingsSchema = z.object({
  componentName: z.string().trim().min(1, 'Analyte component name is required'),
  unit: z.string().min(1),
  ordinateMode: z.enum(['Wavelength', 'PeakHeight', 'PeakArea']),
  signalStart: z.number().min(190).max(1100),
  signalEnd: z.number().min(190).max(1100),
  baselineMode: z.enum(['None', 'OnePoint', 'TwoPoint']),
  basePoint1: z.number().min(190).max(1100),
  basePoint2: z.number().min(190).max(1100),
  calibrationType: z.enum(['MultiStandard', 'SingleStandard', 'Factor', 'SlopeIntercept']),
  curveType: z.enum(['Linear', 'Quadratic', 'Cubic']),
  forceZero: z.boolean(),
  factor: z.number(),
  forceRecalibration: z.boolean(),
  recalDays: z.number().int().min(1).max(365),
  checkR2: z.boolean(),
  r2Limit: z.number().gt(0, 'R² limit must be greater than 0').lte(1, 'R² limit must be at most 1'),
  checkStdTol: z.boolean(),
  stdTolLimit: z.number().positive(),
  checkCtlTol: z.boolean(),
  ctlTolLimit: z.number().positive(),
  allowExtrapolation: z.boolean(),
});
export type QuantSettings = z.infer<typeof QuantSettingsSchema>;

export const ColumnSchema = z.object({
  key: z.string(),
  name: z.string().trim().min(1),
  kind: z.enum(['System', 'Data Entry', 'Text Selection', 'Sample Tag', 'Equation']),
  hidden: z.boolean().optional(),
  required: z.boolean().optional(),
  numeric: z.boolean().optional(),
  protected: z.boolean().optional(),
  isDataProtection: z.boolean().optional(),
  unit: z.string().optional(),
  override: z.object({ min: z.number(), max: z.number(), value: z.number() }).optional(),
  choices: z.array(z.string()).optional(),
  precision: z.enum(['Decimal places', 'Significant figures']).optional(),
  digits: z.number().int().min(0).max(9).optional(),
});
export type SampleColumn = z.infer<typeof ColumnSchema>;

export const TableFormatSchema = z.object({
  auto: z.boolean(),
  prefix: z.string(),
  prep: z.enum(['None', 'Factor', 'Dilution', 'DissolvedSolid', 'DissolvedAndDilution', 'Concentration', 'SubstrateConcentration']),
  volumes: z.record(z.string(), z.number().positive().max(999999.99)),
  mustComplete: z.boolean(),
  mode: z.enum(['Replicates', 'Measurements']),
  replicates: z.number().int().min(1).max(9),
  seq: z.enum(['BySample', 'ByReplicate']),
  ctrlStart: z.boolean(),
  ctrlEnd: z.boolean(),
  ctrlEvery: z.number().int().min(1).max(999).nullable(),
  columns: z.array(ColumnSchema),
});
export type TableFormat = z.infer<typeof TableFormatSchema>;

export const secondsPerUnit = { s: 1, min: 60, h: 3600 };

const timeDriveSchema = z.object({
  durationSeconds: z.number().positive(), unit: z.enum(['s', 'min', 'h']),
  interval: z.number().positive(), response: z.number().positive(),
  analysis: z.enum(['None', 'Slope', 'Endpoint']), endpoint: z.enum(['Automatic', 'Manual', 'Baseline corrected']),
  start: z.number(), end: z.number(), manual: z.number(),
  baseline: z.boolean(), baselineStart: z.number(), baselineEnd: z.number(),
  enzyme: z.boolean(), factor: z.number(), enzymeName: z.string(), enzymeUnit: z.string(),
  substrate: z.boolean(), substrateName: z.string(), substrateUnit: z.string(),
  weight: z.number(), path: z.number(), extinction: z.number(),
});
export type TimeDrive = z.infer<typeof timeDriveSchema>;

export function usesTimeBaseline(timeDrive: TimeDrive) {
  return timeDrive.analysis === 'Slope' ? timeDrive.baseline
    : timeDrive.analysis === 'Endpoint' && timeDrive.endpoint === 'Baseline corrected';
}

export function formatOutputNumber(value: number, options: MethodRecord['options']) {
  return options.precisionMode === 'Decimal' ? value.toFixed(options.decimalPlaces) : value.toPrecision(options.sigFigs);
}

export function displayDuration(t: TimeDrive) {
  return Number((t.durationSeconds / secondsPerUnit[t.unit]).toPrecision(12));
}

export function formatWavelengths(values: readonly number[]) {
  return values.length ? values.join(', ') + ' nm' : '—';
}

const positiveFinite = (value: number) => Number.isFinite(value) && value > 0;

export function estimateCycleTiming(dc: DataCollectionSettings, scanSeconds: number) {
  const { cycleCount, cycleASAP, cycleInterval, cycleTimeUnit } = dc;
  if (!positiveFinite(scanSeconds) || !Number.isInteger(cycleCount) || cycleCount < 1 || cycleCount > 999) return null;
  const timed = cycleCount > 1 && !cycleASAP;
  if (timed && (!positiveFinite(cycleInterval) || cycleInterval < 1)) return null;

  // UV Touch Software Guide pp. 118, 121: Cycle Time includes acquisition.
  // There are N - 1 start intervals and no wait after the last scan.
  const period = timed ? cycleInterval * secondsPerUnit[cycleTimeUnit] : scanSeconds;
  const totalSeconds = (cycleCount - 1) * Math.max(period, scanSeconds) + scanSeconds;
  if (!Number.isFinite(totalSeconds)) return null;
  return { totalSeconds, lowerBound: timed && period <= scanSeconds };
}

export function estimatedPoints(t: TimeDrive) {
  if (!positiveFinite(t.durationSeconds) || !positiveFinite(t.interval)) return NaN;
  return Math.floor(t.durationSeconds / t.interval + 1e-9) + 1;
}

export const rampSchema = z.object({
  start: z.number().min(-5).max(100), end: z.number().min(-5).max(100),
  interval: z.number().positive(), tolerance: z.number().min(0.1).max(2),
  rate: z.number().positive().max(100), hold: z.number().min(0).max(60),
  wait: z.number().min(0).max(60), cycles: z.number().int().min(1).max(100),
}).superRefine((r, ctx) => {
  if (r.interval > Math.abs(r.end - r.start))
    ctx.addIssue({ code: 'custom', path: ['interval'], message: 'Interval must fit the temperature range' });
  if (r.tolerance >= r.interval)
    ctx.addIssue({ code: 'custom', path: ['tolerance'], message: 'Tolerance must be below the interval' });
});
export type Ramp = z.infer<typeof rampSchema>;

export const MethodRecordSchema = z.object({
  id: z.number(),
  name: z.string().min(1, 'Method name is required'),
  description: z.string(),
  folderId: z.string(),
  methodType: MethodTypeSchema,
  instrumentSubType: InstrumentSubTypeSchema,
  status: MethodStatusSchema,
  version: z.number().int().min(1),
  isFavorited: z.boolean(),
  updatedBy: z.string(),
  updatedAt: z.string(),
  isNew: z.boolean(),
  dirty: z.boolean(),
  dataCollection: DataCollectionSchema,
  timeDrive: timeDriveSchema,
  ramps: z.array(rampSchema).min(1),
  standardLevel: z.number().positive().optional(),
  responses: z.record(z.string(), z.number()),
  slope: z.number(),
  intercept: z.number(),
  quant: QuantSettingsSchema,
  correction: z.object({
    collectionType: z.enum(['AlwaysTaskStart', 'AsRequiredTaskStart', 'Import']),
    use100Baseline: z.boolean(),
    use0Baseline: z.boolean(),
    neverExpire: z.boolean(),
    expireTime: z.number().int().min(1),
    expireUnit: z.enum(['hours', 'days']),
  }),
  accessories: z.object({
    autoSampler: z.boolean(),
    cellChanger: z.boolean(),
    peltier: z.boolean(),
    sipper: z.boolean(),
    stirrer: z.boolean(),
    cellCount: z.number().int().min(1).max(16),
    tempTarget: z.number().min(-5).max(100),
    settings: settingsSchema,
  }),
  tableFormat: TableFormatSchema,
  samples: z.array(SampleRowSchema),
  preProcessChain: z.array(ProcessStepSchema),
  postProcessChain: z.array(ProcessStepSchema),
  options: z.object({
    precisionMode: z.enum(['Decimal', 'SigFigs']),
    decimalPlaces: z.number().int().min(0).max(9),
    sigFigs: z.number().int().min(1).max(9),
    linearInterpolation: z.boolean(),
    reportTemplate: z.string(),
    printFreq: z.enum(['OnDemand', 'AfterEachSample', 'WhenTaskCompleted']),
    saveToDb: z.boolean(),
  }),
  sopTitle: z.string(),
});
export const quantInputs = {
  signalStart: ['q-sig-start', 'Signal start', '190–1100 nm'],
  signalEnd: ['q-sig-end', 'Signal end', '190–1100 nm'],
  basePoint1: ['q-base-1', 'Base point 1', '190–1100 nm'],
  basePoint2: ['q-base-2', 'Base point 2', '190–1100 nm'],
  recalDays: ['q-recal-days', 'Recalibration interval', '1–365 whole days'],
  r2Limit: ['q-r2-limit', 'R² limit', 'greater than 0 and at most 1'],
  stdTolLimit: ['q-std-tol', 'Standard tolerance', 'greater than 0%'],
  ctlTolLimit: ['q-ctl-tol', 'Control tolerance', 'greater than 0%'],
} as const;
const quantWavelengthIds = new Set<string>([
  quantInputs.signalStart[0], quantInputs.signalEnd[0], quantInputs.basePoint1[0], quantInputs.basePoint2[0],
]);

export function hasInvalidQuantWavelength(issues: ValidationIssue[]) {
  return issues.some(issue => issue.section === 'beerLawQuant' && quantWavelengthIds.has(issue.fieldId));
}

export type QuantInput = keyof typeof quantInputs;

export type MethodRecord = z.infer<typeof MethodRecordSchema> & {
  // Editor-only input errors. Never serialize them as instrument settings.
  quantDrafts?: Partial<Record<QuantInput, string>>;
  expirationDraft?: string;
  accessoryDrafts?: Record<string, { key: Accessory; raw: string; message: string }>;
};

export type WorkbenchSection =
  | 'sampleInfo'
  | 'dataCollection'
  | 'accessories'
  | 'corrections'
  | 'rate'
  | 'ramp'
  | 'calibration'
  | 'beerLawQuant'
  | 'processing'
  | 'postProcessing'
  | 'output';

export interface ValidationIssue {
  sampleCell?: { rowId: string; column: string };
  equationSubTab?: 'formula' | 'column' | 'conditional';
  selectionStart?: number;
  selectionLength?: number;
  runOnly?: boolean;
  section: WorkbenchSection;
  fieldId: string;
  message: string;
}

export interface MethodFolder {
  id: string;
  name: string;
  parentId?: string | null;
  virtual?: boolean;
}

export interface FolderTreeNode {
  folder: MethodFolder;
  depth: number;
  children: FolderTreeNode[];
  path: string;
  pathSegments: MethodFolder[];
}

export const METHOD_TYPES: Array<{ key: MethodType; label: string; subtitle: string; desc: string }> = [
  { key: 'Scan', label: 'Scan', subtitle: 'Full-Spectrum Scan', desc: 'Acquire continuous absorbance or transmittance spectra across a wavelength range' },
  { key: 'ScanningQuant', label: 'Scanning Quant', subtitle: "Beer's Law Scan Quant", desc: 'Quantify analyte concentration from full-scan peak height or peak area' },
  { key: 'WavelengthProgram', label: 'Wavelength Program', subtitle: 'Multi-Wavelength Read', desc: 'Measure discrete absorbance or transmittance values at selected wavelengths' },
  { key: 'WavelengthQuant', label: 'Wavelength Quant', subtitle: 'Discrete Wavelength Quant', desc: 'Build a calibration curve and compute concentration at fixed wavelengths' },
  { key: 'TimeDrive', label: 'Time Drive', subtitle: 'Kinetics & Rate', desc: 'Monitor continuous absorbance changes over time at a fixed wavelength' },
  { key: 'ThermalDenaturation', label: 'Thermal Denaturation', subtitle: 'Melting Temperature (Tm)', desc: 'Measure nucleic acid or protein melting profiles with a Peltier ramp' },
];

export const INSTRUMENT_SUBTYPES: InstrumentSubType[] = [
  'Lambda 365+',
  'Lambda 365',
  'Lambda 35 Peak',
  'Lambda 45',
];

export interface InstrumentCapability {
  slitWidths: number[];
  intervalMode: 'discrete' | 'input';
  scanSpeedIntervals: Record<number, number[]>;
}

export const SCAN_SPEED_INTERVALS: Record<number, number[]> = {
  120: [0.1, 0.2, 0.5, 1.0],
  240: [0.2, 0.5, 1.0, 2.0],
  480: [0.5, 1.0, 2.0, 5.0],
  960: [1.0, 2.0, 5.0],
  1920: [2.0, 5.0],
};

const INPUT_SCAN_SPEED_RANGES: Record<number, [number, number]> = {
  120: [0.1, 10.0],
  240: [0.2, 10.0],
  480: [0.5, 10.0],
  960: [1.0, 10.0],
};

export const INSTRUMENT_CAPABILITIES: Record<InstrumentSubType, InstrumentCapability> = {
  'Lambda 365+': {
    slitWidths: [0.5, 1.0, 2.0, 5.0, 20.0],
    intervalMode: 'discrete',
    scanSpeedIntervals: SCAN_SPEED_INTERVALS,
  },
  'Lambda 365': {
    slitWidths: [0.5, 1.0, 2.0, 5.0, 20.0],
    intervalMode: 'discrete',
    scanSpeedIntervals: SCAN_SPEED_INTERVALS,
  },
  'Lambda 35 Peak': {
    slitWidths: [0.5, 1.0, 2.0, 4.0],
    intervalMode: 'input',
    scanSpeedIntervals: INPUT_SCAN_SPEED_RANGES,
  },
  'Lambda 45': {
    slitWidths: [2.0],
    intervalMode: 'input',
    scanSpeedIntervals: INPUT_SCAN_SPEED_RANGES,
  },
};

export const INSTRUMENT_SLIT_WIDTHS: Record<InstrumentSubType, number[]> = {
  'Lambda 365+': INSTRUMENT_CAPABILITIES['Lambda 365+'].slitWidths,
  'Lambda 365': INSTRUMENT_CAPABILITIES['Lambda 365'].slitWidths,
  'Lambda 35 Peak': INSTRUMENT_CAPABILITIES['Lambda 35 Peak'].slitWidths,
  'Lambda 45': INSTRUMENT_CAPABILITIES['Lambda 45'].slitWidths,
};

export function getInstrumentIntervalConstraint(subType: InstrumentSubType, scanSpeed: number) {
  const cap = INSTRUMENT_CAPABILITIES[subType];
  const speeds = Object.keys(cap.scanSpeedIntervals).map(Number);
  const effectiveSpeed = speeds.includes(scanSpeed) ? scanSpeed : (speeds.includes(480) ? 480 : speeds[0]);
  const raw = cap.scanSpeedIntervals[effectiveSpeed] ?? [0.5, 10.0];
  if (cap.intervalMode === 'input') {
    const min = raw[0] ?? 0.1;
    const max = raw[1] ?? 10.0;
    return { mode: 'input' as const, min, max, options: [] as number[], speeds, effectiveSpeed };
  }
  return { mode: 'discrete' as const, min: raw[0] ?? 0.1, max: raw[raw.length - 1] ?? 5.0, options: raw, speeds, effectiveSpeed };
}

export const METHOD_FOLDERS: MethodFolder[] = [
  { id: 'all', name: 'All Methods', virtual: true },
  { id: 'fav', name: 'Favorites', virtual: true },
  { id: 'f_qc', name: 'QC Routine', parentId: null },
  { id: 'f_qc_pharm', name: 'Pharmacopoeia (USP / EP)', parentId: 'f_qc' },
  { id: 'f_qc_pharm_id', name: 'API Identification', parentId: 'f_qc_pharm' },
  { id: 'f_qc_pharm_val', name: 'Photometric Validation', parentId: 'f_qc_pharm' },
  { id: 'f_qc_ipc', name: 'In-Process Control', parentId: 'f_qc' },
  { id: 'f_bio', name: 'Nucleic Acid & Protein', parentId: null },
  { id: 'f_bio_na', name: 'Nucleic Acids', parentId: 'f_bio' },
  { id: 'f_bio_na_dna', name: 'dsDNA & Purity', parentId: 'f_bio_na' },
  { id: 'f_bio_na_oligo', name: 'Oligo & Melting (Tm)', parentId: 'f_bio_na' },
  { id: 'f_bio_prot', name: 'Protein Assays', parentId: 'f_bio' },
  { id: 'f_stab', name: 'Stability & R&D', parentId: null },
  { id: 'f_stab_kin', name: 'Enzyme Kinetics', parentId: 'f_stab' },
  { id: 'f_stab_stress', name: 'Forced Degradation', parentId: 'f_stab' },
];

export function getRealFolders(folders: MethodFolder[] = METHOD_FOLDERS): MethodFolder[] {
  return folders.filter((f) => !f.virtual);
}

export function buildFolderTree(folders: MethodFolder[] = METHOD_FOLDERS): FolderTreeNode[] {
  const real = getRealFolders(folders);
  const byParent = new Map<string | null, MethodFolder[]>();
  for (const folder of real) {
    const key = folder.parentId ?? null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }

  const buildNodes = (parentId: string | null, depth: number, ancestors: MethodFolder[]): FolderTreeNode[] => {
    const list = byParent.get(parentId) ?? [];
    return list.map((folder) => {
      const pathSegments = [...ancestors, folder];
      return {
        folder,
        depth,
        pathSegments,
        path: pathSegments.map((s) => s.name).join(' / '),
        children: buildNodes(folder.id, depth + 1, pathSegments),
      };
    });
  };

  return buildNodes(null, 0, []);
}

export function flattenFolderTree(nodes: FolderTreeNode[] = buildFolderTree()): FolderTreeNode[] {
  const out: FolderTreeNode[] = [];
  const visit = (items: FolderTreeNode[]) => {
    for (const node of items) {
      out.push(node);
      if (node.children.length > 0) visit(node.children);
    }
  };
  visit(nodes);
  return out;
}

export function getFolderPathSegments(folderId: string, folders: MethodFolder[] = METHOD_FOLDERS): MethodFolder[] {
  const map = new Map(folders.map((f) => [f.id, f]));
  const segments: MethodFolder[] = [];
  const seen = new Set<string>();
  let cursor = map.get(folderId);
  while (cursor && !cursor.virtual && !seen.has(cursor.id)) {
    seen.add(cursor.id);
    segments.unshift(cursor);
    cursor = cursor.parentId ? map.get(cursor.parentId) : undefined;
  }
  return segments;
}

export function getFolderPath(folderId: string, folders: MethodFolder[] = METHOD_FOLDERS): string {
  const segments = getFolderPathSegments(folderId, folders);
  return segments.length > 0 ? segments.map((s) => s.name).join(' / ') : 'Unassigned';
}

export function getDescendantFolderIds(folderId: string, folders: MethodFolder[] = METHOD_FOLDERS): Set<string> {
  const result = new Set<string>([folderId]);
  const real = getRealFolders(folders);
  let expanded = true;
  while (expanded) {
    expanded = false;
    for (const folder of real) {
      if (folder.parentId && result.has(folder.parentId) && !result.has(folder.id)) {
        result.add(folder.id);
        expanded = true;
      }
    }
  }
  return result;
}

export function getExpandableFolderIds(folders: MethodFolder[] = METHOD_FOLDERS): string[] {
  const parentIds = new Set<string>();
  for (const folder of getRealFolders(folders)) {
    if (folder.parentId) parentIds.add(folder.parentId);
  }
  return Array.from(parentIds);
}

export const MAX_FOLDER_NAME_LENGTH = 64;

export function validateFolderName(
  rawName: string,
  parentId: string | null,
  folders: MethodFolder[],
  excludeFolderId?: string
): string | null {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return i18n.t('methods:validation.folderNameRequired');
  }
  if (trimmed.length > MAX_FOLDER_NAME_LENGTH) {
    return i18n.t('methods:validation.folderNameMaxLength', { max: MAX_FOLDER_NAME_LENGTH });
  }
  const normalized = trimmed.toLowerCase();
  const normalizedParent = parentId ?? null;
  const duplicate = getRealFolders(folders).some(
    (f) =>
      f.id !== excludeFolderId &&
      (f.parentId ?? null) === normalizedParent &&
      f.name.trim().toLowerCase() === normalized
  );
  if (duplicate) {
    return i18n.t('methods:validation.folderNameDuplicate', { name: trimmed });
  }
  return null;
}

export function canMoveFolder(
  folderId: string,
  targetParentId: string | null,
  folders: MethodFolder[]
): { ok: boolean; error?: string } {
  const source = folders.find((f) => f.id === folderId && !f.virtual);
  if (!source) {
    return { ok: false, error: i18n.t('methods:validation.folderNotFound') };
  }

  const normalizedTarget = targetParentId ?? null;
  if ((source.parentId ?? null) === normalizedTarget) {
    return { ok: false, error: i18n.t('methods:validation.folderAlreadyInLocation') };
  }

  if (normalizedTarget !== null) {
    const target = folders.find((f) => f.id === normalizedTarget && !f.virtual);
    if (!target) {
      return { ok: false, error: i18n.t('methods:validation.destinationFolderNotFound') };
    }
    const descendants = getDescendantFolderIds(folderId, folders);
    if (descendants.has(normalizedTarget)) {
      return { ok: false, error: i18n.t('methods:validation.cannotMoveFolderIntoSelf') };
    }
  }

  const nameError = validateFolderName(source.name, normalizedTarget, folders, folderId);
  if (nameError) {
    return { ok: false, error: nameError };
  }

  return { ok: true };
}

export function canMoveMethod(
  method: Pick<MethodRecord, 'folderId'>,
  targetFolderId: string,
  folders: MethodFolder[]
): { ok: boolean; error?: string } {
  const target = folders.find((f) => f.id === targetFolderId && !f.virtual);
  if (!target) {
    return { ok: false, error: i18n.t('methods:validation.destinationFolderNotFound') };
  }
  if (method.folderId === targetFolderId) {
    return { ok: false, error: i18n.t('methods:validation.methodAlreadyInFolder') };
  }
  return { ok: true };
}

export function isMethodReadOnly(m: MethodRecord | null | undefined): boolean {
  return !m || ['Locked', 'Reviewed', 'Approved'].includes(m.status);
}

export function hasInvalidAcquisitionRange(issues: ValidationIssue[]) {
  return issues.some(issue => ['dc-start', 'dc-end', 'dc-interval', 'dc-wavelength', 'dc-scanSpeed'].includes(issue.fieldId));
}

/**
 * Runs Zod schema validation + cross-row business rules (duplicate sample IDs,
 * mandatory standard/control concentration) and returns jumpable issues.
 */
export function validateMethodRecord(
  m: MethodRecord | null,
  referenceSpectra?: ReferenceSpectrumRecord[]
): ValidationIssue[] {
  if (!m) return [];
  const issues: ValidationIssue[] = [];

  if (m.expirationDraft !== undefined && !m.correction.neverExpire &&
      !['E1', 'E2'].includes(m.dataCollection.ordinateType)) {
    issues.push({ section: 'corrections', fieldId: 'baseline-expiration', message: i18n.t('methods:validation.baselineExpirationPositive') });
  }

  const scan = m.methodType === 'Scan' || m.methodType === 'ScanningQuant';
  const time = m.methodType === 'TimeDrive';
  if (time) {
    const t = m.timeDrive;
    const validDuration = positiveFinite(t.durationSeconds);
    const withinDuration = (seconds: number) => !validDuration || seconds <= t.durationSeconds + 1e-9;
    const [min, max] = m.instrumentSubType === 'Lambda 35 Peak' ? [0.05, 60] : [1, 100];
    const check = (valid: boolean, fieldId: keyof TimeDrive | 'duration', message: string, section: WorkbenchSection = 'rate') => {
      if (!valid) issues.push({ section, fieldId: 'td-' + fieldId, message });
    };
    const validInterval = t.interval >= min && t.interval <= max;
    check(validInterval, 'interval', i18n.t('methods:validation.samplingIntervalRange', { min, max }), 'dataCollection');
    check(positiveFinite(t.response) && (!validInterval || t.response <= t.interval), 'response',
      i18n.t('methods:validation.responseWithinInterval'), 'dataCollection');
    check(validDuration, 'duration', i18n.t('methods:validation.durationPositive'), 'dataCollection');
    if (validDuration && validInterval) {
      const points = estimatedPoints(t);
      check(points >= 3 && points <= 59990, 'duration', i18n.t('methods:validation.durationPointsRange'), 'dataCollection');
    }
    const slope = t.analysis === 'Slope';
    if (slope) {
      check(t.start >= 0 && t.start < t.end, 'start', i18n.t('methods:validation.slopeStartRange'));
      check(withinDuration(t.end), 'end', i18n.t('methods:validation.slopeEndExceedsDuration'));
    }
    if (usesTimeBaseline(t)) {
      check(t.baselineStart >= 0 && t.baselineStart < t.baselineEnd, 'baselineStart', i18n.t('methods:validation.invalidBaselineRange'));
      check(withinDuration(t.baselineEnd), 'baselineEnd', i18n.t('methods:validation.baselineEndExceedsDuration'));
    }
    if (t.analysis === 'Endpoint' && t.endpoint === 'Manual') check(t.manual >= 0 && withinDuration(t.manual), 'manual', i18n.t('methods:validation.endpointWithinDuration'));
    if (slope && t.enzyme) {
      check(t.factor >= 0.000001 && t.factor <= 100000, 'factor', i18n.t('methods:validation.activityFactorRange'));
      check(!!t.enzymeName.trim(), 'enzymeName', i18n.t('methods:validation.enzymeComponentRequired'));
      check(!!t.enzymeUnit.trim(), 'enzymeUnit', i18n.t('methods:validation.enzymeUnitsRequired'));
    }
    if (t.analysis === 'Endpoint' && t.substrate) {
      check(!!t.substrateName.trim(), 'substrateName', i18n.t('methods:validation.substrateComponentRequired'));
      check(!!t.substrateUnit.trim(), 'substrateUnit', i18n.t('methods:validation.substrateUnitsRequired'));
      check(t.weight >= 1 && t.weight <= 1e7, 'weight', i18n.t('methods:validation.molecularWeightRange'));
      check(t.path >= 0.1 && t.path <= 100, 'path', i18n.t('methods:validation.pathLengthRange'));
      check(t.extinction > 0 && t.extinction <= 1e6, 'extinction', i18n.t('methods:validation.extinctionRange'));
    }
  }
  if (!scan && !m.dataCollection.wavelengths.length)
    issues.push({ section: 'dataCollection', fieldId: 'dc-wavelength', message: i18n.t('methods:validation.addWavelength') });
  if (m.methodType === 'ThermalDenaturation') {
    m.ramps.forEach((row, i) => {
      const result = rampSchema.safeParse(row);
      for (const issue of result.error?.issues ?? []) {
        const field = String(issue.path[0]);
        issues.push({
          section: 'ramp',
          fieldId: `ramp-${i}-${field}`,
          message: i18n.t('methods:validation.rampFieldIssue', { index: i + 1, field, message: issue.message }),
        });
      }
    });
  }

  // 1. DataCollection Zod validation
  const dcResult = DataCollectionSchema.safeParse(m.dataCollection);
  if (!dcResult.success) {
    for (const iss of dcResult.error.issues) {
      const pathKey = String(iss.path[0] ?? 'start');
      if (scan && pathKey === 'wavelengths') continue;
      if ((time || m.methodType === 'ThermalDenaturation') && pathKey.startsWith('cycle')) continue;
      if (pathKey === 'cycleInterval' && (m.dataCollection.cycleCount === 1 || m.dataCollection.cycleASAP)) continue;
      if (pathKey === 'interval' || (!scan && ['start', 'end', 'scanSpeed'].includes(pathKey))) continue;
      const fieldMap: Record<string, string> = {
        wavelengths: 'dc-wavelength',
        cycleCount: 'dc-cycle-count',
        cycleInterval: 'dc-cycle-interval',
        start: 'dc-start',
        end: 'dc-end',
        lampChangeOverWavelength: 'dc-switch-wl',
      };
      // Skip lamp switchover check when not dual-lamp
      if (pathKey === 'lampChangeOverWavelength' && !(m.dataCollection.isUVLamp && m.dataCollection.isVisibleLamp)) {
        continue;
      }
      issues.push({
        section: 'dataCollection',
        fieldId: fieldMap[pathKey] ?? 'dc-' + pathKey,
        message: iss.message,
      });
    }
  }

  // 1b. Instrument-aware Data Interval constraint check (scan methods)
  if (scan) {
    const ivSpec = getInstrumentIntervalConstraint(m.instrumentSubType, m.dataCollection.scanSpeed);
    const iv = m.dataCollection.interval;
    if (ivSpec.mode === 'input' && (!Number.isFinite(iv) || iv < ivSpec.min || iv > ivSpec.max)) {
      issues.push({
        section: 'dataCollection',
        fieldId: 'dc-interval',
        message: i18n.t('methods:validation.dataIntervalBetween', {
          min: ivSpec.min,
          max: ivSpec.max,
          speed: ivSpec.effectiveSpeed,
        }),
      });
    } else if (ivSpec.mode === 'discrete' && !ivSpec.options.includes(iv)) {
      issues.push({
        section: 'dataCollection',
        fieldId: 'dc-interval',
        message: i18n.t('methods:validation.dataIntervalUnsupported', {
          interval: iv,
          speed: ivSpec.effectiveSpeed,
          instrument: m.instrumentSubType,
        }),
      });
    }
  }

  // 2. Quant Zod validation (only for Quant methods)
  if (m.methodType === 'ScanningQuant' || m.methodType === 'WavelengthQuant') {
    if (m.quant.calibrationType === 'Factor' && !m.quant.factor)
      issues.push({ section: 'calibration', fieldId: 'cal-factor', message: i18n.t('methods:validation.factorNonZero') });
    if (m.quant.calibrationType === 'SlopeIntercept' && !m.slope)
      issues.push({ section: 'calibration', fieldId: 'cal-slope', message: i18n.t('methods:validation.slopeNonZero') });
    const quantErrors = QuantSettingsSchema.safeParse(m.quant).error?.issues ?? [];
    for (const key of Object.keys(quantInputs) as QuantInput[]) {
      if (m.quantDrafts?.[key] === undefined && !quantErrors.some(issue => issue.path[0] === key)) continue;
      const [fieldId, label, range] = quantInputs[key];
      issues.push({ section: 'beerLawQuant', fieldId, message: i18n.t('methods:validation.quantRange', { label, range }) });
    }
    for (const issue of quantErrors) {
      if (String(issue.path[0]) in quantInputs) continue;
      issues.push({ section: 'beerLawQuant', fieldId: 'q-component', message: issue.message });
    }
  }

  // 3. Processing, accessories, and sample table rules
  return issues.concat(processingIssues(m, referenceSpectra), accessoryIssues(m), sampleIssues(m));
}
