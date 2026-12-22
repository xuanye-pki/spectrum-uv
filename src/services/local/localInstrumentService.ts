import type {
  AutosamplerControlSetting,
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  InstrumentAccessoryDescriptor,
  InstrumentIpvSetup,
  InstrumentRecord,
  LampAfterSelfCheckSetting,
  ManualControlSetting,
  PeltierControlSetting,
  RegisterInstrumentInput,
  SelfCheckRunResult,
  SelfCheckStepState,
  SipperControlSetting,
  StirrerSpeed,
  TestConnectionInput,
  TestConnectionResult,
  UpdateInstrumentInput,
} from '@/contracts';
import { getInstrumentCapabilities } from '@/contracts';
import type { InstrumentSubType } from '@/schemas/methodSchema';
import { nowIsoTimestamp } from '@/utils/dateTime';
import type { IInstrumentService, ServiceMutationResult, SignedTicket } from '../contracts';
import type { LocalInstrumentTelemetryService } from './localTelemetryService';

function createInitialInstruments(): InstrumentRecord[] {
  const now = nowIsoTimestamp();
  return [
    {
      id: 'local-lambda-365-plus',
      guid: 'guid-l365p-0041',
      displayName: 'Lambda 365+ · Bench A',
      subType: 'Lambda 365+',
      serialNumber: 'L365P-2026-0041',
      connectionType: 'tcp',
      host: '192.168.10.21',
      port: 5000,
      agentName: 'LAB-WS-01',
      deviceSource: 'physical',
      location: 'Analytical Lab · Bay 2',
      notes: 'Primary QC dual-beam UV-Vis workstation',
      status: 'connected',
      lockedBy: 'Supervisor',
      lockedBySelf: true,
      lastConnectedAt: now,
      verifiedAt: now,
      isEnabled: true,
      ipvStatus: 'Pass',
      defaultIpvName: 'USP <857> Quarterly Qualification',
      uvLampAfterSelfCheck: true,
      visibleLampAfterSelfCheck: true,
      accessories: [
        { type: 'Peltier', name: 'PTCK Peltier Controller', connected: true, peltierKind: 'PTCK' },
        { type: 'CellChanger', name: '6 + 1 Cell Changer', connected: true, cellChangerType: 6 },
        { type: 'AutoSampler', name: 'S25 Autosampler', connected: true, autoSamplerModel: 'S25' },
        { type: 'Sipper', name: 'Peristaltic Sipper', connected: true },
        { type: 'Stirrer', name: 'Magnetic Stirrer', connected: true },
      ],
    },
    {
      id: 'local-lambda-35-peak',
      guid: 'guid-l35p-1108',
      displayName: 'Lambda 35 Peak · QC-2',
      subType: 'Lambda 35 Peak',
      serialNumber: 'L35P-2025-1108',
      connectionType: 'com',
      comPort: 'COM4',
      agentName: 'LAB-WS-02',
      deviceSource: 'physical',
      location: 'Analytical Lab · Bay 4',
      notes: 'Routine dissolution and pharmacopoeia testing',
      status: 'idle',
      lockedBy: null,
      lockedBySelf: false,
      lastConnectedAt: '2026-12-20T09:15:00.000Z',
      verifiedAt: '2026-12-20T09:15:00.000Z',
      isEnabled: true,
      ipvStatus: 'Overdue',
      defaultIpvName: 'Ph. Eur. Wavelength & Stray Light',
      uvLampAfterSelfCheck: true,
      visibleLampAfterSelfCheck: false,
      accessories: [
        { type: 'Peltier', name: 'Routine Peltier', connected: true, peltierKind: 'Routine' },
        { type: 'CellChanger', name: '5 + 1 Cell Changer', connected: true, cellChangerType: 5 },
        { type: 'Stirrer', name: 'Magnetic Stirrer', connected: true },
      ],
    },
    {
      id: 'local-lambda-365-sim',
      guid: 'guid-l365-sim-01',
      displayName: 'Lambda 365 · Simulator',
      subType: 'Lambda 365',
      serialNumber: 'SIM-L365-0001',
      connectionType: 'tcp',
      host: '127.0.0.1',
      port: 5055,
      agentName: 'LOCAL-SIM-AGENT',
      deviceSource: 'simulator',
      location: 'Virtual Workbench',
      notes: 'Offline simulator for method development and accessory QA',
      status: 'idle',
      lockedBy: null,
      lockedBySelf: false,
      lastConnectedAt: '2026-12-19T16:40:00.000Z',
      verifiedAt: '2026-12-19T16:40:00.000Z',
      isEnabled: true,
      ipvStatus: 'None',
      defaultIpvName: null,
      uvLampAfterSelfCheck: true,
      visibleLampAfterSelfCheck: true,
      accessories: [
        { type: 'Peltier', name: 'PTCK Peltier Controller', connected: true, peltierKind: 'PTCK' },
        { type: 'CellChanger', name: '8 + 1 Cell Changer', connected: true, cellChangerType: 8 },
        { type: 'Sipper', name: 'Peristaltic Sipper', connected: true },
      ],
    },
  ];
}

