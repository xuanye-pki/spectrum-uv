import type {
  AccessoryTelemetrySnapshot,
  PeltierTelemetrySnapshot,
  RealTimeInstrumentTelemetry,
  TelemetryConnectionState,
} from '@/contracts';
import { nowIsoTimestamp } from '@/utils/dateTime';
import type { IInstrumentTelemetryService, ServiceMessageEvent } from '../contracts';

export function createDefaultRealTimeTelemetry(
  instrumentId = 'local-lambda-365-plus'
): RealTimeInstrumentTelemetry {
  return {
    instrumentId,
    instrumentSubType: 'Lambda 365+',
    instrumentStatus: 'Ready',
    wavelengthNm: 260.0,
    slitWidthNm: 1.0,
    slitUnit: 'nm',
    measurementValue: 0.4285,
    ordinateUnit: 'A',
    uvLampOn: true,
    visibleLampOn: true,
    isInitialized: true,
    showStatusOnly: false,
    showWarning: false,
    warningMessage: '',
    timestamp: nowIsoTimestamp(),
  };
}

export class LocalInstrumentTelemetryService implements IInstrumentTelemetryService {
  private connectionState: TelemetryConnectionState = 'disconnected';
  private realTime: RealTimeInstrumentTelemetry = createDefaultRealTimeTelemetry();
  private peltier: PeltierTelemetrySnapshot | null = null;
  private accessories: AccessoryTelemetrySnapshot = {};

  private stateListeners = new Set<(state: TelemetryConnectionState) => void>();
  private realTimeListeners = new Set<(t: RealTimeInstrumentTelemetry) => void>();
  private peltierListeners = new Set<(p: PeltierTelemetrySnapshot | null) => void>();
  private accessoryListeners = new Set<(a: AccessoryTelemetrySnapshot) => void>();
  private messageListeners = new Set<(e: ServiceMessageEvent) => void>();
  private conflictListeners = new Set<(msg: string) => void>();

  async connect(instrumentId: string): Promise<void> {
    this.setState('connecting');
    this.realTime = {
      ...this.realTime,
      instrumentId,
      timestamp: nowIsoTimestamp(),
    };
    this.setState('connected');
    this.emitRealTime(this.realTime);
  }

  async disconnect(): Promise<void> {
    this.emitPeltier(null);
    this.accessories = {};
    this.accessoryListeners.forEach((cb) => cb({}));
    this.setState('disconnected');
  }

  getConnectionState(): TelemetryConnectionState {
    return this.connectionState;
  }

  getLatestRealTime(): RealTimeInstrumentTelemetry {
    return { ...this.realTime };
  }

  getLatestPeltier(): PeltierTelemetrySnapshot | null {
    return this.peltier ? { ...this.peltier } : null;
  }

  getLatestAccessories(): AccessoryTelemetrySnapshot {
    return { ...this.accessories };
  }

  async setAlignment(enabled: boolean): Promise<{ ok: boolean; message?: string }> {
    this.realTime = {
      ...this.realTime,
      wavelengthNm: enabled ? 0 : 260.0,
      timestamp: nowIsoTimestamp(),
    };
    this.emitRealTime(this.realTime);
    return {
      ok: true,
      message: enabled ? 'Optical Alignment enabled (0 nm)' : 'Optical Alignment disabled',
    };
  }

  /** Test/simulation helper to push live instrument readings. */
  emitRealTime(snapshot: RealTimeInstrumentTelemetry): void {
    this.realTime = { ...snapshot };
    this.realTimeListeners.forEach((cb) => cb(this.getLatestRealTime()));
  }

  /** Test/simulation helper to push PTCK / Routine Peltier temperature telemetry. */
  emitPeltier(snapshot: PeltierTelemetrySnapshot | null): void {
    this.peltier = snapshot && { ...snapshot };
    this.peltierListeners.forEach((cb) => cb(this.getLatestPeltier()));
  }

  /** Test/simulation helper to push accessory status updates. */
  emitAccessories(snapshot: AccessoryTelemetrySnapshot): void {
    this.accessories = { ...this.accessories, ...snapshot };
    this.accessoryListeners.forEach((cb) => cb(this.getLatestAccessories()));
  }

  /** Test/simulation helper to push instrument service messages. */
  emitServiceMessage(event: ServiceMessageEvent): void {
    this.messageListeners.forEach((cb) => cb(event));
  }

  /** Test/simulation helper to push instrument lock conflicts. */
  emitConnectionConflict(message: string): void {
    this.conflictListeners.forEach((cb) => cb(message));
  }

  onConnectionStateChange(listener: (state: TelemetryConnectionState) => void): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  onRealTimeDisplay(listener: (telemetry: RealTimeInstrumentTelemetry) => void): () => void {
    this.realTimeListeners.add(listener);
    return () => this.realTimeListeners.delete(listener);
  }

  onPeltierDisplay(listener: (snapshot: PeltierTelemetrySnapshot | null) => void): () => void {
    this.peltierListeners.add(listener);
    return () => this.peltierListeners.delete(listener);
  }

  onAccessoryStatus(listener: (snapshot: AccessoryTelemetrySnapshot) => void): () => void {
    this.accessoryListeners.add(listener);
    return () => this.accessoryListeners.delete(listener);
  }

  onServiceMessage(listener: (event: ServiceMessageEvent) => void): () => void {
    this.messageListeners.add(listener);
    return () => this.messageListeners.delete(listener);
  }

  onConnectionConflict(listener: (message: string) => void): () => void {
    this.conflictListeners.add(listener);
    return () => this.conflictListeners.delete(listener);
  }

  private setState(next: TelemetryConnectionState): void {
    if (this.connectionState === next) return;
    this.connectionState = next;
    this.stateListeners.forEach((cb) => cb(next));
  }
}
