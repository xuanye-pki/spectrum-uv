/**
 * Canonical TouchUI wire enums mirrored verbatim from UV-Touch/TouchUI/src/ClientApp/src/Types.
 * Uses const objects with matching union types for TypeScript 7 / Vite 8 compatibility.
 */

export const EnumMethodType = {
  NotSpecified: 0,
  ScanningQuant: 1,
  WavelengthQuant: 2,
  TimeDrive: 3,
  Scan: 4,
  WavelengthProgram: 5,
  ThermalDenaturation: 7,
} as const;
export type EnumMethodType = (typeof EnumMethodType)[keyof typeof EnumMethodType];

export const EnumMethodStatus = {
  Unlocked: 0,
  Locked: 1,
  Approved: 2,
  Draft: 3,
  Superceded: 4,
  OneOff: 5,
  Reviewed: 6,
  Predefined: 7,
} as const;
export type EnumMethodStatus = (typeof EnumMethodStatus)[keyof typeof EnumMethodStatus];

export const EnumFromType = {
  Default: 0,
  SaveAsFromMethod: 1,
  SaveAsFromTask: 2,
  Import: 3,
  UnlockFromMethod: 4,
  Migration: 5,
} as const;
export type EnumFromType = (typeof EnumFromType)[keyof typeof EnumFromType];

export const EnumDataCollectionOrdinate = {
  PercentT: 0,
  Absorbance: 1,
  SampleEnergy: 2,
  ReferenceEnergy: 3,
  Reflectance: 4,
  ReflectanceAbsorptance: 5,
  SampleAndReferenceEnergy: 6,
} as const;
export type EnumDataCollectionOrdinate =
  (typeof EnumDataCollectionOrdinate)[keyof typeof EnumDataCollectionOrdinate];

export const EnumDataCollectionTimeUnit = {
  Second: 0,
  Minute: 1,
  Hour: 2,
} as const;
export type EnumDataCollectionTimeUnit =
  (typeof EnumDataCollectionTimeUnit)[keyof typeof EnumDataCollectionTimeUnit];

export const EnumCalibrationType = {
  CalibrationCurve: 0,
  SingleStandard: 1,
  UserFactor: 2,
  UserDefinedCurve: 3,
} as const;
export type EnumCalibrationType = (typeof EnumCalibrationType)[keyof typeof EnumCalibrationType];

export const EnumCurveTypes = {
  Linear: 0,
  Cubic: 1,
  Quadratic: 2,
} as const;
export type EnumCurveTypes = (typeof EnumCurveTypes)[keyof typeof EnumCurveTypes];

export const EnumCalibrationOrdinateMode = {
  Height: 0,
  MaxHeight: 1,
  Area: 2,
} as const;
export type EnumCalibrationOrdinateMode =
  (typeof EnumCalibrationOrdinateMode)[keyof typeof EnumCalibrationOrdinateMode];

export const EnumBaselineMode = {
  None: 0,
  Point: 1,
  Points: 2,
} as const;
export type EnumBaselineMode = (typeof EnumBaselineMode)[keyof typeof EnumBaselineMode];

export const EnumReCalibrationMode = {
  Startup: 0,
  Interval: 1,
} as const;
export type EnumReCalibrationMode =
  (typeof EnumReCalibrationMode)[keyof typeof EnumReCalibrationMode];

export const EnumRateMode = {
  None: 0,
  Slope: 1,
  EndPoint: 2,
} as const;
export type EnumRateMode = (typeof EnumRateMode)[keyof typeof EnumRateMode];

export const EnumRateEndPointMode = {
  Auto: 0,
  Manual: 1,
  Baseline: 2,
} as const;
export type EnumRateEndPointMode =
  (typeof EnumRateEndPointMode)[keyof typeof EnumRateEndPointMode];

export const EnumCorrectionCollectionType = {
  AlwaysTaskStart: 0,
  AlwaysEachGroup: 1,
  AsRequiredOnRun: 2,
  AsRequiredEachGroup: 3,
  Import: 4,
} as const;
export type EnumCorrectionCollectionType =
  (typeof EnumCorrectionCollectionType)[keyof typeof EnumCorrectionCollectionType];

export const EnumPrintFrequency = {
  OnDemand: 1,
  EachSample: 2,
  TaskCompleted: 3,
} as const;
export type EnumPrintFrequency = (typeof EnumPrintFrequency)[keyof typeof EnumPrintFrequency];

