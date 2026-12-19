import {
  EnumAutoSamplerType,
  EnumBaselineMode,
  EnumCalibrationOrdinateMode,
  EnumCalibrationType,
  EnumCellChangerType,
  EnumColumnDataType,
  EnumColumnType,
  EnumCorrectionCollectionType,
  EnumCurveTypes,
  EnumDataCollectionOrdinate,
  EnumDataCollectionTimeUnit,
  EnumFromType,
  EnumMethodStatus,
  EnumMethodType,
  EnumMonitor,
  EnumPrintFrequency,
  EnumRateEndPointMode,
  EnumRateMode,
  EnumReCalibrationMode,
  EnumSampleStatus,
  EnumSampleType,
  EnumStirrerSpeed,
  EnumTableDesignType,
  EnumTableFlag,
  type MethodDetailDto,
  type PbDtoAutoSamplerSetting,
  type PbDtoCalibration,
  type PbDtoCellChangerSetting,
  type PbDtoCorrectionInfoSetting,
  type PbDtoFieldNameSetting,
  type PbDtoFieldValue,
  type PbDtoInstrumentSetting,
  type PbDtoMethod,
  type PbDtoMethodSettings,
  type PbDtoOptionsSetting,
  type PbDtoOutputSetting,
  type PbDtoPTCKPeltierSetting,
  type PbDtoQuantSetting,
  type PbDtoRateSetting,
  type PbDtoRoutinePeltierSetting,
  type PbDtoSample,
  type PbDtoSipperSetting,
  type PbDtoStirrerSetting,
  type ProcessTaskReqDto,
} from '@/contracts';
import {
  displayDuration,
  INSTRUMENT_SUBTYPES,
  secondsPerUnit,
  type DataCollectionSettings,
  type InstrumentSubType,
  type MethodRecord,
  type MethodStatus,
  type MethodType,
  type OrdinateType,
  type QuantSettings,
  type Ramp,
  type SampleColumn,
  type SampleRow,
  type SampleType,
  type TableFormat,
  type TimeDrive,
} from '@/schemas/methodSchema';
import { capabilities, defaultSettings, positions, syncAccessories } from '@/utils/accessories';
import { syncEquationColumns } from '@/utils/processingChain';
import { defaultFormat } from '@/utils/sampleTable';
import { dtoToProcessChain, processChainToDto } from './processingAdapter';

/**
 * Optional backend-only TouchUI wire metadata preserved across round-trips
 * without polluting desktop editor domain schemas.
 */
export interface MethodDtoPassthrough {
  methodInfo?: Partial<PbDtoMethod>;
  output?: Partial<PbDtoOutputSetting>;
  correctionInfo?: Partial<PbDtoCorrectionInfoSetting>;
  options?: Partial<PbDtoOptionsSetting>;
  instrument?: Partial<PbDtoInstrumentSetting>;
  calibration?: PbDtoCalibration | null;
  numericFolderId?: number;
  correctionExpireUnit?: 'hours' | 'days';
}

export interface MethodEncodeOptions {
  filterDisabledSteps?: boolean;
  passthrough?: MethodDtoPassthrough;
}

export interface MethodDecodeOptions {
  existing?: Partial<MethodRecord>;
  passthrough?: MethodDtoPassthrough;
}

const METHOD_TYPE_TO_DTO: Record<MethodType, EnumMethodType> = {
  ScanningQuant: EnumMethodType.ScanningQuant,
  WavelengthQuant: EnumMethodType.WavelengthQuant,
  TimeDrive: EnumMethodType.TimeDrive,
  Scan: EnumMethodType.Scan,
  WavelengthProgram: EnumMethodType.WavelengthProgram,
  ThermalDenaturation: EnumMethodType.ThermalDenaturation,
};

const DTO_TO_METHOD_TYPE: Record<number, MethodType> = {
  [EnumMethodType.ScanningQuant]: 'ScanningQuant',
  [EnumMethodType.WavelengthQuant]: 'WavelengthQuant',
  [EnumMethodType.TimeDrive]: 'TimeDrive',
  [EnumMethodType.Scan]: 'Scan',
  [EnumMethodType.WavelengthProgram]: 'WavelengthProgram',
  [EnumMethodType.ThermalDenaturation]: 'ThermalDenaturation',
};

const METHOD_STATUS_TO_DTO: Record<MethodStatus, EnumMethodStatus> = {
  Unlocked: EnumMethodStatus.Unlocked,
  Locked: EnumMethodStatus.Locked,
  Approved: EnumMethodStatus.Approved,
  Draft: EnumMethodStatus.Draft,
  Reviewed: EnumMethodStatus.Reviewed,
};

const DTO_TO_METHOD_STATUS: Record<number, MethodStatus> = {
  [EnumMethodStatus.Unlocked]: 'Unlocked',
  [EnumMethodStatus.Locked]: 'Locked',
  [EnumMethodStatus.Approved]: 'Approved',
  [EnumMethodStatus.Draft]: 'Draft',
  [EnumMethodStatus.Reviewed]: 'Reviewed',
  [EnumMethodStatus.Superceded]: 'Locked',
  [EnumMethodStatus.OneOff]: 'Draft',
  [EnumMethodStatus.Predefined]: 'Approved',
};

const ORDINATE_TO_DTO: Record<OrdinateType, EnumDataCollectionOrdinate> = {
  Transmittance: EnumDataCollectionOrdinate.PercentT,
  Absorbance: EnumDataCollectionOrdinate.Absorbance,
  E1: EnumDataCollectionOrdinate.SampleEnergy,
  E2: EnumDataCollectionOrdinate.ReferenceEnergy,
  Reflectance: EnumDataCollectionOrdinate.Reflectance,
};

const DTO_TO_ORDINATE: Record<number, OrdinateType> = {
  [EnumDataCollectionOrdinate.PercentT]: 'Transmittance',
  [EnumDataCollectionOrdinate.Absorbance]: 'Absorbance',
  [EnumDataCollectionOrdinate.SampleEnergy]: 'E1',
  [EnumDataCollectionOrdinate.ReferenceEnergy]: 'E2',
  [EnumDataCollectionOrdinate.Reflectance]: 'Reflectance',
};

const TIME_UNIT_TO_DTO: Record<'s' | 'min' | 'h', EnumDataCollectionTimeUnit> = {
  s: EnumDataCollectionTimeUnit.Second,
  min: EnumDataCollectionTimeUnit.Minute,
  h: EnumDataCollectionTimeUnit.Hour,
};

const DTO_TO_TIME_UNIT: Record<number, 's' | 'min' | 'h'> = {
  [EnumDataCollectionTimeUnit.Second]: 's',
  [EnumDataCollectionTimeUnit.Minute]: 'min',
  [EnumDataCollectionTimeUnit.Hour]: 'h',
};

const CAL_TYPE_TO_DTO: Record<QuantSettings['calibrationType'], EnumCalibrationType> = {
  MultiStandard: EnumCalibrationType.CalibrationCurve,
  SingleStandard: EnumCalibrationType.SingleStandard,
  Factor: EnumCalibrationType.UserFactor,
  SlopeIntercept: EnumCalibrationType.UserDefinedCurve,
};

const DTO_TO_CAL_TYPE: Record<number, QuantSettings['calibrationType']> = {
  [EnumCalibrationType.CalibrationCurve]: 'MultiStandard',
  [EnumCalibrationType.SingleStandard]: 'SingleStandard',
  [EnumCalibrationType.UserFactor]: 'Factor',
  [EnumCalibrationType.UserDefinedCurve]: 'SlopeIntercept',
};

