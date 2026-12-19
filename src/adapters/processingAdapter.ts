import {
  EnumAbscissaUnit,
  EnumActionType,
  EnumArithmeticOperator,
  EnumConditionOperator,
  EnumDecimalMode,
  EnumDisplayType,
  EnumFontStyle,
  EnumNormalizeFlag,
  EnumNormalizeZeroPoint,
  EnumOrdinateUnit,
  EnumProcessingType,
  EnumSmoothType,
  EnumTableFlag,
  type PbDtoActionSetting,
  type PbDtoArithmeticSetting,
  type PbDtoCondition,
  type PbDtoConvertXSetting,
  type PbDtoConvertYSetting,
  type PbDtoDecimalSetting,
  type PbDtoDerivativeSetting,
  type PbDtoDifferenceSetting,
  type PbDtoEquationSetting,
  type PbDtoFontInfoSetting,
  type PbDtoInterpolateSetting,
  type PbDtoNormalizeSetting,
  type PbDtoPeakTableSetting,
  type PbDtoProcessChainSetting,
  type PbDtoSmoothSetting,
  type PbDtoSpectrumWrapper,
} from '@/contracts';
import type {
  AbscissaUnit,
  ArithmeticOperator,
  ConditionAction,
  ConditionActionType,
  ConditionOperator,
  DecimalFormat,
  EquationTargetTable,
  NormalizeFlag,
  NormalizeZeroPoint,
  PeakDisplayType,
  ProcessOrdinateUnit,
  ProcessStep,
  SmoothAlgorithm,
  SpectrumRef,
} from '@/schemas/processingSchema';

export interface ProcessChainEncodeOptions {
  /** When true, omits disabled steps (used when building backend execution payloads). */
  filterDisabledSteps?: boolean;
}

export interface ProcessStepPassthrough {
  fontInfo?: PbDtoFontInfoSetting;
  equationId?: number;
  fieldId?: number;
  spectrumDataByRefId?: Record<string, string>;
}

const SMOOTH_TO_DTO: Record<SmoothAlgorithm, EnumSmoothType> = {
  BlockAverage: EnumSmoothType.BlockAverage,
  Triangular: EnumSmoothType.Triangular,
  SavitzkyGolay: EnumSmoothType.SavitzkyGolay,
};

const DTO_TO_SMOOTH: Record<number, SmoothAlgorithm> = {
  [EnumSmoothType.BlockAverage]: 'BlockAverage',
  [EnumSmoothType.Triangular]: 'Triangular',
  [EnumSmoothType.SavitzkyGolay]: 'SavitzkyGolay',
};

const ARITHMETIC_TO_DTO: Record<ArithmeticOperator, EnumArithmeticOperator> = {
  '+': EnumArithmeticOperator.Add,
  '-': EnumArithmeticOperator.Subtract,
  '*': EnumArithmeticOperator.Multiply,
  '/': EnumArithmeticOperator.Divide,
  log: EnumArithmeticOperator.LG,
  ln: EnumArithmeticOperator.LN,
  sqr: EnumArithmeticOperator.SQR,
  sqrt: EnumArithmeticOperator.SQRT,
};

const DTO_TO_ARITHMETIC: Record<number, ArithmeticOperator> = {
  [EnumArithmeticOperator.Add]: '+',
  [EnumArithmeticOperator.Subtract]: '-',
  [EnumArithmeticOperator.Multiply]: '*',
  [EnumArithmeticOperator.Divide]: '/',
  [EnumArithmeticOperator.LG]: 'log',
  [EnumArithmeticOperator.LN]: 'ln',
  [EnumArithmeticOperator.SQR]: 'sqr',
  [EnumArithmeticOperator.SQRT]: 'sqrt',
};

const ABSCISSA_TO_DTO: Record<AbscissaUnit, EnumAbscissaUnit> = {
  'cm-1': EnumAbscissaUnit.SP16CmMinus1,
  nm: EnumAbscissaUnit.SP16Nanometre,
  um: EnumAbscissaUnit.SP16Micron,
  min: EnumAbscissaUnit.SP16Minute,
  s: EnumAbscissaUnit.SP16Second,
  h: EnumAbscissaUnit.SP16Hour,
  C: EnumAbscissaUnit.Temperature,
  A: EnumAbscissaUnit.Angstrom,
};

