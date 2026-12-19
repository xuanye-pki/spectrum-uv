import { z } from 'zod';

export const ProcessChainKeySchema = z.enum(['preProcessChain', 'postProcessChain']);
export type ProcessChainKey = z.infer<typeof ProcessChainKeySchema>;

export const ProcessStepTypeSchema = z.enum([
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
]);
export type ProcessStepType = z.infer<typeof ProcessStepTypeSchema>;

export const AbscissaUnitSchema = z.enum(['nm', 'cm-1', 'um', 'A', 's', 'min', 'h', 'C']);
export type AbscissaUnit = z.infer<typeof AbscissaUnitSchema>;

export const ProcessOrdinateUnitSchema = z.enum([
  'A',
  '%T',
  '%R',
  'K-M',
  'log(1/R)',
  'Energy',
  'Unknown',
]);
export type ProcessOrdinateUnit = z.infer<typeof ProcessOrdinateUnitSchema>;

export const SmoothAlgorithmSchema = z.enum(['BlockAverage', 'Triangular', 'SavitzkyGolay']);
export type SmoothAlgorithm = z.infer<typeof SmoothAlgorithmSchema>;

export const DISCRETE_FILTER_WIDTHS = [5, 9, 13, 19, 25, 37, 49] as const;
export type FilterWidth = (typeof DISCRETE_FILTER_WIDTHS)[number];

export const ArithmeticOperatorSchema = z.enum(['+', '-', '*', '/', 'log', 'ln', 'sqr', 'sqrt']);
export type ArithmeticOperator = z.infer<typeof ArithmeticOperatorSchema>;

export const NormalizeFlagSchema = z.enum(['MaximumOrdinate', 'AbscissaPoint']);
export type NormalizeFlag = z.infer<typeof NormalizeFlagSchema>;

export const NormalizeZeroPointSchema = z.enum(['Off', 'Autozero', 'Manualzero']);
export type NormalizeZeroPoint = z.infer<typeof NormalizeZeroPointSchema>;

export const PeakDisplayTypeSchema = z.enum(['AllPeaks', 'TopX']);
export type PeakDisplayType = z.infer<typeof PeakDisplayTypeSchema>;

export const DecimalModeSchema = z.enum(['SignificantFigure', 'DecimalPlace']);
export type DecimalMode = z.infer<typeof DecimalModeSchema>;

export const DecimalFormatSchema = z.object({
  mode: DecimalModeSchema,
  significantFigure: z.number().int().min(1).max(15),
  decimalPlace: z.number().int().min(0).max(15),
});
export type DecimalFormat = z.infer<typeof DecimalFormatSchema>;

export const ConditionOperatorSchema = z.enum([
  '<>',
  '<=',
  '>=',
  '<',
  '>',
  '=',
  'NotBetween',
  'Between',
]);
export type ConditionOperator = z.infer<typeof ConditionOperatorSchema>;

export const ConditionActionTypeSchema = z.enum([
  'None',
  'ReplaceWithText',
  'AddText',
  'StyleChangeOnly',
]);
export type ConditionActionType = z.infer<typeof ConditionActionTypeSchema>;

export const ConditionActionSchema = z.object({
  actionType: ConditionActionTypeSchema,
  extra: z.string(),
  applyToRow: z.boolean(),
  fillColor: z.string(),
});
export type ConditionAction = z.infer<typeof ConditionActionSchema>;

export const EquationConditionSchema = z.object({
  condition: z.string(),
  operator: ConditionOperatorSchema,
  value1: z.string(),
  value2: z.string(),
  trueAction: ConditionActionSchema,
  falseAction: ConditionActionSchema,
});
export type EquationCondition = z.infer<typeof EquationConditionSchema>;

export const EquationColumnResultSchema = z.object({
  columnName: z.string(),
  unit: z.string(),
  color: z.string(),
  decimalSetting: DecimalFormatSchema,
});
export type EquationColumnResult = z.infer<typeof EquationColumnResultSchema>;