function createDefaultManualSetting(subType: InstrumentRecord['subType']): ManualControlSetting {
  const caps = getInstrumentCapabilities(subType);
  return {
    wavelengthNm: 260,
    ordinateMode: 'A',
    slitWidthNm: 1,
    responseTimeSec: caps.defaultResponseTimeSec,
    alignmentMode: false,
    uvLampOn: true,
    visibleLampOn: true,
    lampChangeNm: 340,
    baseline100T: true,
    baseline0T: false,
  };
}

function createDefaultPeltierSetting(): PeltierControlSetting {
  return {
    isPeltierOn: false,
    targetTempC: 25.0,
    errorRangeC: 0.5,
    monitor: 'Block',
    isBlockOn: true,
    isProbe1On: true,
    isProbe2On: false,
    probe1OffsetC: 0.0,
    probe2OffsetC: 0.0,
  };
}

function createDefaultCellChangerSetting(instrument: InstrumentRecord): CellChangerControlSetting {
  const acc = instrument.accessories.find((a) => a.type === 'CellChanger');
  const type = acc?.cellChangerType ?? 6;
  const calibrationSteps = Array.from({ length: type }, (_, idx) => 120 + idx * 410);
  return {
    cellChangerType: type,
    position: 1,
    calibrationSteps,
  };
}

function createDefaultSipperSetting(): SipperControlSetting {
  return {
    sampleTimeSec: 2.0,
    delayTimeSec: 2.0,
    flushMode: 'flush',
    flushTimeSec: 3.0,
    pumpSpeedRpm: 80.0,
    maxPumpSpeedRpm: 100.0,
  };
}

function createDefaultAutosamplerSetting(instrument: InstrumentRecord): AutosamplerControlSetting {
  const acc = instrument.accessories.find((a) => a.type === 'AutoSampler');
  const model = acc?.autoSamplerModel ?? 'S25';
  const isS10 = model === 'S10';
  return {
    model,
    trayName: isS10 ? 'TrayF' : `${model}x60`,
    fillTimeSec: 3.0,
    delayTimeSec: 2.0,
    flushMode: 'flush',
    flushTimeSec: 4.0,
    position: 1,
    probeDepthMm: 45,
    maxProbeDepthMm: isS10 ? 120 : 152,
    capacity: 60,
  };
}

const DEFAULT_IPV_SETUPS: InstrumentIpvSetup[] = [
  {
    id: 'ipv-usp-857',
    name: 'USP <857> Quarterly Qualification',
    standard: 'USP <857>',
    intervalDays: 90,
  },
  {
    id: 'ipv-ph-eur',
    name: 'Ph. Eur. Wavelength & Stray Light',
    standard: 'Ph. Eur. 2.2.25',
    intervalDays: 90,
  },
  {
    id: 'ipv-jp-photometric',
    name: 'JP Photometric Accuracy Check',
    standard: 'JP 2.24',
    intervalDays: 180,
  },
];

function buildCalibrationTrace(steps: number[]): CellChangerCalibrationPoint[] {
  const maxStep = (steps.at(-1) ?? 2000) + 250;
  const points: CellChangerCalibrationPoint[] = [];
  for (let step = 0; step <= maxStep; step += 25) {
    let signal = 4.2;
    for (const peak of steps) {
      const dist = (step - peak) / 38;
      signal += 88 * Math.exp(-0.5 * dist * dist);
    }
    points.push({ step, signal: Number(signal.toFixed(2)) });
  }
  return points;
}

export class LocalInstrumentService implements IInstrumentService {
  private instruments: InstrumentRecord[];
  private defaultInstrumentId: string | null = 'local-lambda-365-plus';
  private manualSettings = new Map<string, ManualControlSetting>();
  private peltierSettings = new Map<string, PeltierControlSetting>();
  private cellChangerSettings = new Map<string, CellChangerControlSetting>();
  private autosamplerSettings = new Map<string, AutosamplerControlSetting>();
  private sipperSettings = new Map<string, SipperControlSetting>();
  private stirrerSpeeds = new Map<string, StirrerSpeed>();
  private nextId = 4;

  constructor(private readonly telemetry: LocalInstrumentTelemetryService) {
    this.instruments = createInitialInstruments();
    for (const inst of this.instruments) {
      this.manualSettings.set(inst.id, createDefaultManualSetting(inst.subType));
      this.peltierSettings.set(inst.id, createDefaultPeltierSetting());
      this.cellChangerSettings.set(inst.id, createDefaultCellChangerSetting(inst));
      this.autosamplerSettings.set(inst.id, createDefaultAutosamplerSetting(inst));
      this.sipperSettings.set(inst.id, createDefaultSipperSetting());
      this.stirrerSpeeds.set(inst.id, 'stop');
    }
    const connected = this.instruments.find((i) => i.status === 'connected');
    if (connected) {
      this.syncTelemetryForInstrument(connected);
    }
  }

