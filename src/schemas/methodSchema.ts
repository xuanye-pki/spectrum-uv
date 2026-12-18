import { z } from 'zod';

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
  'Lambda P (LP)',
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
  type: SampleTypeSchema,
  concentration: z.string(),
  factor: z.number(),
  cell: z.string(),
  status: z.enum(['Pending', 'Completed', 'Excluded', 'Imported']),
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
    cycleCount: z.number().int().min(1).max(999),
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
  componentName: z.string().min(1, 'Analyte component name is required'),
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

export const ProcessStepTypeSchema = z.enum(['Smooth', 'Derivative', 'Normalize', 'PeakTable', 'Equation']);
export type ProcessStepType = z.infer<typeof ProcessStepTypeSchema>;

export const ProcessStepSchema = z.object({
  id: z.string(),
  type: ProcessStepTypeSchema,
  name: z.string(),
  enabled: z.boolean(),
  params: z.object({
    points: z.number().optional(),
    order: z.number().optional(),
    threshold: z.number().optional(),
    maxPeaks: z.number().optional(),
    columnName: z.string().optional(),
    formula: z.string().optional(),
  }),
});
export type ProcessStep = z.infer<typeof ProcessStepSchema>;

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
    tempTarget: z.number(),
  }),
  tableFormat: z.object({
    prefix: z.string(),
    prep: z.enum(['None', 'Factor', 'Dilution', 'DissolvedSolid']),
    replicates: z.number().int().min(1).max(10),
    seq: z.enum(['BySample', 'ByReplicate']),
    ctrlStart: z.boolean(),
    ctrlEnd: z.boolean(),
  }),
  samples: z.array(SampleRowSchema),
  processSteps: z.array(ProcessStepSchema),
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
export type MethodRecord = z.infer<typeof MethodRecordSchema>;

export type WorkbenchSection =
  | 'sampleInfo'
  | 'dataCollection'
  | 'accessories'
  | 'corrections'
  | 'beerLawQuant'
  | 'processing'
  | 'output';

export interface ValidationIssue {
  section: WorkbenchSection;
  fieldId: string;
  message: string;
}

export interface MethodFolder {
  id: string;
  name: string;
  virtual?: boolean;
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
  'Lambda P (LP)',
  'Lambda 45',
];

export const SCAN_SPEED_INTERVALS: Record<number, number[]> = {
  120: [0.1, 0.2, 0.5, 1.0],
  240: [0.2, 0.5, 1.0, 2.0],
  480: [0.5, 1.0, 2.0, 5.0],
  960: [1.0, 2.0, 5.0],
  1920: [2.0, 5.0],
};

export const METHOD_FOLDERS: MethodFolder[] = [
  { id: 'all', name: 'All Methods', virtual: true },
  { id: 'fav', name: 'Favorites', virtual: true },
  { id: 'f_qc', name: 'QC Routine' },
  { id: 'f_bio', name: 'Nucleic Acid & Protein' },
  { id: 'f_stab', name: 'Stability & R&D' },
];

export function isMethodReadOnly(m: MethodRecord | null | undefined): boolean {
  return !m || ['Locked', 'Reviewed', 'Approved'].includes(m.status);
}

/**
 * Runs Zod schema validation + cross-row business rules (duplicate sample IDs,
 * mandatory standard/control concentration) and returns jumpable issues.
 */
export function validateMethodRecord(m: MethodRecord | null): ValidationIssue[] {
  if (!m) return [];
  const issues: ValidationIssue[] = [];

  // 1. DataCollection Zod validation
  const dcResult = DataCollectionSchema.safeParse(m.dataCollection);
  if (!dcResult.success) {
    for (const iss of dcResult.error.issues) {
      const pathKey = String(iss.path[0] ?? 'start');
      const fieldMap: Record<string, string> = {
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
        fieldId: fieldMap[pathKey] ?? 'dc-start',
        message: iss.message,
      });
    }
  }

  // 2. Quant Zod validation (only for Quant methods)
  if (m.methodType === 'ScanningQuant' || m.methodType === 'WavelengthQuant') {
    const qResult = QuantSettingsSchema.safeParse(m.quant);
    if (!qResult.success) {
      for (const iss of qResult.error.issues) {
        const pathKey = String(iss.path[0] ?? 'componentName');
        const fieldMap: Record<string, string> = {
          componentName: 'q-component',
          r2Limit: 'q-r2-limit',
          signalStart: 'q-sig-start',
        };
        issues.push({
          section: 'beerLawQuant',
          fieldId: fieldMap[pathKey] ?? 'q-component',
          message: iss.message,
        });
      }
    }
  }

  // 3. Sample table rules (aligned with TouchUI validateDuplicateName & validateMandatoryColumn)
  const seen = new Set<string>();
  m.samples.forEach((s, idx) => {
    const sid = s.sampleId.trim();
    if (!sid) {
      issues.push({
        section: 'sampleInfo',
        fieldId: `sample-row-${s.id}`,
        message: `Row ${idx + 1}: Sample ID cannot be empty`,
      });
    } else if (seen.has(sid)) {
      issues.push({
        section: 'sampleInfo',
        fieldId: `sample-row-${s.id}`,
        message: `Duplicate Sample ID "${sid}"`,
      });
    }
    seen.add(sid);

    if ((s.type === 'Standard' || s.type === 'Control') && (s.concentration.trim() === '' || Number.isNaN(Number(s.concentration)))) {
      issues.push({
        section: 'sampleInfo',
        fieldId: `sample-row-${s.id}`,
        message: `${s.type} "${sid || `#${idx + 1}`}" requires a valid concentration`,
      });
    }
  });

  return issues;
}