export const SpectrumRefSchema = z.object({
  spectrumId: z.string(),
  name: z.string(),
  source: z.enum(['CurrentMethod', 'SavedTask', 'ImportedFile']).optional(),
});
export type SpectrumRef = z.infer<typeof SpectrumRefSchema>;

export const SmoothParamsSchema = z.object({
  smoothType: SmoothAlgorithmSchema,
  width: z.number().int(),
  overRange: z.boolean(),
  start: z.number(),
  end: z.number(),
});
export type SmoothParams = z.infer<typeof SmoothParamsSchema>;

export const DerivativeParamsSchema = z.object({
  order: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  width: z.number().int(),
  method: z.enum(['SavitzkyGolay', 'SimpleDifference']).default('SavitzkyGolay'),
});
export type DerivativeParams = z.infer<typeof DerivativeParamsSchema>;

export const NormalizeParamsSchema = z.object({
  value: z.number(),
  flag: NormalizeFlagSchema,
  start: z.number(),
  end: z.number(),
  abscissaPoint: z.number(),
  zeroPoint: NormalizeZeroPointSchema,
  manualVal: z.number(),
});
export type NormalizeParams = z.infer<typeof NormalizeParamsSchema>;

export const ArithmeticParamsSchema = z.object({
  operator: ArithmeticOperatorSchema,
  hasParameter: z.boolean(),
  parameter: z.number().nullable(),
  referenceId: z.string().nullable(),
  referenceName: z.string(),
});
export type ArithmeticParams = z.infer<typeof ArithmeticParamsSchema>;

export const DifferenceParamsSchema = z.object({
  referenceId: z.string().nullable(),
  referenceName: z.string(),
  autoFactor: z.boolean(),
  factor: z.number().nullable(),
});
export type DifferenceParams = z.infer<typeof DifferenceParamsSchema>;

export const ConvertXParamsSchema = z.object({
  abscissa: AbscissaUnitSchema,
  delta: z.number(),
});
export type ConvertXParams = z.infer<typeof ConvertXParamsSchema>;

export const ConvertYParamsSchema = z.object({
  ordinate: ProcessOrdinateUnitSchema,
});
export type ConvertYParams = z.infer<typeof ConvertYParamsSchema>;

export const InterpolateParamsSchema = z.object({
  start: z.number(),
  end: z.number(),
  delta: z.number(),
});
export type InterpolateParams = z.infer<typeof InterpolateParamsSchema>;

export const PeakTableParamsSchema = z.object({
  ordinate: ProcessOrdinateUnitSchema,
  thresholdA: z.number(),
  thresholdT: z.number(),
  start: z.number(),
  end: z.number(),
  peaks: z.boolean(),
  bases: z.boolean(),
  displayType: PeakDisplayTypeSchema,
  topXPeaks: z.number().int(),
  actualDataPoint: z.boolean(),
  abscissaDS: DecimalFormatSchema,
  ordinateDS: DecimalFormatSchema,
});
export type PeakTableParams = z.infer<typeof PeakTableParamsSchema>;

export const ConditionFillToneSchema = z.enum([
  '',
  'positive',
  'information',
  'caution',
  'negative',
  'neutral',
]);
export type ConditionFillTone = z.infer<typeof ConditionFillToneSchema>;

export const EquationTargetTableSchema = z.enum([
  'Sample',
  'Standard',
  'SampleReplicate',
  'StandardReplicate',
  'SampleResult',
  'StandardResult',
  'SampleCustom',
  'StandardCustom',
  'Pending',
]);
export type EquationTargetTable = z.infer<typeof EquationTargetTableSchema>;