const DTO_TO_ABSCISSA: Record<number, AbscissaUnit> = {
  [EnumAbscissaUnit.SP16CmMinus1]: 'cm-1',
  [EnumAbscissaUnit.SP16Nanometre]: 'nm',
  [EnumAbscissaUnit.SP16Micron]: 'um',
  [EnumAbscissaUnit.SP16Minute]: 'min',
  [EnumAbscissaUnit.SP16Second]: 's',
  [EnumAbscissaUnit.SP16Hour]: 'h',
  [EnumAbscissaUnit.Temperature]: 'C',
  [EnumAbscissaUnit.Angstrom]: 'A',
};

const ORDINATE_TO_DTO: Record<ProcessOrdinateUnit, EnumOrdinateUnit> = {
  Unknown: EnumOrdinateUnit.UnitTypeUnknown,
  A: EnumOrdinateUnit.SP16Absorbance,
  '%T': EnumOrdinateUnit.SP16PercentTransmittance,
  '%R': EnumOrdinateUnit.SP16PercentReflectance,
  'K-M': EnumOrdinateUnit.SP16KubelkaMunk,
  Energy: EnumOrdinateUnit.SP16Energy,
  'log(1/R)': EnumOrdinateUnit.SP16LogOf1DivReflectance,
};

const DTO_TO_ORDINATE: Record<number, ProcessOrdinateUnit> = {
  [EnumOrdinateUnit.UnitTypeUnknown]: 'Unknown',
  [EnumOrdinateUnit.SP16Absorbance]: 'A',
  [EnumOrdinateUnit.SP16PercentTransmittance]: '%T',
  [EnumOrdinateUnit.SP16PercentReflectance]: '%R',
  [EnumOrdinateUnit.SP16KubelkaMunk]: 'K-M',
  [EnumOrdinateUnit.SP16Energy]: 'Energy',
  [EnumOrdinateUnit.SP16LogOf1DivReflectance]: 'log(1/R)',
};

const NORM_FLAG_TO_DTO: Record<NormalizeFlag, EnumNormalizeFlag> = {
  MaximumOrdinate: EnumNormalizeFlag.MaximumOrdinate,
  AbscissaPoint: EnumNormalizeFlag.AbscrissaPoint,
};

const DTO_TO_NORM_FLAG: Record<number, NormalizeFlag> = {
  [EnumNormalizeFlag.MaximumOrdinate]: 'MaximumOrdinate',
  [EnumNormalizeFlag.AbscrissaPoint]: 'AbscissaPoint',
};

const NORM_ZERO_TO_DTO: Record<NormalizeZeroPoint, EnumNormalizeZeroPoint> = {
  Off: EnumNormalizeZeroPoint.Off,
  Autozero: EnumNormalizeZeroPoint.Autozero,
  Manualzero: EnumNormalizeZeroPoint.Manualzero,
};

const DTO_TO_NORM_ZERO: Record<number, NormalizeZeroPoint> = {
  [EnumNormalizeZeroPoint.Off]: 'Off',
  [EnumNormalizeZeroPoint.Autozero]: 'Autozero',
  [EnumNormalizeZeroPoint.Manualzero]: 'Manualzero',
};

const DISPLAY_TYPE_TO_DTO: Record<PeakDisplayType, EnumDisplayType> = {
  AllPeaks: EnumDisplayType.AllPeaks,
  TopX: EnumDisplayType.TopX,
};

const DTO_TO_DISPLAY_TYPE: Record<number, PeakDisplayType> = {
  [EnumDisplayType.AllPeaks]: 'AllPeaks',
  [EnumDisplayType.TopX]: 'TopX',
};

