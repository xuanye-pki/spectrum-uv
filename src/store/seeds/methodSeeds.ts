import { defaultFormat } from '@/utils/sampleTable';
import { defaultSettings, syncAccessories } from '@/utils/accessories';
import { syncEquationColumns } from '@/utils/processingChain';
import type { ProcessStep } from '@/schemas/processingSchema';
import {
  getInstrumentIntervalConstraint,
  INSTRUMENT_CAPABILITIES,
  type MethodRecord,
  type MethodType,
} from '@/schemas/methodSchema';
import { nowIsoTimestamp } from '@/utils/dateTime';

export function readPref(key: string): string | null {
  try {
    return localStorage.getItem(`spectrum-uv-${key}-v1`);
  } catch {
    return null;
  }
}

export function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(`spectrum-uv-${key}-v1`, value);
  } catch {
    // Active session keeps in-memory preference.
  }
}

export function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function nowTimeStr(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: false });
}

export function defaultChainsForType(
  methodType: MethodType,
  start: number,
  end: number
): { preProcessChain: ProcessStep[]; postProcessChain: ProcessStep[] } {
  const purityEq = (
    id: string,
    name: string,
    variableName: string,
    content: string,
    colName: string,
    unit: string
  ): ProcessStep => ({
    id,
    type: 'Equation',
    name,
    enabled: true,
    params: {
      favoriteId: null,
      name,
      variableName,
      content,
      spectra: [],
      columnKey: `eq_${id}`,
      targetTable: 'SampleResult',
      equationResult: {
        columnName: colName,
        unit,
        color: '#167C80',
        decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 2 },
      },
      condition: {
        condition: variableName,
        operator: 'Between',
        value1: '1.80',
        value2: '2.00',
        trueAction: { actionType: 'AddText', extra: '(Pass)', applyToRow: false, fillColor: 'positive' },
        falseAction: { actionType: 'AddText', extra: '(Check)', applyToRow: false, fillColor: 'caution' },
      },
    },
  });

  switch (methodType) {
    case 'Scan':
      return {
        preProcessChain: [
          {
            id: 'p1',
            type: 'Smooth',
            name: 'Smooth',
            enabled: true,
            params: { smoothType: 'SavitzkyGolay', width: 9, overRange: false, start, end },
          },
          {
            id: 'p2',
            type: 'PeakTable',
            name: 'Peak Table',
            enabled: true,
            params: {
              ordinate: 'A',
              thresholdA: 0.15,
              thresholdT: 1,
              start,
              end,
              peaks: true,
              bases: false,
              displayType: 'TopX',
              topXPeaks: 5,
              actualDataPoint: false,
              abscissaDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 1 },
              ordinateDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
            },
          },
        ],
        postProcessChain: [],
      };
    case 'ScanningQuant':
      return {
        preProcessChain: [
          {
            id: 'p1',
            type: 'Smooth',
            name: 'Smooth',
            enabled: true,
            params: { smoothType: 'SavitzkyGolay', width: 9, overRange: false, start, end },
          },
          {
            id: 'p2',
            type: 'Derivative',
            name: 'Derivative',
            enabled: false,
            params: { order: 1, width: 9, method: 'SavitzkyGolay' },
          },
        ],
        postProcessChain: [
          purityEq(
            'p_post_1',
            'Purity Ratio (A260/A280)',
            'Purity_260_280',
            'Yval([All], 260) / Yval([All], 280)',
            'Purity_260_280',
            'ratio'
          ),
        ],
      };
    case 'WavelengthQuant':
      return {
        preProcessChain: [],
        postProcessChain: [
          {
            id: 'p_post_wq1',
            type: 'Equation',
            name: 'Corrected Absorbance',
            enabled: true,
            params: {
              favoriteId: null,
              name: 'Corrected Absorbance',
              variableName: 'Abs_Corr',
              content: 'Yval([All], 562) - Yval([All], 650)',
              spectra: [],
              columnKey: 'eq_p_post_wq1',
              targetTable: 'SampleResult',
              equationResult: {
                columnName: 'Abs_Corr',
                unit: 'A',
                color: '#167C80',
                decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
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
          },
        ],
      };
    case 'WavelengthProgram':
      return {
        preProcessChain: [
          {
            id: 'p_wp_1',
            type: 'Equation',
            name: 'Absorbance Ratio',
            enabled: true,
            params: {
              favoriteId: null,
              name: 'Absorbance Ratio',
              variableName: 'Ratio_260_280',
              content: 'Yval([All], 260) / Yval([All], 280)',
              spectra: [],
              columnKey: 'eq_p_wp_1',
              targetTable: 'SampleResult',
              equationResult: {
                columnName: 'Ratio_260_280',
                unit: 'ratio',
                color: '#167C80',
                decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 2 },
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
          },
        ],
        postProcessChain: [],
      };
    case 'TimeDrive':
      return {
        preProcessChain: [
          {
            id: 'p_td_1',
            type: 'Smooth',
            name: 'Smooth',
            enabled: true,
            params: { smoothType: 'SavitzkyGolay', width: 9, overRange: false, start: 0, end: 600 },
          },
        ],
        postProcessChain: [],
      };
    case 'ThermalDenaturation':
      return {
        preProcessChain: [
          {
            id: 'p_tm_1',
            type: 'Smooth',
            name: 'Smooth',
            enabled: true,
            params: { smoothType: 'SavitzkyGolay', width: 9, overRange: false, start: 25, end: 95 },
          },
          {
            id: 'p_tm_2',
            type: 'Derivative',
            name: 'Derivative',
            enabled: true,
            params: { order: 1, width: 9, method: 'SavitzkyGolay' },
          },
        ],
        postProcessChain: [],
      };
  }
}

export function createMethodSeed(overrides: Partial<MethodRecord> = {}): MethodRecord {
  const methodType = overrides.methodType ?? 'ScanningQuant';
  const dcStart = overrides.dataCollection?.start ?? 200;
  const dcEnd = overrides.dataCollection?.end ?? 400;
  const defaultChains = defaultChainsForType(methodType, dcStart, dcEnd);
  const instrumentSubType = overrides.instrumentSubType ?? 'Lambda 365+';
  const capability = INSTRUMENT_CAPABILITIES[instrumentSubType];
  const supportedSlits = capability.slitWidths;
  const defaultSlit = supportedSlits.includes(1.0) ? 1.0 : supportedSlits[0];
  const ivConstraint = getInstrumentIntervalConstraint(instrumentSubType, 480);
  const defaultInterval =
    ivConstraint.mode === 'input'
      ? (1.0 >= ivConstraint.min && 1.0 <= ivConstraint.max ? 1.0 : ivConstraint.min)
      : (ivConstraint.options.includes(1.0) ? 1.0 : ivConstraint.options[0]);

  const method: MethodRecord = {
    id: overrides.id ?? Math.floor(200 + Math.random() * 700),
    name: overrides.name ?? 'New Method',
    description: overrides.description ?? '',
    folderId: overrides.folderId ?? 'f_bio_na_dna',
    methodType: overrides.methodType ?? 'ScanningQuant',
    instrumentSubType,
    status: overrides.status ?? 'Draft',
    version: overrides.version ?? 1,
    isFavorited: overrides.isFavorited ?? false,
    updatedBy: overrides.updatedBy ?? 'Dr. Lin',
    updatedAt: overrides.updatedAt ?? nowIsoTimestamp(),
    isNew: overrides.isNew ?? false,
    dirty: overrides.dirty ?? false,
    timeDrive: overrides.timeDrive ?? {
      durationSeconds: 600, unit: 's', interval: 10, response: 0.5,
      analysis: 'Slope', endpoint: 'Automatic', start: 0, end: 60, manual: 60,
      baseline: false, baselineStart: 0, baselineEnd: 10,
      enzyme: false, factor: 1, enzymeName: 'Enzyme', enzymeUnit: 'U/L',
      substrate: false, substrateName: 'Substrate', substrateUnit: 'mg/L',
      weight: 1, path: 1, extinction: 1,
    },
    ramps: overrides.ramps ?? [{ start: 25, end: 95, interval: 1, tolerance: 0.2, rate: 1, hold: 0, wait: 0, cycles: 1 }],
    standardLevel: overrides.standardLevel,
    responses: overrides.responses ?? {},
    slope: overrides.slope ?? 1,
    intercept: overrides.intercept ?? 0,
    dataCollection: overrides.dataCollection ?? {
      start: 200,
      end: 400,
      ordinateType: 'Absorbance',
      slitWidth: defaultSlit,
      scanSpeed: ivConstraint.effectiveSpeed,
      interval: defaultInterval,
      isUVLamp: true,
      isVisibleLamp: true,
      lampChangeOverWavelength: 319.2,
      cycleCount: 1,
      cycleASAP: true,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: overrides.methodType === 'TimeDrive' ? [340]
        : overrides.methodType === 'ThermalDenaturation' ? [260] : [260, 280, 320],
    },
    quant: overrides.quant ?? {
      componentName: 'dsDNA',
      unit: 'ng/µL',
      ordinateMode: 'PeakHeight',
      signalStart: 255,
      signalEnd: 265,
      baselineMode: 'TwoPoint',
      basePoint1: 230,
      basePoint2: 320,
      calibrationType: 'MultiStandard',
      curveType: 'Linear',
      forceZero: false,
      factor: 50.0,
      forceRecalibration: true,
      recalDays: 7,
      checkR2: true,
      r2Limit: 0.995,
      checkStdTol: true,
      stdTolLimit: 5.0,
      checkCtlTol: true,
      ctlTolLimit: 10.0,
      allowExtrapolation: false,
    },
    correction: overrides.correction ?? {
      collectionType: 'AlwaysTaskStart',
      use100Baseline: true,
      use0Baseline: false,
      neverExpire: false,
      expireTime: 8,
      expireUnit: 'hours',
    },
    accessories: overrides.accessories ?? {
      settings: defaultSettings(),
      autoSampler: false,
      cellChanger: true,
      peltier: overrides.methodType === 'ThermalDenaturation',
      sipper: false,
      stirrer: false,
      cellCount: 8,
      tempTarget: 25.0,
    },
    tableFormat: overrides.tableFormat ?? defaultFormat(overrides.methodType ?? 'ScanningQuant'),
    samples: overrides.samples ?? [
      { id: 's1', sampleId: 'Blank_TE', type: 'Blank', concentration: '', factor: 1.0, cell: '1', status: 'Pending', description: '', comments: 'TE buffer blank' },
      { id: 's2', sampleId: 'STD_10', type: 'Standard', concentration: '10.0', factor: 1.0, cell: '2', status: 'Pending', description: '', comments: 'Calibration level 1' },
      { id: 's3', sampleId: 'STD_50', type: 'Standard', concentration: '50.0', factor: 1.0, cell: '3', status: 'Pending', description: '', comments: 'Calibration level 2' },
      { id: 's4', sampleId: 'STD_100', type: 'Standard', concentration: '100.0', factor: 1.0, cell: '4', status: 'Pending', description: '', comments: 'Calibration level 3' },
      { id: 's5', sampleId: 'Sample_1', type: 'Sample', concentration: '', factor: 2.0, cell: '5', status: 'Pending', description: '', comments: 'Batch #2026-12A' },
      { id: 's6', sampleId: 'Sample_2', type: 'Sample', concentration: '', factor: 2.0, cell: '6', status: 'Pending', description: '', comments: 'Batch #2026-12B' },
      { id: 's7', sampleId: 'Control_QC', type: 'Control', concentration: '50.0', factor: 1.0, cell: '7', status: 'Pending', description: '', comments: 'Mid-level QC check' },
    ],
    preProcessChain: overrides.preProcessChain ?? defaultChains.preProcessChain,
    postProcessChain: overrides.postProcessChain ?? defaultChains.postProcessChain,
    options: overrides.options ?? {
      precisionMode: 'Decimal',
      decimalPlaces: 4,
      sigFigs: 4,
      linearInterpolation: true,
      reportTemplate: 'Standard_Quant_Report_v2',
      printFreq: 'WhenTaskCompleted',
      saveToDb: true,
    },
    sopTitle: overrides.sopTitle ?? 'SOP-UV-042 Nucleic Acid Concentration & Purity Assay (Rev 3.1)',
  };
  syncAccessories(method);
  syncEquationColumns(method);
  return method;
}

export const INITIAL_METHODS: MethodRecord[] = [
  createMethodSeed({
    id: 101,
    name: 'DNA_Purity_260_280',
    description: 'Nucleic acid 200-400 nm full scan with 260 nm peak height quantification and A260/A280 ratio',
    folderId: 'f_bio_na_dna',
    methodType: 'ScanningQuant',
    instrumentSubType: 'Lambda 365+',
    status: 'Draft',
    version: 1,
    isFavorited: true,
    updatedBy: 'Dr. Lin',
    updatedAt: '2026-12-18T01:42:15.000Z',
    dirty: true,
  }),
  createMethodSeed({
    id: 102,
    name: 'Protein_BCA_562',
    description: 'BCA assay 562 nm fixed-wavelength protein quantification (approved & locked)',
    folderId: 'f_bio_prot',
    methodType: 'WavelengthQuant',
    instrumentSubType: 'Lambda 365+',
    status: 'Approved',
    version: 3,
    isFavorited: true,
    updatedBy: 'QA_Chen',
    updatedAt: '2026-12-15T08:10:42.000Z',
    dataCollection: {
      start: 400,
      end: 700,
      ordinateType: 'Absorbance',
      slitWidth: 2.0,
      scanSpeed: 480,
      interval: 1.0,
      isUVLamp: false,
      isVisibleLamp: true,
      lampChangeOverWavelength: 319.2,
      cycleCount: 1,
      cycleASAP: true,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: [562, 650],
    },
    quant: {
      componentName: 'BSA Protein',
      unit: 'mg/mL',
      ordinateMode: 'Wavelength',
      signalStart: 562,
      signalEnd: 562,
      baselineMode: 'OnePoint',
      basePoint1: 650,
      basePoint2: 700,
      calibrationType: 'MultiStandard',
      curveType: 'Quadratic',
      forceZero: false,
      factor: 1.0,
      forceRecalibration: true,
      recalDays: 1,
      checkR2: true,
      r2Limit: 0.998,
      checkStdTol: true,
      stdTolLimit: 3.0,
      checkCtlTol: true,
      ctlTolLimit: 5.0,
      allowExtrapolation: false,
    },
  }),
  createMethodSeed({
    id: 103,
    name: 'Pharma_API_UVScan',
    description: 'Active pharmaceutical ingredient 190-600 nm pharmacopoeia identification scan',
    folderId: 'f_qc_pharm_id',
    methodType: 'Scan',
    instrumentSubType: 'Lambda 365',
    status: 'Locked',
    version: 2,
    isFavorited: false,
    updatedBy: 'Wang_QC',
    updatedAt: '2026-12-12T03:25:09.000Z',
    dataCollection: {
      start: 190,
      end: 600,
      ordinateType: 'Absorbance',
      slitWidth: 1.0,
      scanSpeed: 240,
      interval: 0.5,
      isUVLamp: true,
      isVisibleLamp: true,
      lampChangeOverWavelength: 319.2,
      cycleCount: 1,
      cycleASAP: true,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: [240, 280],
    },
  }),
  createMethodSeed({
    id: 104,
    name: 'Enzyme_Kinetics_340nm',
    description: 'NADH 340 nm enzyme kinetics 10-minute continuous monitoring with slope calculation',
    folderId: 'f_stab_kin',
    methodType: 'TimeDrive',
    instrumentSubType: 'Lambda 35 Peak',
    status: 'Unlocked',
    version: 2,
    isFavorited: false,
    updatedBy: 'Dr. Lin',
    updatedAt: '2026-12-10T06:05:33.000Z',
    dataCollection: {
      start: 340,
      end: 341,
      ordinateType: 'Absorbance',
      slitWidth: 1.0,
      scanSpeed: 480,
      interval: 1.0,
      isUVLamp: true,
      isVisibleLamp: true,
      lampChangeOverWavelength: 319.2,
      cycleCount: 60,
      cycleASAP: false,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: [340],
    },
    accessories: {
      settings: defaultSettings(),
      autoSampler: false,
      cellChanger: true,
      peltier: false,
      sipper: false,
      stirrer: false,
      cellCount: 8,
      tempTarget: 37.0,
    },
  }),
  createMethodSeed({
    id: 105,
    name: 'Oligo_Tm_Ramp_260',
    description: '25°C to 95°C thermal ramp nucleic acid denaturation profile (Tm analysis)',
    folderId: 'f_bio_na_oligo',
    methodType: 'ThermalDenaturation',
    instrumentSubType: 'Lambda 365+',
    status: 'Reviewed',
    version: 1,
    isFavorited: false,
    updatedBy: 'Liu_RD',
    updatedAt: '2026-12-08T10:30:18.000Z',
    dataCollection: {
      start: 260,
      end: 261,
      ordinateType: 'Absorbance',
      slitWidth: 1.0,
      scanSpeed: 240,
      interval: 0.5,
      isUVLamp: true,
      isVisibleLamp: false,
      lampChangeOverWavelength: 319.2,
      cycleCount: 1,
      cycleASAP: true,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: [260],
    },
    accessories: {
      settings: defaultSettings(),
      autoSampler: false,
      cellChanger: true,
      peltier: true,
      sipper: false,
      stirrer: false,
      cellCount: 8,
      tempTarget: 95.0,
    },
  }),
  createMethodSeed({
    id: 106,
    name: 'USP_857_Photometric_Accuracy_Potassium_Dichromate_Validation_235_257_313_350nm_SiteB',
    description: 'Compendial USP <857> multi-wavelength photometric accuracy and linearity qualification using certified potassium dichromate reference standards',
    folderId: 'f_qc_pharm_val',
    methodType: 'WavelengthProgram',
    instrumentSubType: 'Lambda 365+',
    status: 'Approved',
    version: 4,
    isFavorited: true,
    updatedBy: 'QA_Chen',
    updatedAt: '2026-12-17T14:52:07.000Z',
    dataCollection: {
      start: 220,
      end: 360,
      ordinateType: 'Absorbance',
      slitWidth: 1.0,
      scanSpeed: 240,
      interval: 1.0,
      isUVLamp: true,
      isVisibleLamp: true,
      lampChangeOverWavelength: 319.2,
      cycleCount: 3,
      cycleASAP: true,
      cycleInterval: 5,
      cycleTimeUnit: 's',
      wavelengths: [235, 257, 313, 350],
    },
    preProcessChain: [
      {
        id: 'p_usp_1',
        type: 'Equation',
        name: 'Absorbance Drift Check',
        enabled: true,
        params: {
          favoriteId: null,
          name: 'Absorbance Drift Check',
          variableName: 'Drift_350',
          content: 'Yval([All], 350) - 0.858',
          spectra: [],
          columnKey: 'eq_p_usp_1',
          targetTable: 'SampleResult',
          equationResult: {
            columnName: 'Drift_350',
            unit: 'A',
            color: '#167C80',
            decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
          },
          condition: {
            condition: 'Drift_350',
            operator: 'Between',
            value1: '-0.01',
            value2: '0.01',
            trueAction: { actionType: 'AddText', extra: '(Pass)', applyToRow: false, fillColor: 'positive' },
            falseAction: { actionType: 'AddText', extra: '(OOS)', applyToRow: true, fillColor: 'negative' },
          },
        },
      },
    ],
    postProcessChain: [],
  }),
  createMethodSeed({
    id: 107,
    name: 'mAb_Monoclonal_Antibody_A280_Concentration_And_Turbidity_320nm_Correction_IPC_Release',
    description: 'Biologics in-process release assay combining 280 nm absorbance quantification with 320 nm scattering baseline subtraction',
    folderId: 'f_qc_ipc',
    methodType: 'ScanningQuant',
    instrumentSubType: 'Lambda 365',
    status: 'Locked',
    version: 2,
    isFavorited: false,
    updatedBy: 'Wang_QC',
    updatedAt: '2026-12-16T04:18:51.000Z',
    dataCollection: {
      start: 240,
      end: 360,
      ordinateType: 'Absorbance',
      slitWidth: 2.0,
      scanSpeed: 480,
      interval: 1.0,
      isUVLamp: true,
      isVisibleLamp: true,
      lampChangeOverWavelength: 326.0,
      cycleCount: 1,
      cycleASAP: true,
      cycleInterval: 10,
      cycleTimeUnit: 's',
      wavelengths: [280, 320],
    },
    quant: {
      componentName: 'IgG1 mAb',
      unit: 'mg/mL',
      ordinateMode: 'Wavelength',
      signalStart: 280,
      signalEnd: 280,
      baselineMode: 'OnePoint',
      basePoint1: 320,
      basePoint2: 350,
      calibrationType: 'Factor',
      curveType: 'Linear',
      forceZero: true,
      factor: 1.42,
      forceRecalibration: false,
      recalDays: 30,
      checkR2: true,
      r2Limit: 0.999,
      checkStdTol: true,
      stdTolLimit: 2.5,
      checkCtlTol: true,
      ctlTolLimit: 5.0,
      allowExtrapolation: false,
    },
  }),
];

export const INITIAL_AUDIT_LOGS = [
  { id: 'a1', time: '09:42:10', user: 'Dr. Lin', action: 'EDIT_METHOD', target: 'DNA_Purity_260_280', detail: 'Updated scan range to 200–400 nm' },
  { id: 'a2', time: '16:10:02', user: 'QA_Chen', action: 'APPROVE_METHOD', target: 'Protein_BCA_562 v3', detail: 'Approved via ES signature and released as read-only' },
  { id: 'a3', time: '11:25:44', user: 'Wang_QC', action: 'LOCK_METHOD', target: 'Pharma_API_UVScan v2', detail: 'Locked after method validation' },
];
