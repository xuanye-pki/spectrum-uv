import type { InstrumentSubType } from '@/schemas/methodSchema';
import type { AutoSamplerModelId, TemperatureControllerKind, TemperatureMonitorChannel } from './hardwareContracts';

export type InstrumentConnectionType = 'tcp' | 'com';
export type InstrumentDeviceSource = 'physical' | 'simulator';
export type InstrumentConnectionStatus = 'connected' | 'idle' | 'busy' | 'offline' | 'lost';
export type InstrumentIpvStatus = 'None' | 'Pass' | 'Fail' | 'Overdue';

export type InstrumentAccessoryType =
  | 'Peltier'
  | 'CellChanger'
  | 'AutoSampler'
  | 'Sipper'
  | 'Stirrer';

export type CellChangerModelCode = 1 | 5 | 6 | 8;

export interface InstrumentAccessoryDescriptor {
  type: InstrumentAccessoryType;
  name: string;
  connected: boolean;
  peltierKind?: TemperatureControllerKind;
  cellChangerType?: CellChangerModelCode;
  autoSamplerModel?: AutoSamplerModelId;
}

export interface InstrumentRecord {
  id: string;
  guid: string;
  displayName: string;
  subType: InstrumentSubType;
  serialNumber: string;
  connectionType: InstrumentConnectionType;
  host?: string;
  port?: number;
  comPort?: string;
  agentName: string;
  deviceSource: InstrumentDeviceSource;
  location?: string;
  notes?: string;
  status: InstrumentConnectionStatus;
  lockedBy?: string | null;
  lockedBySelf?: boolean;
  lastConnectedAt: string | null;
  verifiedAt: string | null;
  isEnabled: boolean;
  ipvStatus: InstrumentIpvStatus;
  defaultIpvName?: string | null;
  uvLampAfterSelfCheck: boolean;
  visibleLampAfterSelfCheck: boolean;
  accessories: InstrumentAccessoryDescriptor[];
}

export interface RegisterInstrumentInput {
  displayName: string;
  subType: InstrumentSubType;
  connectionType: InstrumentConnectionType;
  host?: string;
  port?: number;
  comPort?: string;
  deviceSource: InstrumentDeviceSource;
  serialNumber?: string;
  location?: string;
  notes?: string;
  verifiedAt?: string | null;
  accessories: InstrumentAccessoryDescriptor[];
}

export interface UpdateInstrumentInput {
  displayName?: string;
  connectionType?: InstrumentConnectionType;
  host?: string;
  port?: number;
  comPort?: string;
  deviceSource?: InstrumentDeviceSource;
  serialNumber?: string;
  location?: string;
  notes?: string;
  verifiedAt?: string | null;
  accessories?: InstrumentAccessoryDescriptor[];
}

export interface TestConnectionInput {
  instrumentId?: string;
  subType: InstrumentSubType;
  connectionType: InstrumentConnectionType;
  host?: string;
  port?: number;
  comPort?: string;
  deviceSource: InstrumentDeviceSource;
  configuredAccessories?: InstrumentAccessoryDescriptor[];
}

export interface TestConnectionResult {
  ok: boolean;
  verificationId?: string;
  serialNumber?: string;
  verifiedAt?: string;
  detectedAccessories?: InstrumentAccessoryDescriptor[];
  error?: string;
}

export type OrdinateModeOption = 'A' | '%T' | 'E1' | 'E2' | '%R';

export interface ManualControlSetting {
  wavelengthNm: number;
  ordinateMode: OrdinateModeOption;
  slitWidthNm: number;
  responseTimeSec: number;
  alignmentMode: boolean;
  uvLampOn: boolean;
  visibleLampOn: boolean;
  lampChangeNm: number;
  baseline100T: boolean;
  baseline0T: boolean;
}

export type SelfCheckStepKey =
  | 'MainBoard'
  | 'TungstenIntensity'
  | 'D2Intensity'
  | 'SlitCalibration'
  | 'FilterCalibration'
  | 'D2Peaks'
  | 'DarkIntensity';

export type SelfCheckStepStatus = 'waiting' | 'testing' | 'pass' | 'warning' | 'fail';

export interface SelfCheckStepState {
  key: SelfCheckStepKey;
  label: string;
  status: SelfCheckStepStatus;
  detail?: string;
}

export interface SelfCheckRunResult {
  ok: boolean;
  simulated: boolean;
  aborted?: boolean;
  steps: SelfCheckStepState[];
  summary: string;
  error?: string;
}

export interface LampAfterSelfCheckSetting {
  uvLampAfterSelfCheck: boolean;
  visibleLampAfterSelfCheck: boolean;
}

