import { EnumTaskStatus } from '@/contracts';
import type {
  AutosamplerControlSetting,
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  InstrumentCommandLogEntry,
  InstrumentRecord,
  LampAfterSelfCheckSetting,
  ManualControlSetting,
  PeltierControlSetting,
  RegisterInstrumentInput,
  SipperControlSetting,
  StirrerSpeed,
  TestConnectionInput,
  UpdateInstrumentInput,
} from '@/contracts';
import { getWorkbenchServices } from '@/services';
import { nowIsoTimestamp } from '@/utils/dateTime';
import type { InstrumentControlSection, InstrumentSlice, WorkbenchSliceCreator } from '../types';

let nextCmdLogId = 1;

function makeCommandLog(
  category: InstrumentCommandLogEntry['category'],
  command: string,
  outcome: InstrumentCommandLogEntry['outcome'],
  detail: string
): InstrumentCommandLogEntry {
  return {
    id: `icmd-${nextCmdLogId++}`,
    time: nowIsoTimestamp(),
    category,
    command,
    outcome,
    detail,
  };
}

export const createInstrumentSlice: WorkbenchSliceCreator<InstrumentSlice> = (set, get) => {
  function getInterlockReason(): string | null {
    if (get().selfCheckRunning) {
      return 'Operation blocked while System Self-Check is running.';
    }
    const acquiring =
      get().instrumentTelemetry.instrumentStatus === 'Acquiring' ||
      get().tasks.some((t) => t.dto.status === EnumTaskStatus.InProgress);
    if (acquiring) {
      return 'Operation blocked while acquisition task is in progress.';
    }
    return null;
  }

  async function loadControlState(instrumentId: string) {
    const svc = getWorkbenchServices().instruments;
    const inst = get().instruments.find((i) => i.id === instrumentId);
    const partialErrors: string[] = [];

    const results = await Promise.allSettled([
      svc.getManualSetting(instrumentId),
      svc.getPeltierSetting(instrumentId),
      svc.getCellChangerSetting(instrumentId),
      svc.getAutosamplerSetting(instrumentId),
      svc.getSipperSetting(instrumentId),
      svc.getStirrerSpeed(instrumentId),
      svc.listIpvSetups(inst?.subType ?? 'Lambda 365+'),
    ]);

    const manualControl = results[0].status === 'fulfilled' ? results[0].value : get().manualControl;
    if (results[0].status === 'rejected') partialErrors.push('Manual control settings failed to load.');

    const peltierControl = results[1].status === 'fulfilled' ? results[1].value : get().peltierControl;
    if (results[1].status === 'rejected') partialErrors.push('Peltier settings failed to load.');

    const cellChangerControl = results[2].status === 'fulfilled' ? results[2].value : get().cellChangerControl;
    if (results[2].status === 'rejected') partialErrors.push('Cell Changer settings failed to load.');

    const autosamplerControl = results[3].status === 'fulfilled' ? results[3].value : get().autosamplerControl;
    if (results[3].status === 'rejected') partialErrors.push('Autosampler settings failed to load.');

    const sipperControl = results[4].status === 'fulfilled' ? results[4].value : get().sipperControl;
    if (results[4].status === 'rejected') partialErrors.push('Sipper settings failed to load.');

    const stirrerSpeed = results[5].status === 'fulfilled' ? results[5].value : get().stirrerSpeed;
    if (results[5].status === 'rejected') partialErrors.push('Stirrer state failed to load.');

    const ipvSetups = results[6].status === 'fulfilled' ? results[6].value : get().ipvSetups;
    if (results[6].status === 'rejected') partialErrors.push('IPV setups failed to load.');

    set((state) => ({
      manualControl,
      peltierControl,
      cellChangerControl,
      cellChangerCalibrationTrace: [],
      autosamplerControl,
      sipperControl,
      stirrerSpeed,
      ipvSetups,
      alignEnabled: manualControl?.alignmentMode ?? state.alignEnabled,
      instrumentPartialErrors: partialErrors,
    }));
  }

  return {
    instruments: [],
    instrumentsLoaded: false,
    selectedInstrumentId: null,
    connectedInstrumentId: null,
    defaultInstrumentId: null,
    instrumentSection: 'overview',
    manualControl: null,
    peltierControl: null,
    cellChangerControl: null,
    cellChangerCalibrationTrace: [],
    autosamplerControl: null,
    sipperControl: null,
    stirrerSpeed: 'stop',
    ipvSetups: [],
    instrumentCommandLogs: [],
    instrumentBusy: false,
    selfCheckRunning: false,
    instrumentLoadError: null,
    instrumentPartialErrors: [],

    loadInstruments: async () => {
      const services = getWorkbenchServices();
      set({ instrumentLoadError: null, instrumentPartialErrors: [] });

      let instruments: InstrumentRecord[];
      try {
        instruments = await services.instruments.listInstruments();
      } catch (err) {
        set({
          instrumentsLoaded: true,
          instrumentLoadError:
            err instanceof Error ? err.message : 'Failed to load registered instruments.',
        });
        return;
      }

      const auxErrors: string[] = [];
      const [defaultRes, ipvRes] = await Promise.allSettled([
        services.instruments.getDefaultInstrumentId(),
        services.instruments.listIpvSetups('Lambda 365+'),
      ]);

      const defaultInstrumentId =
        defaultRes.status === 'fulfilled' ? defaultRes.value : get().defaultInstrumentId;
      if (defaultRes.status === 'rejected') {
        auxErrors.push('Default instrument preference could not be loaded.');
      }
      const ipvSetups = ipvRes.status === 'fulfilled' ? ipvRes.value : get().ipvSetups;
      if (ipvRes.status === 'rejected') {
        auxErrors.push('IPV setup catalog could not be loaded.');
      }

      const connected = instruments.find((i) => i.status === 'connected') ?? null;
      const prevSelected = get().selectedInstrumentId;
      const selectedInstrumentId =
        (prevSelected && instruments.some((i) => i.id === prevSelected) ? prevSelected : null) ??
        connected?.id ??
        instruments[0]?.id ??
        null;

      set({
        instruments,
        instrumentsLoaded: true,
        defaultInstrumentId,
        ipvSetups,
        connectedInstrumentId: connected?.id ?? null,
        selectedInstrumentId,
        instrumentPartialErrors: auxErrors,
        instrumentSection: connected
          ? get().instrumentSection === 'fleet'
            ? 'overview'
            : get().instrumentSection
          : 'fleet',
      });

      if (connected) {
        if (get().telemetryConnectionState !== 'connected') {
          await get().connectInstrumentTelemetry(connected.id);
        }
        await loadControlState(connected.id);
      }
    },

    selectInstrument: (id) => set({ selectedInstrumentId: id }),

    setInstrumentSection: (section: InstrumentControlSection) => set({ instrumentSection: section }),

    setSelfCheckRunning: (running: boolean) => set({ selfCheckRunning: running }),

    appendInstrumentLog: (entry) =>
      set((state) => ({
        instrumentCommandLogs: [
          makeCommandLog(entry.category, entry.command, entry.outcome, entry.detail),
          ...state.instrumentCommandLogs,
        ].slice(0, 60),
      })),

    setDefaultInstrument: async (id) => {
      const svc = getWorkbenchServices().instruments;
      const res = await svc.setDefaultInstrument(id);
      if (!res.ok) {
        get().notify(res.error ?? 'Failed to update default instrument', 'error');
        return;
      }
      const target = id ? get().instruments.find((i) => i.id === id) : null;
      set({ defaultInstrumentId: res.data ?? null });
      get().appendInstrumentLog({
        category: 'Connection',
        command: id ? 'Set default instrument' : 'Clear default instrument',
        outcome: 'info',
        detail: target ? target.displayName : 'Default instrument cleared',
      });
      get().notify(
        target ? `${target.displayName} set as default instrument` : 'Default instrument cleared',
        'success'
      );
    },

    testInstrumentConnection: async (input: TestConnectionInput) => {
      const svc = getWorkbenchServices().instruments;
      const res = await svc.testConnection(input);
      get().appendInstrumentLog({
        category: 'Connection',
        command: 'Test connection',
        outcome: res.ok ? 'success' : 'error',
        detail: res.ok
          ? `${input.subType} verified (${res.serialNumber ?? '—'})`
          : (res.error ?? 'Connection test failed'),
      });
      return res;
    },

    registerInstrument: async (input: RegisterInstrumentInput) => {
      set({ instrumentBusy: true });
      try {
        const svc = getWorkbenchServices().instruments;
        const res = await svc.registerInstrument(input);
        if (!res.ok || !res.data) {
          get().notify(res.error ?? 'Failed to add instrument', 'error');
          return { ok: false, error: res.error };
        }
        const instruments = await svc.listInstruments();
        set({ instruments, selectedInstrumentId: res.data.id });
        get().addAuditLog(
          'Instrument Registered',
          res.data.displayName,
          `${res.data.subType} (${res.data.deviceSource}) with ${res.data.accessories.length} accessory(ies)`
        );
        get().appendInstrumentLog({
          category: 'Connection',
          command: 'Register instrument',
          outcome: 'success',
          detail: `${res.data.displayName} (${res.data.subType}) added`,
        });
        get().notify(`Added ${res.data.displayName}`, 'success');
        return { ok: true, data: res.data };
      } finally {
        set({ instrumentBusy: false });
      }
    },

    updateInstrument: async (id: string, input: UpdateInstrumentInput) => {
      set({ instrumentBusy: true });
      try {
        const svc = getWorkbenchServices().instruments;
        const res = await svc.updateInstrument(id, input);
        if (!res.ok || !res.data) {
          get().notify(res.error ?? 'Failed to update instrument', 'error');
          return { ok: false, error: res.error };
        }
        const instruments = await svc.listInstruments();
        set({ instruments });
        if (get().connectedInstrumentId === id) {
          await loadControlState(id);
        }
        get().addAuditLog(
          'Instrument Updated',
          res.data.displayName,
          `Updated connection and accessory configuration (${res.data.accessories.length} accessories)`
        );
        get().appendInstrumentLog({
          category: 'Connection',
          command: 'Update instrument',
          outcome: 'success',
          detail: `${res.data.displayName} configuration saved`,
        });
        get().notify(`Updated ${res.data.displayName}`, 'success');
        return { ok: true, data: res.data };
      } finally {
        set({ instrumentBusy: false });
      }
    },

    archiveInstrument: async (id: string) => {
      set({ instrumentBusy: true });
      try {
        const target = get().instruments.find((i) => i.id === id);
        const svc = getWorkbenchServices().instruments;
        const res = await svc.archiveInstrument(id);
        if (!res.ok) {
          get().notify(res.error ?? 'Failed to remove instrument', 'error');
          return { ok: false, error: res.error };
        }
        const [instruments, defaultInstrumentId] = await Promise.all([
          svc.listInstruments(),
          svc.getDefaultInstrumentId(),
        ]);
        const selectedInstrumentId =
          get().selectedInstrumentId === id ? (instruments[0]?.id ?? null) : get().selectedInstrumentId;
        set({ instruments, defaultInstrumentId, selectedInstrumentId });
        if (target) {
          get().addAuditLog('Instrument Removed', target.displayName, `${target.subType} (${target.serialNumber || 'Unverified'})`);
          get().appendInstrumentLog({
            category: 'Connection',
            command: 'Remove instrument',
            outcome: 'info',
            detail: `${target.displayName} removed from registry`,
          });
          get().notify(`Removed ${target.displayName}`, 'info');
        }
        return { ok: true };
      } finally {
        set({ instrumentBusy: false });
      }
    },

    connectInstrument: async (id: string, options?: { force?: boolean }) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return { ok: false, error: blocked };
      }
      set({ instrumentBusy: true });
      try {
        const svc = getWorkbenchServices().instruments;
        const res = await svc.lockAndConnect(id, options);
        if (!res.ok || !res.data) {
          get().notify(res.error ?? 'Failed to connect instrument', 'error');
          get().appendInstrumentLog({
            category: 'Connection',
            command: 'Connect',
            outcome: 'error',
            detail: res.error ?? 'Connection rejected',
          });
          return { ok: false, error: res.error };
        }
        await get().connectInstrumentTelemetry(id);
        const instruments = await svc.listInstruments();
        set({
          instruments,
          connectedInstrumentId: id,
          selectedInstrumentId: id,
          instrumentSection: 'overview',
        });
        await loadControlState(id);
        get().addAuditLog('Instrument Connected', res.data.displayName, `${res.data.subType} locked by Supervisor`);
        get().appendInstrumentLog({
          category: 'Connection',
          command: 'Connect',
          outcome: 'success',
          detail: `Connected to ${res.data.displayName} (${res.data.subType})`,
        });
        get().notify(`Connected to ${res.data.displayName}`, 'success');
        return { ok: true, data: res.data };
      } finally {
        set({ instrumentBusy: false });
      }
    },

    disconnectInstrument: async (id?: string) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const targetId = id ?? get().connectedInstrumentId;
      if (!targetId) return;
      set({ instrumentBusy: true });
      try {
        const target = get().instruments.find((i) => i.id === targetId);
        const svc = getWorkbenchServices().instruments;
        const res = await svc.unlockAndDisconnect(targetId);
        if (!res.ok) {
          get().notify(res.error ?? 'Failed to disconnect instrument', 'error');
          return;
        }
        await get().disconnectInstrumentTelemetry();
        const instruments = await svc.listInstruments();
        set({
          instruments,
          connectedInstrumentId: null,
          instrumentSection: 'fleet',
          alignEnabled: false,
          manualControl: null,
          peltierControl: null,
          cellChangerControl: null,
          cellChangerCalibrationTrace: [],
          autosamplerControl: null,
          sipperControl: null,
          stirrerSpeed: 'stop',
        });
        if (target) {
          get().addAuditLog('Instrument Disconnected', target.displayName, 'Released instrument lock');
          get().appendInstrumentLog({
            category: 'Connection',
            command: 'Disconnect',
            outcome: 'info',
            detail: `Disconnected from ${target.displayName}`,
          });
          get().notify(`Disconnected from ${target.displayName}`, 'info');
        }
      } finally {
        set({ instrumentBusy: false });
      }
    },

    updateLampAfterSelfCheck: async (id: string, setting: LampAfterSelfCheckSetting) => {
      const svc = getWorkbenchServices().instruments;
      const res = await svc.updateLampAfterSelfCheck(id, setting);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to save lamp setting', 'error');
        return;
      }
      const instruments = await svc.listInstruments();
      set({ instruments });
      get().addAuditLog(
        'Lamp After Self-Check',
        res.data.displayName,
        `Deuterium: ${setting.uvLampAfterSelfCheck ? 'On' : 'Off'}, Tungsten: ${setting.visibleLampAfterSelfCheck ? 'On' : 'Off'}`
      );
      get().appendInstrumentLog({
        category: 'Self-Check',
        command: 'Lamp after self-check',
        outcome: 'success',
        detail: `UV ${setting.uvLampAfterSelfCheck ? 'On' : 'Off'} · Vis ${setting.visibleLampAfterSelfCheck ? 'On' : 'Off'}`,
      });
      get().notify('Lamp after self-check setting saved', 'success');
    },

    applyManualControl: async (setting: ManualControlSetting) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return false;
      }
      const id = get().connectedInstrumentId;
      if (!id) return false;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.applyManualSetting(id, setting);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to apply manual settings', 'error');
        return false;
      }
      set({
        manualControl: res.data,
        alignEnabled: res.data.alignmentMode,
        instrumentTelemetry: getWorkbenchServices().telemetry.getLatestRealTime(),
      });
      get().appendInstrumentLog({
        category: 'Manual',
        command: 'Apply settings',
        outcome: 'success',
        detail: `${res.data.alignmentMode ? '0 nm (Align)' : `${res.data.wavelengthNm} nm`} · ${res.data.ordinateMode} · Slit ${res.data.slitWidthNm === 0 ? 'Two Fiber' : `${res.data.slitWidthNm} nm`}`,
      });
      get().notify('Manual control settings applied', 'success');
      return true;
    },

    runAutoZero: async () => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) {
        get().notify('Connect an instrument before running AutoZero', 'warning');
        return;
      }
      const svc = getWorkbenchServices().instruments;
      const res = await svc.autoZero(id);
      if (!res.ok) {
        get().notify(res.error ?? 'AutoZero failed', 'warning');
        get().appendInstrumentLog({
          category: 'Manual',
          command: 'AutoZero',
          outcome: 'warning',
          detail: res.error ?? 'AutoZero unavailable',
        });
        return;
      }
      set({ instrumentTelemetry: getWorkbenchServices().telemetry.getLatestRealTime() });
      get().appendInstrumentLog({
        category: 'Manual',
        command: 'AutoZero',
        outcome: 'success',
        detail: `Signal zeroed to ${res.data?.measurementValue.toFixed(4) ?? '0.0000'}`,
      });
      get().notify('AutoZero completed', 'success');
    },

    applyPeltierSetting: async (setting: PeltierControlSetting) => {
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.applyPeltierSetting(id, setting);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to apply Peltier settings', 'error');
        return;
      }
      set({
        peltierControl: res.data,
        peltierTelemetry: getWorkbenchServices().telemetry.getLatestPeltier(),
      });
      get().appendInstrumentLog({
        category: 'Peltier',
        command: 'Update settings',
        outcome: 'success',
        detail: `Target ${res.data.targetTempC.toFixed(1)} °C (±${res.data.errorRangeC.toFixed(2)} °C) · Monitor ${res.data.monitor}`,
      });
    },

    togglePeltierPower: async (on: boolean, pendingSetting?: PeltierControlSetting) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      if (on && pendingSetting) {
        const applied = await svc.applyPeltierSetting(id, pendingSetting);
        if (!applied.ok) {
          get().notify(applied.error ?? 'Invalid Peltier settings', 'error');
          return;
        }
      }
      const res = await svc.setPeltierPower(id, on);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to switch Peltier', 'error');
        return;
      }
      set({
        peltierControl: res.data,
        peltierTelemetry: getWorkbenchServices().telemetry.getLatestPeltier(),
      });
      get().appendInstrumentLog({
        category: 'Peltier',
        command: on ? 'Peltier On' : 'Peltier Off',
        outcome: 'success',
        detail: on ? `Controlling at ${res.data.targetTempC.toFixed(1)} °C` : 'Temperature control stopped',
      });
      get().notify(on ? `Peltier controlling at ${res.data.targetTempC.toFixed(1)} °C` : 'Peltier turned off', 'info');
    },

    applyPeltierProbeOffset: async (probe: 1 | 2, offsetC: number) => {
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.setPeltierProbeOffset(id, probe, offsetC);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? `Failed to apply Probe ${probe} offset`, 'error');
        return;
      }
      set({
        peltierControl: res.data,
        peltierTelemetry: getWorkbenchServices().telemetry.getLatestPeltier(),
      });
      get().appendInstrumentLog({
        category: 'Peltier',
        command: `Probe ${probe} offset`,
        outcome: 'success',
        detail: `Offset set to ${offsetC.toFixed(2)} °C`,
      });
      get().notify(`Probe ${probe} offset applied`, 'success');
    },

    runPeltierAutoTune: async () => {
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.autoTunePeltier(id);
      if (!res.ok) {
        get().notify(res.error ?? 'Auto Tune failed', 'warning');
        return;
      }
      get().appendInstrumentLog({
        category: 'Peltier',
        command: 'Auto Tune',
        outcome: 'success',
        detail: 'PID thermal loop auto-tuned',
      });
      get().notify('Peltier Auto Tune completed', 'success');
    },

    moveCellChanger: async (position: number) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.moveCellChanger(id, position);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Cell move failed', 'error');
        return;
      }
      set({
        cellChangerControl: res.data,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      get().appendInstrumentLog({
        category: 'Cell Changer',
        command: 'Move position',
        outcome: 'success',
        detail: `Moved to Cell ${position}`,
      });
      get().notify(`Cell Changer moved to Cell ${position}`, 'success');
    },

    runCellChangerCalibration: async () => {
      const id = get().connectedInstrumentId;
      if (!id) return null;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.runCellChangerCalibration(id);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Cell changer calibration failed', 'error');
        return null;
      }
      set({ cellChangerCalibrationTrace: res.data.trace });
      get().appendInstrumentLog({
        category: 'Cell Changer',
        command: 'Run calibration',
        outcome: 'success',
        detail: `Detected ${res.data.steps.length} cell peak positions`,
      });
      get().notify('Cell Changer calibration scan completed', 'success');
      return res.data;
    },

    saveCellChangerCalibration: async (steps: number[], signer?: string, reason?: string) => {
      const id = get().connectedInstrumentId;
      if (!id) return;
      const target = get().instruments.find((i) => i.id === id);
      const svc = getWorkbenchServices().instruments;
      const res = await svc.saveCellChangerCalibration(id, steps);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to save calibration', 'error');
        return;
      }
      set({ cellChangerControl: res.data });
      get().addAuditLog(
        'Cell Changer Calibrated',
        target?.displayName ?? id,
        `Saved ${steps.length} cell step offsets${reason ? ` — ${reason}` : ''}`,
        signer
      );
      get().appendInstrumentLog({
        category: 'Cell Changer',
        command: 'Save calibration',
        outcome: 'success',
        detail: `Saved ${steps.length} calibrated positions`,
      });
      get().notify('Cell Changer calibration saved', 'success');
    },

    fillSipper: async (setting: SipperControlSetting) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.fillSipper(id, setting);
      if (!res.ok) {
        get().notify(res.error ?? 'Sample fill failed', 'error');
        return;
      }
      set({
        sipperControl: setting,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      get().appendInstrumentLog({
        category: 'Sipper',
        command: 'Fill',
        outcome: 'success',
        detail: `${setting.sampleTimeSec}s fill + ${setting.delayTimeSec}s delay at ${setting.pumpSpeedRpm} rpm`,
      });
      get().notify('Sipper sample fill completed', 'success');
    },

    flushSipper: async (setting: SipperControlSetting) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.flushSipper(id, setting);
      if (!res.ok) {
        get().notify(res.error ?? 'Sipper flush failed', 'error');
        return;
      }
      set({
        sipperControl: setting,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      const action = setting.flushMode === 'flush' ? 'Flush' : 'Sample Return';
      get().appendInstrumentLog({
        category: 'Sipper',
        command: action,
        outcome: 'success',
        detail: `${action} ${setting.flushTimeSec}s at ${setting.pumpSpeedRpm} rpm`,
      });
      get().notify(`Sipper ${action.toLowerCase()} completed`, 'success');
    },

    applyStirrerSpeed: async (speed: StirrerSpeed) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.applyStirrerSpeed(id, speed);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to apply stirrer speed', 'error');
        return;
      }
      set({
        stirrerSpeed: res.data,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      get().appendInstrumentLog({
        category: 'Stirrer',
        command: 'Apply speed',
        outcome: 'success',
        detail: `Speed set to ${speed === 'stop' ? 'Stop' : speed.charAt(0).toUpperCase() + speed.slice(1)}`,
      });
      get().notify(`Stirrer set to ${speed}`, 'success');
    },

    updateAutosamplerSetting: async (setting: AutosamplerControlSetting) => {
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.updateAutosamplerSetting(id, setting);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to update Autosampler settings', 'error');
        return;
      }
      set({
        autosamplerControl: res.data,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      get().appendInstrumentLog({
        category: 'Autosampler',
        command: 'Update settings',
        outcome: 'success',
        detail: `${res.data.model} · Tray ${res.data.trayName} (${res.data.capacity} pos)`,
      });
      get().notify(`Autosampler tray set to ${res.data.trayName}`, 'success');
    },

    gotoAutosamplerPosition: async (position: number | 'home' | 'rinse') => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.gotoAutosamplerPosition(id, position);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Autosampler move failed', 'error');
        return;
      }
      set({
        autosamplerControl: res.data,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      const label = position === 'home' ? 'Home' : position === 'rinse' ? 'Rinse Station' : `Position ${position}`;
      get().appendInstrumentLog({
        category: 'Autosampler',
        command: 'Goto position',
        outcome: 'success',
        detail: `Moved probe to ${label}`,
      });
      get().notify(`Autosampler moved to ${label}`, 'success');
    },

    setAutosamplerProbeDepth: async (depthMm: number) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const svc = getWorkbenchServices().instruments;
      const res = await svc.setAutosamplerProbeDepth(id, depthMm);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to set probe depth', 'error');
        return;
      }
      set({
        autosamplerControl: res.data,
        accessoryTelemetry: getWorkbenchServices().telemetry.getLatestAccessories(),
      });
      get().appendInstrumentLog({
        category: 'Autosampler',
        command: 'Set depth',
        outcome: 'success',
        detail: `Probe depth set to ${res.data.probeDepthMm} mm`,
      });
      get().notify(`Probe depth set to ${res.data.probeDepthMm} mm`, 'success');
    },

    setDefaultIpvSetup: async (instrumentId: string, setupName: string | null) => {
      const svc = getWorkbenchServices().instruments;
      const res = await svc.setDefaultIpvSetup(instrumentId, setupName);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to update default IPV', 'error');
        return;
      }
      const instruments = await svc.listInstruments();
      set({ instruments });
      get().addAuditLog(
        'Default IPV Updated',
        res.data.displayName,
        setupName ? `Default IPV set to ${setupName}` : 'Default IPV cleared'
      );
      get().notify(setupName ? `Default IPV set to ${setupName}` : 'Default IPV cleared', 'success');
    },

    performIpv: async (instrumentId: string, setupName: string, signer?: string, reason?: string) => {
      const svc = getWorkbenchServices().instruments;
      const res = await svc.performIpv(instrumentId, setupName);
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'IPV execution failed', 'error');
        return;
      }
      const instruments = await svc.listInstruments();
      set({ instruments });
      get().addAuditLog(
        'IPV Performed',
        res.data.displayName,
        `${setupName} — Pass${reason ? ` (${reason})` : ''}`,
        signer
      );
      get().notify(`IPV "${setupName}" passed`, 'success');
    },
  };
};
