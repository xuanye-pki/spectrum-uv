import type {
  EnumAbscissaUnit,
  EnumActionType,
  EnumArithmeticOperator,
  EnumAutoSamplerType,
  EnumBaselineMode,
  EnumCalibrationOrdinateMode,
  EnumCalibrationType,
  EnumColumnDataType,
  EnumColumnType,
  EnumConditionOperator,
  EnumCorrectionCollectionType,
  EnumCurveTypes,
  EnumDataCollectionOrdinate,
  EnumDataCollectionTimeUnit,
  EnumDecimalMode,
  EnumDisplayType,
  EnumFontStyle,
  EnumFromType,
  EnumMethodStatus,
  EnumMethodType,
  EnumMonitor,
  EnumNormalizeFlag,
  EnumNormalizeZeroPoint,
  EnumOrdinateUnit,
  EnumPrintFrequency,
  EnumProcessingType,
  EnumRateEndPointMode,
  EnumRateMode,
  EnumReCalibrationMode,
  EnumSampleStatus,
  EnumSampleType,
  EnumSmoothType,
  EnumStirrerSpeed,
  EnumTableDesignType,
  EnumTableFlag,
  EnumTaskStatus,
  EnumValidationSpectrumType,
  EnumVisibilityFlag,
} from './touchUiEnums';

export interface PbDtoFontInfoSetting {
  id: number;
  name: string;
  style: EnumFontStyle;
  size: number;
  color: string;
}

export interface PbDtoDecimalSetting {
  decimalMode: EnumDecimalMode;
  significantFigure: number;
  decimalPlace: number;
}

export interface PbDtoSpectrumWrapper {
  spectrumId: number;
  spectrumData: string;
}

export interface PbDtoPoint {
  x: number;
  y: number;
}

export interface PbDtoExtendPoint extends PbDtoPoint {
  name: string;
}

export interface PbDtoTrayLayout {
  type: string;
  name: string;
  displayName: string;
  multiRinse: number;
  stand: PbDtoPoint;
  cells: PbDtoExtendPoint[];
}

export interface PbDtoTrayLayoutSetting {
  type: string;
  defaultTrayLayout: string;
  maxX: number;
  maxY: number;
  maxZ: number;
  timeout: number;
  interval: number;
  fileExt: string;
  list: PbDtoTrayLayout[];
}

export interface ListTrayLayoutRes {
  list: PbDtoTrayLayoutSetting[];
}

export interface PbDtoRoutinePeltierSetting {
  isControl: boolean;
  isExternalProbe: boolean;
  temperature: number;
  description: string;
}

export interface PbDtoAutoSamplerSetting {
  autoSampleType: EnumAutoSamplerType;
  trayLayout: PbDtoTrayLayout;
  autoZeroPos: number;
  isSipperEnabled: boolean;
  sampleTime: number;
  delayTime: number;
  isFlush: boolean;
  flushTime: number;
  description: string;
  probeDepth: number;
}

export interface PbDtoTCHistory {
  alias: string;
  analyst: string;
  date: number;
  instrumentType: string;
  serialNumber: string;
  softwareFirmwareVersion: string;
  accessory: string;
}

export interface PbDtoTCData {
  block: number;
  upProbe: number;
  downProbe: number;
}

export interface PbDtoTemperatureCorrection {
  start: number;
  end: number;
  interval: number;
  errorRange: number;
  probe: number;
  isPreciseMode: boolean;
  rate: number;
  holdTime: number;
  waitTime: number;
  histories?: PbDtoTCHistory[];
  corrections?: PbDtoTCData[];
  fastRamp?: boolean;
}

export interface PbDtoPTCKPeltierSetting {
  temperature: number;
  errorRange: number;
  monitor: EnumMonitor;
  isDisplayBlock: boolean;
  isDisplayProbe1: boolean;
  // TouchUI backend wire typo preserved intentionally for protocol parity.
  isDisplayProble2: boolean;
  isPredicted: boolean;
  temperatureCorrection: PbDtoTemperatureCorrection;
  description: string;
}

export interface PbDtoCellChangerSetting {
  cellChangerType: number;
  isAutoZeroEveryCell: boolean;
  autoZeroCell: number;
  activeCells: number;
  description: string;
}

export interface PbDtoStirrerSetting {
  description: string;
  speed: EnumStirrerSpeed;
}

export interface PbDtoSipperSetting {
  sampleTime: number;
  delayTime: number;
  isFlush: boolean;
  flushTime: number;
  isPromptBeforeFlush: boolean;
  pumpSpeed: number;
  description: string;
}