// Note TouchUI order: Linear=0, Cubic=1, Quadratic=2.
const CURVE_TYPE_TO_DTO: Record<QuantSettings['curveType'], EnumCurveTypes> = {
  Linear: EnumCurveTypes.Linear,
  Cubic: EnumCurveTypes.Cubic,
  Quadratic: EnumCurveTypes.Quadratic,
};

const DTO_TO_CURVE_TYPE: Record<number, QuantSettings['curveType']> = {
  [EnumCurveTypes.Linear]: 'Linear',
  [EnumCurveTypes.Cubic]: 'Cubic',
  [EnumCurveTypes.Quadratic]: 'Quadratic',
};

const QUANT_ORD_TO_DTO: Record<QuantSettings['ordinateMode'], EnumCalibrationOrdinateMode> = {
  Wavelength: EnumCalibrationOrdinateMode.Height,
  PeakHeight: EnumCalibrationOrdinateMode.MaxHeight,
  PeakArea: EnumCalibrationOrdinateMode.Area,
};

const DTO_TO_QUANT_ORD: Record<number, QuantSettings['ordinateMode']> = {
  [EnumCalibrationOrdinateMode.Height]: 'Wavelength',
  [EnumCalibrationOrdinateMode.MaxHeight]: 'PeakHeight',
  [EnumCalibrationOrdinateMode.Area]: 'PeakArea',
};

const BASELINE_TO_DTO: Record<QuantSettings['baselineMode'], EnumBaselineMode> = {
  None: EnumBaselineMode.None,
  OnePoint: EnumBaselineMode.Point,
  TwoPoint: EnumBaselineMode.Points,
};

const DTO_TO_BASELINE: Record<number, QuantSettings['baselineMode']> = {
  [EnumBaselineMode.None]: 'None',
  [EnumBaselineMode.Point]: 'OnePoint',
  [EnumBaselineMode.Points]: 'TwoPoint',
};

const RATE_MODE_TO_DTO: Record<TimeDrive['analysis'], EnumRateMode> = {
  None: EnumRateMode.None,
  Slope: EnumRateMode.Slope,
  Endpoint: EnumRateMode.EndPoint,
};

const DTO_TO_RATE_MODE: Record<number, TimeDrive['analysis']> = {
  [EnumRateMode.None]: 'None',
  [EnumRateMode.Slope]: 'Slope',
  [EnumRateMode.EndPoint]: 'Endpoint',
};

const ENDPOINT_MODE_TO_DTO: Record<TimeDrive['endpoint'], EnumRateEndPointMode> = {
  Automatic: EnumRateEndPointMode.Auto,
  Manual: EnumRateEndPointMode.Manual,
  'Baseline corrected': EnumRateEndPointMode.Baseline,
};

const DTO_TO_ENDPOINT_MODE: Record<number, TimeDrive['endpoint']> = {
  [EnumRateEndPointMode.Auto]: 'Automatic',
  [EnumRateEndPointMode.Manual]: 'Manual',
  [EnumRateEndPointMode.Baseline]: 'Baseline corrected',
};

const CORR_COLLECTION_TO_DTO: Record<
  MethodRecord['correction']['collectionType'],
  EnumCorrectionCollectionType
> = {
  AlwaysTaskStart: EnumCorrectionCollectionType.AlwaysTaskStart,
  AsRequiredTaskStart: EnumCorrectionCollectionType.AsRequiredOnRun,
  Import: EnumCorrectionCollectionType.Import,
};

const DTO_TO_CORR_COLLECTION: Record<number, MethodRecord['correction']['collectionType']> = {
  [EnumCorrectionCollectionType.AlwaysTaskStart]: 'AlwaysTaskStart',
  [EnumCorrectionCollectionType.AlwaysEachGroup]: 'AlwaysTaskStart',
  [EnumCorrectionCollectionType.AsRequiredOnRun]: 'AsRequiredTaskStart',
  [EnumCorrectionCollectionType.AsRequiredEachGroup]: 'AsRequiredTaskStart',
  [EnumCorrectionCollectionType.Import]: 'Import',
};

const PRINT_FREQ_TO_DTO: Record<MethodRecord['options']['printFreq'], EnumPrintFrequency> = {
  OnDemand: EnumPrintFrequency.OnDemand,
  AfterEachSample: EnumPrintFrequency.EachSample,
  WhenTaskCompleted: EnumPrintFrequency.TaskCompleted,
};

const DTO_TO_PRINT_FREQ: Record<number, MethodRecord['options']['printFreq']> = {
  [EnumPrintFrequency.OnDemand]: 'OnDemand',
  [EnumPrintFrequency.EachSample]: 'AfterEachSample',
  [EnumPrintFrequency.TaskCompleted]: 'WhenTaskCompleted',
};

const CELL_COUNT_TO_DTO: Record<number, EnumCellChangerType> = {
  1: EnumCellChangerType.Cell1_1,
  5: EnumCellChangerType.Cell5_1,
  6: EnumCellChangerType.Cell6_1,
  8: EnumCellChangerType.Cell8_1,
  9: EnumCellChangerType.Cell9_1,
  13: EnumCellChangerType.Cell13_1,
};

const DTO_TO_CELL_COUNT: Record<number, number> = {
  [EnumCellChangerType.Cell1_1]: 1,
  [EnumCellChangerType.Cell5_1]: 5,
  [EnumCellChangerType.Cell6_1]: 6,
  [EnumCellChangerType.Cell8_1]: 8,
  [EnumCellChangerType.Cell9_1]: 9,
  [EnumCellChangerType.Cell13_1]: 13,
};

const MONITOR_TO_DTO: Record<'Block' | 'Probe 1' | 'Probe 2', EnumMonitor> = {
  Block: EnumMonitor.Block,
  'Probe 1': EnumMonitor.Probe1,
  'Probe 2': EnumMonitor.Probe2,
};

const DTO_TO_MONITOR: Record<number, 'Block' | 'Probe 1' | 'Probe 2'> = {
  [EnumMonitor.Block]: 'Block',
  [EnumMonitor.Probe1]: 'Probe 1',
  [EnumMonitor.Probe2]: 'Probe 2',
};

const STIRRER_TO_DTO: Record<'Stop' | 'Low' | 'Medium' | 'High', EnumStirrerSpeed> = {
  Stop: EnumStirrerSpeed.Stop,
  Low: EnumStirrerSpeed.Low,
  Medium: EnumStirrerSpeed.Medium,
  High: EnumStirrerSpeed.High,
};

const DTO_TO_STIRRER: Record<number, 'Stop' | 'Low' | 'Medium' | 'High'> = {
  [EnumStirrerSpeed.Stop]: 'Stop',
  [EnumStirrerSpeed.Low]: 'Low',
  [EnumStirrerSpeed.Medium]: 'Medium',
  [EnumStirrerSpeed.High]: 'High',
};

const SAMPLE_TYPE_TO_DTO: Record<SampleType, EnumSampleType> = {
  Blank: EnumSampleType.Blank,
  Standard: EnumSampleType.Standard,
  Sample: EnumSampleType.Sample,
  Control: EnumSampleType.Control,
};