  private clone(inst: InstrumentRecord): InstrumentRecord {
    return {
      ...inst,
      accessories: inst.accessories.map((a) => ({ ...a })),
    };
  }

  private syncRealTimeTelemetryForInstrument(inst: InstrumentRecord): void {
    const manual = this.manualSettings.get(inst.id) ?? createDefaultManualSetting(inst.subType);
    const current = this.telemetry.getLatestRealTime();
    this.telemetry.emitRealTime({
      ...current,
      instrumentId: inst.id,
      instrumentSubType: inst.subType,
      instrumentStatus: inst.status === 'connected' ? 'Ready' : 'Disconnected',
      wavelengthNm: manual.alignmentMode ? 0 : manual.wavelengthNm,
      slitWidthNm: manual.slitWidthNm,
      slitUnit: manual.slitWidthNm === 0 ? '' : 'nm',
      ordinateUnit: manual.ordinateMode,
      uvLampOn: manual.uvLampOn,
      visibleLampOn: manual.visibleLampOn,
      isInitialized: true,
      timestamp: nowIsoTimestamp(),
    });
  }

  private syncTelemetryForInstrument(inst: InstrumentRecord): void {
    const peltier = this.peltierSettings.get(inst.id);
    const cellChanger = this.cellChangerSettings.get(inst.id);
    const stirrer = this.stirrerSpeeds.get(inst.id) ?? 'stop';

    this.syncRealTimeTelemetryForInstrument(inst);

    const peltierAcc = inst.accessories.find((a) => a.type === 'Peltier' && a.connected);
    if (peltierAcc && peltier) {
      this.telemetry.emitPeltier({
        controllerKind: peltierAcc.peltierKind ?? 'PTCK',
        statusDesc: peltier.isPeltierOn ? 'Controlling' : 'Standby',
        targetTempC: peltier.targetTempC,
        monitor: peltier.monitor,
        isBlockOn: peltier.isBlockOn,
        blockTempC: peltier.isPeltierOn ? peltier.targetTempC : 23.4,
        isProbe1On: peltier.isProbe1On,
        probe1TempC: peltier.isProbe1On
          ? Number(((peltier.isPeltierOn ? peltier.targetTempC - 0.1 : 23.2) + peltier.probe1OffsetC).toFixed(2))
          : null,
        isProbe2On: peltier.isProbe2On,
        probe2TempC: peltier.isProbe2On
          ? Number(((peltier.isPeltierOn ? peltier.targetTempC - 0.2 : 23.1) + peltier.probe2OffsetC).toFixed(2))
          : null,
        predictedTempC: peltier.isPeltierOn ? peltier.targetTempC : null,
        externalProbeTempC: null,
        unit: '°C',
        timestamp: nowIsoTimestamp(),
      });
    } else {
      this.telemetry.emitPeltier(null);
    }

    this.telemetry.emitAccessories({
      cellChanger: inst.accessories.some((a) => a.type === 'CellChanger' && a.connected)
        ? { position: cellChanger?.position ?? 1 }
        : undefined,
      sipper: inst.accessories.some((a) => a.type === 'Sipper' && a.connected)
        ? { state: 'Ready' }
        : undefined,
      stirrer: inst.accessories.some((a) => a.type === 'Stirrer' && a.connected)
        ? { state: stirrer === 'stop' ? 'Stopped' : stirrer.charAt(0).toUpperCase() + stirrer.slice(1) }
        : undefined,
      autoSampler: inst.accessories.some((a) => a.type === 'AutoSampler' && a.connected)
        ? {
            state: 'Ready',
            position: this.autosamplerSettings.get(inst.id)?.position ?? 1,
            probeDepthMm: this.autosamplerSettings.get(inst.id)?.probeDepthMm ?? 45,
          }
        : undefined,
    });
  }

  async listInstruments(): Promise<InstrumentRecord[]> {
    return this.instruments.map((inst) => this.clone(inst));
  }

  async getDefaultInstrumentId(): Promise<string | null> {
    return this.defaultInstrumentId;
  }

  async setDefaultInstrument(id: string | null): Promise<ServiceMutationResult<string | null>> {
    if (id !== null && !this.instruments.some((i) => i.id === id)) {
      return { ok: false, error: 'Instrument not found' };
    }
    this.defaultInstrumentId = id;
    return { ok: true, data: id };
  }