export interface PbDtoNormalizeSetting {
  value: number;
  flag: EnumNormalizeFlag;
  start: number;
  end: number;
  abscissaPoint: number;
  zeroPoint: EnumNormalizeZeroPoint;
  manualVal: number;
  processingType: typeof EnumProcessingType.Normalize;
}

export interface PbDtoPeakTableSetting {
  ordinate: number;
  thresholdA: number;
  thresholdT: number;
  start: number;
  end: number;
  peaks: boolean;
  bases: boolean;
  displayType: EnumDisplayType | number;
  topXPeaks: number;
  actualDataPoint: boolean;
  font?: PbDtoFontInfoSetting;
  abscissaDS: PbDtoDecimalSetting;
  ordinateDS: PbDtoDecimalSetting;
  processingType: typeof EnumProcessingType.PeakTable;
}

export interface PbDtoConvertYSetting {
  ordinate: EnumOrdinateUnit;
  processingType: typeof EnumProcessingType.ConvertY;
}

export interface PbDtoActionSetting {
  actionType: EnumActionType;
  extra?: string;
  applyToRow?: boolean;
  fontInfo?: PbDtoFontInfoSetting;
  fillColor?: string;
}

export interface PbDtoCondition {
  condition?: string;
  operator?: EnumConditionOperator;
  value1?: string;
  value2?: string;
  trueAction?: PbDtoActionSetting;
  falseAction?: PbDtoActionSetting;
}

export interface PbDtoEquationResultSetting {
  columnName: string;
  unit: string;
  fontInfo?: PbDtoFontInfoSetting;
  decimalSetting: PbDtoDecimalSetting;
}

export interface PbDtoEquationSetting {
  id: number;
  name: string;
  content: string;
  variableName: string;
  condition?: PbDtoCondition;
  spectra?: PbDtoSpectrumWrapper[];
  equationResult?: PbDtoEquationResultSetting;
  fieldId?: number;
  tableFlag?: EnumTableFlag;
  processingType: typeof EnumProcessingType.Equation;
}

export interface PbDtoArithmeticSetting {
  // TouchUI backend wire typo preserved intentionally for protocol parity.
  operater: EnumArithmeticOperator;
  parameter?: number;
  hasParameter: boolean;
  referenceSpectrum?: PbDtoSpectrumWrapper;
  referenceName?: string;
  processingType: typeof EnumProcessingType.Arithmetic;
}

export interface PbDtoConvertXSetting {
  abscissa: EnumAbscissaUnit;
  delta: number;
  processingType: typeof EnumProcessingType.ConvertX;
}

export interface PbDtoDerivativeSetting {
  order: number;
  width: number;
  type?: number;
  processingType: typeof EnumProcessingType.Derivative;
}

export interface PbDtoDifferenceSetting {
  referenceSpectrum?: PbDtoSpectrumWrapper;
  referenceName?: string;
  autoFactor?: boolean;
  factor?: number;
  parameter?: number;
  hasParameter?: boolean;
  processingType: typeof EnumProcessingType.Difference;
}

export interface PbDtoInterpolateSetting {
  start: number;
  end: number;
  delta: number;
  processingType: typeof EnumProcessingType.Interpolate;
}

export interface PbDtoSmoothSetting {
  smoothType: EnumSmoothType;
  width: number;
  overRange: boolean;
  start: number;
  end: number;
  processingType: typeof EnumProcessingType.Smooth;
}

export interface PbDtoProcessChainSetting {
  equation?: PbDtoEquationSetting;
  arithmetic?: PbDtoArithmeticSetting;
  convertX?: PbDtoConvertXSetting;
  convertY?: PbDtoConvertYSetting;
  derivative?: PbDtoDerivativeSetting;
  difference?: PbDtoDifferenceSetting;
  interpolate?: PbDtoInterpolateSetting;
  normalize?: PbDtoNormalizeSetting;
  peakTable?: PbDtoPeakTableSetting;
  smooth?: PbDtoSmoothSetting;
}

export interface PbDtoCycleSetting {
  count?: number;
  isASAP?: boolean;
  interval?: number;
  timeUnit?: EnumDataCollectionTimeUnit;
}

export interface PbDtoLampSetting {
  isUVLamp?: boolean;
  isVisibleLamp?: boolean;
  lampChangeOverWavelength?: number;
}