const DTO_TO_SAMPLE_TYPE: Record<number, SampleType> = {
  [EnumSampleType.Blank]: 'Blank',
  [EnumSampleType.Standard]: 'Standard',
  [EnumSampleType.Sample]: 'Sample',
  [EnumSampleType.Control]: 'Control',
};

const SAMPLE_STATUS_TO_DTO: Record<SampleRow['status'], EnumSampleStatus> = {
  Pending: EnumSampleStatus.Pending,
  Completed: EnumSampleStatus.Complete,
  Excluded: EnumSampleStatus.Excluded,
  Imported: EnumSampleStatus.Imported,
};

const DTO_TO_SAMPLE_STATUS: Record<number, SampleRow['status']> = {
  [EnumSampleStatus.Pending]: 'Pending',
  [EnumSampleStatus.Complete]: 'Completed',
  [EnumSampleStatus.Approved]: 'Completed',
  [EnumSampleStatus.Reviewed]: 'Completed',
  [EnumSampleStatus.Imported]: 'Imported',
  [EnumSampleStatus.Aborted]: 'Excluded',
  [EnumSampleStatus.Excluded]: 'Excluded',
  [EnumSampleStatus.InProgress]: 'Pending',
};

export function positionsToBitmask(pos: readonly number[]): number {
  return pos.reduce((mask, n) => (n >= 1 && n <= 30 ? mask | (1 << (n - 1)) : mask), 0);
}

export function bitmaskToPositions(mask: number, maxCount: number): number[] {
  const out: number[] = [];
  for (let i = 1; i <= maxCount; i++) {
    if ((mask & (1 << (i - 1))) !== 0) {
      out.push(i);
    }
  }
  return out.length > 0 ? out : positions(maxCount);
}

function normalizeInstrumentSubType(raw?: string): InstrumentSubType {
  if (raw && (INSTRUMENT_SUBTYPES as readonly string[]).includes(raw)) {
    return raw as InstrumentSubType;
  }
  return 'Lambda 365+';
}

export function accessoriesToDto(
  record: Pick<MethodRecord, 'instrumentSubType' | 'accessories'>
): Pick<
  PbDtoInstrumentSetting,
  'autoSampler' | 'cellChanger' | 'ptckPeltier' | 'routinePeltier' | 'sipper' | 'stirrer'
> {
  const a = record.accessories;
  const s = a.settings;
  const cap = capabilities[record.instrumentSubType];
  const out: Pick<
    PbDtoInstrumentSetting,
    'autoSampler' | 'cellChanger' | 'ptckPeltier' | 'routinePeltier' | 'sipper' | 'stirrer'
  > = {};

  if (a.cellChanger) {
    const cellChanger: PbDtoCellChangerSetting = {
      cellChangerType: CELL_COUNT_TO_DTO[a.cellCount] ?? EnumCellChangerType.Cell8_1,
      isAutoZeroEveryCell: s.cellChanger.every,
      autoZeroCell: s.cellChanger.zero,
      activeCells: positionsToBitmask(s.cellChanger.positions),
      description: s.cellChanger.description,
    };
    out.cellChanger = cellChanger;
  }

  if (a.autoSampler) {
    const modelType =
      s.autoSampler.model === 'S25' ? EnumAutoSamplerType.S25 : EnumAutoSamplerType.S23;
    const trayCells = positions(s.autoSampler.tray).map((n) => ({
      x: n,
      y: 0,
      name: String(n),
    }));
    const autoSampler: PbDtoAutoSamplerSetting = {
      autoSampleType: modelType,
      trayLayout: {
        type: s.autoSampler.model,
        name: `${s.autoSampler.model}x${s.autoSampler.tray}`,
        displayName: `${s.autoSampler.model} (${s.autoSampler.tray} positions)`,
        multiRinse: 0,
        stand: { x: 0, y: 0 },
        cells: trayCells,
      },
      autoZeroPos: s.autoSampler.zero,
      isSipperEnabled: a.sipper,
      sampleTime: s.autoSampler.fill,
      delayTime: s.autoSampler.delay,
      isFlush: s.autoSampler.flush,
      flushTime: s.autoSampler.purge,
      description: s.autoSampler.description,
      probeDepth: s.autoSampler.depth,
    };
    out.autoSampler = autoSampler;
  }

  if (a.peltier) {
    if (cap.temperature === 'PTCK') {
      const ptck: PbDtoPTCKPeltierSetting = {
        temperature: a.tempTarget,
        errorRange: s.peltier.tolerance,
        monitor: MONITOR_TO_DTO[s.peltier.monitor],
        isDisplayBlock: s.peltier.block,
        isDisplayProbe1: s.peltier.probe1,
        isDisplayProble2: s.peltier.probe2,
        isPredicted: s.peltier.predicted,
        temperatureCorrection: {
          start: s.peltier.correction.start,
          end: s.peltier.correction.end,
          interval: s.peltier.correction.interval,
          errorRange: s.peltier.correction.tolerance,
          probe: s.peltier.correction.probe === 'Probe 2' ? 2 : 1,
          isPreciseMode: s.peltier.correction.precise,
          rate: s.peltier.correction.rate,
          holdTime: s.peltier.correction.hold,
          waitTime: s.peltier.correction.wait,
        },
        description: s.peltier.description,
      };
      out.ptckPeltier = ptck;
    } else {
      const routine: PbDtoRoutinePeltierSetting = {
        isControl: s.peltier.control,
        isExternalProbe: s.peltier.external,
        temperature: a.tempTarget,
        description: s.peltier.description,
      };
      out.routinePeltier = routine;
    }
  }

  if (a.sipper) {
    const sipper: PbDtoSipperSetting = {
      sampleTime: s.sipper.fill,
      delayTime: s.sipper.delay,
      isFlush: s.sipper.flush,
      flushTime: s.sipper.purge,
      isPromptBeforeFlush: s.sipper.prompt,
      pumpSpeed: s.sipper.speed,
      description: s.sipper.description,
    };
    out.sipper = sipper;
  }

  if (a.stirrer) {
    const stirrer: PbDtoStirrerSetting = {
      description: s.stirrer.description,
      speed: STIRRER_TO_DTO[s.stirrer.speed],
    };
    out.stirrer = stirrer;
  }

  return out;
}

