import type { InstrumentSubType } from '@/schemas/methodSchema';
import type { AbscissaUnit, ProcessOrdinateUnit } from '@/schemas/processingSchema';
import type {
  ListTrayLayoutRes,
  PbDtoTrayLayout,
  PbDtoTrayLayoutSetting,
  SpectrumFileValidationDto,
} from './touchUiDtos';

/**
 * Reserved contract for binary `.sp` and delimited text spectrum file decoding.
 * Aligns with TouchUI `ComWrapperApi.validateSpectrumFile` / `uploadSpectrum`.
 */
export type SpectrumFileFormat = 'sp' | 'csv' | 'tsv' | 'txt';

export interface DecodedSpectrumPoint {
  x: number;
  y: number;
}

export interface DecodedSpectrumPayload {
  name: string;
  format: SpectrumFileFormat;
  abscissaUnit: AbscissaUnit;
  ordinateUnit: ProcessOrdinateUnit;
  points: DecodedSpectrumPoint[];
  minX: number;
  maxX: number;
  checksumValid?: boolean;
  metadata?: Record<string, string | number | boolean>;
}

export interface SpectrumDecodeResult {
  ok: boolean;
  payload?: DecodedSpectrumPayload;
  error?: string;
  requiresBackend?: boolean;
}

export interface ISpectrumFileDecoder {
  readonly id: string;
  readonly supportedExtensions: readonly SpectrumFileFormat[];
  canDecode(fileName: string, headerBytes?: Uint8Array): boolean;
  validateFile(fileName: string, content: string | ArrayBuffer): Promise<SpectrumFileValidationDto>;
  decode(fileName: string, content: string | ArrayBuffer): Promise<SpectrumDecodeResult>;
}

/**
 * Reserved contract for instrument tray hardware service.
 * Supports S10 (excluding Lambda 35 Peak), S23, S25, per-model maxZ, and custom tray imports.
 */
export type AutoSamplerModelId = 'S10' | 'S23' | 'S25';

export interface TrayLayoutDescriptor {
  model: AutoSamplerModelId;
  name: string;
  displayName: string;
  capacity: number;
  multiRinse: number;
  isCustom?: boolean;
  raw?: PbDtoTrayLayout;
}

export interface AutoSamplerModelSpec {
  model: AutoSamplerModelId;
  supportedInstruments: readonly InstrumentSubType[];
  defaultTrayName: string;
  maxX: number;
  maxY: number;
  maxZ: number;
  fileExt: string;
  trays: TrayLayoutDescriptor[];
}

export interface ITrayHardwareService {
  queryTrayLayouts(instrumentSubType?: InstrumentSubType): Promise<AutoSamplerModelSpec[]>;
  getModelSpec(
    model: AutoSamplerModelId,
    instrumentSubType?: InstrumentSubType
  ): Promise<AutoSamplerModelSpec | null>;
  getMaxProbeDepth(model: AutoSamplerModelId, instrumentSubType?: InstrumentSubType): Promise<number>;
  importCustomTray(
    model: AutoSamplerModelId,
    fileName: string,
    content: string
  ): Promise<{ ok: boolean; tray?: TrayLayoutDescriptor; error?: string }>;
  toWireResponse(): Promise<ListTrayLayoutRes>;
  fromWireSetting?(setting: PbDtoTrayLayoutSetting): AutoSamplerModelSpec;
}

/**
 * Reserved contracts for SignalR instrument telemetry and measured temperature data
 * (PTCK ActualTemp / CalcTemp / Monitor and Routine Peltier block / external probe).
 */
export type TelemetryConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export interface RealTimeInstrumentTelemetry {
  instrumentId: string;
  instrumentSubType: InstrumentSubType;
  instrumentStatus: string;
  wavelengthNm: number;
  slitWidthNm: number;
  slitUnit: string;
  measurementValue: number | null;
  ordinateUnit: string;
  uvLampOn: boolean;
  visibleLampOn: boolean;
  isInitialized: boolean;
  showStatusOnly: boolean;
  showWarning: boolean;
  warningMessage: string;
  timestamp: string;
}

export type TemperatureControllerKind = 'PTCK' | 'Routine';
export type TemperatureMonitorChannel = 'Block' | 'Probe 1' | 'Probe 2';

export interface PeltierTelemetrySnapshot {
  controllerKind: TemperatureControllerKind;
  statusDesc: string;
  targetTempC: number | null;
  monitor: TemperatureMonitorChannel;
  isBlockOn: boolean;
  blockTempC: number | null;
  isProbe1On: boolean;
  probe1TempC: number | null;
  isProbe2On: boolean;
  probe2TempC: number | null;
  predictedTempC: number | null;
  externalProbeTempC: number | null;
  unit: '°C';
  timestamp: string;
}

export interface MeasuredSampleTemperature {
  sampleId: string;
  controllerKind: TemperatureControllerKind;
  actualTempC: number | null;
  calcTempC: number | null;
  monitor: TemperatureMonitorChannel;
  blockTempC: number | null;
  externalProbeTempC: number | null;
  capturedAt: string;
}

export interface AccessoryTelemetrySnapshot {
  autoSampler?: {
    state: string;
    position: number | null;
    probeDepthMm: number | null;
  };
  cellChanger?: {
    position: number | null;
  };
  sipper?: {
    state: string;
  };
  stirrer?: {
    state: string;
  };
}