const CONDITION_OP_TO_DTO: Record<ConditionOperator, EnumConditionOperator> = {
  '<>': EnumConditionOperator.NotEQ,
  '<=': EnumConditionOperator.LTEQ,
  '>=': EnumConditionOperator.GTEQ,
  '<': EnumConditionOperator.Less,
  '>': EnumConditionOperator.GT,
  '=': EnumConditionOperator.EQL,
  NotBetween: EnumConditionOperator.NotBetween,
  Between: EnumConditionOperator.Between,
};

const DTO_TO_CONDITION_OP: Record<number, ConditionOperator> = {
  [EnumConditionOperator.NotEQ]: '<>',
  [EnumConditionOperator.LTEQ]: '<=',
  [EnumConditionOperator.GTEQ]: '>=',
  [EnumConditionOperator.Less]: '<',
  [EnumConditionOperator.GT]: '>',
  [EnumConditionOperator.EQL]: '=',
  [EnumConditionOperator.NotBetween]: 'NotBetween',
  [EnumConditionOperator.Between]: 'Between',
};

const ACTION_TYPE_TO_DTO: Record<ConditionActionType, EnumActionType> = {
  None: EnumActionType.None,
  ReplaceWithText: EnumActionType.ReplaceWithText,
  AddText: EnumActionType.AddText,
  StyleChangeOnly: EnumActionType.StyleChangeOnly,
};

const DTO_TO_ACTION_TYPE: Record<number, ConditionActionType> = {
  [EnumActionType.None]: 'None',
  [EnumActionType.ReplaceWithText]: 'ReplaceWithText',
  [EnumActionType.AddText]: 'AddText',
  [EnumActionType.StyleChangeOnly]: 'StyleChangeOnly',
};

const TARGET_TABLE_TO_DTO: Partial<Record<EquationTargetTable, EnumTableFlag>> = {
  Sample: EnumTableFlag.Sample,
  Standard: EnumTableFlag.Standard,
  SampleReplicate: EnumTableFlag.SampleReplicate,
  StandardReplicate: EnumTableFlag.StandardReplicate,
  SampleResult: EnumTableFlag.SampleResult,
  StandardResult: EnumTableFlag.StandardResult,
  SampleCustom: EnumTableFlag.SampleCustom,
  StandardCustom: EnumTableFlag.StandardCustom,
};

const DTO_TO_TARGET_TABLE: Record<number, EquationTargetTable> = {
  [EnumTableFlag.Sample]: 'Sample',
  [EnumTableFlag.Standard]: 'Standard',
  [EnumTableFlag.SampleReplicate]: 'SampleReplicate',
  [EnumTableFlag.StandardReplicate]: 'StandardReplicate',
  [EnumTableFlag.SampleResult]: 'SampleResult',
  [EnumTableFlag.StandardResult]: 'StandardResult',
  [EnumTableFlag.SampleCustom]: 'SampleCustom',
  [EnumTableFlag.StandardCustom]: 'StandardCustom',
};

// Semantic fill tones mapped to TouchUI ARGB (#ffRRGGBB) values and back.
const TONE_TO_ARGB: Record<string, string> = {
  positive: '#ffe7f5ee',
  information: '#ffe8f1fa',
  caution: '#fffdf3e3',
  negative: '#fffdecec',
  neutral: '#ffeef1f6',
};

const ARGB_TO_TONE: Record<string, string> = Object.fromEntries(
  Object.entries(TONE_TO_ARGB).map(([tone, argb]) => [argb.toLowerCase(), tone])
);

const DEFAULT_FONT_INFO: PbDtoFontInfoSetting = {
  id: 0,
  name: 'Noto Sans SC',
  style: EnumFontStyle.Regular,
  size: 12,
  color: '#ff20242d',
};

function decimalToDto(d: DecimalFormat): PbDtoDecimalSetting {
  return {
    decimalMode:
      d.mode === 'SignificantFigure'
        ? EnumDecimalMode.SignificantFigure
        : EnumDecimalMode.DecimalPlace,
    significantFigure: d.significantFigure,
    decimalPlace: d.decimalPlace,
  };
}