export function dtoToAccessories(
  instrument: PbDtoInstrumentSetting | undefined,
  existing?: MethodRecord['accessories']
): MethodRecord['accessories'] {
  const settings = existing ? structuredClone(existing.settings) : defaultSettings();
  let cellCount = existing?.cellCount ?? 8;
  let tempTarget = existing?.tempTarget ?? 25.0;

  if (instrument?.cellChanger) {
    const cc = instrument.cellChanger;
    cellCount = DTO_TO_CELL_COUNT[cc.cellChangerType] ?? 8;
    settings.cellChanger = {
      description: cc.description ?? '',
      positions: bitmaskToPositions(cc.activeCells, cellCount) as [number, ...number[]],
      every: Boolean(cc.isAutoZeroEveryCell),
      zero: cc.autoZeroCell || 1,
    };
  }

  if (instrument?.autoSampler) {
    const as = instrument.autoSampler;
    const model = as.autoSampleType === EnumAutoSamplerType.S25 ? 'S25' : 'S23';
    const trayCount = as.trayLayout?.cells?.length || 60;
    settings.autoSampler = {
      description: as.description ?? '',
      model,
      tray: trayCount,
      zero: as.autoZeroPos || 1,
      depth: as.probeDepth ?? 130,
      fill: as.sampleTime ?? 2,
      delay: as.delayTime ?? 2,
      flush: Boolean(as.isFlush),
      purge: as.flushTime ?? 2,
    };
  }

  if (instrument?.ptckPeltier) {
    const p = instrument.ptckPeltier;
    tempTarget = p.temperature ?? tempTarget;
    settings.peltier = {
      ...settings.peltier,
      description: p.description ?? '',
      tolerance: p.errorRange ?? 0.5,
      monitor: DTO_TO_MONITOR[p.monitor] ?? 'Block',
      block: Boolean(p.isDisplayBlock),
      probe1: Boolean(p.isDisplayProbe1),
      probe2: Boolean(p.isDisplayProble2),
      predicted: Boolean(p.isPredicted),
      correction: p.temperatureCorrection
        ? {
            start: p.temperatureCorrection.start,
            end: p.temperatureCorrection.end,
            interval: p.temperatureCorrection.interval,
            tolerance: p.temperatureCorrection.errorRange,
            probe: p.temperatureCorrection.probe === 2 ? 'Probe 2' : 'Probe 1',
            precise: Boolean(p.temperatureCorrection.isPreciseMode),
            rate: p.temperatureCorrection.rate,
            hold: p.temperatureCorrection.holdTime,
            wait: p.temperatureCorrection.waitTime,
          }
        : settings.peltier.correction,
    };
  } else if (instrument?.routinePeltier) {
    const r = instrument.routinePeltier;
    tempTarget = r.temperature ?? tempTarget;
    settings.peltier = {
      ...settings.peltier,
      description: r.description ?? '',
      control: Boolean(r.isControl),
      external: Boolean(r.isExternalProbe),
    };
  }

  if (instrument?.sipper) {
    const sp = instrument.sipper;
    settings.sipper = {
      description: sp.description ?? '',
      fill: sp.sampleTime ?? 2,
      delay: sp.delayTime ?? 2,
      flush: Boolean(sp.isFlush),
      purge: sp.flushTime ?? 2,
      prompt: Boolean(sp.isPromptBeforeFlush),
      speed: sp.pumpSpeed ?? 100,
    };
  }

  if (instrument?.stirrer) {
    settings.stirrer = {
      description: instrument.stirrer.description ?? '',
      speed: DTO_TO_STIRRER[instrument.stirrer.speed] ?? 'High',
    };
  }

  return {
    autoSampler: Boolean(instrument?.autoSampler),
    cellChanger: Boolean(instrument?.cellChanger),
    peltier: Boolean(instrument?.ptckPeltier || instrument?.routinePeltier),
    sipper: Boolean(instrument?.sipper),
    stirrer: Boolean(instrument?.stirrer),
    cellCount,
    tempTarget,
    settings,
  };
}

function columnToDto(col: SampleColumn, index: number): PbDtoFieldNameSetting {
  let fieldType: EnumColumnType = EnumColumnType.System;
  if (col.kind === 'Data Entry') {
    fieldType = col.numeric ? EnumColumnType.Number : EnumColumnType.String;
  } else if (col.kind === 'Text Selection') {
    fieldType = EnumColumnType.TextSelection;
  } else if (col.kind === 'Sample Tag') {
    fieldType = EnumColumnType.SampleTag;
  } else if (col.kind === 'Equation') {
    fieldType = EnumColumnType.Number;
  }

  return {
    id: col.key,
    baseFieldId: index + 1,
    name: col.name,
    fieldType,
    dataType: col.numeric ? EnumColumnDataType.Number : EnumColumnDataType.String,
    units: col.unit ?? '',
    isVisible: !col.hidden,
    isMandatory: Boolean(col.required),
    isNumber: Boolean(col.numeric),
    isDataProtection: Boolean(col.protected || col.isDataProtection),
    selectionList: col.choices ? col.choices.join('|') : undefined,
    isUseDecimalPlace: col.precision === 'Decimal places',
    isUseSignificantFigure: col.precision === 'Significant figures',
    numberOfDecimalPlace: col.precision === 'Decimal places' ? col.digits : undefined,
    numberOfSignificantFigure: col.precision === 'Significant figures' ? col.digits : undefined,
    defaultValue: col.override ? JSON.stringify(col.override) : undefined,
  };
}

function dtoToColumn(dto: PbDtoFieldNameSetting, index: number): SampleColumn {
  const key = dto.id || `col_${dto.baseFieldId ?? index + 1}`;
  let kind: SampleColumn['kind'] = 'System';
  if (key.startsWith('eq_')) {
    kind = 'Equation';
  } else if (dto.fieldType === EnumColumnType.TextSelection) {
    kind = 'Text Selection';
  } else if (dto.fieldType === EnumColumnType.SampleTag) {
    kind = 'Sample Tag';
  } else if (
    dto.fieldType === EnumColumnType.Number ||
    dto.fieldType === EnumColumnType.String
  ) {
    kind = 'Data Entry';
  }

  let override: SampleColumn['override'];
  if (dto.defaultValue) {
    try {
      const parsed = JSON.parse(dto.defaultValue) as { min?: number; max?: number; value?: number };
      if (
        typeof parsed.min === 'number' &&
        typeof parsed.max === 'number' &&
        typeof parsed.value === 'number'
      ) {
        override = { min: parsed.min, max: parsed.max, value: parsed.value };
      }
    } catch {
      // Ignore non-JSON defaultValue strings.
    }
  }

  const precision: SampleColumn['precision'] = dto.isUseDecimalPlace
    ? 'Decimal places'
    : dto.isUseSignificantFigure
      ? 'Significant figures'
      : undefined;

  return {
    key,
    name: dto.name || key,
    kind,
    ...(dto.isVisible === false ? { hidden: true } : {}),
    ...(dto.isMandatory ? { required: true } : {}),
    ...(dto.isNumber ? { numeric: true } : {}),
    ...(dto.isDataProtection ? { protected: true, isDataProtection: true } : {}),
    ...(dto.units !== undefined ? { unit: dto.units } : {}),
    ...(dto.selectionList !== undefined
      ? { choices: dto.selectionList.length ? dto.selectionList.split('|') : [] }
      : {}),
    ...(precision ? { precision } : {}),
    ...(precision === 'Decimal places' && dto.numberOfDecimalPlace !== undefined
      ? { digits: dto.numberOfDecimalPlace }
      : {}),
    ...(precision === 'Significant figures' && dto.numberOfSignificantFigure !== undefined
      ? { digits: dto.numberOfSignificantFigure }
      : {}),
    ...(override ? { override } : {}),
  };
}

export function sampleRowsToDto(
  rows: readonly SampleRow[],
  columns: readonly SampleColumn[]
): PbDtoSample[] {
  const fieldIdByKey = new Map<string, number>();
  columns.forEach((col, i) => fieldIdByKey.set(col.key, i + 1));

  return rows.map((row, idx) => {
    const fieldValues: PbDtoFieldValue[] = [];
    const pushField = (key: string, val: string) => {
      fieldValues.push({
        fieldId: fieldIdByKey.get(key),
        fieldKey: key,
        dataValue: val,
      });
    };
    if (row.concentration) pushField('concentration', row.concentration);
    pushField('factor', String(row.factor));
    if (row.cell) pushField('cell', row.cell);
    if (row.values) {
      for (const [k, v] of Object.entries(row.values)) {
        pushField(k, v);
      }
    }

    return {
      sampleId: row.id,
      name: row.sampleId,
      description: row.description,
      comments: row.comments,
      sampleType: SAMPLE_TYPE_TO_DTO[row.type],
      status: SAMPLE_STATUS_TO_DTO[row.status],
      baseSampleId: row.groupId,
      cycle: row.repeat,
      sequence: row.groupOrder ?? idx,
      fieldValues,
    };
  });
}