export interface PbDtoScanMPSetting {
  start?: number;
  end?: number;
  ordinateType?: EnumDataCollectionOrdinate;
  scanSpeed?: number;
  interval?: number;
  slitWidth?: number;
  cycleSetting?: PbDtoCycleSetting;
  lampSetting?: PbDtoLampSetting;
}

export interface PbDtoTimeDriveMPSetting {
  wavelength?: number;
  interval?: number;
  ordinateType?: EnumDataCollectionOrdinate;
  duration?: number;
  timeUnit?: EnumDataCollectionTimeUnit;
  slitWidth?: number;
  response?: number;
  lampSetting?: PbDtoLampSetting;
}

export interface PbDtoWavelengthProgramMPSetting {
  wavelengths?: number[];
  ordinateType?: EnumDataCollectionOrdinate;
  slitWidth?: number;
  response?: number;
  cycleSetting?: PbDtoCycleSetting;
  lampSetting?: PbDtoLampSetting;
}

export interface PbDtoRampItem {
  start?: number;
  end?: number;
  interval?: number;
  errorRange?: number;
  rate?: number;
  holdTime?: number;
  waitTime?: number;
  cycles?: number;
}

export interface PbDtoRampSetting {
  isFastRamp?: boolean;
  items?: PbDtoRampItem[];
}

export interface PbDtoInstrumentSetting {
  instrumentSubType?: string;
  isForceAccessories?: boolean;
  isPrompt4Passives?: boolean;
  scanMP?: PbDtoScanMPSetting;
  timeDriveMP?: PbDtoTimeDriveMPSetting;
  wavelengthProgramMP?: PbDtoWavelengthProgramMPSetting;
  cellChanger?: PbDtoCellChangerSetting;
  autoSampler?: PbDtoAutoSamplerSetting;
  ramp?: PbDtoRampSetting;
  ptckPeltier?: PbDtoPTCKPeltierSetting;
  sipper?: PbDtoSipperSetting;
  stirrer?: PbDtoStirrerSetting;
  routinePeltier?: PbDtoRoutinePeltierSetting;
  instrumentName?: string;
  instrumentSerialNo?: string;
  instrumentFirmwareVersion?: string;
  ipvSetupId?: number;
  ipvSetupRevision?: number;
  ipvStatus?: number;
}

export interface PbDtoOptionsSetting {
  ordinateFormat?: number;
  interpolation?: number;
  graphing?: number;
  displayGraph?: number;
  significantFigures?: number;
  decimalPlaces?: number;
  sampleNumberOfReplicate?: number;
  sampleCtrlEvery?: number;
  standardNumberOfReplicate?: number;
  standardCtrlEvery?: number;
  isSampleSequenceBySample?: boolean;
  isSampleCtrlAtStart?: boolean;
  isSampleCtrlAtEnd?: boolean;
  isSampleCtrlEvery?: boolean;
  isStandardSequenceByReplicate?: boolean;
  isStandardCtrlAtStart?: boolean;
  isStandardCtrlAtEnd?: boolean;
  isStandardCtrlEvery?: boolean;
  defaultSampleTag?: string;
  isMustCompleteSampleTable?: boolean;
  isMustCompleteStandardTable?: boolean;
  preparationType?: string;
  preparationParams?: string;
  standardsPreparationType?: string;
  standardsPreparationParams?: string;
  baseSampleName?: string;
  isAutoSampleName?: boolean;
  sampleTableDesignType?: EnumTableDesignType;
  standardTableDesignType?: EnumTableDesignType;
}

export interface PbDtoReportTemplateInfoSetting {
  id?: number;
  revision?: number;
  name?: string;
  description?: string;
}

export interface PbDtoOutputSetting {
  reportTemplate?: PbDtoReportTemplateInfoSetting;
  printFreq?: EnumPrintFrequency;
  emailSetting?: {
    isSaveToEmail?: boolean;
    emailTo?: string;
    emailText?: string;
  };
  printerSetting?: {
    isPrintHardCopy?: boolean;
    printer?: string;
    copyCount?: number;
  };
  fileSetting?: {
    isSaveToFile?: boolean;
    outputFolder?: string;
    fileType?: string;
    outputFileName?: string;
  };
  databaseSetting?: {
    isSaveToDatabase?: boolean;
  };
  outputApplications?: Record<string, unknown>;
  sections?: { on?: string[]; off?: string[] };
  autoExport?: Record<string, unknown>;
}

export interface PbDtoCalculationSetting {
  calibrationType?: EnumCalibrationType;
  curveType?: EnumCurveTypes;
  forceZero?: boolean;
  factor?: number;
  slope?: number;
  intercept?: number;
}