function dtoToDecimal(d?: PbDtoDecimalSetting): DecimalFormat {
  return {
    mode:
      d?.decimalMode === EnumDecimalMode.SignificantFigure
        ? 'SignificantFigure'
        : 'DecimalPlace',
    significantFigure: d?.significantFigure ?? 4,
    decimalPlace: d?.decimalPlace ?? 4,
  };
}

function fillToneToArgb(fillColor: string): string {
  const trimmed = fillColor.trim();
  if (!trimmed) return '';
  if (trimmed in TONE_TO_ARGB) return TONE_TO_ARGB[trimmed];
  if (/^#[0-9a-f]{6}$/i.test(trimmed)) return `#ff${trimmed.slice(1).toLowerCase()}`;
  return trimmed;
}

function argbToFillTone(argb?: string): string {
  const trimmed = (argb ?? '').trim();
  if (!trimmed) return '';
  const lower = trimmed.toLowerCase();
  if (lower in ARGB_TO_TONE) return ARGB_TO_TONE[lower];
  return trimmed;
}

function encodeSpectrumRef(
  refId: string,
  name: string,
  source?: SpectrumRef['source'],
  passthroughData?: string
): PbDtoSpectrumWrapper {
  const numeric = /^\d+$/.test(refId) ? Number(refId) : 0;
  // Preserve non-numeric local ref IDs and display metadata inside spectrumData envelope when no binary payload exists.
  const spectrumData =
    passthroughData ??
    JSON.stringify({
      refId,
      name,
      source: source ?? 'SavedTask',
    });
  return {
    spectrumId: numeric,
    spectrumData,
  };
}

function decodeSpectrumRef(wrapper?: PbDtoSpectrumWrapper, fallbackName = ''): SpectrumRef | null {
  if (!wrapper) return null;
  let parsedRefId: string | undefined;
  let parsedName: string | undefined;
  let parsedSource: SpectrumRef['source'] | undefined;
  if (wrapper.spectrumData) {
    try {
      const meta = JSON.parse(wrapper.spectrumData) as {
        refId?: string;
        name?: string;
        source?: SpectrumRef['source'];
      };
      parsedRefId = meta.refId;
      parsedName = meta.name;
      parsedSource = meta.source;
    } catch {
      // Raw backend spectrumData payload; keep numeric spectrumId.
    }
  }
  const spectrumId = parsedRefId ?? String(wrapper.spectrumId);
  return {
    spectrumId,
    name: parsedName ?? (fallbackName || `Spectrum_${wrapper.spectrumId}`),
    source: parsedSource,
  };
}

function actionToDto(action: ConditionAction, fontInfo?: PbDtoFontInfoSetting): PbDtoActionSetting {
  return {
    actionType: ACTION_TYPE_TO_DTO[action.actionType],
    extra: action.extra,
    applyToRow: action.applyToRow,
    fillColor: fillToneToArgb(action.fillColor),
    ...(fontInfo ? { fontInfo } : {}),
  };
}

function dtoToAction(dto?: PbDtoActionSetting): ConditionAction {
  return {
    actionType: DTO_TO_ACTION_TYPE[dto?.actionType ?? EnumActionType.None] ?? 'None',
    extra: dto?.extra ?? '',
    applyToRow: Boolean(dto?.applyToRow),
    fillColor: argbToFillTone(dto?.fillColor),
  };
}

function parseNumericId(id: string, fallback: number): number {
  const match = /(\d+)/.exec(id);
  return match ? Number(match[1]) : fallback;
}

export function processStepToDto(
  step: ProcessStep,
  passthrough?: ProcessStepPassthrough,
  fallbackIndex = 0
): PbDtoProcessChainSetting {
  switch (step.type) {
    case 'Smooth': {
      const smooth: PbDtoSmoothSetting = {
        smoothType: SMOOTH_TO_DTO[step.params.smoothType],
        width: step.params.width,
        overRange: step.params.overRange,
        start: step.params.start,
        end: step.params.end,
        processingType: EnumProcessingType.Smooth,
      };
      return { smooth };
    }
    case 'Derivative': {
      const derivative: PbDtoDerivativeSetting = {
        order: step.params.order,
        width: step.params.width,
        type: step.params.method === 'SimpleDifference' ? 1 : 0,
        processingType: EnumProcessingType.Derivative,
      };
      return { derivative };
    }
    case 'Normalize': {
      const normalize: PbDtoNormalizeSetting = {
        value: step.params.value,
        flag: NORM_FLAG_TO_DTO[step.params.flag],
        start: step.params.start,
        end: step.params.end,
        abscissaPoint: step.params.abscissaPoint,
        zeroPoint: NORM_ZERO_TO_DTO[step.params.zeroPoint],
        manualVal: step.params.manualVal,
        processingType: EnumProcessingType.Normalize,
      };
      return { normalize };
    }
    case 'Arithmetic': {
      const arithmetic: PbDtoArithmeticSetting = {
        operater: ARITHMETIC_TO_DTO[step.params.operator],
        hasParameter: step.params.hasParameter,
        parameter: step.params.parameter ?? undefined,
        referenceName: step.params.referenceName || undefined,
        referenceSpectrum: step.params.referenceId
          ? encodeSpectrumRef(
              step.params.referenceId,
              step.params.referenceName,
              undefined,
              passthrough?.spectrumDataByRefId?.[step.params.referenceId]
            )
          : undefined,
        processingType: EnumProcessingType.Arithmetic,
      };
      return { arithmetic };
    }
    case 'Difference': {
      const difference: PbDtoDifferenceSetting = {
        referenceName: step.params.referenceName || undefined,
        referenceSpectrum: step.params.referenceId
          ? encodeSpectrumRef(
              step.params.referenceId,
              step.params.referenceName,
              undefined,
              passthrough?.spectrumDataByRefId?.[step.params.referenceId]
            )
          : undefined,
        autoFactor: step.params.autoFactor,
        factor: step.params.factor ?? undefined,
        processingType: EnumProcessingType.Difference,
      };
      return { difference };
    }
    case 'ConvertX': {
      const convertX: PbDtoConvertXSetting = {
        abscissa: ABSCISSA_TO_DTO[step.params.abscissa],
        delta: step.params.delta,
        processingType: EnumProcessingType.ConvertX,
      };
      return { convertX };
    }
    case 'ConvertY': {
      const convertY: PbDtoConvertYSetting = {
        ordinate: ORDINATE_TO_DTO[step.params.ordinate],
        processingType: EnumProcessingType.ConvertY,
      };
      return { convertY };
    }
    case 'Interpolate': {
      const interpolate: PbDtoInterpolateSetting = {
        start: step.params.start,
        end: step.params.end,
        delta: step.params.delta,
        processingType: EnumProcessingType.Interpolate,
      };
      return { interpolate };
    }
    case 'PeakTable': {
      const peakTable: PbDtoPeakTableSetting = {
        ordinate: ORDINATE_TO_DTO[step.params.ordinate],
        thresholdA: step.params.thresholdA,
        thresholdT: step.params.thresholdT,
        start: step.params.start,
        end: step.params.end,
        peaks: step.params.peaks,
        bases: step.params.bases,
        displayType: DISPLAY_TYPE_TO_DTO[step.params.displayType],
        topXPeaks: step.params.topXPeaks,
        actualDataPoint: step.params.actualDataPoint,
        font: passthrough?.fontInfo ?? DEFAULT_FONT_INFO,
        abscissaDS: decimalToDto(step.params.abscissaDS),
        ordinateDS: decimalToDto(step.params.ordinateDS),
        processingType: EnumProcessingType.PeakTable,
      };
      return { peakTable };
    }
    case 'Equation': {
      const fontInfo: PbDtoFontInfoSetting = {
        ...(passthrough?.fontInfo ?? DEFAULT_FONT_INFO),
        color: step.params.equationResult.color || DEFAULT_FONT_INFO.color,
      };
      const condition: PbDtoCondition = {
        condition: step.params.condition.condition,
        operator: CONDITION_OP_TO_DTO[step.params.condition.operator],
        value1: step.params.condition.value1,
        value2: step.params.condition.value2,
        trueAction: actionToDto(step.params.condition.trueAction),
        falseAction: actionToDto(step.params.condition.falseAction),
      };
      const equation: PbDtoEquationSetting = {
        id: passthrough?.equationId ?? parseNumericId(step.id, fallbackIndex + 1),
        name: step.params.name || step.name,
        content: step.params.content,
        variableName: step.params.variableName,
        condition,
        spectra: step.params.spectra.map((ref) =>
          encodeSpectrumRef(
            ref.spectrumId,
            ref.name,
            ref.source,
            passthrough?.spectrumDataByRefId?.[ref.spectrumId]
          )
        ),
        equationResult: {
          columnName: step.params.equationResult.columnName,
          unit: step.params.equationResult.unit,
          fontInfo,
          decimalSetting: decimalToDto(step.params.equationResult.decimalSetting),
        },
        fieldId: passthrough?.fieldId,
        tableFlag: TARGET_TABLE_TO_DTO[step.params.targetTable],
        processingType: EnumProcessingType.Equation,
      };
      return { equation };
    }
  }
}

export function dtoToProcessStep(
  dto: PbDtoProcessChainSetting,
  index = 0,
  idPrefix = 'step'
): ProcessStep | null {
  const id = `${idPrefix}_${index + 1}`;

  if (dto.smooth) {
    const s = dto.smooth;
    return {
      id,
      type: 'Smooth',
      name: 'Smooth',
      enabled: true,
      params: {
        smoothType: DTO_TO_SMOOTH[s.smoothType] ?? 'SavitzkyGolay',
        width: s.width,
        overRange: s.overRange,
        start: s.start,
        end: s.end,
      },
    };
  }

  if (dto.derivative) {
    const d = dto.derivative;
    const clampedOrder = Math.min(4, Math.max(1, Math.round(d.order))) as 1 | 2 | 3 | 4;
    return {
      id,
      type: 'Derivative',
      name: 'Derivative',
      enabled: true,
      params: {
        order: clampedOrder,
        width: d.width,
        method: d.type === 1 ? 'SimpleDifference' : 'SavitzkyGolay',
      },
    };
  }

  if (dto.normalize) {
    const n = dto.normalize;
    return {
      id,
      type: 'Normalize',
      name: 'Normalize',
      enabled: true,
      params: {
        value: n.value,
        flag: DTO_TO_NORM_FLAG[n.flag] ?? 'MaximumOrdinate',
        start: n.start,
        end: n.end,
        abscissaPoint: n.abscissaPoint,
        zeroPoint: DTO_TO_NORM_ZERO[n.zeroPoint] ?? 'Off',
        manualVal: n.manualVal,
      },
    };
  }

  if (dto.arithmetic) {
    const a = dto.arithmetic;
    const ref = decodeSpectrumRef(a.referenceSpectrum, a.referenceName);
    return {
      id,
      type: 'Arithmetic',
      name: 'Arithmetic',
      enabled: true,
      params: {
        operator: DTO_TO_ARITHMETIC[a.operater] ?? '+',
        hasParameter: a.hasParameter,
        parameter: a.parameter ?? null,
        referenceId: ref?.spectrumId ?? null,
        referenceName: a.referenceName ?? ref?.name ?? '',
      },
    };
  }

  if (dto.difference) {
    const df = dto.difference;
    const ref = decodeSpectrumRef(df.referenceSpectrum, df.referenceName);
    return {
      id,
      type: 'Difference',
      name: 'Difference',
      enabled: true,
      params: {
        referenceId: ref?.spectrumId ?? null,
        referenceName: df.referenceName ?? ref?.name ?? '',
        autoFactor: Boolean(df.autoFactor),
        factor: df.factor ?? null,
      },
    };
  }

  if (dto.convertX) {
    const cx = dto.convertX;
    return {
      id,
      type: 'ConvertX',
      name: 'Convert X',
      enabled: true,
      params: {
        abscissa: DTO_TO_ABSCISSA[cx.abscissa] ?? 'nm',
        delta: cx.delta,
      },
    };
  }

  if (dto.convertY) {
    const cy = dto.convertY;
    return {
      id,
      type: 'ConvertY',
      name: 'Convert Y',
      enabled: true,
      params: {
        ordinate: DTO_TO_ORDINATE[cy.ordinate] ?? 'A',
      },
    };
  }

  if (dto.interpolate) {
    const ip = dto.interpolate;
    return {
      id,
      type: 'Interpolate',
      name: 'Interpolate',
      enabled: true,
      params: {
        start: ip.start,
        end: ip.end,
        delta: ip.delta,
      },
    };
  }

  if (dto.peakTable) {
    const pt = dto.peakTable;
    return {
      id,
      type: 'PeakTable',
      name: 'Peak Table',
      enabled: true,
      params: {
        ordinate: DTO_TO_ORDINATE[pt.ordinate] ?? 'A',
        thresholdA: pt.thresholdA,
        thresholdT: pt.thresholdT,
        start: pt.start,
        end: pt.end,
        peaks: pt.peaks,
        bases: pt.bases,
        displayType: DTO_TO_DISPLAY_TYPE[pt.displayType] ?? 'AllPeaks',
        topXPeaks: pt.topXPeaks,
        actualDataPoint: pt.actualDataPoint,
        abscissaDS: dtoToDecimal(pt.abscissaDS),
        ordinateDS: dtoToDecimal(pt.ordinateDS),
      },
    };
  }

  if (dto.equation) {
    const eq = dto.equation;
    const eqId = eq.id ? `eq_step_${eq.id}` : id;
    const spectra = (eq.spectra ?? [])
      .map((w) => decodeSpectrumRef(w))
      .filter((item): item is SpectrumRef => item !== null);
    const targetTable: EquationTargetTable =
      eq.tableFlag !== undefined
        ? (DTO_TO_TARGET_TABLE[eq.tableFlag] ?? 'SampleResult')
        : 'Pending';

    return {
      id: eqId,
      type: 'Equation',
      name: eq.name || 'Equation',
      enabled: true,
      params: {
        favoriteId: null,
        name: eq.name || 'Equation',
        variableName: eq.variableName ?? '',
        content: eq.content ?? '',
        spectra,
        columnKey: `eq_${eqId}`,
        targetTable,
        equationResult: {
          columnName: eq.equationResult?.columnName ?? eq.variableName ?? '',
          unit: eq.equationResult?.unit ?? '',
          color: eq.equationResult?.fontInfo?.color ?? '#167C80',
          decimalSetting: dtoToDecimal(eq.equationResult?.decimalSetting),
        },
        condition: {
          condition: eq.condition?.condition ?? '',
          operator:
            DTO_TO_CONDITION_OP[eq.condition?.operator ?? EnumConditionOperator.NotEQ] ?? '<>',
          value1: eq.condition?.value1 ?? '',
          value2: eq.condition?.value2 ?? '',
          trueAction: dtoToAction(eq.condition?.trueAction),
          falseAction: dtoToAction(eq.condition?.falseAction),
        },
      },
    };
  }

  return null;
}

export function processChainToDto(
  steps: readonly ProcessStep[],
  options: ProcessChainEncodeOptions = {}
): PbDtoProcessChainSetting[] {
  const source = options.filterDisabledSteps ? steps.filter((s) => s.enabled) : steps;
  return source.map((step, idx) => processStepToDto(step, undefined, idx));
}

export function dtoToProcessChain(
  dtos: readonly PbDtoProcessChainSetting[] | undefined,
  idPrefix = 'p'
): ProcessStep[] {
  if (!dtos || dtos.length === 0) return [];
  const out: ProcessStep[] = [];
  dtos.forEach((item, index) => {
    const step = dtoToProcessStep(item, index, idPrefix);
    if (step) out.push(step);
  });
  return out;
}