export function dtoToSampleRows(
  dtos: readonly PbDtoSample[] | undefined,
  fields: readonly PbDtoFieldNameSetting[] | undefined
): SampleRow[] {
  if (!dtos) return [];
  const keyByFieldId = new Map<number, string>();
  fields?.forEach((f, idx) => {
    const id = f.baseFieldId ?? idx + 1;
    if (f.id) keyByFieldId.set(id, f.id);
  });

  return dtos.map((dto, idx) => {
    let concentration = '';
    let factor = 1;
    let cell = '1';
    const values: Record<string, string> = {};

    for (const fv of dto.fieldValues ?? []) {
      const key = fv.fieldKey ?? (fv.fieldId !== undefined ? keyByFieldId.get(fv.fieldId) : undefined);
      const val = fv.dataValue ?? '';
      if (!key) continue;
      if (key === 'concentration') {
        concentration = val;
      } else if (key === 'factor') {
        const parsed = Number(val);
        factor = Number.isFinite(parsed) ? parsed : 1;
      } else if (key === 'cell') {
        cell = val;
      } else {
        values[key] = val;
      }
    }

    const row: SampleRow = {
      id: dto.sampleId || `s_${idx + 1}`,
      sampleId: dto.name || `Sample_${idx + 1}`,
      type: DTO_TO_SAMPLE_TYPE[dto.sampleType ?? EnumSampleType.Sample] ?? 'Sample',
      concentration,
      factor,
      cell,
      status: DTO_TO_SAMPLE_STATUS[dto.status ?? EnumSampleStatus.Pending] ?? 'Pending',
      description: dto.description ?? '',
      comments: dto.comments ?? '',
      ...(dto.baseSampleId ? { groupId: dto.baseSampleId } : {}),
      ...(dto.sequence !== undefined ? { groupOrder: dto.sequence } : {}),
      ...(dto.cycle !== undefined ? { repeat: dto.cycle } : {}),
      ...(Object.keys(values).length > 0 ? { values } : {}),
    };
    return row;
  });
}

function buildOptionsDto(
  record: MethodRecord,
  passthrough?: Partial<PbDtoOptionsSetting>
): PbDtoOptionsSetting {
  const tf = record.tableFormat;
  return {
    ...passthrough,
    ordinateFormat: record.options.precisionMode === 'SigFigs' ? 0 : 1,
    decimalPlaces: record.options.decimalPlaces,
    significantFigures: record.options.sigFigs,
    interpolation: record.options.linearInterpolation ? 1 : 0,
    isAutoSampleName: tf.auto,
    baseSampleName: tf.prefix,
    preparationType: tf.prep,
    preparationParams: JSON.stringify(tf.volumes),
    isMustCompleteSampleTable: tf.mustComplete,
    sampleTableDesignType:
      tf.mode === 'Measurements'
        ? EnumTableDesignType.TdByMeasurements
        : EnumTableDesignType.TdByReplicates,
    sampleNumberOfReplicate: tf.replicates,
    isSampleSequenceBySample: tf.seq === 'BySample',
    isSampleCtrlAtStart: tf.ctrlStart,
    isSampleCtrlAtEnd: tf.ctrlEnd,
    isSampleCtrlEvery: tf.ctrlEvery !== null,
    sampleCtrlEvery: tf.ctrlEvery ?? undefined,
  };
}

function buildCorrectionDto(
  record: MethodRecord,
  passthrough?: Partial<PbDtoCorrectionInfoSetting>
): PbDtoCorrectionInfoSetting {
  const c = record.correction;
  const expiryHours = c.expireUnit === 'days' ? c.expireTime * 24 : c.expireTime;
  return {
    ...passthrough,
    collectionType: CORR_COLLECTION_TO_DTO[c.collectionType],
    isUseFullTBaseline: c.use100Baseline,
    isUseZeroTBaseline: c.use0Baseline,
    expirySetting: {
      isNeverExpire: c.neverExpire,
      expiryTime: expiryHours,
      timeUnit: EnumDataCollectionTimeUnit.Hour,
    },
  };
}

function buildQuantDto(record: MethodRecord): PbDtoQuantSetting {
  const q = record.quant;
  return {
    componentName: q.componentName,
    unit: q.unit,
    calculationSetting: {
      calibrationType: CAL_TYPE_TO_DTO[q.calibrationType],
      curveType: CURVE_TYPE_TO_DTO[q.curveType],
      forceZero: q.forceZero,
      factor: q.factor,
      slope: record.slope,
      intercept: record.intercept,
    },
    reCalibrationSetting: {
      forceRecalibration: q.forceRecalibration,
      mode: EnumReCalibrationMode.Interval,
      days: q.recalDays,
    },
    limitSetting: {
      correlation: q.checkR2,
      determinationCoefficientLimit: q.r2Limit,
      stdTolerance: q.checkStdTol,
      stdToleranceLimit: q.stdTolLimit,
      ctlSampTolerance: q.checkCtlTol,
      ctlSampToleranceLimit: q.ctlTolLimit,
      allowExtrapolation: q.allowExtrapolation,
    },
    sourceSetting: {
      isWaveLength: record.methodType === 'WavelengthQuant',
      ordinateMode: QUANT_ORD_TO_DTO[q.ordinateMode],
      baseline: BASELINE_TO_DTO[q.baselineMode],
      start: q.signalStart,
      end: q.signalEnd,
      basePoint1: q.basePoint1,
      basePoint2: q.basePoint2,
    },
  };
}

function buildRateDto(td: TimeDrive): PbDtoRateSetting {
  const isSlope = td.analysis === 'Slope';
  return {
    rateMode: RATE_MODE_TO_DTO[td.analysis],
    checkEnzyme: td.enzyme,
    component: isSlope ? td.enzymeName : td.substrateName,
    units: isSlope ? td.enzymeUnit : td.substrateUnit,
    slopeManualStart: td.start,
    slopeManualEnd: td.end,
    enzymeActivityFactor: td.factor,
    baseline: td.baseline,
    slopeBaseStart: td.baselineStart,
    slopeBaseEnd: td.baselineEnd,
    endPointMode: ENDPOINT_MODE_TO_DTO[td.endpoint],
    manualEndPoint: td.manual,
    baselineStart: td.baselineStart,
    baselineEnd: td.baselineEnd,
    molecularWeight: td.weight,
    molecularPathlength: td.path,
    molecularCoeff: td.extinction,
  };
}