export const EquationParamsSchema = z.object({
  favoriteId: z.string().nullable().default(null),
  name: z.string(),
  variableName: z.string(),
  content: z.string(),
  spectra: z.array(SpectrumRefSchema).default([]),
  columnKey: z.string(),
  targetTable: EquationTargetTableSchema.default('SampleResult'),
  equationResult: EquationColumnResultSchema,
  condition: EquationConditionSchema,
});
export type EquationParams = z.infer<typeof EquationParamsSchema>;

const BaseStepSchema = z.object({
  id: z.string(),
  name: z.string(),
  enabled: z.boolean(),
});

export const SmoothStepSchema = BaseStepSchema.extend({
  type: z.literal('Smooth'),
  params: SmoothParamsSchema,
});
export const DerivativeStepSchema = BaseStepSchema.extend({
  type: z.literal('Derivative'),
  params: DerivativeParamsSchema,
});
export const NormalizeStepSchema = BaseStepSchema.extend({
  type: z.literal('Normalize'),
  params: NormalizeParamsSchema,
});
export const ArithmeticStepSchema = BaseStepSchema.extend({
  type: z.literal('Arithmetic'),
  params: ArithmeticParamsSchema,
});
export const DifferenceStepSchema = BaseStepSchema.extend({
  type: z.literal('Difference'),
  params: DifferenceParamsSchema,
});
export const ConvertXStepSchema = BaseStepSchema.extend({
  type: z.literal('ConvertX'),
  params: ConvertXParamsSchema,
});
export const ConvertYStepSchema = BaseStepSchema.extend({
  type: z.literal('ConvertY'),
  params: ConvertYParamsSchema,
});
export const InterpolateStepSchema = BaseStepSchema.extend({
  type: z.literal('Interpolate'),
  params: InterpolateParamsSchema,
});
export const PeakTableStepSchema = BaseStepSchema.extend({
  type: z.literal('PeakTable'),
  params: PeakTableParamsSchema,
});
export const EquationStepSchema = BaseStepSchema.extend({
  type: z.literal('Equation'),
  params: EquationParamsSchema,
});

export const ProcessStepSchema = z.discriminatedUnion('type', [
  SmoothStepSchema,
  DerivativeStepSchema,
  NormalizeStepSchema,
  ArithmeticStepSchema,
  DifferenceStepSchema,
  ConvertXStepSchema,
  ConvertYStepSchema,
  InterpolateStepSchema,
  PeakTableStepSchema,
  EquationStepSchema,
]);

export type SmoothStep = z.infer<typeof SmoothStepSchema>;
export type DerivativeStep = z.infer<typeof DerivativeStepSchema>;
export type NormalizeStep = z.infer<typeof NormalizeStepSchema>;
export type ArithmeticStep = z.infer<typeof ArithmeticStepSchema>;
export type DifferenceStep = z.infer<typeof DifferenceStepSchema>;
export type ConvertXStep = z.infer<typeof ConvertXStepSchema>;
export type ConvertYStep = z.infer<typeof ConvertYStepSchema>;
export type InterpolateStep = z.infer<typeof InterpolateStepSchema>;
export type PeakTableStep = z.infer<typeof PeakTableStepSchema>;
export type EquationStep = z.infer<typeof EquationStepSchema>;
export type ProcessStep = z.infer<typeof ProcessStepSchema>;

export interface FavoriteEquation {
  id: string;
  name: string;
  variableName: string;
  content: string;
  equationResult: EquationColumnResult;
  condition: EquationCondition;
}

export interface ReferenceSpectrumRecord {
  id: string;
  name: string;
  source: 'CurrentMethod' | 'SavedTask' | 'ImportedFile';
  category: 'SampleResultData' | 'Correction' | 'Calibration';
  methodType: string;
  abscissaUnit?: AbscissaUnit;
  minX?: number;
  maxX?: number;
  rangeLabel: string;
  ordinate: ProcessOrdinateUnit;
  capturedAt: string;
  simulated?: boolean;
  profile: 'blank' | 'solvent' | 'dnaStandard' | 'proteinStandard' | 'dichromate';
  points?: Array<{ x: number; y: number }>;
}