export interface PeltierControlSetting {
  isPeltierOn: boolean;
  targetTempC: number;
  errorRangeC: number;
  monitor: TemperatureMonitorChannel;
  isBlockOn: boolean;
  isProbe1On: boolean;
  isProbe2On: boolean;
  probe1OffsetC: number;
  probe2OffsetC: number;
}

export interface CellChangerControlSetting {
  cellChangerType: CellChangerModelCode;
  position: number;
  calibrationSteps: number[];
}

export interface CellChangerCalibrationPoint {
  step: number;
  signal: number;
}

export type SipperFlushMode = 'flush' | 'sampleReturn';

export interface SipperControlSetting {
  sampleTimeSec: number;
  delayTimeSec: number;
  flushMode: SipperFlushMode;
  flushTimeSec: number;
  pumpSpeedRpm: number;
  maxPumpSpeedRpm: number;
}

export type StirrerSpeed = 'stop' | 'low' | 'medium' | 'high';

export interface AutosamplerControlSetting {
  model: AutoSamplerModelId;
  trayName: string;
  fillTimeSec: number;
  delayTimeSec: number;
  flushMode: SipperFlushMode;
  flushTimeSec: number;
  position: number;
  probeDepthMm: number;
  maxProbeDepthMm: number;
  capacity: number;
}

export interface InstrumentIpvSetup {
  id: string;
  name: string;
  standard: string;
  intervalDays: number;
}

export interface InstrumentCommandLogEntry {
  id: string;
  time: string;
  category:
    | 'Connection'
    | 'Manual'
    | 'Self-Check'
    | 'Peltier'
    | 'Cell Changer'
    | 'Autosampler'
    | 'Sipper'
    | 'Stirrer'
    | 'IPV';
  command: string;
  outcome: 'success' | 'warning' | 'error' | 'info';
  detail: string;
}

export interface InstrumentModelCapabilities {
  subType: InstrumentSubType;
  slitOptions: ReadonlyArray<{ value: number; label: string }>;
  responseTimeOptions: readonly number[];
  defaultResponseTimeSec: number;
  supportsCellChangerCalibration: boolean;
  supportsLampAfterSelfCheck: boolean;
  supportsAutoSamplerS10: boolean;
  selfCheckSteps: ReadonlyArray<{ key: SelfCheckStepKey; label: string }>;
}

export const CELL_CHANGER_MODEL_LABELS: Record<CellChangerModelCode, string> = {
  1: '1 + 1 Cell Changer',
  5: '5 + 1 Cell Changer',
  6: '6 + 1 Cell Changer',
  8: '8 + 1 Cell Changer',
};

export function getInstrumentCapabilities(subType: InstrumentSubType): InstrumentModelCapabilities {
  if (subType === 'Lambda 35 Peak') {
    return {
      subType,
      slitOptions: [
        { value: 0.5, label: '0.5 nm' },
        { value: 1, label: '1.0 nm' },
        { value: 2, label: '2.0 nm' },
        { value: 4, label: '4.0 nm' },
      ],
      responseTimeOptions: [0.1, 0.2, 0.5, 1.0, 2.0, 5.0],
      defaultResponseTimeSec: 0.5,
      supportsCellChangerCalibration: false,
      supportsLampAfterSelfCheck: true,
      supportsAutoSamplerS10: false,
      selfCheckSteps: [
        { key: 'MainBoard', label: 'Main Board' },
        { key: 'TungstenIntensity', label: 'Tungsten Lamp Intensity' },
        { key: 'D2Intensity', label: 'Deuterium Lamp Intensity' },
        { key: 'DarkIntensity', label: 'Dark Current Intensity' },
        { key: 'D2Peaks', label: 'Deuterium Peak Verification' },
      ],
    };
  }

  return {
    subType,
    slitOptions: [
      { value: 0, label: 'Two Fiber' },
      { value: 0.5, label: '0.5 nm' },
      { value: 1, label: '1.0 nm' },
      { value: 2, label: '2.0 nm' },
      { value: 5, label: '5.0 nm' },
      { value: 20, label: '20.0 nm' },
    ],
    responseTimeOptions: [0.05, 0.1, 0.2, 0.5, 1.0, 2.0, 5.0, 10.0],
    defaultResponseTimeSec: 1.0,
    supportsCellChangerCalibration: true,
    supportsLampAfterSelfCheck: false,
    supportsAutoSamplerS10: true,
    selfCheckSteps: [
      { key: 'MainBoard', label: 'Main Board' },
      { key: 'TungstenIntensity', label: 'Tungsten Lamp Intensity' },
      { key: 'D2Intensity', label: 'Deuterium Lamp Intensity' },
      { key: 'SlitCalibration', label: 'Slit Calibration' },
      { key: 'FilterCalibration', label: 'Filter Calibration' },
      { key: 'D2Peaks', label: 'Deuterium Peak Verification' },
      { key: 'DarkIntensity', label: 'Dark Current Intensity' },
    ],
  };
}