function buildInstrumentDto(
  record: MethodRecord,
  passthrough?: Partial<PbDtoInstrumentSetting>
): PbDtoInstrumentSetting {
  const dc = record.dataCollection;
  const lampSetting = {
    isUVLamp: dc.isUVLamp,
    isVisibleLamp: dc.isVisibleLamp,
    lampChangeOverWavelength: dc.lampChangeOverWavelength,
  };
  const cycleSetting = {
    count: dc.cycleCount,
    isASAP: dc.cycleASAP,
    interval: dc.cycleInterval,
    timeUnit: TIME_UNIT_TO_DTO[dc.cycleTimeUnit],
  };

  const instrument: PbDtoInstrumentSetting = {
    ...passthrough,
    instrumentSubType: record.instrumentSubType,
    ...accessoriesToDto(record),
  };

  if (record.methodType === 'Scan' || record.methodType === 'ScanningQuant') {
    instrument.scanMP = {
      start: dc.start,
      end: dc.end,
      ordinateType: ORDINATE_TO_DTO[dc.ordinateType],
      scanSpeed: dc.scanSpeed,
      interval: dc.interval,
      slitWidth: dc.slitWidth,
      cycleSetting,
      lampSetting,
    };
  } else if (record.methodType === 'TimeDrive') {
    const td = record.timeDrive;
    instrument.timeDriveMP = {
      wavelength: dc.wavelengths[0] ?? 340,
      interval: td.interval,
      ordinateType: ORDINATE_TO_DTO[dc.ordinateType],
      duration: displayDuration(td),
      timeUnit: TIME_UNIT_TO_DTO[td.unit],
      slitWidth: dc.slitWidth,
      response: td.response,
      lampSetting,
    };
  } else {
    instrument.wavelengthProgramMP = {
      wavelengths: [...dc.wavelengths],
      ordinateType: ORDINATE_TO_DTO[dc.ordinateType],
      slitWidth: dc.slitWidth,
      cycleSetting,
      lampSetting,
    };
    if (record.methodType === 'ThermalDenaturation') {
      instrument.ramp = {
        isFastRamp: passthrough?.ramp?.isFastRamp ?? false,
        items: record.ramps.map((r) => ({
          start: r.start,
          end: r.end,
          interval: r.interval,
          errorRange: r.tolerance,
          rate: r.rate,
          holdTime: r.hold,
          waitTime: r.wait,
          cycles: r.cycles,
        })),
      };
    }
  }

  return instrument;
}

/**
 * Converts a Spectrum UV domain `MethodRecord` into a TouchUI `MethodDetailDto`.
 */
export function methodRecordToDto(
  record: MethodRecord,
  options: MethodEncodeOptions = {}
): MethodDetailDto {
  const pt = options.passthrough;
  const updatedAtMs = Date.parse(record.updatedAt);
  const nowMs = Number.isFinite(updatedAtMs) ? updatedAtMs : Date.now();

  const methodInfo: PbDtoMethod = {
    id: record.id,
    name: record.name,
    description: record.description,
    methodType: METHOD_TYPE_TO_DTO[record.methodType],
    instrumentType: pt?.methodInfo?.instrumentType ?? 'UV',
    status: METHOD_STATUS_TO_DTO[record.status],
    createdAt: pt?.methodInfo?.createdAt ?? nowMs,
    createdBy: pt?.methodInfo?.createdBy ?? record.updatedBy,
    updatedAt: nowMs,
    updatedBy: record.updatedBy,
    ownerId: pt?.methodInfo?.ownerId ?? 1,
    ownerName: pt?.methodInfo?.ownerName ?? record.updatedBy,
    fromMethodId: pt?.methodInfo?.fromMethodId,
    sopDocument: {
      name: record.sopTitle,
      path: pt?.methodInfo?.sopDocument?.path ?? '',
    },
    unlockCount: pt?.methodInfo?.unlockCount ?? 0,
    fromType: pt?.methodInfo?.fromType ?? EnumFromType.Default,
    revision: pt?.methodInfo?.revision ?? record.version,
    version: record.version,
    isFavorited: record.isFavorited,
    instrumentSubType: record.instrumentSubType,
    createdByIdentity: pt?.methodInfo?.createdByIdentity ?? record.updatedBy,
    updatedByIdentity: pt?.methodInfo?.updatedByIdentity ?? record.updatedBy,
    ownerOid: pt?.methodInfo?.ownerOid,
  };

  const fields = record.tableFormat.columns.map((c, idx) => columnToDto(c, idx));
  const methodSettings: PbDtoMethodSettings = {
    instrument: buildInstrumentDto(record, pt?.instrument),
    options: buildOptionsDto(record, pt?.options),
    preProcessChain: processChainToDto(record.preProcessChain, {
      filterDisabledSteps: options.filterDisabledSteps,
    }),
    postProcessChain: processChainToDto(record.postProcessChain, {
      filterDisabledSteps: options.filterDisabledSteps,
    }),
    output: {
      ...pt?.output,
      reportTemplate: {
        ...pt?.output?.reportTemplate,
        name: record.options.reportTemplate,
      },
      printFreq: PRINT_FREQ_TO_DTO[record.options.printFreq],
      databaseSetting: {
        isSaveToDatabase: record.options.saveToDb,
      },
    },
    quant:
      record.methodType === 'ScanningQuant' || record.methodType === 'WavelengthQuant'
        ? buildQuantDto(record)
        : undefined,
    rate: record.methodType === 'TimeDrive' ? buildRateDto(record.timeDrive) : undefined,
    correctionInfo: buildCorrectionDto(record, pt?.correctionInfo),
    fields,
    tables: [
      {
        tableFlag: EnumTableFlag.Sample,
        baseFieldIds: fields.map((f, idx) => f.baseFieldId ?? idx + 1),
      },
    ],
  };

  return {
    methodInfo,
    methodSettings,
    samples: sampleRowsToDto(record.samples, record.tableFormat.columns),
    calibration: pt?.calibration ?? null,
    revision: methodInfo.revision,
    folderId: pt?.numericFolderId,
    folderKey: record.folderId,
  };
}

/**
 * Converts a TouchUI `MethodDetailDto` into a Spectrum UV domain `MethodRecord`.
 */