export const EnumCellChangerType = {
  Cell1_1: 0x10001,
  Cell5_1: 0x10005,
  Cell6_1: 0x10006,
  Cell8_1: 0x10008,
  Cell9_1: 0x10009,
  Cell13_1: 0x10013,
} as const;
export type EnumCellChangerType = (typeof EnumCellChangerType)[keyof typeof EnumCellChangerType];

export const EnumAutoSamplerType = {
  S10: 10,
  S23: 23,
  S25: 25,
} as const;
export type EnumAutoSamplerType = (typeof EnumAutoSamplerType)[keyof typeof EnumAutoSamplerType];

export const EnumMonitor = {
  Block: 0,
  Probe1: 1,
  Probe2: 2,
} as const;
export type EnumMonitor = (typeof EnumMonitor)[keyof typeof EnumMonitor];

export const EnumStirrerSpeed = {
  Stop: 0,
  Low: 1,
  Medium: 2,
  High: 3,
} as const;
export type EnumStirrerSpeed = (typeof EnumStirrerSpeed)[keyof typeof EnumStirrerSpeed];

export const EnumTableFlag = {
  Sample: 0,
  Standard: 1,
  SampleReplicate: 2,
  StandardReplicate: 3,
  SampleResult: 4,
  StandardResult: 5,
  SampleCustom: 6,
  StandardCustom: 7,
  PeakTable: 8,
} as const;
export type EnumTableFlag = (typeof EnumTableFlag)[keyof typeof EnumTableFlag];

export const EnumTableDesignType = {
  TdByReplicates: 0,
  TdByMeasurements: 1,
} as const;
export type EnumTableDesignType = (typeof EnumTableDesignType)[keyof typeof EnumTableDesignType];

export const EnumColumnDataType = {
  String: 1,
  Number: 2,
  Boolean: 3,
} as const;
export type EnumColumnDataType = (typeof EnumColumnDataType)[keyof typeof EnumColumnDataType];

export const EnumColumnType = {
  NotSpecified: 0,
  System: 1,
  Number: 2,
  String: 3,
  TextSelection: 4,
  SampleTag: 5,
  Combo: 6,
} as const;
export type EnumColumnType = (typeof EnumColumnType)[keyof typeof EnumColumnType];

export const EnumVisibilityFlag = {
  SampleTable: 1,
  ResultsTable: 2,
  ReplicateTable: 4,
  CustomTable: 8,
  StandardsTable: 16,
  PeaksTable: 32,
  RampsettingTable: 64,
} as const;
export type EnumVisibilityFlag = (typeof EnumVisibilityFlag)[keyof typeof EnumVisibilityFlag];

export const EnumSampleType = {
  Standard: -5,
  Correction: -4,
  ReplicateMean: -3,
  Blank: -2,
  Control: -1,
  Sample: 0,
  Replicate: 1,
  MeasurementsOffset: 1000,
  StdReplicatesOffset: 2000,
  StdMeasurementsOffset: 3000,
} as const;
export type EnumSampleType = (typeof EnumSampleType)[keyof typeof EnumSampleType];

export const EnumSampleStatus = {
  Pending: 0,
  Complete: 1,
  Approved: 2,
  Reviewed: 3,
  Imported: 4,
  Aborted: 5,
  Excluded: 6,
  InProgress: 7,
} as const;
export type EnumSampleStatus = (typeof EnumSampleStatus)[keyof typeof EnumSampleStatus];

export const EnumProcessingType = {
  Equation: 'MSEquation',
  Arithmetic: 'Arithmetic',
  ConvertX: 'ConvertX',
  ConvertY: 'ConvertY',
  Derivative: 'Derivative',
  Difference: 'Difference',
  Interpolate: 'Interpolate',
  Normalize: 'Normalize',
  Smooth: 'Smooth',
  PeakTable: 'PeakTable',
} as const;
export type EnumProcessingType = (typeof EnumProcessingType)[keyof typeof EnumProcessingType];

export const EnumAbscissaUnit = {
  SP16CmMinus1: 10,
  SP16Nanometre: 11,
  SP16Micron: 12,
  SP16Minute: 13,
  SP16Second: 14,
  SP16Hour: 53,
  Temperature: 58,
  Angstrom: 66,
} as const;
export type EnumAbscissaUnit = (typeof EnumAbscissaUnit)[keyof typeof EnumAbscissaUnit];