  async testConnection(input: TestConnectionInput): Promise<TestConnectionResult> {
    if (input.connectionType === 'tcp') {
      const host = input.host?.trim() ?? '';
      const port = Number(input.port);
      if (!host || !Number.isInteger(port) || port < 1 || port > 65535) {
        return { ok: false, error: 'Enter a valid host address and TCP port (1–65535).' };
      }
    } else {
      const comPort = input.comPort?.trim() ?? '';
      if (!comPort) {
        return { ok: false, error: 'Enter a valid COM port (e.g., COM4).' };
      }
    }

    const prefix =
      input.deviceSource === 'simulator'
        ? 'SIM'
        : input.subType === 'Lambda 35 Peak'
          ? 'L35P'
          : input.subType === 'Lambda 365+'
            ? 'L365P'
            : 'L365';
    const existing = input.instrumentId
      ? this.instruments.find((i) => i.id === input.instrumentId)
      : undefined;
    const serialNumber =
      existing?.serialNumber || `${prefix}-2026-${String(1000 + this.nextId * 37).slice(-4)}`;

    const detectedAccessories: InstrumentAccessoryDescriptor[] =
      input.deviceSource === 'simulator'
        ? (input.configuredAccessories ?? []).map((a) => ({ ...a, connected: true }))
        : existing?.accessories.length
          ? existing.accessories.map((a) => ({ ...a }))
          : input.subType === 'Lambda 35 Peak'
            ? [
                { type: 'Peltier', name: 'Routine Peltier', connected: true, peltierKind: 'Routine' },
                { type: 'CellChanger', name: '5 + 1 Cell Changer', connected: true, cellChangerType: 5 },
              ]
            : [
                { type: 'Peltier', name: 'PTCK Peltier Controller', connected: true, peltierKind: 'PTCK' },
                { type: 'CellChanger', name: '6 + 1 Cell Changer', connected: true, cellChangerType: 6 },
                { type: 'Sipper', name: 'Peristaltic Sipper', connected: true },
              ];

    return {
      ok: true,
      verificationId: `verify-${Date.now()}`,
      serialNumber,
      verifiedAt: nowIsoTimestamp(),
      detectedAccessories,
    };
  }

  async registerInstrument(
    input: RegisterInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const displayName = input.displayName.trim();
    if (!displayName) {
      return { ok: false, error: 'Instrument name is required.' };
    }
    const id = `local-inst-${this.nextId++}`;
    const record: InstrumentRecord = {
      id,
      guid: `guid-${id}`,
      displayName,
      subType: input.subType,
      serialNumber: input.serialNumber?.trim() || '',
      connectionType: input.connectionType,
      host: input.connectionType === 'tcp' ? input.host?.trim() : undefined,
      port: input.connectionType === 'tcp' ? input.port : undefined,
      comPort: input.connectionType === 'com' ? input.comPort?.trim() : undefined,
      agentName: input.deviceSource === 'simulator' ? 'LOCAL-SIM-AGENT' : 'LAB-WS-LOCAL',
      deviceSource: input.deviceSource,
      location: input.location?.trim() || '',
      notes: input.notes?.trim() || '',
      status: 'idle',
      lockedBy: null,
      lockedBySelf: false,
      lastConnectedAt: null,
      verifiedAt: input.verifiedAt ?? null,
      isEnabled: true,
      ipvStatus: 'None',
      defaultIpvName: null,
      uvLampAfterSelfCheck: true,
      visibleLampAfterSelfCheck: true,
      accessories: input.accessories.map((a) => ({ ...a })),
    };

    this.instruments.push(record);
    this.manualSettings.set(id, createDefaultManualSetting(record.subType));
    this.peltierSettings.set(id, createDefaultPeltierSetting());
    this.cellChangerSettings.set(id, createDefaultCellChangerSetting(record));
    this.autosamplerSettings.set(id, createDefaultAutosamplerSetting(record));
    this.sipperSettings.set(id, createDefaultSipperSetting());
    this.stirrerSpeeds.set(id, 'stop');
    return { ok: true, data: this.clone(record) };
  }

  async updateInstrument(
    id: string,
    input: UpdateInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const idx = this.instruments.findIndex((i) => i.id === id);
    if (idx < 0) return { ok: false, error: 'Instrument not found.' };
    const prev = this.instruments[idx];
    const next: InstrumentRecord = {
      ...prev,
      displayName: input.displayName !== undefined ? input.displayName.trim() : prev.displayName,
      connectionType: input.connectionType ?? prev.connectionType,
      host: input.host !== undefined ? input.host.trim() : prev.host,
      port: input.port !== undefined ? input.port : prev.port,
      comPort: input.comPort !== undefined ? input.comPort.trim() : prev.comPort,
      deviceSource: input.deviceSource ?? prev.deviceSource,
      serialNumber: input.serialNumber !== undefined ? input.serialNumber.trim() : prev.serialNumber,
      location: input.location !== undefined ? input.location.trim() : prev.location,
      notes: input.notes !== undefined ? input.notes.trim() : prev.notes,
      verifiedAt: input.verifiedAt !== undefined ? input.verifiedAt : prev.verifiedAt,
      accessories: input.accessories ? input.accessories.map((a) => ({ ...a })) : prev.accessories,
    };
    this.instruments[idx] = next;
    this.cellChangerSettings.set(id, createDefaultCellChangerSetting(next));
    this.autosamplerSettings.set(id, createDefaultAutosamplerSetting(next));
    if (next.status === 'connected') {
      this.syncTelemetryForInstrument(next);
    }
    return { ok: true, data: this.clone(next) };
  }