export function dtoToMethodRecord(
  dto: MethodDetailDto,
  options: MethodDecodeOptions = {}
): MethodRecord {
  const existing = options.existing;
  const info = dto.methodInfo;
  const settings = dto.methodSettings ?? {};
  const inst = settings.instrument;

  const methodType: MethodType =
    DTO_TO_METHOD_TYPE[info.methodType] ?? existing?.methodType ?? 'Scan';
  const instrumentSubType = normalizeInstrumentSubType(
    inst?.instrumentSubType ?? info.instrumentSubType ?? existing?.instrumentSubType
  );
  const status: MethodStatus = DTO_TO_METHOD_STATUS[info.status] ?? existing?.status ?? 'Draft';

  const scanMP = inst?.scanMP;
  const tdMP = inst?.timeDriveMP;
  const wpMP = inst?.wavelengthProgramMP;
  const lamp = scanMP?.lampSetting ?? tdMP?.lampSetting ?? wpMP?.lampSetting;
  const cycle = scanMP?.cycleSetting ?? wpMP?.cycleSetting;
  const ordinateRaw = scanMP?.ordinateType ?? tdMP?.ordinateType ?? wpMP?.ordinateType;
  const cycleUnitRaw = DTO_TO_TIME_UNIT[cycle?.timeUnit ?? EnumDataCollectionTimeUnit.Second];

  const dataCollection: DataCollectionSettings = {
    start: scanMP?.start ?? existing?.dataCollection?.start ?? 200,
    end: scanMP?.end ?? existing?.dataCollection?.end ?? 400,
    ordinateType:
      ordinateRaw !== undefined
        ? (DTO_TO_ORDINATE[ordinateRaw] ?? 'Absorbance')
        : (existing?.dataCollection?.ordinateType ?? 'Absorbance'),
    slitWidth: scanMP?.slitWidth ?? tdMP?.slitWidth ?? wpMP?.slitWidth ?? existing?.dataCollection?.slitWidth ?? 1.0,
    scanSpeed: scanMP?.scanSpeed ?? existing?.dataCollection?.scanSpeed ?? 480,
    interval: scanMP?.interval ?? existing?.dataCollection?.interval ?? 1.0,
    isUVLamp: lamp?.isUVLamp ?? existing?.dataCollection?.isUVLamp ?? true,
    isVisibleLamp: lamp?.isVisibleLamp ?? existing?.dataCollection?.isVisibleLamp ?? true,
    lampChangeOverWavelength:
      lamp?.lampChangeOverWavelength ?? existing?.dataCollection?.lampChangeOverWavelength ?? 319.2,
    cycleCount: cycle?.count ?? existing?.dataCollection?.cycleCount ?? 1,
    cycleASAP: cycle?.isASAP ?? existing?.dataCollection?.cycleASAP ?? true,
    cycleInterval: cycle?.interval ?? existing?.dataCollection?.cycleInterval ?? 10,
    cycleTimeUnit: cycleUnitRaw === 'min' ? 'min' : 's',
    wavelengths: wpMP?.wavelengths?.length
      ? [...wpMP.wavelengths]
      : tdMP?.wavelength !== undefined
        ? [tdMP.wavelength]
        : (existing?.dataCollection?.wavelengths ?? [260, 280, 320]),
  };

  const tdUnit = DTO_TO_TIME_UNIT[tdMP?.timeUnit ?? EnumDataCollectionTimeUnit.Second] ?? 's';
  const durationSeconds =
    tdMP?.duration !== undefined
      ? tdMP.duration * secondsPerUnit[tdUnit]
      : (existing?.timeDrive?.durationSeconds ?? 600);
  const rate = settings.rate;
  const analysis =
    rate?.rateMode !== undefined
      ? (DTO_TO_RATE_MODE[rate.rateMode] ?? 'Slope')
      : (existing?.timeDrive?.analysis ?? 'Slope');

  const timeDrive: TimeDrive = {
    durationSeconds,
    unit: tdMP?.timeUnit !== undefined ? tdUnit : (existing?.timeDrive?.unit ?? 's'),
    interval: tdMP?.interval ?? existing?.timeDrive?.interval ?? 10,
    response: tdMP?.response ?? existing?.timeDrive?.response ?? 0.5,
    analysis,
    endpoint:
      rate?.endPointMode !== undefined
        ? (DTO_TO_ENDPOINT_MODE[rate.endPointMode] ?? 'Automatic')
        : (existing?.timeDrive?.endpoint ?? 'Automatic'),
    start: rate?.slopeManualStart ?? existing?.timeDrive?.start ?? 0,
    end: rate?.slopeManualEnd ?? existing?.timeDrive?.end ?? 60,
    manual: rate?.manualEndPoint ?? existing?.timeDrive?.manual ?? 60,
    baseline: rate?.baseline ?? existing?.timeDrive?.baseline ?? false,
    baselineStart:
      (analysis === 'Slope' ? rate?.slopeBaseStart : rate?.baselineStart) ??
      existing?.timeDrive?.baselineStart ??
      0,
    baselineEnd:
      (analysis === 'Slope' ? rate?.slopeBaseEnd : rate?.baselineEnd) ??
      existing?.timeDrive?.baselineEnd ??
      10,
    enzyme: rate?.checkEnzyme ?? existing?.timeDrive?.enzyme ?? false,
    factor: rate?.enzymeActivityFactor ?? existing?.timeDrive?.factor ?? 1,
    enzymeName:
      (analysis === 'Slope' ? rate?.component : undefined) ??
      existing?.timeDrive?.enzymeName ??
      'Enzyme',
    enzymeUnit:
      (analysis === 'Slope' ? rate?.units : undefined) ??
      existing?.timeDrive?.enzymeUnit ??
      'U/L',
    substrate:
      analysis === 'Endpoint' && Boolean(rate?.molecularWeight)
        ? true
        : (existing?.timeDrive?.substrate ?? false),
    substrateName:
      (analysis === 'Endpoint' ? rate?.component : undefined) ??
      existing?.timeDrive?.substrateName ??
      'Substrate',
    substrateUnit:
      (analysis === 'Endpoint' ? rate?.units : undefined) ??
      existing?.timeDrive?.substrateUnit ??
      'mg/L',
    weight: rate?.molecularWeight ?? existing?.timeDrive?.weight ?? 1,
    path: rate?.molecularPathlength ?? existing?.timeDrive?.path ?? 1,
    extinction: rate?.molecularCoeff ?? existing?.timeDrive?.extinction ?? 1,
  };

  const ramps: Ramp[] = inst?.ramp?.items?.length
    ? inst.ramp.items.map((item) => ({
        start: item.start ?? 25,
        end: item.end ?? 95,
        interval: item.interval ?? 1,
        tolerance: item.errorRange ?? 0.2,
        rate: item.rate ?? 1,
        hold: item.holdTime ?? 0,
        wait: item.waitTime ?? 0,
        cycles: item.cycles ?? 1,
      }))
    : (existing?.ramps ?? [
        { start: 25, end: 95, interval: 1, tolerance: 0.2, rate: 1, hold: 0, wait: 0, cycles: 1 },
      ]);

  const q = settings.quant;
  const quant: QuantSettings = {
    componentName: q?.componentName ?? existing?.quant?.componentName ?? 'Analyte',
    unit: q?.unit ?? existing?.quant?.unit ?? 'mg/L',
    ordinateMode:
      q?.sourceSetting?.ordinateMode !== undefined
        ? (DTO_TO_QUANT_ORD[q.sourceSetting.ordinateMode] ?? 'PeakHeight')
        : (existing?.quant?.ordinateMode ?? 'PeakHeight'),
    signalStart: q?.sourceSetting?.start ?? existing?.quant?.signalStart ?? 255,
    signalEnd: q?.sourceSetting?.end ?? existing?.quant?.signalEnd ?? 265,
    baselineMode:
      q?.sourceSetting?.baseline !== undefined
        ? (DTO_TO_BASELINE[q.sourceSetting.baseline] ?? 'TwoPoint')
        : (existing?.quant?.baselineMode ?? 'TwoPoint'),
    basePoint1: q?.sourceSetting?.basePoint1 ?? existing?.quant?.basePoint1 ?? 230,
    basePoint2: q?.sourceSetting?.basePoint2 ?? existing?.quant?.basePoint2 ?? 320,
    calibrationType:
      q?.calculationSetting?.calibrationType !== undefined
        ? (DTO_TO_CAL_TYPE[q.calculationSetting.calibrationType] ?? 'MultiStandard')
        : (existing?.quant?.calibrationType ?? 'MultiStandard'),
    curveType:
      q?.calculationSetting?.curveType !== undefined
        ? (DTO_TO_CURVE_TYPE[q.calculationSetting.curveType] ?? 'Linear')
        : (existing?.quant?.curveType ?? 'Linear'),
    forceZero: q?.calculationSetting?.forceZero ?? existing?.quant?.forceZero ?? false,
    factor: q?.calculationSetting?.factor ?? existing?.quant?.factor ?? 1.0,
    forceRecalibration:
      q?.reCalibrationSetting?.forceRecalibration ?? existing?.quant?.forceRecalibration ?? true,
    recalDays: q?.reCalibrationSetting?.days ?? existing?.quant?.recalDays ?? 7,
    checkR2: q?.limitSetting?.correlation ?? existing?.quant?.checkR2 ?? true,
    r2Limit: q?.limitSetting?.determinationCoefficientLimit ?? existing?.quant?.r2Limit ?? 0.995,
    checkStdTol: q?.limitSetting?.stdTolerance ?? existing?.quant?.checkStdTol ?? true,
    stdTolLimit: q?.limitSetting?.stdToleranceLimit ?? existing?.quant?.stdTolLimit ?? 5.0,
    checkCtlTol: q?.limitSetting?.ctlSampTolerance ?? existing?.quant?.checkCtlTol ?? true,
    ctlTolLimit: q?.limitSetting?.ctlSampToleranceLimit ?? existing?.quant?.ctlTolLimit ?? 10.0,
    allowExtrapolation:
      q?.limitSetting?.allowExtrapolation ?? existing?.quant?.allowExtrapolation ?? false,
  };

  const corr = settings.correctionInfo;
  const rawExpiry = corr?.expirySetting?.expiryTime ?? 8;
  const hintedExpireUnit = options.passthrough?.correctionExpireUnit;
  const useDays =
    hintedExpireUnit === 'days' ||
    (hintedExpireUnit === undefined && rawExpiry >= 24 && rawExpiry % 24 === 0);

  const correction: MethodRecord['correction'] = {
    collectionType:
      corr?.collectionType !== undefined
        ? (DTO_TO_CORR_COLLECTION[corr.collectionType] ?? 'AlwaysTaskStart')
        : (existing?.correction?.collectionType ?? 'AlwaysTaskStart'),
    use100Baseline: corr?.isUseFullTBaseline ?? existing?.correction?.use100Baseline ?? true,
    use0Baseline: corr?.isUseZeroTBaseline ?? existing?.correction?.use0Baseline ?? false,
    neverExpire: corr?.expirySetting?.isNeverExpire ?? existing?.correction?.neverExpire ?? false,
    expireTime: useDays ? Math.max(1, Math.round(rawExpiry / 24)) : Math.max(1, rawExpiry),
    expireUnit: useDays ? 'days' : 'hours',
  };

  const opt = settings.options;
  const baseFormat = existing?.tableFormat ?? defaultFormat(methodType);
  let parsedVolumes: Record<string, number> = baseFormat.volumes;
  if (opt?.preparationParams) {
    try {
      const v = JSON.parse(opt.preparationParams) as Record<string, number>;
      if (v && typeof v === 'object') parsedVolumes = v;
    } catch {
      // Ignore malformed preparationParams JSON.
    }
  }

  const columns = settings.fields?.length
    ? settings.fields.map((f, idx) => dtoToColumn(f, idx))
    : baseFormat.columns;

  const tableFormat: TableFormat = {
    auto: opt?.isAutoSampleName ?? baseFormat.auto,
    prefix: opt?.baseSampleName ?? baseFormat.prefix,
    prep: (opt?.preparationType as TableFormat['prep']) ?? baseFormat.prep,
    volumes: parsedVolumes,
    mustComplete: opt?.isMustCompleteSampleTable ?? baseFormat.mustComplete,
    mode:
      opt?.sampleTableDesignType === EnumTableDesignType.TdByMeasurements
        ? 'Measurements'
        : 'Replicates',
    replicates: opt?.sampleNumberOfReplicate ?? baseFormat.replicates,
    seq: opt?.isSampleSequenceBySample === false ? 'ByReplicate' : 'BySample',
    ctrlStart: opt?.isSampleCtrlAtStart ?? baseFormat.ctrlStart,
    ctrlEnd: opt?.isSampleCtrlAtEnd ?? baseFormat.ctrlEnd,
    ctrlEvery: opt?.isSampleCtrlEvery ? (opt.sampleCtrlEvery ?? 5) : null,
    columns,
  };

  const out = settings.output;
  const recordOptions: MethodRecord['options'] = {
    precisionMode: opt?.ordinateFormat === 0 ? 'SigFigs' : 'Decimal',
    decimalPlaces: opt?.decimalPlaces ?? existing?.options?.decimalPlaces ?? 4,
    sigFigs: opt?.significantFigures ?? existing?.options?.sigFigs ?? 4,
    linearInterpolation:
      opt?.interpolation !== undefined
        ? opt.interpolation !== 0
        : (existing?.options?.linearInterpolation ?? true),
    reportTemplate:
      out?.reportTemplate?.name ?? existing?.options?.reportTemplate ?? 'Standard_Quant_Report_v2',
    printFreq:
      out?.printFreq !== undefined
        ? (DTO_TO_PRINT_FREQ[out.printFreq] ?? 'WhenTaskCompleted')
        : (existing?.options?.printFreq ?? 'WhenTaskCompleted'),
    saveToDb: out?.databaseSetting?.isSaveToDatabase ?? existing?.options?.saveToDb ?? true,
  };

  const record: MethodRecord = {
    id: info.id,
    name: info.name,
    description: info.description ?? '',
    folderId: dto.folderKey ?? existing?.folderId ?? (dto.folderId ? `f_${dto.folderId}` : 'f_qc'),
    methodType,
    instrumentSubType,
    status,
    version: info.version || 1,
    isFavorited: Boolean(info.isFavorited),
    updatedBy: info.updatedBy || 'Dr. Lin',
    updatedAt: Number.isFinite(info.updatedAt)
      ? new Date(info.updatedAt).toISOString()
      : (existing?.updatedAt ?? new Date().toISOString()),
    isNew: existing?.isNew ?? false,
    dirty: existing?.dirty ?? false,
    dataCollection,
    timeDrive,
    ramps,
    standardLevel: existing?.standardLevel,
    responses: existing?.responses ?? {},
    slope: q?.calculationSetting?.slope ?? existing?.slope ?? 1,
    intercept: q?.calculationSetting?.intercept ?? existing?.intercept ?? 0,
    quant,
    correction,
    accessories: dtoToAccessories(inst, existing?.accessories),
    tableFormat,
    samples: dtoToSampleRows(dto.samples, settings.fields),
    preProcessChain: dtoToProcessChain(settings.preProcessChain, 'pre'),
    postProcessChain: dtoToProcessChain(settings.postProcessChain, 'post'),
    options: recordOptions,
    sopTitle: info.sopDocument?.name ?? existing?.sopTitle ?? '',
  };

  syncAccessories(record);
  syncEquationColumns(record);
  return record;
}

/**
 * Builds a TouchUI `ProcessTaskReq` payload with disabled processing steps excluded.
 */
export function buildProcessTaskRequest(record: MethodRecord): ProcessTaskReqDto {
  const detail = methodRecordToDto(record, { filterDisabledSteps: true });
  return {
    preProcessChain: detail.methodSettings.preProcessChain ?? [],
    postProcessChain: detail.methodSettings.postProcessChain ?? [],
    fields: detail.methodSettings.fields ?? [],
    correctionInfo: detail.methodSettings.correctionInfo,
    quant: detail.methodSettings.quant,
    rate: detail.methodSettings.rate,
    output: detail.methodSettings.output,
    samples: detail.samples,
    options: detail.methodSettings.options,
  };
}