export interface PbDtoReCalibrationSetting {
  forceRecalibration?: boolean;
  mode?: EnumReCalibrationMode;
  days?: number;
}

export interface PbDtoLimitSetting {
  correlation?: boolean;
  determinationCoefficientLimit?: number;
  stdTolerance?: boolean;
  stdToleranceLimit?: number;
  ctlSampTolerance?: boolean;
  ctlSampToleranceLimit?: number;
  allowExtrapolation?: boolean;
  proceedError?: boolean;
}

export interface PbDtoSourceSetting {
  isWaveLength?: boolean;
  ordinateMode?: EnumCalibrationOrdinateMode;
  baseline?: EnumBaselineMode;
  start?: number;
  end?: number;
  basePoint1?: number;
  basePoint2?: number;
}

export interface PbDtoQuantSetting {
  componentName?: string;
  unit?: string;
  calculationSetting?: PbDtoCalculationSetting;
  reCalibrationSetting?: PbDtoReCalibrationSetting;
  limitSetting?: PbDtoLimitSetting;
  sourceSetting?: PbDtoSourceSetting;
  displaySetting?: {
    displayErrorBars?: boolean;
    stdDeviationType?: number;
  };
}

export interface PbDtoRateSetting {
  rateMode?: EnumRateMode;
  checkEnzyme?: boolean;
  component?: string;
  units?: string;
  slopeManualStart?: number;
  slopeManualEnd?: number;
  enzymeActivityFactor?: number;
  baseline?: boolean;
  slopeBaseStart?: number;
  slopeBaseEnd?: number;
  endPointMode?: EnumRateEndPointMode;
  manualEndPoint?: number;
  baselineStart?: number;
  baselineEnd?: number;
  molecularWeight?: number;
  molecularPathlength?: number;
  molecularCoeff?: number;
}

export interface PbDtoExpirySetting {
  isNeverExpire?: boolean;
  expiryTime?: number;
  timeUnit?: EnumDataCollectionTimeUnit;
}

export interface PbDtoCorrectionInfoSetting {
  collectionType?: EnumCorrectionCollectionType;
  expirySetting?: PbDtoExpirySetting;
  isUseZeroTBaseline?: boolean;
  isUseFullTBaseline?: boolean;
  isUseFullDarkBaseline?: boolean;
  isReuseBaselines?: boolean;
  isUseMediumSphere?: boolean;
  reflectionCorrection?: Record<string, unknown>;
  corrections?: Array<{
    id?: number;
    correctionGuid?: string;
    sampleIds?: string[];
    time?: number;
    count?: number;
  }>;
  mapRows?: Array<{
    table?: number;
    row?: number;
    correctionIds?: number[];
  }>;
  importedBaselines0PercentName?: string;
  importedBaselines100PercentName?: string;
  rc100?: number;
  rc0?: number;
}

export interface PbDtoFieldNameSetting {
  id?: string;
  baseFieldId?: number;
  name?: string;
  selectionList?: string;
  dataType?: EnumColumnDataType;
  fieldType?: EnumColumnType;
  fieldWidth?: number;
  fieldLevel?: number;
  units?: string;
  isVisible?: boolean;
  isMandatory?: boolean;
  isNumber?: boolean;
  isDataProtection?: boolean;
  isUseSignificantFigure?: boolean;
  isUseDecimalPlace?: boolean;
  numberOfSignificantFigure?: number;
  numberOfDecimalPlace?: number;
  font?: PbDtoFontInfoSetting;
  visibilityFlag?: EnumVisibilityFlag;
  backColor?: string;
  isFixedName?: boolean;
  isFixedSetting?: boolean;
  isIntegersOnly?: boolean;
  isFixedUnit?: boolean;
  isReadOnly?: boolean;
  isForceDefault?: boolean;
  defaultValue?: string;
  tableFlag?: EnumVisibilityFlag;
}

export interface PbDtoTableSetting {
  tableFlag?: EnumTableFlag;
  baseFieldIds?: number[];
}

export interface PbDtoMethodSettings {
  instrument?: PbDtoInstrumentSetting;
  options?: PbDtoOptionsSetting;
  preProcessChain?: PbDtoProcessChainSetting[];
  postProcessChain?: PbDtoProcessChainSetting[];
  output?: PbDtoOutputSetting;
  quant?: PbDtoQuantSetting;
  rate?: PbDtoRateSetting;
  correctionInfo?: PbDtoCorrectionInfoSetting;
  variables?: Array<Record<string, unknown>>;
  fields?: PbDtoFieldNameSetting[];
  tables?: PbDtoTableSetting[];
}