  async archiveInstrument(id: string): Promise<ServiceMutationResult> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    if (target.status === 'connected') {
      return { ok: false, error: 'Disconnect the instrument before removing it.' };
    }
    this.instruments = this.instruments.filter((i) => i.id !== id);
    if (this.defaultInstrumentId === id) {
      this.defaultInstrumentId = null;
    }
    return { ok: true };
  }

  async lockAndConnect(
    id: string,
    options?: { force?: boolean }
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    if (target.status === 'offline' || target.status === 'lost') {
      return { ok: false, error: 'Instrument is offline and cannot be connected.' };
    }
    if (target.status === 'busy' && !target.lockedBySelf && !options?.force) {
      return {
        ok: false,
        error: `Instrument is currently locked by ${target.lockedBy ?? 'another user'}.`,
      };
    }

    // Disconnect any previously connected instrument
    for (const inst of this.instruments) {
      if (inst.id !== id && inst.status === 'connected') {
        inst.status = 'idle';
        inst.lockedBy = null;
        inst.lockedBySelf = false;
      }
    }

    target.status = 'connected';
    target.lockedBy = 'Supervisor';
    target.lockedBySelf = true;
    target.lastConnectedAt = nowIsoTimestamp();
    if (!target.verifiedAt) {
      target.verifiedAt = target.lastConnectedAt;
    }

    await this.telemetry.connect(target.id);
    this.syncTelemetryForInstrument(target);
    return { ok: true, data: this.clone(target) };
  }

  async unlockAndDisconnect(id: string): Promise<ServiceMutationResult> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    target.status = 'idle';
    target.lockedBy = null;
    target.lockedBySelf = false;
    await this.telemetry.disconnect();
    const latest = this.telemetry.getLatestRealTime();
    this.telemetry.emitRealTime({
      ...latest,
      instrumentStatus: 'Disconnected',
      timestamp: nowIsoTimestamp(),
    });
    return { ok: true };
  }

  async updateLampAfterSelfCheck(
    id: string,
    setting: LampAfterSelfCheckSetting
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    target.uvLampAfterSelfCheck = setting.uvLampAfterSelfCheck;
    target.visibleLampAfterSelfCheck = setting.visibleLampAfterSelfCheck;
    return { ok: true, data: this.clone(target) };
  }

  async runSelfCheck(
    id: string,
    options?: {
      onStep?: (steps: SelfCheckStepState[]) => void;
      signal?: AbortSignal;
    }
  ): Promise<SelfCheckRunResult> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target || target.status !== 'connected') {
      return {
        ok: false,
        simulated: true,
        steps: [],
        summary: 'Self-check unavailable',
        error: 'Connect the target instrument before running Self-Check.',
      };
    }

    const steps: SelfCheckStepState[] = getInstrumentCapabilities(target.subType).selfCheckSteps.map(
      (s) => ({
        key: s.key,
        label: s.label,
        status: 'waiting',
      })
    );
    options?.onStep?.(steps.map((s) => ({ ...s })));

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        options?.signal?.addEventListener(
          'abort',
          () => {
            clearTimeout(timer);
            resolve();
          },
          { once: true }
        );
      });

    for (let i = 0; i < steps.length; i++) {
      if (options?.signal?.aborted) {
        return {
          ok: false,
          simulated: true,
          aborted: true,
          steps: steps.map((s) => ({ ...s })),
          summary: 'Self-check aborted',
          error: 'Self-check was aborted before completion.',
        };
      }
      steps[i] = { ...steps[i], status: 'testing' };
      options?.onStep?.(steps.map((s) => ({ ...s })));
      await wait(70);

      if (options?.signal?.aborted) {
        return {
          ok: false,
          simulated: true,
          aborted: true,
          steps: steps.map((s) => ({ ...s })),
          summary: 'Self-check aborted',
          error: 'Self-check was aborted before completion.',
        };
      }
      steps[i] = { ...steps[i], status: 'pass' };
      options?.onStep?.(steps.map((s) => ({ ...s })));
    }

    return {
      ok: true,
      simulated: true,
      steps: steps.map((s) => ({ ...s })),
      summary: `Simulated self-check passed (${steps.length}/${steps.length} checks)`,
    };
  }

  async getManualSetting(id: string): Promise<ManualControlSetting> {
    const inst = this.instruments.find((i) => i.id === id);
    const existing = this.manualSettings.get(id);
    return existing ? { ...existing } : createDefaultManualSetting(inst?.subType ?? 'Lambda 365+');
  }

  async applyManualSetting(
    id: string,
    setting: ManualControlSetting
  ): Promise<ServiceMutationResult<ManualControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!setting.alignmentMode) {
      if (!Number.isFinite(setting.wavelengthNm) || setting.wavelengthNm < 190 || setting.wavelengthNm > 1100) {
        return { ok: false, error: 'Wavelength must be between 190 and 1100 nm.' };
      }
    }
    if (!Number.isFinite(setting.lampChangeNm) || setting.lampChangeNm < 190 || setting.lampChangeNm > 1100) {
      return { ok: false, error: 'Lamp Changeover must be between 190 and 1100 nm.' };
    }
    if (!Number.isFinite(setting.responseTimeSec) || setting.responseTimeSec <= 0) {
      return { ok: false, error: 'Response time must be a positive number.' };
    }

    const normalized: ManualControlSetting = {
      ...setting,
      wavelengthNm: setting.alignmentMode ? 0 : setting.wavelengthNm,
      baseline100T: setting.baseline0T ? true : setting.baseline100T,
    };
    this.manualSettings.set(id, normalized);
    if (inst.status === 'connected') {
      this.syncRealTimeTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...normalized } };
  }

  async autoZero(id: string): Promise<ServiceMutationResult<{ measurementValue: number }>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst || inst.status !== 'connected') {
      return { ok: false, error: 'Connect an instrument before running AutoZero.' };
    }
    const manual = this.manualSettings.get(id);
    if (manual?.ordinateMode === 'E1' || manual?.ordinateMode === 'E2') {
      return { ok: false, error: 'AutoZero is not available in E1 or E2 ordinate mode.' };
    }
    const current = this.telemetry.getLatestRealTime();
    const zeroVal = manual?.ordinateMode === '%T' || manual?.ordinateMode === '%R' ? 100.0 : 0.0;
    this.telemetry.emitRealTime({
      ...current,
      measurementValue: zeroVal,
      timestamp: nowIsoTimestamp(),
    });
    return { ok: true, data: { measurementValue: zeroVal } };
  }

  async getPeltierSetting(id: string): Promise<PeltierControlSetting> {
    return { ...(this.peltierSettings.get(id) ?? createDefaultPeltierSetting()) };
  }

  async applyPeltierSetting(
    id: string,
    setting: PeltierControlSetting
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!Number.isFinite(setting.targetTempC) || setting.targetTempC < -5 || setting.targetTempC > 100) {
      return { ok: false, error: 'Target temperature must be between -5 and 100 °C.' };
    }
    if (!Number.isFinite(setting.errorRangeC) || setting.errorRangeC < 0 || setting.errorRangeC > 1) {
      return { ok: false, error: 'Error range must be between 0 and 1 °C.' };
    }
    this.peltierSettings.set(id, { ...setting });
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...setting } };
  }

  async setPeltierPower(
    id: string,
    on: boolean
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    const current = this.peltierSettings.get(id) ?? createDefaultPeltierSetting();
    const next: PeltierControlSetting = { ...current, isPeltierOn: on };
    this.peltierSettings.set(id, next);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...next } };
  }

  async setPeltierProbeOffset(
    id: string,
    probe: 1 | 2,
    offsetC: number
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!Number.isFinite(offsetC) || offsetC < -5 || offsetC > 5) {
      return { ok: false, error: 'Probe offset must be between -5 and 5 °C.' };
    }
    const current = this.peltierSettings.get(id) ?? createDefaultPeltierSetting();
    const next: PeltierControlSetting =
      probe === 1 ? { ...current, probe1OffsetC: offsetC } : { ...current, probe2OffsetC: offsetC };
    this.peltierSettings.set(id, next);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...next } };
  }

  async autoTunePeltier(id: string): Promise<ServiceMutationResult> {
    const current = this.peltierSettings.get(id);
    if (current?.isPeltierOn) {
      return { ok: false, error: 'Turn Peltier off before starting Auto Tune.' };
    }
    return { ok: true };
  }

  async getCellChangerSetting(id: string): Promise<CellChangerControlSetting> {
    const inst = this.instruments.find((i) => i.id === id);
    const existing = this.cellChangerSettings.get(id);
    if (existing) return { ...existing, calibrationSteps: [...existing.calibrationSteps] };
    return inst
      ? createDefaultCellChangerSetting(inst)
      : { cellChangerType: 6, position: 1, calibrationSteps: [120, 530, 940, 1350, 1760, 2170] };
  }

  async moveCellChanger(
    id: string,
    position: number
  ): Promise<ServiceMutationResult<CellChangerControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    const current = await this.getCellChangerSetting(id);
    if (position < 1 || position > current.cellChangerType) {
      return { ok: false, error: `Position must be between 1 and ${current.cellChangerType}.` };
    }
    const next: CellChangerControlSetting = { ...current, position };
    this.cellChangerSettings.set(id, next);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...next, calibrationSteps: [...next.calibrationSteps] } };
  }

  async runCellChangerCalibration(
    id: string
  ): Promise<ServiceMutationResult<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!getInstrumentCapabilities(inst.subType).supportsCellChangerCalibration) {
      return { ok: false, error: 'Cell changer calibration is not supported on Lambda 35 Peak.' };
    }
    const current = await this.getCellChangerSetting(id);
    const steps = current.calibrationSteps.map((s, idx) => s + ((idx % 2 === 0 ? 4 : -3)));
    return {
      ok: true,
      data: {
        steps,
        trace: buildCalibrationTrace(steps),
      },
    };
  }

  async saveCellChangerCalibration(
    id: string,
    steps: number[],
    _signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<CellChangerControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!getInstrumentCapabilities(inst.subType).supportsCellChangerCalibration) {
      return { ok: false, error: 'Cell changer calibration is not supported on Lambda 35 Peak.' };
    }
    const current = await this.getCellChangerSetting(id);
    const next: CellChangerControlSetting = { ...current, calibrationSteps: [...steps] };
    this.cellChangerSettings.set(id, next);
    return { ok: true, data: { ...next, calibrationSteps: [...next.calibrationSteps] } };
  }

  async getSipperSetting(id: string): Promise<SipperControlSetting> {
    return { ...(this.sipperSettings.get(id) ?? createDefaultSipperSetting()) };
  }

  async fillSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    if (!Number.isFinite(setting.sampleTimeSec) || setting.sampleTimeSec < 0 || setting.sampleTimeSec > 9999) {
      return { ok: false, error: 'Sample time must be between 0 and 9999 s.' };
    }
    if (!Number.isFinite(setting.delayTimeSec) || setting.delayTimeSec < 0 || setting.delayTimeSec > 9999) {
      return { ok: false, error: 'Delay time must be between 0 and 9999 s.' };
    }
    if (!Number.isFinite(setting.pumpSpeedRpm) || setting.pumpSpeedRpm <= 0 || setting.pumpSpeedRpm > setting.maxPumpSpeedRpm) {
      return { ok: false, error: `Pump speed must be within 0.01–${setting.maxPumpSpeedRpm} rpm.` };
    }
    this.sipperSettings.set(id, { ...setting });
    this.telemetry.emitAccessories({ sipper: { state: 'Filled' } });
    return { ok: true };
  }

  async flushSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    if (!Number.isFinite(setting.flushTimeSec) || setting.flushTimeSec < 0 || setting.flushTimeSec > 9999) {
      return { ok: false, error: 'Flush time must be between 0 and 9999 s.' };
    }
    if (!Number.isFinite(setting.pumpSpeedRpm) || setting.pumpSpeedRpm <= 0 || setting.pumpSpeedRpm > setting.maxPumpSpeedRpm) {
      return { ok: false, error: `Pump speed must be within 0.01–${setting.maxPumpSpeedRpm} rpm.` };
    }
    this.sipperSettings.set(id, { ...setting });
    this.telemetry.emitAccessories({
      sipper: { state: setting.flushMode === 'flush' ? 'Flushed' : 'Returned' },
    });
    return { ok: true };
  }

  async getStirrerSpeed(id: string): Promise<StirrerSpeed> {
    return this.stirrerSpeeds.get(id) ?? 'stop';
  }

  async applyStirrerSpeed(
    id: string,
    speed: StirrerSpeed
  ): Promise<ServiceMutationResult<StirrerSpeed>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    this.stirrerSpeeds.set(id, speed);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: speed };
  }

  async getAutosamplerSetting(id: string): Promise<AutosamplerControlSetting> {
    const inst = this.instruments.find((i) => i.id === id);
    const existing = this.autosamplerSettings.get(id);
    if (existing) return { ...existing };
    return inst
      ? createDefaultAutosamplerSetting(inst)
      : {
          model: 'S25',
          trayName: 'S25x60',
          fillTimeSec: 3.0,
          delayTimeSec: 2.0,
          flushMode: 'flush',
          flushTimeSec: 4.0,
          position: 1,
          probeDepthMm: 45,
          maxProbeDepthMm: 152,
          capacity: 60,
        };
  }

  async updateAutosamplerSetting(
    id: string,
    setting: AutosamplerControlSetting
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    if (!Number.isFinite(setting.fillTimeSec) || setting.fillTimeSec < 0 || setting.fillTimeSec > 9999) {
      return { ok: false, error: 'Fill time must be between 0 and 9999 s.' };
    }
    if (!Number.isFinite(setting.delayTimeSec) || setting.delayTimeSec < 0 || setting.delayTimeSec > 9999) {
      return { ok: false, error: 'Delay time must be between 0 and 9999 s.' };
    }
    if (!Number.isFinite(setting.flushTimeSec) || setting.flushTimeSec < 0 || setting.flushTimeSec > 9999) {
      return { ok: false, error: 'Purge time must be between 0 and 9999 s.' };
    }
    const normalized: AutosamplerControlSetting = {
      ...setting,
      position: Math.min(setting.capacity, Math.max(0, Math.round(setting.position))),
      probeDepthMm: Math.min(setting.maxProbeDepthMm, Math.max(0, Math.round(setting.probeDepthMm))),
    };
    this.autosamplerSettings.set(id, normalized);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...normalized } };
  }

  async gotoAutosamplerPosition(
    id: string,
    position: number | 'home' | 'rinse'
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    const current = await this.getAutosamplerSetting(id);
    const nextPos =
      position === 'home' ? 0 : position === 'rinse' ? 0 : Math.min(current.capacity, Math.max(1, Math.round(position)));
    const next: AutosamplerControlSetting = { ...current, position: nextPos };
    this.autosamplerSettings.set(id, next);
    if (inst.status === 'connected') {
      this.telemetry.emitAccessories({
        autoSampler: {
          state: position === 'home' ? 'Home' : position === 'rinse' ? 'Rinsed' : 'Positioned',
          position: nextPos,
          probeDepthMm: next.probeDepthMm,
        },
      });
    }
    return { ok: true, data: { ...next } };
  }

  async setAutosamplerProbeDepth(
    id: string,
    depthMm: number
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const inst = this.instruments.find((i) => i.id === id);
    if (!inst) return { ok: false, error: 'Instrument not found.' };
    const current = await this.getAutosamplerSetting(id);
    if (depthMm < 0 || depthMm > current.maxProbeDepthMm) {
      return { ok: false, error: `Probe depth must be within 0–${current.maxProbeDepthMm} mm.` };
    }
    const next: AutosamplerControlSetting = { ...current, probeDepthMm: Math.round(depthMm) };
    this.autosamplerSettings.set(id, next);
    if (inst.status === 'connected') {
      this.syncTelemetryForInstrument(inst);
    }
    return { ok: true, data: { ...next } };
  }

  async listIpvSetups(_subType: InstrumentSubType): Promise<InstrumentIpvSetup[]> {
    return DEFAULT_IPV_SETUPS.map((s) => ({ ...s }));
  }

  async setDefaultIpvSetup(
    id: string,
    setupName: string | null
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    target.defaultIpvName = setupName;
    return { ok: true, data: this.clone(target) };
  }

  private nextIpvOutcome: InstrumentRecord['ipvStatus'] | null = null;
  private pendingIpvRuns = new Map<
    string,
    {
      instrumentId: string;
      setupName: string;
      outcome: InstrumentRecord['ipvStatus'];
      saved: boolean;
    }
  >();

  setNextIpvOutcome(outcome: InstrumentRecord['ipvStatus'] | null): void {
    this.nextIpvOutcome = outcome;
  }

  async performIpv(
    id: string,
    setupName: string,
    signedTicket?: SignedTicket,
    performId?: string
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    const outcome = this.nextIpvOutcome ?? 'Pass';
    this.nextIpvOutcome = null;
    if (performId && !signedTicket) {
      this.pendingIpvRuns.set(performId, {
        instrumentId: id,
        setupName,
        outcome,
        saved: false,
      });
      // Return execution result preview without overwriting persisted signed ipvStatus yet.
      return { ok: true, data: { ...this.clone(target), ipvStatus: outcome } };
    }
    target.ipvStatus = outcome;
    if (!target.defaultIpvName) {
      target.defaultIpvName = setupName;
    }
    return { ok: true, data: this.clone(target) };
  }

  async saveIpvResult(
    id: string,
    performId: string,
    setupName: string,
    _signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const target = this.instruments.find((i) => i.id === id);
    if (!target) return { ok: false, error: 'Instrument not found.' };
    const run = this.pendingIpvRuns.get(performId);
    if (!run) {
      return { ok: false, error: `IPV execution "${performId}" was not found.` };
    }
    if (run.instrumentId !== id) {
      return { ok: false, error: 'IPV execution belongs to a different instrument.' };
    }
    if (run.saved) {
      return { ok: false, error: `IPV execution "${performId}" has already been saved.` };
    }
    run.saved = true;
    target.ipvStatus = run.outcome;
    if (!target.defaultIpvName) {
      target.defaultIpvName = setupName;
    }
    return { ok: true, data: this.clone(target) };
  }
}
