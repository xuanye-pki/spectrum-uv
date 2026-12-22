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
  SelfCheckRunResult,
  SipperControlSetting,
  StirrerSpeed,
  TestConnectionInput,
  UpdateInstrumentInput,
} from '@/contracts';
import { getWorkbenchServices, type ServiceMutationResult, type SignedTicket } from '@/services';
import { nowIsoTimestamp } from '@/utils/dateTime';
import type {
  InstrumentControlSection,
  InstrumentControlStateKey,
  InstrumentSlice,
  WorkbenchSliceCreator,
} from '../types';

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
  const sectionLoadSeq: Record<InstrumentControlStateKey, number> = {
    manual: 0,
    peltier: 0,
    cellChanger: 0,
    autoSampler: 0,
    sipper: 0,
    stirrer: 0,
    ipv: 0,
  };
  let connectionSessionId = 0;
  let instrumentsLoadSeq = 0;
  let instrumentsListEpoch = 0;
  let inFlightLoadPromise: Promise<void> | null = null;

  function bumpConnectionSession(): number {
    connectionSessionId += 1;
    instrumentsListEpoch += 1;
    return connectionSessionId;
  }

  function isSessionActive(instrumentId: string, sessionId: number): boolean {
    return sessionId === connectionSessionId && get().connectedInstrumentId === instrumentId;
  }

  function upsertInstrumentRecord(record: InstrumentRecord) {
    instrumentsListEpoch += 1;
    set((state) => {
      const exists = state.instruments.some((i) => i.id === record.id);
      return {
        instruments: exists
          ? state.instruments.map((i) => (i.id === record.id ? record : i))
          : [...state.instruments, record],
      };
    });
  }

  async function refreshInstrumentsSilently() {
    const startEpoch = instrumentsListEpoch;
    try {
      const instruments = await getWorkbenchServices().instruments.listInstruments();
      if (startEpoch !== instrumentsListEpoch) {
        return;
      }
      set({ instruments });
    } catch {
      get().notify('Instrument list refresh failed. Retry to sync latest status.', 'warning');
    }
  }

  function emptyControlState() {
    return {
      controlStateInstrumentId: null as string | null,
      controlStateLoading: false,
      controlSectionErrors: {} as Partial<Record<InstrumentControlStateKey, string>>,
      manualControl: null,
      peltierControl: null,
      cellChangerControl: null,
      cellChangerCalibrationTrace: [] as CellChangerCalibrationPoint[],
      autosamplerControl: null,
      sipperControl: null,
      stirrerSpeed: null as StirrerSpeed | null,
    };
  }

  function getInterlockReason(options?: { allowRecovery?: boolean }): string | null {
    if (get().selfCheckRunning) {
      return 'Operation blocked while System Self-Check is running.';
    }
    const acquiring =
      get().instrumentTelemetry.instrumentStatus === 'Acquiring' ||
      get().tasks.some((t) => t.dto.status === EnumTaskStatus.InProgress);
    if (acquiring) {
      return 'Operation blocked while acquisition task is in progress.';
    }
    if (!options?.allowRecovery && get().instrumentStateUnknown) {
      return 'Instrument state is unverified after a failed self-check or disconnect. Reconnect or disconnect to recover.';
    }
    return null;
  }

  async function safeServiceCall<T>(
    fn: () => Promise<ServiceMutationResult<T>>,
    fallbackError: string
  ): Promise<ServiceMutationResult<T>> {
    try {
      return await fn();
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : fallbackError,
      };
    }
  }

  async function loadControlState(instrumentId: string, onlySections?: InstrumentControlStateKey[]) {
    const sessionId = connectionSessionId;
    const svc = getWorkbenchServices().instruments;
    const inst = get().instruments.find((i) => i.id === instrumentId);
    const isScopedRetry =
      Boolean(onlySections && onlySections.length > 0) &&
      get().controlStateInstrumentId === instrumentId;
    const targetList: InstrumentControlStateKey[] = isScopedRetry
      ? onlySections!
      : ['manual', 'peltier', 'cellChanger', 'autoSampler', 'sipper', 'stirrer', 'ipv'];
    const targetSections = new Set<InstrumentControlStateKey>(targetList);

    // Per-section sequence counters allow concurrent retries of different
    // accessories (e.g. Peltier + Sipper) without cancelling each other.
    const requestSeqs: Partial<Record<InstrumentControlStateKey, number>> = {};
    for (const key of targetList) {
      sectionLoadSeq[key] += 1;
      requestSeqs[key] = sectionLoadSeq[key];
    }

    if (!isScopedRetry) {
      if (get().controlStateInstrumentId !== instrumentId) {
        set({
          ...emptyControlState(),
          controlStateInstrumentId: instrumentId,
          controlStateLoading: true,
          instrumentPartialErrors: [],
        });
      } else {
        set({ controlStateLoading: true, controlSectionErrors: {}, instrumentPartialErrors: [] });
      }
    } else {
      set({ controlStateLoading: true });
    }

    const [manualRes, peltierRes, ccRes, asRes, sipperRes, stirrerRes, ipvRes] =
      await Promise.allSettled([
        targetSections.has('manual') ? svc.getManualSetting(instrumentId) : Promise.resolve(undefined),
        targetSections.has('peltier') ? svc.getPeltierSetting(instrumentId) : Promise.resolve(undefined),
        targetSections.has('cellChanger') ? svc.getCellChangerSetting(instrumentId) : Promise.resolve(undefined),
        targetSections.has('autoSampler') ? svc.getAutosamplerSetting(instrumentId) : Promise.resolve(undefined),
        targetSections.has('sipper') ? svc.getSipperSetting(instrumentId) : Promise.resolve(undefined),
        targetSections.has('stirrer') ? svc.getStirrerSpeed(instrumentId) : Promise.resolve(undefined),
        targetSections.has('ipv')
          ? svc.listIpvSetups(inst?.subType ?? 'Lambda 365+')
          : Promise.resolve(undefined),
      ]);

    // Discard late responses if the instrument session changed in the meantime.
    if (!isSessionActive(instrumentId, sessionId)) {
      return;
    }

    const prev = get();
    const sectionErrors: Partial<Record<InstrumentControlStateKey, string>> = {
      ...prev.controlSectionErrors,
    };

    const isFresh = (key: InstrumentControlStateKey) =>
      targetSections.has(key) && requestSeqs[key] === sectionLoadSeq[key];

    let manualControl = prev.manualControl;
    if (isFresh('manual')) {
      if (manualRes.status === 'fulfilled' && manualRes.value !== undefined) {
        manualControl = manualRes.value;
        delete sectionErrors.manual;
      } else if (manualRes.status === 'rejected') {
        manualControl = null;
        sectionErrors.manual = 'Manual control settings failed to load.';
      }
    }

    let peltierControl = prev.peltierControl;
    if (isFresh('peltier')) {
      if (peltierRes.status === 'fulfilled' && peltierRes.value !== undefined) {
        peltierControl = peltierRes.value;
        delete sectionErrors.peltier;
      } else if (peltierRes.status === 'rejected') {
        peltierControl = null;
        sectionErrors.peltier = 'Peltier settings failed to load.';
      }
    }

    let cellChangerControl = prev.cellChangerControl;
    if (isFresh('cellChanger')) {
      if (ccRes.status === 'fulfilled' && ccRes.value !== undefined) {
        cellChangerControl = ccRes.value;
        delete sectionErrors.cellChanger;
      } else if (ccRes.status === 'rejected') {
        cellChangerControl = null;
        sectionErrors.cellChanger = 'Cell Changer settings failed to load.';
      }
    }

    let autosamplerControl = prev.autosamplerControl;
    if (isFresh('autoSampler')) {
      if (asRes.status === 'fulfilled' && asRes.value !== undefined) {
        autosamplerControl = asRes.value;
        delete sectionErrors.autoSampler;
      } else if (asRes.status === 'rejected') {
        autosamplerControl = null;
        sectionErrors.autoSampler = 'Autosampler settings failed to load.';
      }
    }

    let sipperControl = prev.sipperControl;
    if (isFresh('sipper')) {
      if (sipperRes.status === 'fulfilled' && sipperRes.value !== undefined) {
        sipperControl = sipperRes.value;
        delete sectionErrors.sipper;
      } else if (sipperRes.status === 'rejected') {
        sipperControl = null;
        sectionErrors.sipper = 'Sipper settings failed to load.';
      }
    }

    let stirrerSpeed = prev.stirrerSpeed;
    if (isFresh('stirrer')) {
      if (stirrerRes.status === 'fulfilled' && stirrerRes.value !== undefined) {
        stirrerSpeed = stirrerRes.value;
        delete sectionErrors.stirrer;
      } else if (stirrerRes.status === 'rejected') {
        stirrerSpeed = null;
        sectionErrors.stirrer = 'Stirrer state failed to load.';
      }
    }

    let ipvSetups = prev.ipvSetups;
    if (isFresh('ipv')) {
      if (ipvRes.status === 'fulfilled' && ipvRes.value !== undefined) {
        ipvSetups = ipvRes.value;
        delete sectionErrors.ipv;
      } else if (ipvRes.status === 'rejected') {
        sectionErrors.ipv = 'IPV setups failed to load.';
      }
    }

    set((state) => {
      const nextPreAlign =
        isFresh('manual') && manualControl && !manualControl.alignmentMode && manualControl.wavelengthNm >= 190
          ? { ...state.preAlignWavelengthByInstrument, [instrumentId]: manualControl.wavelengthNm }
          : state.preAlignWavelengthByInstrument;
      return {
        controlStateInstrumentId: instrumentId,
        controlStateLoading: false,
        controlSectionErrors: sectionErrors,
        preAlignWavelengthByInstrument: nextPreAlign,
        manualControl,
        peltierControl,
        cellChangerControl,
        cellChangerCalibrationTrace: isScopedRetry ? state.cellChangerCalibrationTrace : [],
        autosamplerControl,
        sipperControl,
        stirrerSpeed,
        ipvSetups,
        alignEnabled:
          isFresh('manual') && manualControl
            ? manualControl.alignmentMode
            : state.alignEnabled,
        instrumentPartialErrors: Object.values(sectionErrors).filter((v): v is string => Boolean(v)),
      };
    });
  }

  return {
    instruments: [],
    instrumentsLoaded: false,
    selectedInstrumentId: null,
    connectedInstrumentId: null,
    connectionSessionId: 0,
    defaultInstrumentId: null,
    instrumentSection: 'overview',
    instrumentManualDirty: false,
    controlStateInstrumentId: null,
    controlStateLoading: false,
    controlSectionErrors: {},
    preAlignWavelengthByInstrument: {},
    manualControl: null,
    peltierControl: null,
    cellChangerControl: null,
    cellChangerCalibrationTrace: [],
    autosamplerControl: null,
    sipperControl: null,
    stirrerSpeed: null,
    ipvSetups: [],
    pendingIpvResultByInstrument: {},
    instrumentCommandLogs: [],
    instrumentBusy: false,
    selfCheckRunning: false,
    instrumentStateUnknown: false,
    instrumentLoadError: null,
    instrumentPartialErrors: [],

    retryControlState: async (section?: InstrumentControlStateKey) => {
      const id = get().connectedInstrumentId;
      if (!id) {
        await get().loadInstruments();
        return;
      }
      if (section) {
        await loadControlState(id, [section]);
        return;
      }
      const failedKeys = Object.keys(get().controlSectionErrors) as InstrumentControlStateKey[];
      if (failedKeys.length > 0 && get().controlStateInstrumentId === id) {
        await loadControlState(id, failedKeys);
        return;
      }
      await loadControlState(id);
    },

    loadInstruments: async () => {
      if (inFlightLoadPromise) {
        return inFlightLoadPromise;
      }
      const mySeq = ++instrumentsLoadSeq;
      const startSession = connectionSessionId;
      const run = (async () => {
        const services = getWorkbenchServices();
        set({ instrumentLoadError: null, instrumentPartialErrors: [] });

        let instruments: InstrumentRecord[];
        try {
          instruments = await services.instruments.listInstruments();
        } catch (err) {
          if (mySeq !== instrumentsLoadSeq || connectionSessionId !== startSession) return;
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

        // Discard stale startup/reload response if a newer load or connect/disconnect occurred.
        if (mySeq !== instrumentsLoadSeq || connectionSessionId !== startSession) {
          return;
        }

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
        const prevConnectedId = get().connectedInstrumentId;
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
          if (prevConnectedId !== connected.id || connectionSessionId === 0) {
            const nextSession = bumpConnectionSession();
            set({ connectionSessionId: nextSession });
          }
          if (
            get().telemetryConnectionState !== 'connected' ||
            get().instrumentTelemetry.instrumentId !== connected.id
          ) {
            await get().connectInstrumentTelemetry(connected.id);
          }
          await loadControlState(connected.id);
        }
      })();

      inFlightLoadPromise = run;
      try {
        await run;
      } finally {
        if (inFlightLoadPromise === run) {
          inFlightLoadPromise = null;
        }
      }
    },

    selectInstrument: (id) => set({ selectedInstrumentId: id }),

    setInstrumentSection: (section: InstrumentControlSection) => set({ instrumentSection: section }),

    setInstrumentManualDirty: (dirty: boolean) => set({ instrumentManualDirty: dirty }),

    setSelfCheckRunning: (running: boolean) => set({ selfCheckRunning: running }),

    finalizeSelfCheckResult: async (instrument: InstrumentRecord, result: SelfCheckRunResult) => {
      if (result.aborted) {
        get().appendInstrumentLog({
          category: 'Self-Check',
          command: 'System Self-Check',
          outcome: 'warning',
          detail: result.summary || 'Self-check aborted',
        });
        return;
      }
      get().appendInstrumentLog({
        category: 'Self-Check',
        command: 'System Self-Check',
        outcome: result.ok ? 'success' : 'error',
        detail: result.ok ? result.summary : (result.error ?? result.summary),
      });
      get().addAuditLog(
        result.simulated ? 'System Self-Check (Simulated)' : 'System Self-Check',
        `${instrument.displayName} (${instrument.serialNumber || 'Unverified'})`,
        result.ok ? result.summary : (result.error ?? result.summary)
      );
      if (!result.ok && !result.simulated) {
        // Enter unverified state BEFORE attempting disconnect so control remains
        // locked if disconnect itself fails.
        set({ selfCheckRunning: false, instrumentStateUnknown: true });
        await get().disconnectInstrument(instrument.id);
      }
    },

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
        set((state) => ({
          instruments,
          selectedInstrumentId: state.selectedInstrumentId ?? res.data!.id,
        }));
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
      const blocked = getInterlockReason({ allowRecovery: true });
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
        const nextSession = bumpConnectionSession();
        const instruments = await svc.listInstruments();
        set({
          ...emptyControlState(),
          instruments,
          connectedInstrumentId: id,
          connectionSessionId: nextSession,
          selectedInstrumentId: id,
          instrumentSection: 'overview',
          instrumentManualDirty: false,
          instrumentStateUnknown: false,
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
      const blocked = getInterlockReason({ allowRecovery: true });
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
        const res = await safeServiceCall(
          () => svc.unlockAndDisconnect(targetId),
          'Failed to disconnect instrument'
        );
        if (!res.ok) {
          set({ instrumentStateUnknown: true });
          get().notify(res.error ?? 'Failed to disconnect instrument', 'error');
          return;
        }
        await get().disconnectInstrumentTelemetry();
        const nextSession = bumpConnectionSession();
        const instruments = await svc.listInstruments();
        set({
          ...emptyControlState(),
          instruments,
          connectedInstrumentId: null,
          connectionSessionId: nextSession,
          instrumentSection: 'fleet',
          instrumentManualDirty: false,
          instrumentStateUnknown: false,
          alignEnabled: false,
          instrumentPartialErrors: [],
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.updateLampAfterSelfCheck(id, setting),
        'Failed to save lamp setting'
      );
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to save lamp setting', 'error');
        return;
      }
      upsertInstrumentRecord(res.data);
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
      void refreshInstrumentsSilently();
    },

    applyManualControl: async (setting: ManualControlSetting) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return false;
      }
      const id = get().connectedInstrumentId;
      if (!id) return false;
      if (get().controlStateInstrumentId !== id || get().controlSectionErrors.manual) {
        get().notify('Manual control settings are not loaded for the active instrument. Retry loading first.', 'error');
        return false;
      }
      const sessionId = connectionSessionId;
      const prevManual = get().manualControl;
      if (
        setting.alignmentMode &&
        prevManual &&
        !prevManual.alignmentMode &&
        prevManual.wavelengthNm >= 190
      ) {
        set((state) => ({
          preAlignWavelengthByInstrument: {
            ...state.preAlignWavelengthByInstrument,
            [id]: prevManual.wavelengthNm,
          },
        }));
      }
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.applyManualSetting(id, setting),
        'Failed to apply manual settings'
      );
      if (!isSessionActive(id, sessionId)) {
        return false;
      }
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to apply manual settings', 'error');
        get().appendInstrumentLog({
          category: 'Manual',
          command: 'Apply settings',
          outcome: 'error',
          detail: res.error ?? 'Failed to apply manual settings',
        });
        return false;
      }
      set((state) => ({
        manualControl: res.data!,
        alignEnabled: res.data!.alignmentMode,
        preAlignWavelengthByInstrument:
          !res.data!.alignmentMode && res.data!.wavelengthNm >= 190
            ? { ...state.preAlignWavelengthByInstrument, [id]: res.data!.wavelengthNm }
            : state.preAlignWavelengthByInstrument,
        instrumentTelemetry: getWorkbenchServices().telemetry.getLatestRealTime(),
      }));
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(() => svc.autoZero(id), 'AutoZero failed');
      if (!isSessionActive(id, sessionId)) return;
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.applyPeltierSetting(id, setting),
        'Failed to apply Peltier settings'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      if (on && pendingSetting) {
        const applied = await safeServiceCall(
          () => svc.applyPeltierSetting(id, pendingSetting),
          'Invalid Peltier settings'
        );
        if (!isSessionActive(id, sessionId)) return;
        if (!applied.ok) {
          get().notify(applied.error ?? 'Invalid Peltier settings', 'error');
          return;
        }
      }
      const res = await safeServiceCall(
        () => svc.setPeltierPower(id, on),
        'Failed to switch Peltier'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.setPeltierProbeOffset(id, probe, offsetC),
        `Failed to apply Probe ${probe} offset`
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(() => svc.autoTunePeltier(id), 'Auto Tune failed');
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(() => svc.moveCellChanger(id, position), 'Cell move failed');
      if (!isSessionActive(id, sessionId)) return;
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return null;
      }
      const id = get().connectedInstrumentId;
      if (!id) return null;
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.runCellChangerCalibration(id),
        'Cell changer calibration failed'
      );
      if (!isSessionActive(id, sessionId)) return null;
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

    saveCellChangerCalibration: async (
      steps: number[],
      signer?: string,
      reason?: string,
      signedTicket?: SignedTicket,
      expectedInstrumentId?: string,
      expectedSessionId?: number
    ) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (
        !id ||
        (expectedInstrumentId && id !== expectedInstrumentId) ||
        (expectedSessionId !== undefined && !isSessionActive(id, expectedSessionId))
      ) {
        get().notify('Instrument connection changed. Run calibration again.', 'warning');
        return;
      }
      const sessionId = expectedSessionId ?? connectionSessionId;
      const target = get().instruments.find((i) => i.id === id);
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.saveCellChangerCalibration(id, steps, signedTicket),
        'Failed to save calibration'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(() => svc.fillSipper(id, setting), 'Sample fill failed');
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(() => svc.flushSipper(id, setting), 'Sipper flush failed');
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.applyStirrerSpeed(id, speed),
        'Failed to apply stirrer speed'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return;
      }
      const id = get().connectedInstrumentId;
      if (!id) return;
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.updateAutosamplerSetting(id, setting),
        'Failed to update Autosampler settings'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.gotoAutosamplerPosition(id, position),
        'Autosampler move failed'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const sessionId = connectionSessionId;
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.setAutosamplerProbeDepth(id, depthMm),
        'Failed to set probe depth'
      );
      if (!isSessionActive(id, sessionId)) return;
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
      const res = await safeServiceCall(
        () => svc.setDefaultIpvSetup(instrumentId, setupName),
        'Failed to update default IPV'
      );
      if (!res.ok || !res.data) {
        get().notify(res.error ?? 'Failed to update default IPV', 'error');
        return;
      }
      upsertInstrumentRecord(res.data);
      get().addAuditLog(
        'Default IPV Updated',
        res.data.displayName,
        setupName ? `Default IPV set to ${setupName}` : 'Default IPV cleared'
      );
      get().notify(setupName ? `Default IPV set to ${setupName}` : 'Default IPV cleared', 'success');
      void refreshInstrumentsSilently();
    },

    performIpv: async (
      instrumentId: string,
      setupName: string,
      signer?: string,
      reason?: string,
      signedTicket?: SignedTicket,
      expectedSessionId?: number
    ) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return { ok: false, error: blocked };
      }
      if (
        get().connectedInstrumentId !== instrumentId ||
        (expectedSessionId !== undefined && !isSessionActive(instrumentId, expectedSessionId))
      ) {
        const msg = 'Instrument connection changed. Connect this instrument before performing IPV.';
        get().notify(msg, 'warning');
        return { ok: false, error: msg };
      }
      if (get().pendingIpvResultByInstrument[instrumentId]?.saving) {
        const msg = 'IPV results are currently being saved. Wait for completion before running again.';
        get().notify(msg, 'warning');
        return { ok: false, error: msg };
      }
      const runSessionId = connectionSessionId;
      const performId = `ipv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const targetInst = get().instruments.find((i) => i.id === instrumentId);
      get().addAuditLog(
        'IPV_PERFORM_START',
        targetInst?.displayName ?? instrumentId,
        `Started "${setupName}" (${performId})`
      );
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.performIpv(instrumentId, setupName, signedTicket, performId),
        'IPV execution failed'
      );
      if (!res.ok || !res.data) {
        const errMsg = res.error ?? 'IPV execution failed';
        get().notify(errMsg, 'error');
        get().appendInstrumentLog({
          category: 'Self-Check',
          command: 'Perform IPV',
          outcome: 'error',
          detail: errMsg,
        });
        return { ok: false, error: errMsg };
      }
      const status = res.data.ipvStatus;
      if (!signedTicket) {
        // Two-stage flow: retain pending unsigned result bound to the original runSessionId
        // (even if a disconnect/reconnect happened while performIpv was in flight).
        const sessionChanged = !isSessionActive(instrumentId, runSessionId);
        set((state) => ({
          pendingIpvResultByInstrument: {
            ...state.pendingIpvResultByInstrument,
            [instrumentId]: {
              performId,
              instrumentId,
              setupName,
              status,
              completedAt: nowIsoTimestamp(),
              sessionId: runSessionId,
            },
          },
        }));
        get().appendInstrumentLog({
          category: 'Self-Check',
          command: 'Perform IPV',
          outcome: status === 'Pass' ? 'success' : status === 'Fail' ? 'error' : 'warning',
          detail: `${setupName} (${performId}) — ${status}${sessionChanged ? ' (Session Changed)' : ' (Pending Signature)'}`,
        });
        get().notify(
          sessionChanged
            ? `IPV "${setupName}" finished after connection changed. Discard and re-run IPV.`
            : `IPV "${setupName}" completed (${status}). Sign to save verified results.`,
          sessionChanged || status === 'Fail' ? 'warning' : 'info'
        );
        return { ok: true, performId, status, instrument: res.data };
      }
      // Legacy direct signed call: record actual IPV outcome & audit BEFORE refreshing the instrument list
      // so a secondary refresh failure can never drop the completed verification record.
      upsertInstrumentRecord(res.data);
      get().addAuditLog(
        'IPV Performed',
        res.data.displayName,
        `${setupName} (${performId}) — ${status}${reason ? ` (${reason})` : ''}`,
        signer
      );
      get().appendInstrumentLog({
        category: 'Self-Check',
        command: 'Perform IPV',
        outcome: status === 'Pass' ? 'success' : status === 'Fail' ? 'error' : 'warning',
        detail: `${setupName} — ${status}`,
      });
      if (status === 'Pass') {
        get().notify(`IPV "${setupName}" passed`, 'success');
      } else if (status === 'Fail') {
        get().notify(`IPV "${setupName}" failed`, 'error');
      } else {
        get().notify(`IPV "${setupName}" completed with status: ${status}`, 'warning');
      }
      await refreshInstrumentsSilently();
      return { ok: true, performId, status, instrument: res.data };
    },

    saveIpvResult: async (
      instrumentId: string,
      performId: string,
      setupName: string,
      status: InstrumentRecord['ipvStatus'],
      signer?: string,
      reason?: string,
      signedTicket?: SignedTicket,
      expectedSessionId?: number
    ) => {
      const blocked = getInterlockReason();
      if (blocked) {
        get().notify(blocked, 'warning');
        return false;
      }
      const existingPending = get().pendingIpvResultByInstrument[instrumentId];
      if (!existingPending || existingPending.performId !== performId) {
        get().notify('This IPV execution result is no longer pending and cannot be saved.', 'warning');
        return false;
      }
      if (existingPending.saving) {
        get().notify('IPV results are already being saved.', 'warning');
        return false;
      }
      const requiredSession = expectedSessionId ?? existingPending.sessionId;
      if (
        get().connectedInstrumentId !== instrumentId ||
        existingPending.sessionId !== connectionSessionId ||
        (requiredSession !== undefined && !isSessionActive(instrumentId, requiredSession))
      ) {
        get().notify('Instrument connection session changed. Discard the old result and run IPV again.', 'warning');
        return false;
      }
      if (existingPending && existingPending.performId === performId) {
        set((state) => ({
          pendingIpvResultByInstrument: {
            ...state.pendingIpvResultByInstrument,
            [instrumentId]: { ...existingPending, saving: true },
          },
        }));
      }
      const svc = getWorkbenchServices().instruments;
      const res = await safeServiceCall(
        () => svc.saveIpvResult(instrumentId, performId, setupName, signedTicket),
        'Failed to save IPV results'
      );

      // Guard against stale save responses if a different performId is now pending.
      const currentPending = get().pendingIpvResultByInstrument[instrumentId];
      if (currentPending && currentPending.performId !== performId) {
        return false;
      }

      if (!res.ok) {
        if (currentPending && currentPending.performId === performId) {
          set((state) => ({
            pendingIpvResultByInstrument: {
              ...state.pendingIpvResultByInstrument,
              [instrumentId]: { ...currentPending, saving: false },
            },
          }));
        }
        get().notify(res.error ?? 'Failed to save IPV results', 'error');
        return false;
      }

      const instRecord =
        res.data && typeof res.data.id === 'string'
          ? res.data
          : get().instruments.find((i) => i.id === instrumentId) ?? null;

      if (res.data && typeof res.data.id === 'string') {
        upsertInstrumentRecord(res.data);
      } else if (instRecord) {
        upsertInstrumentRecord({ ...instRecord, ipvStatus: status });
      }

      set((state) => {
        const cur = state.pendingIpvResultByInstrument[instrumentId];
        if (!cur || cur.performId !== performId) {
          return {};
        }
        const nextPending = { ...state.pendingIpvResultByInstrument };
        delete nextPending[instrumentId];
        return { pendingIpvResultByInstrument: nextPending };
      });
      const displayName = instRecord?.displayName ?? instrumentId;
      get().addAuditLog(
        'IPV_RESULTS_SAVE',
        displayName,
        `${setupName} (${performId}) — ${status}${reason ? ` (${reason})` : ''}`,
        signer
      );
      get().appendInstrumentLog({
        category: 'Self-Check',
        command: 'Save IPV results',
        outcome: status === 'Pass' ? 'success' : status === 'Fail' ? 'error' : 'warning',
        detail: `${setupName} (${performId}) saved — ${status}`,
      });
      get().notify(`IPV "${setupName}" results saved (${status})`, status === 'Fail' ? 'warning' : 'success');
      await refreshInstrumentsSilently();
      return true;
    },

    discardPendingIpvResult: (instrumentId: string, reason?: string) => {
      const pending = get().pendingIpvResultByInstrument[instrumentId];
      if (!pending) return;
      if (pending.saving) {
        get().notify('Cannot discard IPV result while saving is in progress.', 'warning');
        return;
      }
      const inst = get().instruments.find((i) => i.id === instrumentId);
      set((state) => {
        const nextPending = { ...state.pendingIpvResultByInstrument };
        delete nextPending[instrumentId];
        return { pendingIpvResultByInstrument: nextPending };
      });
      get().addAuditLog(
        'IPV_RESULT_DISCARDED',
        inst?.displayName ?? instrumentId,
        `Discarded unsigned "${pending.setupName}" (${pending.performId} · ${pending.status})${reason ? ` — ${reason}` : ''}`
      );
      get().notify(`Discarded unsigned IPV result (${pending.performId})`, 'info');
    },
  };
};
