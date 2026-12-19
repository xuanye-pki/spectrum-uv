import { defaultFormat } from '@/utils/sampleTable';
import { METHODS_PATH, type ModulePath } from '@/workbench/navigation/systemMenu';
import { defaultSettings, syncAccessories } from '@/utils/accessories';
import {
  DEFAULT_FAVORITE_EQUATIONS,
  REFERENCE_SPECTRUM_LIBRARY,
  syncEquationColumns,
  validateEquationVariableName,
} from '@/utils/processingChain';
import { renameEquationReferences } from '@/utils/equationEngine';
import type {
  FavoriteEquation,
  ProcessChainKey,
  ProcessStep,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import { create } from 'zustand';
import {
  canMoveFolder,
  canMoveMethod,
  getDescendantFolderIds,
  getFolderPath,
  getInstrumentIntervalConstraint,
  getRealFolders,
  INSTRUMENT_CAPABILITIES,
  isMethodReadOnly,
  METHOD_FOLDERS,
  validateFolderName,
  validateMethodRecord,
  type InstrumentSubType,
  type MethodFolder,
  type MethodRecord,
  type MethodStatus,
  type MethodType,
  type ValidationIssue,
  type WorkbenchSection,
} from '@/schemas/methodSchema';
import type { DensityMode, ThemeMode } from '@/theme/designTokens';
import { nowIsoTimestamp } from '@/utils/dateTime';

function readPref(key: string): string | null {
  try {
    return localStorage.getItem(`spectrum-uv-${key}-v1`);
  } catch {
    return null;
  }
}

function writePref(key: string, value: string): void {
  try {
    localStorage.setItem(`spectrum-uv-${key}-v1`, value);
  } catch {
    // Active session keeps in-memory preference.
  }
}

export interface AuditLogItem {
  id: string;
  time: string;
  user: string;
  action: string;
  target: string;
  detail: string;
}

export interface ToastAction {
  to?: ModulePath;
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: number;
  message: string;
  severity: 'success' | 'info' | 'warning' | 'error';
  actions?: ToastAction[];
  durationMs?: number;
}

export interface FolderDropFeedback {
  id: number;
  folderId: string;
  kind: 'method' | 'folder';
  badge: string;
  count?: number;
  methodId?: number;
}

let nextNoticeId = 1;

export type RightDockTab = 'visual' | 'inspector' | 'sop' | 'validation';

export interface ESignRequest {
  actionLabel: string;
  description: string;
  onConfirm: (reason: string, signer: string) => void;
}

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

function nowTimeStr(): string {
  return new Date().toLocaleTimeString('en-US', { hour12: false });
}

function defaultChainsForType(
  methodType: MethodType,
  start: number,
  end: number
): { preProcessChain: ProcessStep[]; postProcessChain: ProcessStep[] } {
  const purityEq = (id: string, name: string, variableName: string, content: string, colName: string, unit: string): ProcessStep => ({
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

const INITIAL_METHODS: MethodRecord[] = [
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
    instrumentSubType: 'Lambda 45',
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

interface HistoryStack {
  undo: MethodRecord[];
  redo: MethodRecord[];
}

export interface FolderMutationResult {
  ok: boolean;
  folder?: MethodFolder;
  error?: string;
}

export interface PendingEquationVarDraft {
  methodId: number;
  chain: ProcessChainKey;
  stepId: string;
  draft: string;
  origin: string;
  error: string | null;
}

export function makeEquationVarDraftKey(
  methodId: number,
  chain: ProcessChainKey,
  stepId: string
): string {
  return `${methodId}:${chain}:${stepId}`;
}

function removeEquationVarDraftsForMethod(
  drafts: Record<string, PendingEquationVarDraft>,
  methodId: number
): Record<string, PendingEquationVarDraft> {
  let changed = false;
  const next: Record<string, PendingEquationVarDraft> = {};
  for (const [k, d] of Object.entries(drafts)) {
    if (d.methodId === methodId) {
      changed = true;
    } else {
      next[k] = d;
    }
  }
  return changed ? next : drafts;
}

function pruneEquationVarDraftsForMethod(
  drafts: Record<string, PendingEquationVarDraft>,
  method: MethodRecord,
  prevMethod?: MethodRecord
): Record<string, PendingEquationVarDraft> {
  if (isMethodReadOnly(method)) {
    return removeEquationVarDraftsForMethod(drafts, method.id);
  }
  let changed = false;
  const next: Record<string, PendingEquationVarDraft> = {};
  for (const [k, d] of Object.entries(drafts)) {
    if (d.methodId !== method.id) {
      next[k] = d;
      continue;
    }
    const step = method[d.chain].find((s) => s.id === d.stepId);
    if (!step || step.type !== 'Equation') {
      changed = true;
      continue;
    }
    if (prevMethod) {
      const prevStep = prevMethod[d.chain].find((s) => s.id === d.stepId);
      if (
        prevStep &&
        prevStep.type === 'Equation' &&
        prevStep.params.variableName !== step.params.variableName
      ) {
        changed = true;
        continue;
      }
    }
    const nextErr = validateEquationVariableName(method, d.stepId, d.draft);
    if (nextErr !== d.error) {
      changed = true;
      next[k] = { ...d, error: nextErr };
    } else {
      next[k] = d;
    }
  }
  return changed ? next : drafts;
}

export function getValidationIssuesWithPendingDraft(
  method: MethodRecord | null,
  referenceSpectra: ReferenceSpectrumRecord[],
  pendingDrafts: Record<string, PendingEquationVarDraft>
): ValidationIssue[] {
  const issues = validateMethodRecord(method, referenceSpectra);
  if (!method) return issues;

  const methodDrafts = Object.values(pendingDrafts).filter((d) => d.methodId === method.id);
  if (methodDrafts.length === 0) return issues;

  // Detect duplicate non-empty names across multiple concurrent enabled pending drafts
  const draftNameCounts = new Map<string, number>();
  for (const d of methodDrafts) {
    const step = method[d.chain].find((s) => s.id === d.stepId);
    if (!step || step.type !== 'Equation' || !step.enabled) continue;
    const clean = d.draft.trim().toLowerCase();
    if (clean) {
      draftNameCounts.set(clean, (draftNameCounts.get(clean) ?? 0) + 1);
    }
  }

  const merged = [...issues];
  for (const pendingDraft of methodDrafts) {
    const steps = method[pendingDraft.chain];
    const stepIdx = steps.findIndex((s) => s.id === pendingDraft.stepId);
    if (stepIdx < 0) continue;
    const step = steps[stepIdx];
    if (step.type !== 'Equation' || !step.enabled) continue;

    const cleanLower = pendingDraft.draft.trim().toLowerCase();
    let err = validateEquationVariableName(method, pendingDraft.stepId, pendingDraft.draft);
    if (!err && cleanLower && (draftNameCounts.get(cleanLower) ?? 0) > 1) {
      err = `Variable name "${pendingDraft.draft.trim()}" duplicates another pending equation`;
    }
    if (!err) continue;

    const section: WorkbenchSection = pendingDraft.chain === 'postProcessChain' ? 'postProcessing' : 'processing';
    const label = pendingDraft.chain === 'postProcessChain' ? 'Post-Processing' : 'Pre-Processing';
    const fieldId = `proc-${step.id}-variableName`;
    const message = `${label} #${stepIdx + 1} (${step.name}): ${err}`;
    const existingIdx = merged.findIndex((i) => i.fieldId === fieldId);
    const nextIssue: ValidationIssue = { section, fieldId, equationSubTab: 'formula', message };
    if (existingIdx >= 0) {
      merged[existingIdx] = nextIssue;
    } else {
      merged.push(nextIssue);
    }
  }
  return merged;
}

interface WorkbenchStoreState {
  themeMode: ThemeMode;
  density: Extract<DensityMode, 'standard' | 'compact'>;
  sidebarCollapsed: boolean;
  folders: MethodFolder[];
  methods: MethodRecord[];
  openTabs: Array<'explorer' | number>;
  activeTab: 'explorer' | number;
  alignEnabled: boolean;

  // Explorer state
  explorerFolderId: string;
  explorerSearch: string;
  explorerTypeFilter: 'ALL' | MethodType;
  explorerStatusFilter: 'ALL' | MethodStatus;
  explorerSelectedId: number | null;
  explorerInspectorOpen: boolean;

  // Workbench UI state
  activeSection: WorkbenchSection;
  rightDockOpen: boolean;
  rightDockTab: RightDockTab;
  selectedSampleId: string | null;
  sampleFocus?: { methodId: number; rowId: string; column: string };
  selectedProcessId: string | null;
  equationSubTabRequest?: { stepId: string; tab: 'formula' | 'column' | 'conditional'; nonce: number };
  favoriteEquations: FavoriteEquation[];
  referenceSpectra: ReferenceSpectrumRecord[];

  // Undo/Redo stacks keyed by method id
  history: Record<number, HistoryStack>;

  // Dialogs
  newDialogOpen: boolean;
  newDialogMode: 'blank' | 'clone' | 'import';
  newDialogCloneId: number;
  saveDialogOpen: boolean;
  saveDialogIsSaveAs: boolean;
  wavelengthDrafts: Partial<Record<number, string>>;
  setWavelengthDraft: (id: number, text: string) => void;
  equationVarDrafts: Record<string, PendingEquationVarDraft>;
  setEquationVarDraft: (draft: PendingEquationVarDraft) => void;
  clearEquationVarDraft: (methodId: number, chain: ProcessChainKey, stepId: string) => void;
  flushEquationVarDraft: (target?: {
    methodId?: number;
    chain?: ProcessChainKey;
    stepId?: string;
  }) => { ok: boolean; renamedCount: number };
  formatDrafts: Partial<Record<number, MethodRecord['tableFormat']>>;
  equationStudioOpen: boolean;
  setEquationStudioOpen: (open: boolean) => void;
  auditDialogOpen: boolean;
  eSignRequest: ESignRequest | null;

  // Audit & Toast
  auditLogs: AuditLogItem[];
  toast: ToastNotice | null;
  lastMoveFeedback: FolderDropFeedback | null;

  // Actions
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setDensity: (density: Extract<DensityMode, 'standard' | 'compact'>) => void;
  toggleDensity: () => void;
  toggleSidebarCollapsed: () => void;
  setAlignEnabled: (v: boolean) => void;
  setActiveTab: (tab: 'explorer' | number) => void;
  openMethodTab: (id: number) => void;
  closeMethodTab: (id: number) => void;

  setExplorerFolder: (id: string) => void;
  setExplorerSearch: (q: string) => void;
  setExplorerTypeFilter: (t: 'ALL' | MethodType) => void;
  setExplorerStatusFilter: (s: 'ALL' | MethodStatus) => void;
  resetExplorerFilters: () => void;
  setExplorerSelectedId: (id: number | null) => void;
  setExplorerInspectorOpen: (open: boolean) => void;
  toggleExplorerInspector: () => void;
  toggleFavorite: (id: number) => void;
  deleteMethod: (id: number) => { ok: boolean; error?: string };

  createFolder: (params: { name: string; parentId: string | null }) => FolderMutationResult;
  renameFolder: (folderId: string, name: string) => FolderMutationResult;
  deleteFolder: (folderId: string, reassignFolderId?: string | null) => FolderMutationResult;
  moveFolder: (
    folderId: string,
    targetParentId: string | null,
    options?: { isUndo?: boolean }
  ) => FolderMutationResult;
  moveMethodToFolder: (
    methodId: number,
    targetFolderId: string,
    options?: { isUndo?: boolean }
  ) => FolderMutationResult;

  setActiveSection: (sec: WorkbenchSection) => void;
  setRightDockOpen: (v: boolean) => void;
  setRightDockTab: (tab: RightDockTab) => void;
  setSelectedSampleId: (id: string | null) => void;
  setSelectedProcessId: (id: string | null) => void;
  requestEquationSubTab: (stepId: string, tab: 'formula' | 'column' | 'conditional') => void;
  saveFavoriteEquation: (fav: Omit<FavoriteEquation, 'id'>) => FavoriteEquation | null;
  addReferenceSpectrum: (rec: ReferenceSpectrumRecord) => void;

  mutateActiveMethod: (mutator: (m: MethodRecord) => void, options?: { recordUndo?: boolean }) => void;
  undo: () => void;
  redo: () => void;

  openNewDialog: (mode?: 'blank' | 'clone' | 'import', cloneId?: number) => void;
  closeNewDialog: () => void;
  createBlankMethod: (params: { instrumentSubType: InstrumentSubType; methodType: MethodType; name: string; folderId: string }) => void;
  createClonedMethod: (sourceId: number, name: string, folderId?: string) => void;
  createImportedMethod: (fileName: string, folderId?: string) => void;

  openSaveDialog: (isSaveAs: boolean) => void;
  closeSaveDialog: () => void;
  saveCurrentMethodDirect: () => void;
  confirmSaveDialog: (params: {
    name: string;
    description: string;
    folderId: string;
    isSaveAs: boolean;
    saveCorrection?: boolean;
    saveCalibration?: boolean;
  }) => void;

  setFormatDraft: (id: number, format?: MethodRecord['tableFormat']) => void;
  setAuditDialogOpen: (open: boolean) => void;
  requestESign: (req: ESignRequest) => void;
  closeESign: () => void;
  addAuditLog: (action: string, target: string, detail: string, user?: string) => void;
  updateActiveMethodStatus: (status: MethodRecord['status'], incrementVersion?: boolean) => void;

  notify: (
    message: string,
    severity?: ToastNotice['severity'],
    options?: { actions?: ToastAction[]; durationMs?: number }
  ) => void;
  clearToast: () => void;
  clearMoveFeedback: (id?: number) => void;
}

const SAVE_BLOCKED = 'Save blocked. Review the Issues list.';

function canSave(state: WorkbenchStoreState, method: MethodRecord) {
  const issues = getValidationIssuesWithPendingDraft(method, state.referenceSpectra, state.equationVarDrafts);
  if (!issues.some(issue => !issue.runOnly)) return true;
  state.closeSaveDialog();
  state.setRightDockOpen(true);
  state.setRightDockTab('validation');
  state.notify(SAVE_BLOCKED, 'error');
  return false;
}

export const useWorkbenchStore = create<WorkbenchStoreState>((set, get) => ({
  themeMode: readPref('theme') === 'dark' ? 'dark' : 'light',
  density: readPref('density') === 'compact' ? 'compact' : 'standard',
  sidebarCollapsed: false,
  folders: METHOD_FOLDERS.map((f) => ({ ...f })),
  methods: INITIAL_METHODS,
  openTabs: ['explorer', 101, 102],
  activeTab: 101,
  alignEnabled: false,

  explorerFolderId: 'all',
  explorerSearch: '',
  explorerTypeFilter: 'ALL',
  explorerStatusFilter: 'ALL',
  explorerSelectedId: 101,
  explorerInspectorOpen: readPref('explorer-inspector') !== 'false',

  activeSection: 'dataCollection',
  rightDockOpen: true,
  rightDockTab: 'visual',
  selectedSampleId: 's5',
  selectedProcessId: 'p1',
  favoriteEquations: DEFAULT_FAVORITE_EQUATIONS,
  referenceSpectra: REFERENCE_SPECTRUM_LIBRARY,

  history: {
    101: { undo: [], redo: [] },
    102: { undo: [], redo: [] },
  },

  newDialogOpen: false,
  newDialogMode: 'blank',
  newDialogCloneId: 101,
  saveDialogOpen: false,
  saveDialogIsSaveAs: false,
  wavelengthDrafts: {},
  setWavelengthDraft: (id, text) => set(state => ({
    wavelengthDrafts: { ...state.wavelengthDrafts, [id]: text },
  })),
  equationVarDrafts: {},
  setEquationVarDraft: (draft) =>
    set((state) => {
      const key = makeEquationVarDraftKey(draft.methodId, draft.chain, draft.stepId);
      return {
        equationVarDrafts: {
          ...state.equationVarDrafts,
          [key]: draft,
        },
      };
    }),
  clearEquationVarDraft: (methodId, chain, stepId) =>
    set((state) => {
      const key = makeEquationVarDraftKey(methodId, chain, stepId);
      if (!(key in state.equationVarDrafts)) return state;
      const next = { ...state.equationVarDrafts };
      delete next[key];
      return { equationVarDrafts: next };
    }),
  flushEquationVarDraft: (target) => {
    const initialState = get();
    const targetMethodId =
      target?.methodId ?? (typeof initialState.activeTab === 'number' ? initialState.activeTab : null);
    if (targetMethodId === null) return { ok: true, renamedCount: 0 };

    const matchingKeys = Object.entries(initialState.equationVarDrafts)
      .filter(([, d]) => {
        if (d.methodId !== targetMethodId) return false;
        if (target?.chain && d.chain !== target.chain) return false;
        if (target?.stepId && d.stepId !== target.stepId) return false;
        return true;
      })
      .map(([k]) => k);

    if (matchingKeys.length === 0) return { ok: true, renamedCount: 0 };

    let totalRenamed = 0;
    let remainingKeys = [...matchingKeys];
    const maxPasses = matchingKeys.length + 1;

    // Iterate until convergence (bounded by draft count + 1) so arbitrary-length chained renames
    // like VarA -> VarB -> VarC -> VarD -> VarE resolve in a single save, while true cycles terminate cleanly.
    for (let pass = 0; pass < maxPasses && remainingKeys.length > 0; pass++) {
      let committedInPass = false;
      const nextRemaining: string[] = [];

      for (const key of remainingKeys) {
        const state = get();
        const draft = state.equationVarDrafts[key];
        if (!draft) continue;
        const method = state.methods.find((m) => m.id === draft.methodId);
        if (!method || isMethodReadOnly(method)) {
          set((s) => ({ equationVarDrafts: removeEquationVarDraftsForMethod(s.equationVarDrafts, draft.methodId) }));
          continue;
        }
        const targetStep = method[draft.chain].find((s) => s.id === draft.stepId);
        if (!targetStep || targetStep.type !== 'Equation') {
          set((s) => {
            const copy = { ...s.equationVarDrafts };
            delete copy[key];
            return { equationVarDrafts: copy };
          });
          continue;
        }

        const clean = draft.draft.trim();
        const err = validateEquationVariableName(method, draft.stepId, clean);
        if (err) {
          set((s) => ({
            equationVarDrafts: {
              ...s.equationVarDrafts,
              [key]: { ...draft, error: err },
            },
          }));
          nextRemaining.push(key);
          continue;
        }

        // Valid drafts always commit (for both enabled and disabled steps) so valid edits are never lost on Save
        const origin = draft.origin.trim() || targetStep.params.variableName.trim();
        let renamedCount = 0;
        if (clean !== targetStep.params.variableName.trim() || clean !== origin) {
          if (state.activeTab === draft.methodId) {
            state.mutateActiveMethod((m) => {
              const targetEq = m[draft.chain].find((s) => s.id === draft.stepId);
              if (!targetEq || targetEq.type !== 'Equation') return;
              targetEq.params.variableName = clean;
              renamedCount = renameEquationReferences(m, origin, clean, draft.chain, draft.stepId);
            });
          } else {
            set((s) => {
              const idx = s.methods.findIndex((m) => m.id === draft.methodId);
              if (idx === -1) return s;
              const copy = deepClone(s.methods[idx]);
              const targetEq = copy[draft.chain].find((x) => x.id === draft.stepId);
              if (targetEq && targetEq.type === 'Equation') {
                targetEq.params.variableName = clean;
                renamedCount = renameEquationReferences(copy, origin, clean, draft.chain, draft.stepId);
                syncEquationColumns(copy);
                copy.dirty = true;
                copy.updatedAt = nowIsoTimestamp();
              }
              const nextMethods = [...s.methods];
              nextMethods[idx] = copy;
              return { methods: nextMethods };
            });
          }
          totalRenamed += renamedCount;
        }
        set((s) => {
          const copy = { ...s.equationVarDrafts };
          delete copy[key];
          return { equationVarDrafts: copy };
        });
        committedInPass = true;
      }

      remainingKeys = nextRemaining;
      if (!committedInPass) break;
    }

    // Only enabled steps with unresolved invalid drafts block Save; disabled invalid drafts remain dormant until re-enabled
    const finalState = get();
    const hasEnabledBlockingError = remainingKeys.some((key) => {
      const draft = finalState.equationVarDrafts[key];
      if (!draft) return false;
      const method = finalState.methods.find((m) => m.id === draft.methodId);
      const step = method?.[draft.chain].find((s) => s.id === draft.stepId);
      return Boolean(step && step.type === 'Equation' && step.enabled);
    });

    return { ok: !hasEnabledBlockingError, renamedCount: totalRenamed };
  },
  formatDrafts: {},
  equationStudioOpen: false,
  setEquationStudioOpen: (open) => set({ equationStudioOpen: open }),
  auditDialogOpen: false,
  eSignRequest: null,

  auditLogs: [
    { id: 'a1', time: '09:42:10', user: 'Dr. Lin', action: 'EDIT_METHOD', target: 'DNA_Purity_260_280', detail: 'Updated scan range to 200–400 nm' },
    { id: 'a2', time: '16:10:02', user: 'QA_Chen', action: 'APPROVE_METHOD', target: 'Protein_BCA_562 v3', detail: 'Approved via ES signature and released as read-only' },
    { id: 'a3', time: '11:25:44', user: 'Wang_QC', action: 'LOCK_METHOD', target: 'Pharma_API_UVScan v2', detail: 'Locked after method validation' },
  ],
  toast: null,
  lastMoveFeedback: null,

  setThemeMode: (mode) => {
    writePref('theme', mode);
    set({ themeMode: mode });
  },
  toggleThemeMode: () => {
    const next: ThemeMode = get().themeMode === 'dark' ? 'light' : 'dark';
    writePref('theme', next);
    set({ themeMode: next });
  },
  setDensity: (density) => {
    writePref('density', density);
    set({ density });
  },
  toggleDensity: () => {
    const next = get().density === 'compact' ? 'standard' : 'compact';
    writePref('density', next);
    set({ density: next });
  },

  toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  setAlignEnabled: (v) => {
    set({ alignEnabled: v });
    get().notify(v ? 'Optical Alignment enabled (0 nm)' : 'Optical Alignment disabled', 'info');
  },

  setActiveTab: (tab) => {
    const state = get();
    if (state.activeTab !== tab && typeof state.activeTab === 'number') {
      state.flushEquationVarDraft({ methodId: state.activeTab });
    }
    set({ activeTab: tab });
  },

  openMethodTab: (id) => {
    const curState = get();
    if (curState.activeTab !== id && typeof curState.activeTab === 'number') {
      curState.flushEquationVarDraft({ methodId: curState.activeTab });
    }
    set((state) => {
      const m = state.methods.find((x) => x.id === id);
      const openTabs = state.openTabs.includes(id) ? state.openTabs : [...state.openTabs, id];
      return {
        openTabs,
        activeTab: id,
        selectedSampleId: m?.samples[0]?.id ?? null,
        selectedProcessId: m?.preProcessChain[0]?.id ?? m?.postProcessChain[0]?.id ?? null,
      };
    });
  },

  closeMethodTab: (id) => {
    const state = get();
    const draft = state.formatDrafts[id];
    if (draft && JSON.stringify(draft) !== JSON.stringify(state.methods.find(m => m.id === id)?.tableFormat)) {
      set({ activeTab: id });
      state.notify('Apply or cancel table changes before closing', 'warning');
      return;
    }
    set((state) => {
      const openTabs = state.openTabs.filter((t) => t !== id);
      const activeTab = state.activeTab === id ? (openTabs[openTabs.length - 1] ?? 'explorer') : state.activeTab;
      const wavelengthDrafts = { ...state.wavelengthDrafts };
      delete wavelengthDrafts[id];
      return {
        openTabs,
        activeTab,
        wavelengthDrafts,
        equationVarDrafts: removeEquationVarDraftsForMethod(state.equationVarDrafts, id),
        formatDrafts: { ...state.formatDrafts, [id]: undefined },
      };
    });
  },

  setExplorerFolder: (id) => set({ explorerFolderId: id }),
  setExplorerSearch: (q) => set({ explorerSearch: q }),
  setExplorerTypeFilter: (t) => set({ explorerTypeFilter: t }),
  setExplorerStatusFilter: (status) => set({ explorerStatusFilter: status }),
  resetExplorerFilters: () => set({ explorerSearch: '', explorerTypeFilter: 'ALL', explorerStatusFilter: 'ALL' }),
  setExplorerSelectedId: (id) => set({ explorerSelectedId: id }),
  setExplorerInspectorOpen: (open) => {
    writePref('explorer-inspector', String(open));
    set({ explorerInspectorOpen: open });
  },
  toggleExplorerInspector: () => {
    const next = !get().explorerInspectorOpen;
    writePref('explorer-inspector', String(next));
    set({ explorerInspectorOpen: next });
  },

  toggleFavorite: (id) =>
    set((state) => ({
      methods: state.methods.map((m) => (m.id === id ? { ...m, isFavorited: !m.isFavorited } : m)),
    })),

  deleteMethod: (id) => {
    const state = get();
    const index = state.methods.findIndex((m) => m.id === id);
    if (index === -1) {
      return { ok: false, error: 'Method not found' };
    }
    const target = state.methods[index];
    if (isMethodReadOnly(target)) {
      const error = `Cannot delete controlled ${target.status.toLowerCase()} method`;
      get().notify(error, 'warning');
      return { ok: false, error };
    }

    const snapshot = deepClone(target);
    const nextMethods = state.methods.filter((m) => m.id !== id);
    const openTabs = state.openTabs.filter((t) => t !== id);
    const activeTab = state.activeTab === id ? (openTabs[openTabs.length - 1] ?? 'explorer') : state.activeTab;
    const explorerSelectedId = state.explorerSelectedId === id ? (nextMethods[0]?.id ?? null) : state.explorerSelectedId;
    const wavelengthDrafts = { ...state.wavelengthDrafts };
    delete wavelengthDrafts[id];

    set({
      methods: nextMethods,
      openTabs,
      activeTab,
      explorerSelectedId,
      wavelengthDrafts,
      equationVarDrafts: removeEquationVarDraftsForMethod(state.equationVarDrafts, id),
      formatDrafts: { ...state.formatDrafts, [id]: undefined },
    });

    get().addAuditLog('DELETE_METHOD', target.name, `Moved draft method (v${target.version}) to Recycle Bin`);
    get().notify(`Deleted "${target.name}"`, 'info', {
      durationMs: 5200,
      actions: [
        {
          label: 'Undo',
          onClick: () => {
            const current = get();
            if (current.methods.some((m) => m.id === snapshot.id)) return;
            const restored = [...current.methods];
            restored.splice(Math.min(index, restored.length), 0, snapshot);
            set({ methods: restored, explorerSelectedId: snapshot.id });
            get().addAuditLog('RESTORE_METHOD', snapshot.name, `Restored method (v${snapshot.version})`);
            get().notify(`Restored "${snapshot.name}"`, 'success');
          },
        },
      ],
    });
    return { ok: true };
  },

  createFolder: ({ name, parentId }) => {
    const state = get();
    const normalizedParentId = parentId ?? null;
    if (normalizedParentId !== null) {
      const parent = state.folders.find((f) => f.id === normalizedParentId && !f.virtual);
      if (!parent) {
        return { ok: false, error: 'Selected parent folder no longer exists' };
      }
    }

    const error = validateFolderName(name, normalizedParentId, state.folders);
    if (error) {
      return { ok: false, error };
    }

    const trimmed = name.trim();
    const newFolder: MethodFolder = {
      id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      parentId: normalizedParentId,
    };

    const nextFolders = [...state.folders, newFolder];
    const fullPath = getFolderPath(newFolder.id, nextFolders);
    const parentLabel = normalizedParentId ? getFolderPath(normalizedParentId, state.folders) : 'Library Root';

    set({ folders: nextFolders });
    get().addAuditLog('CREATE_FOLDER', fullPath, `Created folder under ${parentLabel}`);
    get().notify(`Created folder "${trimmed}"`, 'success');
    return { ok: true, folder: newFolder };
  },

  renameFolder: (folderId, name) => {
    const state = get();
    const target = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) {
      return { ok: false, error: 'Folder not found' };
    }

    const trimmed = name.trim();
    if (trimmed === target.name) {
      return { ok: true, folder: target };
    }

    const error = validateFolderName(trimmed, target.parentId ?? null, state.folders, folderId);
    if (error) {
      return { ok: false, error };
    }

    const updatedFolder: MethodFolder = { ...target, name: trimmed };
    const nextFolders = state.folders.map((f) => (f.id === folderId ? updatedFolder : f));
    const newPath = getFolderPath(folderId, nextFolders);

    set({ folders: nextFolders });
    get().addAuditLog('RENAME_FOLDER', newPath, `Renamed from "${target.name}" to "${trimmed}"`);
    get().notify(`Renamed folder to "${trimmed}"`, 'success');
    return { ok: true, folder: updatedFolder };
  },

  deleteFolder: (folderId, reassignFolderId) => {
    const state = get();
    const target = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) {
      return { ok: false, error: 'Folder not found' };
    }

    const oldPath = getFolderPath(folderId, state.folders);
    const descendantIds = getDescendantFolderIds(folderId, state.folders);
    const subfolderCount = Math.max(0, descendantIds.size - 1);
    const affectedCount = state.methods.filter((m) => descendantIds.has(m.folderId)).length;
    const remainingFolders = state.folders.filter((f) => !descendantIds.has(f.id));
    const remainingRealFolders = getRealFolders(remainingFolders);

    let destinationFolderId = '';
    if (affectedCount > 0) {
      if (reassignFolderId && remainingRealFolders.some((f) => f.id === reassignFolderId)) {
        destinationFolderId = reassignFolderId;
      } else if (reassignFolderId === null) {
        destinationFolderId = '';
      } else if (target.parentId && remainingRealFolders.some((f) => f.id === target.parentId)) {
        destinationFolderId = target.parentId;
      } else if (remainingRealFolders[0]) {
        destinationFolderId = remainingRealFolders[0].id;
      }
    }

    const nextMethods =
      affectedCount > 0
        ? state.methods.map((m) =>
            descendantIds.has(m.folderId) ? { ...m, folderId: destinationFolderId } : m
          )
        : state.methods;

    const nextExplorerFolderId = descendantIds.has(state.explorerFolderId)
      ? (target.parentId ?? 'all')
      : state.explorerFolderId;

    set({
      folders: remainingFolders,
      methods: nextMethods,
      explorerFolderId: nextExplorerFolderId,
    });

    const destinationLabel = destinationFolderId
      ? getFolderPath(destinationFolderId, remainingFolders)
      : 'Unassigned';

    const detailParts: string[] = [];
    if (subfolderCount > 0) {
      detailParts.push(`removed ${subfolderCount} ${subfolderCount === 1 ? 'subfolder' : 'subfolders'}`);
    }
    if (affectedCount > 0) {
      detailParts.push(
        `moved ${affectedCount} ${affectedCount === 1 ? 'method' : 'methods'} to ${destinationLabel}`
      );
    }

    get().addAuditLog(
      'DELETE_FOLDER',
      oldPath,
      detailParts.length > 0 ? `Deleted folder (${detailParts.join('; ')})` : 'Deleted empty folder'
    );
    get().notify(
      affectedCount > 0
        ? `Deleted "${target.name}" and moved ${affectedCount} ${affectedCount === 1 ? 'method' : 'methods'} to ${destinationLabel}`
        : `Deleted folder "${target.name}"`,
      'info'
    );
    return { ok: true };
  },

  moveFolder: (folderId, targetParentId, options) => {
    const state = get();
    const check = canMoveFolder(folderId, targetParentId, state.folders);
    if (!check.ok) {
      if (check.error) {
        get().notify(check.error, 'warning');
      }
      return { ok: false, error: check.error };
    }

    const source = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!source) {
      return { ok: false, error: 'Folder not found' };
    }

    const prevParentId = source.parentId ?? null;
    const normalizedTarget = targetParentId ?? null;
    const oldPath = getFolderPath(folderId, state.folders);
    const updatedFolder: MethodFolder = { ...source, parentId: normalizedTarget };
    const nextFolders = state.folders.map((f) => (f.id === folderId ? updatedFolder : f));
    const newPath = getFolderPath(folderId, nextFolders);
    const destLabel = normalizedTarget ? getFolderPath(normalizedTarget, state.folders) : 'Library Root';
    const feedbackId = nextNoticeId++;

    set({
      folders: nextFolders,
      lastMoveFeedback: {
        id: feedbackId,
        folderId,
        kind: 'folder',
        badge: options?.isUndo ? 'Restored' : 'Moved',
      },
    });
    get().addAuditLog('MOVE_FOLDER', newPath, `Moved from "${oldPath}" to "${destLabel}"`);

    const actions: ToastAction[] = [];
    if (!options?.isUndo && prevParentId !== normalizedTarget) {
      actions.push({
        label: 'Undo',
        onClick: () => {
          const s = get();
          if (prevParentId && !s.folders.some((f) => f.id === prevParentId && !f.virtual)) {
            s.notify('Previous parent folder no longer exists', 'warning');
            return;
          }
          s.moveFolder(folderId, prevParentId, { isUndo: true });
        },
      });
    }

    get().notify(
      options?.isUndo
        ? `Restored folder "${source.name}" to ${destLabel}`
        : `Moved folder "${source.name}" to ${destLabel}`,
      'success',
      { actions, durationMs: actions.length > 0 ? 4800 : 3600 }
    );
    return { ok: true, folder: updatedFolder };
  },

  moveMethodToFolder: (methodId, targetFolderId, options) => {
    const state = get();
    const method = state.methods.find((m) => m.id === methodId);
    if (!method) {
      return { ok: false, error: 'Method not found' };
    }
    const check = canMoveMethod(method, targetFolderId, state.folders);
    if (!check.ok) {
      if (check.error) {
        get().notify(check.error, 'warning');
      }
      return { ok: false, error: check.error };
    }
    const targetFolder = state.folders.find((f) => f.id === targetFolderId && !f.virtual);
    if (!targetFolder) {
      return { ok: false, error: 'Destination folder not found' };
    }

    const prevFolderId = method.folderId;
    const oldPath = getFolderPath(prevFolderId, state.folders);
    const newPath = getFolderPath(targetFolderId, state.folders);
    const nextMethods = state.methods.map((m) =>
      m.id === methodId ? { ...m, folderId: targetFolderId } : m
    );

    const prevFeedback = state.lastMoveFeedback;
    const isConsecutiveSameFolder =
      !options?.isUndo &&
      prevFeedback?.kind === 'method' &&
      prevFeedback.folderId === targetFolderId;
    const nextCount = isConsecutiveSameFolder ? (prevFeedback.count ?? 1) + 1 : 1;
    const feedbackId = nextNoticeId++;

    set({
      methods: nextMethods,
      lastMoveFeedback: {
        id: feedbackId,
        folderId: targetFolderId,
        kind: 'method',
        badge: options?.isUndo ? 'Restored' : `+${nextCount}`,
        count: nextCount,
        methodId,
      },
    });
    get().addAuditLog('MOVE_METHOD', method.name, `Moved from "${oldPath}" to "${newPath}"`);

    const actions: ToastAction[] = [];
    if (state.explorerFolderId !== targetFolderId) {
      actions.push({
        label: 'Open folder',
        to: METHODS_PATH,
        onClick: () => {
          const s = get();
          s.setActiveTab('explorer');
          s.setExplorerFolder(targetFolderId);
          s.setExplorerSelectedId(methodId);
          s.clearToast();
        },
      });
    }
    if (!options?.isUndo && prevFolderId && prevFolderId !== targetFolderId) {
      actions.push({
        label: 'Undo',
        onClick: () => {
          const s = get();
          if (!s.folders.some((f) => f.id === prevFolderId && !f.virtual)) {
            s.notify('Previous folder no longer exists', 'warning');
            return;
          }
          s.moveMethodToFolder(methodId, prevFolderId, { isUndo: true });
        },
      });
    }

    get().notify(
      options?.isUndo
        ? `Restored "${method.name}" to "${targetFolder.name}"`
        : `Moved "${method.name}" to "${targetFolder.name}"`,
      'success',
      { actions, durationMs: actions.length > 0 ? 5200 : 3600 }
    );
    return { ok: true, folder: targetFolder };
  },

  setActiveSection: (sec) => {
    const state = get();
    if (typeof state.activeTab === 'number') {
      state.flushEquationVarDraft({ methodId: state.activeTab });
    }
    set({ activeSection: sec });
  },
  setRightDockOpen: (v) => set({ rightDockOpen: v }),
  setRightDockTab: (tab) => set({ rightDockTab: tab }),
  setSelectedSampleId: (id) => set({ selectedSampleId: id }),
  setSelectedProcessId: (id) => {
    const state = get();
    if (state.selectedProcessId !== id && typeof state.activeTab === 'number' && state.selectedProcessId) {
      state.flushEquationVarDraft({ methodId: state.activeTab, stepId: state.selectedProcessId });
    }
    set({ selectedProcessId: id });
  },
  requestEquationSubTab: (stepId, tab) =>
    set({ equationSubTabRequest: { stepId, tab, nonce: Date.now() } }),

  addReferenceSpectrum: (rec) =>
    set((state) => ({
      referenceSpectra: [rec, ...state.referenceSpectra.filter((r) => r.id !== rec.id)],
    })),

  saveFavoriteEquation: (fav) => {
    const state = get();
    const trimmed = fav.name.trim();
    if (!trimmed) return null;
    if (state.favoriteEquations.some((item) => item.name.trim().toLowerCase() === trimmed.toLowerCase())) {
      state.notify(`Favorite equation "${trimmed}" already exists`, 'warning');
      return null;
    }
    const created: FavoriteEquation = {
      ...deepClone(fav),
      id: `fav_${Date.now()}`,
      name: trimmed,
    };
    set({ favoriteEquations: [...state.favoriteEquations, created] });
    state.notify(`Saved "${trimmed}" to favorite equations`, 'success');
    return created;
  },

  mutateActiveMethod: (mutator, options = {}) => {
    const { recordUndo = true } = options;
    const state = get();
    if (state.activeTab === 'explorer') return;
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const current = state.methods[idx];
    if (isMethodReadOnly(current)) return;

    const prevSnapshot = deepClone(current);
    const nextDraft = deepClone(current);
    const { samples, tableFormat } = nextDraft;
    const rowCount = samples.length;
    mutator(nextDraft);
    syncEquationColumns(nextDraft);
    const a = nextDraft.accessories;
    const rowsChanged = samples !== nextDraft.samples || rowCount !== samples.length || tableFormat !== nextDraft.tableFormat;
    if (rowsChanged || current.instrumentSubType !== nextDraft.instrumentSubType ||
      JSON.stringify(a) !== JSON.stringify(current.accessories)) {
      syncAccessories(nextDraft, current, rowsChanged);
    }
    nextDraft.dirty = true;
    nextDraft.updatedAt = nowIsoTimestamp();

    const nextMethods = [...state.methods];
    nextMethods[idx] = nextDraft;

    const nextHistory = { ...state.history };
    if (recordUndo) {
      const existing = nextHistory[current.id] ?? { undo: [], redo: [] };
      const undo = [...existing.undo, prevSnapshot].slice(-30);
      nextHistory[current.id] = { undo, redo: [] };
    }

    set({
      methods: nextMethods,
      history: nextHistory,
      equationVarDrafts: pruneEquationVarDraftsForMethod(state.equationVarDrafts, nextDraft),
      toast: state.toast?.message === SAVE_BLOCKED ? null : state.toast,
    });
  },

  undo: () => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const id = state.activeTab;
    const idx = state.methods.findIndex((m) => m.id === id);
    if (idx === -1 || isMethodReadOnly(state.methods[idx])) return;
    const stack = state.history[id];
    if (!stack || stack.undo.length === 0) return;

    const currentSnapshot = deepClone(state.methods[idx]);
    const prev = stack.undo[stack.undo.length - 1];
    const nextMethods = [...state.methods];
    nextMethods[idx] = prev;

    set({
      methods: nextMethods,
      equationVarDrafts: pruneEquationVarDraftsForMethod(state.equationVarDrafts, prev, currentSnapshot),
      history: {
        ...state.history,
        [id]: {
          undo: stack.undo.slice(0, -1),
          redo: [...stack.redo, currentSnapshot],
        },
      },
    });
    get().notify('Undid last change', 'info');
  },

  redo: () => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const id = state.activeTab;
    const idx = state.methods.findIndex((m) => m.id === id);
    if (idx === -1 || isMethodReadOnly(state.methods[idx])) return;
    const stack = state.history[id];
    if (!stack || stack.redo.length === 0) return;

    const currentSnapshot = deepClone(state.methods[idx]);
    const next = stack.redo[stack.redo.length - 1];
    const nextMethods = [...state.methods];
    nextMethods[idx] = next;

    set({
      methods: nextMethods,
      equationVarDrafts: pruneEquationVarDraftsForMethod(state.equationVarDrafts, next, currentSnapshot),
      history: {
        ...state.history,
        [id]: {
          undo: [...stack.undo, currentSnapshot],
          redo: stack.redo.slice(0, -1),
        },
      },
    });
    get().notify('Redid change', 'info');
  },

  openNewDialog: (mode = 'blank', cloneId) =>
    set((state) => ({
      newDialogOpen: true,
      newDialogMode: mode,
      newDialogCloneId: cloneId ?? state.newDialogCloneId,
    })),

  closeNewDialog: () => set({ newDialogOpen: false }),

  createBlankMethod: ({ instrumentSubType, methodType, name, folderId }) => {
    const state = get();
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const created = createMethodSeed({
      id: newId,
      name: name.trim() || `New_${methodType}_${newId}`,
      folderId,
      methodType,
      instrumentSubType,
      status: 'Draft',
      isNew: true,
      dirty: true,
      updatedAt: nowIsoTimestamp(),
    });
    set({
      methods: [created, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      selectedSampleId: created.samples[0]?.id ?? null,
      selectedProcessId: created.preProcessChain[0]?.id ?? created.postProcessChain[0]?.id ?? null,
      newDialogOpen: false,
    });
    get().notify(`Created and opened "${created.name}"`, 'success');
  },

  createClonedMethod: (sourceId, name, folderId) => {
    get().flushEquationVarDraft({ methodId: sourceId });
    const state = get();
    const src = state.methods.find((m) => m.id === sourceId) ?? state.methods[0];
    if (!src) return;
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const cloned = deepClone(src);
    cloned.id = newId;
    cloned.name = name.trim() || `${src.name}_Copy`;
    if (folderId && state.folders.some((f) => f.id === folderId && !f.virtual)) {
      cloned.folderId = folderId;
    }
    cloned.status = 'Draft';
    cloned.version = 1;
    cloned.dirty = true;
    cloned.isNew = true;
    cloned.updatedAt = nowIsoTimestamp();
    set({
      methods: [cloned, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      selectedSampleId: cloned.samples[0]?.id ?? null,
      selectedProcessId: cloned.preProcessChain[0]?.id ?? cloned.postProcessChain[0]?.id ?? null,
      newDialogOpen: false,
    });
    get().notify(`Cloned "${cloned.name}" from "${src.name}"`, 'success');
  },

  createImportedMethod: (fileName, folderId) => {
    const state = get();
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const resolvedFolderId =
      folderId && state.folders.some((f) => f.id === folderId && !f.virtual) ? folderId : undefined;
    const created = createMethodSeed({
      id: newId,
      name: (fileName || 'Imported_UV_SOP').replace(/\.wlmx$/i, ''),
      folderId: resolvedFolderId,
      methodType: 'Scan',
      description: 'Imported from .wlmx method package',
      status: 'Draft',
      dirty: true,
      isNew: true,
      updatedAt: nowIsoTimestamp(),
    });
    set({
      methods: [created, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      newDialogOpen: false,
    });
    get().notify(`Imported method "${created.name}"`, 'success');
  },

  openSaveDialog: (isSaveAs) => {
    const flush = get().flushEquationVarDraft();
    const state = get();
    if (!flush.ok) {
      state.closeSaveDialog();
      state.setRightDockOpen(true);
      state.setRightDockTab('validation');
      state.notify(SAVE_BLOCKED, 'error');
      return;
    }
    const method = state.methods.find(m => m.id === state.activeTab);
    if (!method || !canSave(state, method)) return;
    set({ saveDialogOpen: true, saveDialogIsSaveAs: isSaveAs });
  },
  closeSaveDialog: () => set({ saveDialogOpen: false }),

  saveCurrentMethodDirect: () => {
    const flush = get().flushEquationVarDraft();
    const state = get();
    if (state.activeTab === 'explorer') return;
    if (!flush.ok) {
      state.closeSaveDialog();
      state.setRightDockOpen(true);
      state.setRightDockTab('validation');
      state.notify(SAVE_BLOCKED, 'error');
      return;
    }
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const cur = state.methods[idx];
    if (!canSave(state, cur)) return;
    if (cur.isNew) {
      set({ saveDialogOpen: true, saveDialogIsSaveAs: false });
      return;
    }
    const nextMethods = [...state.methods];
    nextMethods[idx] = { ...cur, dirty: false, updatedAt: nowIsoTimestamp() };
    set({ methods: nextMethods });
    get().addAuditLog('SAVE_METHOD', cur.name, `Saved method changes (v${cur.version})`);
    get().notify(`Method "${cur.name}" saved`, 'success');
  },

  confirmSaveDialog: ({ name, description, folderId, isSaveAs, saveCorrection = true, saveCalibration = true }) => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const cur = state.methods[idx];

    if (!canSave(state, cur)) return;
    const nextCorrection = saveCorrection
      ? cur.correction
      : { ...cur.correction, use100Baseline: false, use0Baseline: false };
    if (isSaveAs) {
      const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
      const copy = deepClone(cur);
      copy.correction = deepClone(nextCorrection);
      copy.responses = saveCalibration ? copy.responses : {};
      copy.id = newId;
      copy.name = name.trim();
      copy.description = description.trim();
      copy.folderId = folderId;
      copy.status = 'Draft';
      copy.version = 1;
      copy.dirty = false;
      copy.isNew = false;
      copy.updatedAt = nowIsoTimestamp();
      set({
        methods: [copy, ...state.methods],
        openTabs: [...state.openTabs, newId],
        activeTab: newId,
        saveDialogOpen: false,
      });
      get().addAuditLog('SAVE_AS_METHOD', copy.name, `Saved as copy of ${cur.name}`);
      get().notify(`Saved as "${copy.name}"`, 'success');
    } else {
      const nextMethods = [...state.methods];
      nextMethods[idx] = {
        ...cur,
        correction: nextCorrection,
        responses: saveCalibration ? cur.responses : {},
        name: name.trim(),
        description: description.trim(),
        folderId,
        dirty: false,
        isNew: false,
        updatedAt: nowIsoTimestamp(),
      };
      set({ methods: nextMethods, saveDialogOpen: false });
      get().addAuditLog('CREATE_METHOD', name.trim(), 'Initial method save');
      get().notify(`New method "${name.trim()}" saved`, 'success');
    }
  },

  setFormatDraft: (id, format) => set(state => ({
    formatDrafts: { ...state.formatDrafts, [id]: format },
  })),
  setAuditDialogOpen: (open) => set({ auditDialogOpen: open }),
  requestESign: (req) => set({ eSignRequest: req }),
  closeESign: () => set({ eSignRequest: null }),

  addAuditLog: (action, target, detail, user) =>
    set((state) => ({
      auditLogs: [
        {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          time: nowTimeStr(),
          user: user?.trim() || 'Supervisor',
          action,
          target,
          detail,
        },
        ...state.auditLogs,
      ],
    })),

  updateActiveMethodStatus: (status, incrementVersion = false) =>
    set((state) => {
      if (state.activeTab === 'explorer') return state;
      const nextMethods = state.methods.map((m) =>
        m.id === state.activeTab
          ? { ...m, status, version: incrementVersion ? m.version + 1 : m.version, updatedAt: nowIsoTimestamp() }
          : m
      );
      const updated = nextMethods.find((m) => m.id === state.activeTab);
      return {
        methods: nextMethods,
        equationVarDrafts: updated
          ? pruneEquationVarDraftsForMethod(state.equationVarDrafts, updated)
          : state.equationVarDrafts,
      };
    }),

  notify: (message, severity = 'success', options) =>
    set({
      toast: {
        id: nextNoticeId++,
        message,
        severity,
        actions: options?.actions,
        durationMs: options?.durationMs,
      },
    }),
  clearToast: () => set({ toast: null }),
  clearMoveFeedback: (id) =>
    set((state) =>
      id === undefined || state.lastMoveFeedback?.id === id
        ? { lastMoveFeedback: null }
        : state
    ),
}));