export interface PbDtoSopDocument {
  name: string;
  path: string;
}

export interface PbDtoMethod {
  id: number;
  name: string;
  description: string;
  methodType: EnumMethodType;
  instrumentType: string;
  status: EnumMethodStatus;
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
  ownerId: number;
  ownerName: string;
  fromMethodId?: number;
  sopDocument: PbDtoSopDocument;
  unlockCount: number;
  fromType: EnumFromType;
  revision: number;
  version: number;
  isFavorited: boolean;
  instrumentSubType: string;
  createdByIdentity: string;
  updatedByIdentity: string;
  ownerOid?: string;
}

export interface PbDtoFieldValue {
  fieldId?: number;
  fieldKey?: string;
  dataValue?: string;
  font?: PbDtoFontInfoSetting;
  backColor?: string;
  fieldFormat?: number;
}

export interface PbDtoSample {
  sampleId?: string;
  name?: string;
  alias?: string;
  description?: string;
  comments?: string;
  sampleType?: EnumSampleType;
  cycle?: number;
  baseSampleId?: string;
  replicateId?: string;
  fieldValues?: PbDtoFieldValue[];
  rawDataId?: number;
  processedDataId?: number;
  status?: EnumSampleStatus;
  analyzeId?: string;
  analyzeName?: string;
  analyzeTime?: number;
  sequence?: number;
  fullName?: string;
}

export interface PbDtoStandardInfo {
  name: string;
  spec: number;
  conc: number;
  abs: number;
  isUse: boolean;
  isValid: boolean;
  spectrumId: number;
}

export interface PbDtoCalibration {
  id: number;
  taskId: number;
  methodId: number;
  coefficient: number;
  a0: number;
  a1: number;
  a2: number;
  a3: number;
  isSuccess: boolean;
  // TouchUI backend wire typo preserved intentionally for protocol parity.
  correctlationLimit: number;
  componentName: string;
  unit: string;
  expiration: number;
  calibrationType: EnumCalibrationType;
  curveType: EnumCurveTypes;
  forceZero: boolean;
  factor: number;
  slope: number;
  intercept: number;
  ordinateMode: EnumCalibrationOrdinateMode;
  start: number;
  end: number;
  baselineMode: EnumBaselineMode;
  basePoint1: number;
  basePoint2: number;
  standards: PbDtoStandardInfo[];
  analysisTime: number;
  createdAt: number;
  createdBy: string;
  createdByIdentity: string;
}

export interface MethodDetailDto {
  methodInfo: PbDtoMethod;
  methodSettings: PbDtoMethodSettings;
  methodProperties?: Array<{ key?: string; value?: string; description?: string }>;
  samples: PbDtoSample[];
  calibration?: PbDtoCalibration | null;
  revision?: number;
  folderId?: number;
  folderKey?: string;
}

export interface ProcessTaskReqDto {
  preProcessChain: PbDtoProcessChainSetting[];
  postProcessChain: PbDtoProcessChainSetting[];
  fields: PbDtoFieldNameSetting[];
  correctionInfo?: PbDtoCorrectionInfoSetting;
  quant?: PbDtoQuantSetting;
  rate?: PbDtoRateSetting;
  output?: PbDtoOutputSetting;
  samples: PbDtoSample[];
  options?: PbDtoOptionsSetting;
}

export interface PbDtoTask {
  id: number;
  name: string;
  description?: string;
  taskType: EnumMethodType;
  methodType: EnumMethodType;
  methodId?: number;
  status: EnumTaskStatus;
  instrumentSubType?: string;
  instrumentName?: string;
  createdAt?: number;
  createdBy: string;
  updatedAt?: number;
  updatedBy: string;
  ownerId: number;
  ownerName: string;
  revision?: number;
  isFavorited?: boolean;
}

export interface DtoReport {
  id: number;
  name: string;
  checksum: string;
  templateId: number;
  templateName: string;
  templateRevision: number;
  status: number;
  fromType: number;
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
  dataType: number;
  dataId: number;
}

export interface DtoReportTemplate {
  id: number;
  name: string;
  checksum: string;
  revision: number;
  status: number;
  fromType: EnumFromType;
  createdAt: number;
  createdBy: string;
  updatedAt: number;
  updatedBy: string;
}

export interface SpectrumFileValidationDto {
  hasCheckSum: boolean;
  spectrumType: EnumValidationSpectrumType;
}