export const EnumOrdinateUnit = {
  UnitTypeUnknown: 0,
  SP16Absorbance: 1,
  SP16PercentTransmittance: 2,
  SP16PercentReflectance: 3,
  SP16KubelkaMunk: 4,
  SP16Energy: 8,
  SP16LogOf1DivReflectance: 9,
  Temperature: 58,
} as const;
export type EnumOrdinateUnit = (typeof EnumOrdinateUnit)[keyof typeof EnumOrdinateUnit];

export const EnumNormalizeFlag = {
  MaximumOrdinate: 0,
  AbscrissaPoint: 1,
} as const;
export type EnumNormalizeFlag = (typeof EnumNormalizeFlag)[keyof typeof EnumNormalizeFlag];

export const EnumNormalizeZeroPoint = {
  Off: 0,
  Autozero: 1,
  Manualzero: 2,
} as const;
export type EnumNormalizeZeroPoint =
  (typeof EnumNormalizeZeroPoint)[keyof typeof EnumNormalizeZeroPoint];

export const EnumDisplayType = {
  AllPeaks: 0,
  TopX: 1,
} as const;
export type EnumDisplayType = (typeof EnumDisplayType)[keyof typeof EnumDisplayType];

export const EnumDecimalMode = {
  SignificantFigure: 0,
  DecimalPlace: 1,
} as const;
export type EnumDecimalMode = (typeof EnumDecimalMode)[keyof typeof EnumDecimalMode];

export const EnumFontStyle = {
  Regular: 0,
  Bold: 1,
  Italic: 2,
  Underline: 4,
  Strikeout: 8,
} as const;
export type EnumFontStyle = (typeof EnumFontStyle)[keyof typeof EnumFontStyle];

export const EnumConditionOperator = {
  NotEQ: 0,
  LTEQ: 1,
  GTEQ: 2,
  Less: 3,
  GT: 4,
  EQL: 5,
  NotBetween: 6,
  Between: 7,
} as const;
export type EnumConditionOperator =
  (typeof EnumConditionOperator)[keyof typeof EnumConditionOperator];

export const EnumActionType = {
  None: 0,
  ReplaceWithText: 1,
  AddText: 2,
  StyleChangeOnly: 3,
} as const;
export type EnumActionType = (typeof EnumActionType)[keyof typeof EnumActionType];

export const EnumArithmeticOperator = {
  Add: 0,
  Subtract: 1,
  Multiply: 2,
  Divide: 3,
  LG: 4,
  LN: 5,
  SQR: 6,
  SQRT: 7,
} as const;
export type EnumArithmeticOperator =
  (typeof EnumArithmeticOperator)[keyof typeof EnumArithmeticOperator];

export const EnumSmoothType = {
  BlockAverage: 0,
  Triangular: 1,
  SavitzkyGolay: 3,
} as const;
export type EnumSmoothType = (typeof EnumSmoothType)[keyof typeof EnumSmoothType];

export const EnumTaskStatus = {
  NotSpecified: 0,
  InProgress: 1,
  Complete: 2,
  Aborted: 3,
  Reviewed: 4,
  Approved: 5,
  Pending: 6,
  Cancel: 7,
} as const;
export type EnumTaskStatus = (typeof EnumTaskStatus)[keyof typeof EnumTaskStatus];

export const EnumSpectrumTechnique = {
  Unknown: 0,
  IR: 1,
  UV: 2,
  FL: 3,
  EA: 4,
} as const;
export type EnumSpectrumTechnique =
  (typeof EnumSpectrumTechnique)[keyof typeof EnumSpectrumTechnique];

export const EnumSpectrumCategoryType = {
  Correction: 1,
  SampleResultData: 2,
  Calibration: 4,
} as const;
export type EnumSpectrumCategoryType =
  (typeof EnumSpectrumCategoryType)[keyof typeof EnumSpectrumCategoryType];

export const EnumValidationSpectrumType = {
  Unknown: 0,
  Scan: 1,
  TimeDrive: 2,
  Thermal: 3,
} as const;
export type EnumValidationSpectrumType =
  (typeof EnumValidationSpectrumType)[keyof typeof EnumValidationSpectrumType];
