import { afterEach, describe, expect, it, vi } from 'vitest';
import { EnumTaskStatus, getInstrumentCapabilities } from '@/contracts';
import {
  HttpInstrumentService,
  LocalInstrumentService,
  LocalInstrumentTelemetryService,
  createWorkbenchServices,
  getWorkbenchServices,
  resetWorkbenchServices,
} from '@/services';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

describe('Instrument Capabilities & LocalInstrumentService', () => {
  it('enforces model-specific capabilities for Lambda 35 Peak vs Lambda 365+', () => {
    const l35 = getInstrumentCapabilities('Lambda 35 Peak');
    expect(l35.selfCheckSteps).toHaveLength(5);
    expect(l35.supportsLampAfterSelfCheck).toBe(true);
    expect(l35.supportsCellChangerCalibration).toBe(false);
    expect(l35.supportsAutoSamplerS10).toBe(false);
    expect(l35.slitOptions.some((s) => s.value === 0)).toBe(false);

    const l365p = getInstrumentCapabilities('Lambda 365+');
    expect(l365p.selfCheckSteps).toHaveLength(7);
    expect(l365p.supportsLampAfterSelfCheck).toBe(false);
    expect(l365p.supportsCellChangerCalibration).toBe(true);
    expect(l365p.supportsAutoSamplerS10).toBe(true);
    expect(l365p.slitOptions.some((s) => s.value === 0 && s.label === 'Two Fiber')).toBe(true);
  });

  it('registers, verifies, updates, connects, and archives instruments with accessories', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);

    const initial = await svc.listInstruments();
    expect(initial).toHaveLength(3);
    expect(initial[0].status).toBe('connected');
    expect(initial[0].accessories.length).toBeGreaterThanOrEqual(4);

    // Invalid TCP port rejected
    const badTest = await svc.testConnection({
      subType: 'Lambda 365+',
      connectionType: 'tcp',
      host: '192.168.10.50',
      port: 70000,
      deviceSource: 'physical',
    });
    expect(badTest.ok).toBe(false);

    // Simulator test preserves configured accessories
    const simTest = await svc.testConnection({
      subType: 'Lambda 365',
      connectionType: 'tcp',
      host: '127.0.0.1',
      port: 5060,
      deviceSource: 'simulator',
      configuredAccessories: [
        { type: 'Peltier', name: 'PTCK Peltier Controller', connected: true, peltierKind: 'PTCK' },
        { type: 'Stirrer', name: 'Magnetic Stirrer', connected: true },
      ],
    });
    expect(simTest.ok).toBe(true);
    expect(simTest.serialNumber).toMatch(/^SIM-/);
    expect(simTest.detectedAccessories).toHaveLength(2);

    // Register new simulator instrument
    const created = await svc.registerInstrument({
      displayName: 'Lambda 365 · Test Sim',
      subType: 'Lambda 365',
      connectionType: 'tcp',
      host: '127.0.0.1',
      port: 5060,
      deviceSource: 'simulator',
      serialNumber: simTest.serialNumber,
      verifiedAt: simTest.verifiedAt,
      accessories: simTest.detectedAccessories ?? [],
    });
    expect(created.ok).toBe(true);
    const newId = created.data!.id;

    // Connect switches active instrument and updates telemetry
    const conn = await svc.lockAndConnect(newId);
    expect(conn.ok).toBe(true);
    expect(telemetry.getLatestRealTime().instrumentId).toBe(newId);

    // Cannot archive connected instrument
    const blockedArchive = await svc.archiveInstrument(newId);
    expect(blockedArchive.ok).toBe(false);

    // Disconnect then archive succeeds
    await svc.unlockAndDisconnect(newId);
    const archived = await svc.archiveInstrument(newId);
    expect(archived.ok).toBe(true);
  });

  it('enforces Manual Control rules (Alignment 0 nm, 0%T -> 100%T, E1/E2 AutoZero guard)', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);
    const id = 'local-lambda-365-plus';

    const applied = await svc.applyManualSetting(id, {
      wavelengthNm: 320,
      ordinateMode: 'E1',
      slitWidthNm: 2,
      responseTimeSec: 1,
      alignmentMode: true,
      uvLampOn: true,
      visibleLampOn: false,
      lampChangeNm: 350,
      baseline100T: false,
      baseline0T: true,
    });
    expect(applied.ok).toBe(true);
    expect(applied.data?.wavelengthNm).toBe(0);
    expect(applied.data?.baseline100T).toBe(true);
    expect(telemetry.getLatestRealTime().wavelengthNm).toBe(0);
    expect(telemetry.getLatestRealTime().visibleLampOn).toBe(false);

    // E1 blocks AutoZero
    const blockedZero = await svc.autoZero(id);
    expect(blockedZero.ok).toBe(false);

    // Switch back to Absorbance -> AutoZero succeeds
    await svc.applyManualSetting(id, { ...applied.data!, ordinateMode: 'A', alignmentMode: false, wavelengthNm: 280 });
    const zeroed = await svc.autoZero(id);
    expect(zeroed.ok).toBe(true);
    expect(zeroed.data?.measurementValue).toBe(0);
  });

  it('controls Peltier, Cell Changer, Sipper, and Stirrer with telemetry sync', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);
    const id = 'local-lambda-365-plus';

    // Peltier
    const pOn = await svc.setPeltierPower(id, true);
    expect(pOn.ok).toBe(true);
    expect(telemetry.getLatestPeltier()?.statusDesc).toBe('Controlling');
    const blockedTune = await svc.autoTunePeltier(id);
    expect(blockedTune.ok).toBe(false);
    await svc.setPeltierPower(id, false);
    const tuneOk = await svc.autoTunePeltier(id);
    expect(tuneOk.ok).toBe(true);

    // Cell Changer
    const moved = await svc.moveCellChanger(id, 4);
    expect(moved.ok).toBe(true);
    expect(telemetry.getLatestAccessories().cellChanger?.position).toBe(4);
    const cal = await svc.runCellChangerCalibration(id);
    expect(cal.ok).toBe(true);
    expect(cal.data?.steps).toHaveLength(6);
    expect(cal.data?.trace.length).toBeGreaterThan(10);

    // Lambda 35 Peak blocks Cell Changer calibration
    const l35Cal = await svc.runCellChangerCalibration('local-lambda-35-peak');
    expect(l35Cal.ok).toBe(false);

    // Sipper & Stirrer
    const fill = await svc.fillSipper(id, {
      sampleTimeSec: 3,
      delayTimeSec: 1,
      flushMode: 'flush',
      flushTimeSec: 2,
      pumpSpeedRpm: 75,
      maxPumpSpeedRpm: 100,
    });
    expect(fill.ok).toBe(true);
    expect(telemetry.getLatestAccessories().sipper?.state).toBe('Filled');

    const stir = await svc.applyStirrerSpeed(id, 'high');
    expect(stir.ok).toBe(true);
    expect(telemetry.getLatestAccessories().stirrer?.state).toBe('High');
  });

  it('controls Autosampler (tray, gotoPosition, probeDepth) and IPV workflows', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);
    const id = 'local-lambda-365-plus';

    // Autosampler
    const initial = await svc.getAutosamplerSetting(id);
    expect(initial.model).toBe('S25');
    expect(initial.maxProbeDepthMm).toBe(152);

    const moved = await svc.gotoAutosamplerPosition(id, 8);
    expect(moved.ok).toBe(true);
    expect(moved.data?.position).toBe(8);
    expect(telemetry.getLatestAccessories().autoSampler?.position).toBe(8);

    const homed = await svc.gotoAutosamplerPosition(id, 'home');
    expect(homed.ok).toBe(true);
    expect(telemetry.getLatestAccessories().autoSampler?.state).toBe('Home');

    const badDepth = await svc.setAutosamplerProbeDepth(id, 200);
    expect(badDepth.ok).toBe(false);

    const depthOk = await svc.setAutosamplerProbeDepth(id, 62);
    expect(depthOk.ok).toBe(true);
    expect(telemetry.getLatestAccessories().autoSampler?.probeDepthMm).toBe(62);

    // IPV
    const setups = await svc.listIpvSetups('Lambda 35 Peak');
    expect(setups.length).toBeGreaterThanOrEqual(3);
    const setDef = await svc.setDefaultIpvSetup('local-lambda-35-peak', setups[0].name);
    expect(setDef.ok).toBe(true);
    expect(setDef.data?.defaultIpvName).toBe(setups[0].name);

    const performed = await svc.performIpv('local-lambda-35-peak', setups[0].name);
    expect(performed.ok).toBe(true);
    expect(performed.data?.ipvStatus).toBe('Pass');

    // HTTP mode wires HttpInstrumentService
    const httpServices = createWorkbenchServices({ mode: 'http', baseUrl: 'http://localhost:8080' });
    expect(httpServices.instruments).toBeInstanceOf(HttpInstrumentService);
  });

  it('rejects invalid manual/peltier/sipper parameters instead of silently clamping (P1-02)', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);
    const id = 'local-lambda-365-plus';

    const badWl = await svc.applyManualSetting(id, {
      wavelengthNm: Number.NaN,
      ordinateMode: 'A',
      slitWidthNm: 1,
      responseTimeSec: 1,
      alignmentMode: false,
      uvLampOn: true,
      visibleLampOn: true,
      lampChangeNm: 340,
      baseline100T: true,
      baseline0T: false,
    });
    expect(badWl.ok).toBe(false);

    const badLampChange = await svc.applyManualSetting(id, {
      wavelengthNm: 260,
      ordinateMode: 'A',
      slitWidthNm: 1,
      responseTimeSec: 1,
      alignmentMode: false,
      uvLampOn: true,
      visibleLampOn: true,
      lampChangeNm: 0,
      baseline100T: true,
      baseline0T: false,
    });
    expect(badLampChange.ok).toBe(false);

    const badPeltier = await svc.applyPeltierSetting(id, {
      isPeltierOn: false,
      targetTempC: 150,
      errorRangeC: 0.5,
      monitor: 'Block',
      isBlockOn: true,
      isProbe1On: true,
      isProbe2On: false,
      probe1OffsetC: 0,
      probe2OffsetC: 0,
    });
    expect(badPeltier.ok).toBe(false);

    const badOffset = await svc.setPeltierProbeOffset(id, 1, 9);
    expect(badOffset.ok).toBe(false);
  });

  it('runs self-check through IInstrumentService with simulated provenance and abort support (P1-01)', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const svc = new LocalInstrumentService(telemetry);

    const disconnectedRes = await svc.runSelfCheck('local-lambda-35-peak');
    expect(disconnectedRes.ok).toBe(false);

    const controller = new AbortController();
    controller.abort();
    const aborted = await svc.runSelfCheck('local-lambda-365-plus', { signal: controller.signal });
    expect(aborted.ok).toBe(false);
    expect(aborted.aborted).toBe(true);

    const passed = await svc.runSelfCheck('local-lambda-365-plus');
    expect(passed.ok).toBe(true);
    expect(passed.simulated).toBe(true);
    expect(passed.steps).toHaveLength(7);
  });

  it('separates HTTP clear-default from disconnect endpoints (P1-03)', async () => {
    const calls: Array<{ method: string; url: string }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      calls.push({ method: init?.method ?? 'GET', url: String(input) });
      return new Response(JSON.stringify({}), { status: 200 });
    };

    const httpServices = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: mockFetch,
    });

    await httpServices.instruments.setDefaultInstrument(null);
    await httpServices.instruments.unlockAndDisconnect('inst-1');

    expect(calls[0]).toEqual({ method: 'DELETE', url: 'http://localhost:8080/api/instruments/default' });
    expect(calls[1]).toEqual({ method: 'DELETE', url: 'http://localhost:8080/api/instruments/selection' });
  });
});

describe('Instrument Store & HTTP Round-2 Regression Guards', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetWorkbenchServices();
    useWorkbenchStore.setState({
      instruments: [],
      instrumentsLoaded: false,
      selectedInstrumentId: null,
      connectedInstrumentId: null,
      controlStateInstrumentId: null,
      controlSectionErrors: {},
      manualControl: null,
      peltierControl: null,
      cellChangerControl: null,
      autosamplerControl: null,
      sipperControl: null,
      stirrerSpeed: null,
      instrumentCommandLogs: [],
      auditLogs: [],
      selfCheckRunning: false,
      instrumentStateUnknown: false,
      instrumentManualDirty: false,
      toast: null,
      instrumentTelemetry: {
        ...useWorkbenchStore.getState().instrumentTelemetry,
        instrumentStatus: 'Ready',
      },
    });
  });

  it('isolates control state across instrument switches when loading B fails (P1-01)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();

    // Set Bench A wavelength to 777 nm
    const benchAManual = useWorkbenchStore.getState().manualControl!;
    const okA = await useWorkbenchStore.getState().applyManualControl({
      ...benchAManual,
      wavelengthNm: 777,
    });
    expect(okA).toBe(true);
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(777);

    // Inject failure for QC-2 getManualSetting
    const origGetManual = services.instruments.getManualSetting.bind(services.instruments);
    vi.spyOn(services.instruments, 'getManualSetting').mockImplementation(async (id) => {
      if (id === 'local-lambda-35-peak') {
        throw new Error('Simulated manual setting timeout');
      }
      return origGetManual(id);
    });

    // Switch to QC-2 -> manualControl MUST NOT retain Bench A's 777 nm
    await useWorkbenchStore.getState().connectInstrument('local-lambda-35-peak');
    const state = useWorkbenchStore.getState();
    expect(state.connectedInstrumentId).toBe('local-lambda-35-peak');
    expect(state.manualControl).toBeNull();
    expect(state.controlSectionErrors.manual).toContain('failed to load');

    // Attempting to apply while manualControl failed to load MUST be rejected
    const applied = await useWorkbenchStore.getState().applyManualControl({
      ...benchAManual,
      wavelengthNm: 777,
    });
    expect(applied).toBe(false);
    const qc2Actual = await origGetManual('local-lambda-35-peak');
    expect(qc2Actual.wavelengthNm).not.toBe(777);
  });

  it('discards late control-state responses from an older instrument switch (P1-01)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();

    let resolveLateA: ((val: NonNullable<ReturnType<typeof useWorkbenchStore.getState>['manualControl']>) => void) | null =
      null;
    const origGetManual = services.instruments.getManualSetting.bind(services.instruments);
    vi.spyOn(services.instruments, 'getManualSetting').mockImplementation(async (id) => {
      if (id === 'local-lambda-365-plus') {
        return new Promise((resolve) => {
          resolveLateA = resolve;
        });
      }
      return origGetManual(id);
    });

    // Trigger retry on A (in-flight), then immediately switch to B
    const retryPromise = useWorkbenchStore.getState().retryControlState();
    await useWorkbenchStore.getState().connectInstrument('local-lambda-35-peak');
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(260);

    // Now resolve A's late response with 888 nm -> must be discarded
    resolveLateA!({
      wavelengthNm: 888,
      ordinateMode: 'A',
      slitWidthNm: 1,
      responseTimeSec: 1,
      alignmentMode: false,
      uvLampOn: true,
      visibleLampOn: true,
      lampChangeNm: 340,
      baseline100T: true,
      baseline0T: false,
    });
    await retryPromise;

    expect(useWorkbenchStore.getState().connectedInstrumentId).toBe('local-lambda-35-peak');
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(260);
  });

  it('records actual IPV Fail status in audit log and error notification (P1-03)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    (services.instruments as LocalInstrumentService).setNextIpvOutcome('Fail');

    await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', 'supervisor_lab01', 'Routine check', 'es-ticket-1');

    const state = useWorkbenchStore.getState();
    expect(state.toast?.severity).toBe('error');
    expect(state.toast?.message).toContain('failed');
    expect(state.auditLogs[0]?.detail).toContain('Fail');
    expect(state.auditLogs[0]?.detail).not.toContain('Pass');
  });

  it('forwards signedTicket header on HTTP performIpv and saveCellChangerCalibration (P1-04)', async () => {
    const capturedHeaders: Array<Record<string, string>> = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      capturedHeaders.push((init?.headers as Record<string, string>) ?? {});
      return new Response(
        JSON.stringify({ id: 'inst-1', displayName: 'Bench A', ipvStatus: 'Pass', cellChangerType: 6, position: 1, calibrationSteps: [1, 2, 3] }),
        { status: 200 }
      );
    };
    const httpServices = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: mockFetch,
    });

    await httpServices.instruments.performIpv('inst-1', 'EP IPV', 'es-ticket-99');
    await httpServices.instruments.saveCellChangerCalibration('inst-1', [100, 200], 'es-ticket-100');

    expect(capturedHeaders[0]?.signedTicket).toBe('es-ticket-99');
    expect(capturedHeaders[1]?.signedTicket).toBe('es-ticket-100');
  });

  it('passes AbortSignal to HTTP self-check and handles network errors without throwing (P2-01, P2-03)', async () => {
    let receivedSignal: AbortSignal | undefined;
    const mockFetch: typeof fetch = async (_input, init) => {
      receivedSignal = init?.signal ?? undefined;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const err = new Error('The operation was aborted');
          err.name = 'AbortError';
          reject(err);
        });
      });
    };
    const httpServices = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: mockFetch,
    });

    const controller = new AbortController();
    const promise = httpServices.instruments.runSelfCheck('inst-1', { signal: controller.signal });
    controller.abort();
    const res = await promise;

    expect(receivedSignal?.aborted).toBe(true);
    expect(res.ok).toBe(false);
    expect(res.aborted).toBe(true);

    // Network exception on mutation returns { ok: false, error } instead of rejecting
    const failingServices = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async () => {
        throw new Error('Request timed out');
      },
    });
    const manualRes = await failingServices.instruments.applyManualSetting('inst-1', {
      wavelengthNm: 260,
      ordinateMode: 'A',
      slitWidthNm: 1,
      responseTimeSec: 1,
      alignmentMode: false,
      uvLampOn: true,
      visibleLampOn: true,
      lampChangeNm: 340,
      baseline100T: true,
      baseline0T: false,
    });
    expect(manualRes.ok).toBe(false);
    expect(manualRes.error).toContain('Request timed out');
  });

  it('enforces store-level acquisition interlock across calibration, Auto Tune, probe offset, and IPV (P2-02)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const svc = getWorkbenchServices().instruments;
    const calSpy = vi.spyOn(svc, 'runCellChangerCalibration');
    const tuneSpy = vi.spyOn(svc, 'autoTunePeltier');
    const offsetSpy = vi.spyOn(svc, 'setPeltierProbeOffset');
    const ipvSpy = vi.spyOn(svc, 'performIpv');

    // Simulate active acquisition
    useWorkbenchStore.setState((s) => ({
      instrumentTelemetry: { ...s.instrumentTelemetry, instrumentStatus: 'Acquiring' },
    }));

    await useWorkbenchStore.getState().runCellChangerCalibration();
    await useWorkbenchStore.getState().runPeltierAutoTune();
    await useWorkbenchStore.getState().applyPeltierProbeOffset(1, 0.25);
    await useWorkbenchStore.getState().performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy');

    expect(calSpy).not.toHaveBeenCalled();
    expect(tuneSpy).not.toHaveBeenCalled();
    expect(offsetSpy).not.toHaveBeenCalled();
    expect(ipvSpy).not.toHaveBeenCalled();
    expect(useWorkbenchStore.getState().toast?.severity).toBe('warning');
  });

  it('discards delayed applyManualControl responses after switching instruments (R3 P1-01)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();

    let resolveLateApply:
      | ((val: { ok: boolean; data: NonNullable<ReturnType<typeof useWorkbenchStore.getState>['manualControl']> }) => void)
      | null = null;
    vi.spyOn(services.instruments, 'applyManualSetting').mockImplementationOnce(async () => {
      return new Promise((resolve) => {
        resolveLateApply = resolve;
      });
    });

    const benchAManual = useWorkbenchStore.getState().manualControl!;
    const applyPromise = useWorkbenchStore.getState().applyManualControl({
      ...benchAManual,
      wavelengthNm: 777,
    });

    // Switch to QC-2 while Bench A's Apply is still in flight
    await useWorkbenchStore.getState().connectInstrument('local-lambda-35-peak');
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(260);

    // Release Bench A's late Apply response -> MUST NOT overwrite QC-2's 260 nm
    resolveLateApply!({ ok: true, data: { ...benchAManual, wavelengthNm: 777 } });
    const applied = await applyPromise;

    expect(applied).toBe(false);
    expect(useWorkbenchStore.getState().connectedInstrumentId).toBe('local-lambda-35-peak');
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(260);
  });

  it('verifies electronic signatures via IAuthService and fails closed in HTTP mode (R3 P1-02)', async () => {
    const localServices = createWorkbenchServices({ mode: 'local' });
    const localRes = await localServices.auth.verifyESign({
      username: 'supervisor_lab01',
      password: 'secret',
      actionLabel: 'Perform IPV',
    });
    expect(localRes.ok).toBe(true);
    expect(localRes.simulated).toBe(true);
    expect(localRes.signedTicket).toBeTruthy();

    const httpOk = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async () =>
        new Response(JSON.stringify({ signedTicket: 'srv-ticket-42', signer: 'qa_lead' }), { status: 200 }),
    });
    const okRes = await httpOk.auth.verifyESign({
      username: 'qa_lead',
      password: 'valid',
      actionLabel: 'Perform IPV',
    });
    expect(okRes.ok).toBe(true);
    expect(okRes.simulated).toBe(false);
    expect(okRes.signedTicket).toBe('srv-ticket-42');

    const httpReject = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async () => new Response(JSON.stringify({}), { status: 401, statusText: 'Unauthorized' }),
    });
    const rejectRes = await httpReject.auth.verifyESign({
      username: 'qa_lead',
      password: 'wrong',
      actionLabel: 'Perform IPV',
    });
    expect(rejectRes.ok).toBe(false);
    expect(rejectRes.signedTicket).toBeUndefined();
  });

  it('records IPV audit and command logs even if subsequent listInstruments refresh fails (R3 P1-03)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    vi.spyOn(services.instruments, 'listInstruments').mockRejectedValueOnce(new Error('refresh failed'));

    await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', 'supervisor_lab01', 'Quarterly', 'ticket-1');

    const state = useWorkbenchStore.getState();
    expect(state.auditLogs[0]?.action).toBe('IPV Performed');
    expect(state.auditLogs[0]?.detail).toContain('Pass');
    expect(state.instrumentCommandLogs[0]?.command).toBe('Perform IPV');
  });

  it('retries only failed control sections without replacing healthy Manual Control state (R3 P2-01)', async () => {
    const services = resetWorkbenchServices();
    let failPeltier = true;
    const origPeltier = services.instruments.getPeltierSetting.bind(services.instruments);
    vi.spyOn(services.instruments, 'getPeltierSetting').mockImplementation(async (id) => {
      if (failPeltier) throw new Error('Peltier timeout');
      return origPeltier(id);
    });

    await useWorkbenchStore.getState().loadInstruments();
    const manualRefBefore = useWorkbenchStore.getState().manualControl;
    expect(manualRefBefore).not.toBeNull();
    expect(useWorkbenchStore.getState().controlSectionErrors.peltier).toBeTruthy();

    failPeltier = false;
    await useWorkbenchStore.getState().retryControlState();

    // Scoped retry must recover Peltier while preserving the exact Manual Control object reference
    expect(useWorkbenchStore.getState().peltierControl).not.toBeNull();
    expect(useWorkbenchStore.getState().controlSectionErrors.peltier).toBeUndefined();
    expect(useWorkbenchStore.getState().manualControl).toBe(manualRefBefore);
  });

  it('blocks performIpv on disconnected instruments (R3 P2-04)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const ipvSpy = vi.spyOn(services.instruments, 'performIpv');

    await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-35-peak', 'EP Wavelength Accuracy', 'supervisor_lab01', 'Check', 'ticket-2');

    expect(ipvSpy).not.toHaveBeenCalled();
    expect(useWorkbenchStore.getState().toast?.severity).toBe('warning');
  });

  it('rejects Cell Changer calibration save when connection changes during ES wait and checks model capability (R4 P1-02)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const benchASession = useWorkbenchStore.getState().connectionSessionId;
    const saveSpy = vi.spyOn(services.instruments, 'saveCellChangerCalibration');

    // Switch to QC-2 before ES confirmation arrives
    await useWorkbenchStore.getState().connectInstrument('local-lambda-35-peak');

    await useWorkbenchStore
      .getState()
      .saveCellChangerCalibration(
        [100, 200, 300, 400, 500, 600],
        'supervisor_lab01',
        'Calibrated Bench A',
        'es-ticket-1',
        'local-lambda-365-plus',
        benchASession
      );

    expect(saveSpy).not.toHaveBeenCalled();
    expect(useWorkbenchStore.getState().toast?.message).toContain('Instrument connection changed');

    // Direct service call on Lambda 35 Peak is also rejected by capability check
    const directRes = await services.instruments.saveCellChangerCalibration(
      'local-lambda-35-peak',
      [100, 200, 300, 400, 500, 600]
    );
    expect(directRes.ok).toBe(false);
  });

  it('allows concurrent retries of different failed accessories without dropping responses (R4 P2-03)', async () => {
    const services = resetWorkbenchServices();
    let failInitial = true;
    const origPeltier = services.instruments.getPeltierSetting.bind(services.instruments);
    const origSipper = services.instruments.getSipperSetting.bind(services.instruments);

    let resolvePeltierRetry: (() => void) | null = null;
    vi.spyOn(services.instruments, 'getPeltierSetting').mockImplementation(async (id) => {
      if (failInitial) throw new Error('Peltier down');
      await new Promise<void>((r) => {
        resolvePeltierRetry = r;
      });
      return origPeltier(id);
    });
    vi.spyOn(services.instruments, 'getSipperSetting').mockImplementation(async (id) => {
      if (failInitial) throw new Error('Sipper down');
      return origSipper(id);
    });

    await useWorkbenchStore.getState().loadInstruments();
    expect(useWorkbenchStore.getState().controlSectionErrors.peltier).toBeTruthy();
    expect(useWorkbenchStore.getState().controlSectionErrors.sipper).toBeTruthy();

    failInitial = false;
    const peltierPromise = useWorkbenchStore.getState().retryControlState('peltier');
    const sipperPromise = useWorkbenchStore.getState().retryControlState('sipper');
    await sipperPromise;
    resolvePeltierRetry!();
    await peltierPromise;

    const state = useWorkbenchStore.getState();
    expect(state.peltierControl).not.toBeNull();
    expect(state.sipperControl).not.toBeNull();
    expect(state.controlSectionErrors.peltier).toBeUndefined();
    expect(state.controlSectionErrors.sipper).toBeUndefined();
  });

  it('times out HTTP self-check cleanly and calls TouchUI signature endpoint without trimming password (R4 P2-04, P2-05)', async () => {
    const httpTimeout = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            const err = new Error('aborted');
            err.name = 'AbortError';
            reject(err);
          });
        }),
    });
    const scRes = await httpTimeout.instruments.runSelfCheck('inst-1', { timeoutMs: 25 });
    expect(scRes.ok).toBe(false);
    expect(scRes.summary).toContain('timed out');

    let capturedUrl = '';
    let capturedBody = '';
    const httpAuth = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async (input, init) => {
        capturedUrl = String(input);
        capturedBody = String(init?.body ?? '');
        return new Response(JSON.stringify({ ID: 901, OwnerName: 'qa_lead' }), { status: 200 });
      },
    });
    const authRes = await httpAuth.auth.verifyESign({
      username: 'qa',
      password: ' pass with spaces ',
      actionLabel: 'Perform IPV',
      reason: 'Quarterly check',
      auditCode: 'INSTRUMENT_IPV_PERFORM',
      targetId: 'inst-1',
      targetName: 'Bench A',
    });
    expect(capturedUrl).toBe('http://localhost:8080/api/eventlog/signature/sign');
    const parsed = JSON.parse(capturedBody);
    expect(parsed.UserName).toBe('qa');
    expect(parsed.PinCode).toBe(' pass with spaces ');
    expect(parsed.SignatureName).toBe('Perform IPV');
    expect(parsed.SignType).toBe(1);
    expect(parsed.TargetId).toBe('inst-1');
    expect(authRes.ok).toBe(true);
    expect(authRes.signedTicket).toBe(901);
    expect(authRes.signer).toBe('qa_lead');
  });

  it('keeps controls locked in instrumentStateUnknown when self-check fails and disconnect also fails (R5 P1-01)', async () => {
    const services = resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const benchA = useWorkbenchStore.getState().instruments.find((i) => i.id === 'local-lambda-365-plus')!;

    vi.spyOn(services.instruments, 'unlockAndDisconnect').mockResolvedValueOnce({
      ok: false,
      error: 'Disconnect RPC failed',
    });

    await useWorkbenchStore.getState().finalizeSelfCheckResult(benchA, {
      ok: false,
      simulated: false,
      steps: [],
      summary: 'Self-check timed out',
      error: 'Instrument self-check timed out.',
    });

    expect(useWorkbenchStore.getState().instrumentStateUnknown).toBe(true);

    // Control writes MUST be blocked while instrument state is unverified
    const manual = useWorkbenchStore.getState().manualControl!;
    const applySpy = vi.spyOn(services.instruments, 'applyManualSetting');
    const applied = await useWorkbenchStore.getState().applyManualControl({
      ...manual,
      wavelengthNm: 450,
    });
    expect(applied).toBe(false);
    expect(applySpy).not.toHaveBeenCalled();

    // Recovery via reconnect clears instrumentStateUnknown and restores control
    const reconnected = await useWorkbenchStore
      .getState()
      .connectInstrument('local-lambda-365-plus');
    expect(reconnected.ok).toBe(true);
    expect(useWorkbenchStore.getState().instrumentStateUnknown).toBe(false);
  });

  it('blocks task execution and top-bar Align across the workbench while instrumentStateUnknown is true (R6 P1-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    useWorkbenchStore.setState({ instrumentStateUnknown: true, alignEnabled: false });

    const firstMethodId = useWorkbenchStore.getState().methods[0].id;
    const runRes = await useWorkbenchStore.getState().runMethodAsTask(firstMethodId);
    expect(runRes.ok).toBe(false);
    expect(runRes.error).toContain('unverified');

    useWorkbenchStore.getState().setAlignEnabled(true);
    expect(useWorkbenchStore.getState().alignEnabled).toBe(false);
    expect(useWorkbenchStore.getState().instrumentTelemetry.wavelengthNm).toBe(260);
  });

  it('sends separate TouchUI signatureName in HttpAuthService and preserves selection on registerInstrument (R6 P1-03, P2-01)', async () => {
    let capturedBody = '';
    const httpAuth = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async (_input, init) => {
        capturedBody = String(init?.body ?? '');
        return new Response(JSON.stringify({ ID: 902, OwnerName: 'qa_lead' }), { status: 200 });
      },
    });
    await httpAuth.auth.verifyESign({
      username: 'qa',
      password: 'pw',
      actionLabel: 'Save Cell Changer Calibration',
      signatureName: 'MulticellCalibrationSave',
      auditCode: 'INS_MULTICELL_CAL_SAVE',
    });
    const parsed = JSON.parse(capturedBody);
    expect(parsed.SignatureName).toBe('MulticellCalibrationSave');
    expect(parsed.AuditCode).toBe('INS_MULTICELL_CAL_SAVE');

    // Registering a new instrument while Bench A has unsaved edits preserves Bench A selection
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    useWorkbenchStore.setState({ instrumentManualDirty: true });
    const prevSelected = useWorkbenchStore.getState().selectedInstrumentId;
    const reg = await useWorkbenchStore.getState().registerInstrument({
      displayName: 'Lambda 365+ · Bench Z',
      subType: 'Lambda 365+',
      connectionType: 'tcp',
      host: '127.0.0.1',
      port: 5070,
      deviceSource: 'simulator',
      accessories: [],
    });
    expect(reg.ok).toBe(true);
    expect(useWorkbenchStore.getState().selectedInstrumentId).toBe(prevSelected);
    expect(useWorkbenchStore.getState().instrumentManualDirty).toBe(true);
  });

  it('aborts runMethodAsTask if instrument enters unverified state during async validation (R7 P1-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const beforeCount = useWorkbenchStore.getState().tasks.length;

    let releaseValidation!: () => void;
    vi.spyOn(services.tasks, 'validateMethodForTask').mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseValidation = () => resolve({ valid: true, issues: [] });
        })
    );
    const saveSpy = vi.spyOn(services.tasks, 'saveTask');

    const firstMethodId = useWorkbenchStore.getState().methods[0].id;
    const runPromise = useWorkbenchStore.getState().runMethodAsTask(firstMethodId);

    // Simulate self-check timeout / disconnect failure occurring while validation is in flight
    useWorkbenchStore.setState({ instrumentStateUnknown: true });
    releaseValidation();

    const res = await runPromise;
    expect(res.ok).toBe(false);
    expect(res.error).toContain('unverified');
    expect(saveSpy).not.toHaveBeenCalled();
    expect(useWorkbenchStore.getState().tasks.length).toBe(beforeCount);
  });

  it('restores pre-alignment wavelength when toggling top-bar Align off (R7 P1-02)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const current = useWorkbenchStore.getState().manualControl!;
    const applied = await useWorkbenchStore
      .getState()
      .applyManualControl({ ...current, wavelengthNm: 399, alignmentMode: false });
    expect(applied).toBe(true);
    expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(399);

    // Enable Align via top-bar action -> 0 nm
    useWorkbenchStore.getState().setAlignEnabled(true);
    await vi.waitFor(() => {
      expect(useWorkbenchStore.getState().alignEnabled).toBe(true);
      expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(0);
    });

    // Disable Align via top-bar action -> restores 399 nm instead of failing with 0 nm validation error
    useWorkbenchStore.getState().setAlignEnabled(false);
    await vi.waitFor(() => {
      expect(useWorkbenchStore.getState().alignEnabled).toBe(false);
      expect(useWorkbenchStore.getState().manualControl?.wavelengthNm).toBe(399);
    });
  });

  it('separates IPV start audit from ES-signed result save with performId (R7 P1-03)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const sessionId = useWorkbenchStore.getState().connectionSessionId;

    const perf = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, sessionId);
    expect(perf.ok).toBe(true);
    expect(perf.performId).toMatch(/^ipv-/);
    expect(perf.status).toBe('Pass');

    const startAudit = useWorkbenchStore
      .getState()
      .auditLogs.find((l) => l.action === 'IPV_PERFORM_START' && l.detail.includes(perf.performId!));
    expect(startAudit).toBeDefined();

    const saved = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'Verified',
        'ticket-ipv-save',
        sessionId
      );
    expect(saved).toBe(true);
    const saveAudit = useWorkbenchStore
      .getState()
      .auditLogs.find((l) => l.action === 'IPV_RESULTS_SAVE' && l.detail.includes(perf.performId!));
    expect(saveAudit).toBeDefined();
    expect(saveAudit?.user).toBe('qa_lead');
  });

  it('detects blocking method format drafts in preflight before closing tabs (R7 P2-02)', () => {
    const firstMethod = useWorkbenchStore.getState().methods[0];
    expect(useWorkbenchStore.getState().getBlockedMethodTabClose([firstMethod.id])).toBeNull();

    useWorkbenchStore.getState().setFormatDraft(firstMethod.id, {
      ...firstMethod.tableFormat,
      replicates: firstMethod.tableFormat.replicates + 1,
    });
    expect(useWorkbenchStore.getState().getBlockedMethodTabClose([firstMethod.id])).toBe(firstMethod.id);

    useWorkbenchStore.getState().setFormatDraft(firstMethod.id, undefined);
    expect(useWorkbenchStore.getState().getBlockedMethodTabClose([firstMethod.id])).toBeNull();
  });

  it('aborts pending task if instrument enters unverified state while saveTask() is in flight (R8 P1-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const beforeCount = useWorkbenchStore.getState().tasks.length;
    const origSave = services.tasks.saveTask.bind(services.tasks);

    let releaseSave!: () => void;
    vi.spyOn(services.tasks, 'saveTask').mockImplementation(async (req) => {
      const created = await origSave(req);
      await new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
      return created;
    });
    const updateStatusSpy = vi.spyOn(services.tasks, 'updateTaskStatus');

    const firstMethodId = useWorkbenchStore.getState().methods[0].id;
    const runPromise = useWorkbenchStore.getState().runMethodAsTask(firstMethodId);

    await vi.waitFor(() => expect(releaseSave).toBeTypeOf('function'));
    useWorkbenchStore.setState({ instrumentStateUnknown: true });
    releaseSave();

    const res = await runPromise;
    expect(res.ok).toBe(false);
    expect(res.error).toContain('unverified');
    expect(useWorkbenchStore.getState().tasks.length).toBe(beforeCount);
    expect(updateStatusSpy).toHaveBeenCalledWith(expect.any(Number), EnumTaskStatus.Aborted);
  });

  it('persists pending IPV result across failed save and validates performId & HTTP contract (R8 P1-02, P1-03)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const sessionId = useWorkbenchStore.getState().connectionSessionId;

    const perf = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, sessionId);
    expect(perf.ok).toBe(true);
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']?.performId).toBe(
      perf.performId
    );

    // Reject unknown performId and wrong instrumentId in LocalInstrumentService
    const wrongIdRes = await services.instruments.saveIpvResult(
      'local-lambda-365-plus',
      'ipv-nonexistent',
      'EP Wavelength Accuracy',
      'ticket-x'
    );
    expect(wrongIdRes.ok).toBe(false);

    const wrongInstRes = await services.instruments.saveIpvResult(
      'local-lambda-35-peak',
      perf.performId!,
      'EP Wavelength Accuracy',
      'ticket-x'
    );
    expect(wrongInstRes.ok).toBe(false);

    // Failed save preserves pending result for retry
    const saveFailSpy = vi
      .spyOn(services.instruments, 'saveIpvResult')
      .mockResolvedValueOnce({ ok: false, error: 'Server timeout' });
    const firstTry = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'Retry test',
        'ticket-1',
        sessionId
      );
    expect(firstTry).toBe(false);
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']).toBeDefined();
    saveFailSpy.mockRestore();

    // Retry succeeds and clears pending result; duplicate save is rejected
    const secondTry = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'Retry test',
        'ticket-2',
        sessionId
      );
    expect(secondTry).toBe(true);
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']).toBeUndefined();

    const dupRes = await services.instruments.saveIpvResult(
      'local-lambda-365-plus',
      perf.performId!,
      'EP Wavelength Accuracy',
      'ticket-dup'
    );
    expect(dupRes.ok).toBe(false);

    // HTTP adapter sends same performGuid to perform and TouchUI savesetupresult endpoint
    const calls: Array<{ url: string; body: string }> = [];
    const httpServices = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async (input, init) => {
        calls.push({ url: String(input), body: String(init?.body ?? '') });
        return new Response(
          JSON.stringify({ id: 'inst-1', displayName: 'L365', ipvStatus: 'Pass' }),
          { status: 200 }
        );
      },
    });
    await httpServices.instruments.performIpv('inst-1', 'EP IPV', undefined, 'guid-42');
    await httpServices.instruments.saveIpvResult('inst-1', 'guid-42', 'EP IPV', 'es-ticket-42');
    expect(calls[0].url).toContain('/api/datastorage/ipv/perform');
    expect(JSON.parse(calls[0].body).performGuid).toBe('guid-42');
    expect(calls[1].url).toContain('/api/datastorage/ipv/savesetupresult');
    expect(JSON.parse(calls[1].body).performGuid).toBe('guid-42');
  });

  it('blocks top-bar Align when Manual Control has unsaved draft (R8 P2-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    useWorkbenchStore.setState({ instrumentManualDirty: true, alignEnabled: false });

    useWorkbenchStore.getState().setAlignEnabled(true);
    expect(useWorkbenchStore.getState().alignEnabled).toBe(false);
    expect(useWorkbenchStore.getState().instrumentManualDirty).toBe(true);
  });

  it('rejects runMethodAsTask without creating task or RUN_TASK audit when updateTaskStatus fails or throws (R9 P1-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const beforeTasks = useWorkbenchStore.getState().tasks.length;
    const beforeRunAudits = useWorkbenchStore
      .getState()
      .auditLogs.filter((l) => l.action === 'RUN_TASK').length;

    const statusSpy = vi
      .spyOn(services.tasks, 'updateTaskStatus')
      .mockResolvedValueOnce({ ok: false, error: 'Start rejected' });
    const firstMethodId = useWorkbenchStore.getState().methods[0].id;

    const res1 = await useWorkbenchStore.getState().runMethodAsTask(firstMethodId);
    expect(res1.ok).toBe(false);
    expect(res1.error).toContain('Start rejected');
    expect(useWorkbenchStore.getState().tasks.length).toBe(beforeTasks);
    expect(
      useWorkbenchStore.getState().auditLogs.filter((l) => l.action === 'RUN_TASK').length
    ).toBe(beforeRunAudits);

    statusSpy.mockRejectedValueOnce(new Error('Network dropped'));
    const res2 = await useWorkbenchStore.getState().runMethodAsTask(firstMethodId);
    expect(res2.ok).toBe(false);
    expect(res2.error).toContain('Network dropped');
    expect(useWorkbenchStore.getState().tasks.length).toBe(beforeTasks);
    statusSpy.mockRestore();
  });

  it('prevents stale loadInstruments() response from overwriting a newly connected instrument (R9 P1-02)', async () => {
    resetWorkbenchServices();
    const services = getWorkbenchServices();
    const initialList = await services.instruments.listInstruments();

    let releaseFirstList!: (list: typeof initialList) => void;
    const listSpy = vi.spyOn(services.instruments, 'listInstruments').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseFirstList = resolve;
        })
    );

    const loadPromise = useWorkbenchStore.getState().loadInstruments();
    await vi.waitFor(() => expect(releaseFirstList).toBeTypeOf('function'));

    // User switches to QC-2 while initial loadInstruments is still in flight
    const switchRes = await useWorkbenchStore.getState().connectInstrument('local-lambda-35-peak');
    expect(switchRes.ok).toBe(true);
    expect(useWorkbenchStore.getState().connectedInstrumentId).toBe('local-lambda-35-peak');

    // Stale initial list resolves with Bench A connected — must be discarded
    releaseFirstList(initialList);
    await loadPromise;
    expect(useWorkbenchStore.getState().connectedInstrumentId).toBe('local-lambda-35-peak');
    listSpy.mockRestore();
  });

  it('locks pending IPV result during Saving and parses TouchUI BoolRes correctly (R9 P1-03, P1-04)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const sessionId = useWorkbenchStore.getState().connectionSessionId;

    const perf = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, sessionId);
    expect(perf.ok).toBe(true);

    let releaseSave!: () => void;
    const origSave = services.instruments.saveIpvResult.bind(services.instruments);
    vi.spyOn(services.instruments, 'saveIpvResult').mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
      return origSave(...args);
    });

    const savePromise = useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'Verified',
        'ticket-save',
        sessionId
      );

    await vi.waitFor(() => expect(releaseSave).toBeTypeOf('function'));
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']?.saving).toBe(true);

    // Discard and re-perform are blocked while Saving is in flight
    useWorkbenchStore.getState().discardPendingIpvResult('local-lambda-365-plus');
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']).toBeDefined();

    const blockedPerform = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, sessionId);
    expect(blockedPerform.ok).toBe(false);

    releaseSave();
    expect(await savePromise).toBe(true);
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']).toBeUndefined();

    // HTTP TouchUI BoolRes { value: false } rejects; { value: true } succeeds without malformed record
    const httpFalse = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async () => new Response(JSON.stringify({ value: false }), { status: 200 }),
    });
    const falseRes = await httpFalse.instruments.saveIpvResult('inst-1', 'guid-1', 'EP IPV', 'ticket');
    expect(falseRes.ok).toBe(false);

    const httpTrue = createWorkbenchServices({
      mode: 'http',
      baseUrl: 'http://localhost:8080',
      fetchImpl: async () => new Response(JSON.stringify({ value: true }), { status: 200 }),
    });
    const trueRes = await httpTrue.instruments.saveIpvResult('inst-1', 'guid-1', 'EP IPV', 'ticket');
    expect(trueRes.ok).toBe(true);
    expect(trueRes.data).toBeUndefined();
  });

  it('enforces IPV session continuity across reconnect and preserves Clear Default after save (R9 P2-02, P2-03)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    await useWorkbenchStore.getState().setDefaultIpvSetup('local-lambda-365-plus', null);
    expect(
      useWorkbenchStore.getState().instruments.find((i) => i.id === 'local-lambda-365-plus')?.defaultIpvName
    ).toBeNull();

    const session1 = useWorkbenchStore.getState().connectionSessionId;
    const perf1 = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, session1);
    expect(perf1.ok).toBe(true);

    // Save within same session succeeds and keeps defaultIpvName === null (R9 P2-03)
    const saved1 = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf1.performId!,
        'EP Wavelength Accuracy',
        perf1.status!,
        'qa_lead',
        'Check',
        'ticket-1',
        session1
      );
    expect(saved1).toBe(true);
    expect(
      useWorkbenchStore.getState().instruments.find((i) => i.id === 'local-lambda-365-plus')?.defaultIpvName
    ).toBeNull();

    // Perform again, disconnect & reconnect same instrument -> old session save must be rejected (R9 P2-02)
    const perf2 = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, session1);
    expect(perf2.ok).toBe(true);
    await useWorkbenchStore.getState().disconnectInstrument('local-lambda-365-plus');
    await useWorkbenchStore.getState().connectInstrument('local-lambda-365-plus');

    const savedAfterReconnect = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf2.performId!,
        'EP Wavelength Accuracy',
        perf2.status!,
        'qa_lead',
        'Late sign',
        'ticket-2',
        session1
      );
    expect(savedAfterReconnect).toBe(false);
  });

  it('prevents late Complete response from resurrecting an aborted task and guards rejected Abort (R10 P1-01, P1-02)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const origUpdate = services.tasks.updateTaskStatus.bind(services.tasks);

    let releaseComplete!: () => void;
    const statusSpy = vi.spyOn(services.tasks, 'updateTaskStatus').mockImplementation(async (id, status) => {
      if (status === EnumTaskStatus.Complete) {
        const result = await origUpdate(id, status);
        await new Promise<void>((resolve) => {
          releaseComplete = resolve;
        });
        return result;
      }
      return origUpdate(id, status);
    });

    const firstMethodId = useWorkbenchStore.getState().methods[0].id;
    const runRes = await useWorkbenchStore.getState().runMethodAsTask(firstMethodId);
    expect(runRes.ok).toBe(true);
    const taskId = runRes.taskId!;

    // Wait for t2 to initiate Complete and pause on releaseComplete
    await vi.waitFor(() => expect(releaseComplete).toBeTypeOf('function'), { timeout: 2000 });

    // First simulate rejected Abort -> must keep InProgress & Acquiring, no ABORT_TASK audit
    const beforeAbortAudits = useWorkbenchStore
      .getState()
      .auditLogs.filter((l) => l.action === 'ABORT_TASK').length;
    statusSpy.mockResolvedValueOnce({ ok: false, error: 'Abort rejected' });
    const rejectedAbort = await useWorkbenchStore.getState().abortTask(taskId);
    expect(rejectedAbort).toBe(false);
    expect(useWorkbenchStore.getState().tasks.find((t) => t.id === taskId)?.dto.status).toBe(
      EnumTaskStatus.InProgress
    );
    expect(useWorkbenchStore.getState().instrumentTelemetry.instrumentStatus).toBe('Acquiring');
    expect(
      useWorkbenchStore.getState().auditLogs.filter((l) => l.action === 'ABORT_TASK').length
    ).toBe(beforeAbortAudits);

    // Now allow Abort to succeed, then release the stale Complete response
    const aborted = await useWorkbenchStore.getState().abortTask(taskId);
    expect(aborted).toBe(true);
    expect(useWorkbenchStore.getState().tasks.find((t) => t.id === taskId)?.dto.status).toBe(
      EnumTaskStatus.Aborted
    );

    releaseComplete();
    await new Promise((r) => setTimeout(r, 30));
    expect(useWorkbenchStore.getState().tasks.find((t) => t.id === taskId)?.dto.status).toBe(
      EnumTaskStatus.Aborted
    );
    statusSpy.mockRestore();
  });

  it('prevents stale background list refresh from overwriting saved IPV Fail back to Pass (R10 P1-03)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const svc = services.instruments as LocalInstrumentService;
    const staleList = await svc.listInstruments();

    // Delay the background refresh triggered by setDefaultIpvSetup
    let releaseStaleList!: (list: typeof staleList) => void;
    const listSpy = vi.spyOn(svc, 'listInstruments').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          releaseStaleList = resolve;
        })
    );

    const defaultPromise = useWorkbenchStore.getState().setDefaultIpvSetup('local-lambda-365-plus', null);
    await vi.waitFor(() => expect(releaseStaleList).toBeTypeOf('function'));

    // Perform and save an IPV Fail while the older refresh is still in flight
    svc.setNextIpvOutcome('Fail');
    const sessionId = useWorkbenchStore.getState().connectionSessionId;
    const perf = await useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, sessionId);
    expect(perf.ok).toBe(true);
    const saved = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        'Fail',
        'qa_lead',
        'Failed check',
        'ticket-fail',
        sessionId
      );
    expect(saved).toBe(true);
    expect(
      useWorkbenchStore.getState().instruments.find((i) => i.id === 'local-lambda-365-plus')?.ipvStatus
    ).toBe('Fail');

    // Now release the stale Pass list from earlier — must be discarded
    releaseStaleList(staleList);
    await defaultPromise;
    expect(
      useWorkbenchStore.getState().instruments.find((i) => i.id === 'local-lambda-365-plus')?.ipvStatus
    ).toBe('Fail');
    listSpy.mockRestore();
  });

  it('binds IPV perform session before await, blocks saving discarded results, and syncs telemetry on non-default boot (R10 P1-04, P1-05, P2-01)', async () => {
    resetWorkbenchServices();
    await useWorkbenchStore.getState().loadInstruments();
    const services = getWorkbenchServices();
    const svc = services.instruments as LocalInstrumentService;

    // 1. Reconnect while performIpv is in flight -> result stays bound to old session and cannot be saved (R10 P1-04)
    const origPerform = svc.performIpv.bind(svc);
    let releasePerform!: () => void;
    vi.spyOn(svc, 'performIpv').mockImplementationOnce(async (...args) => {
      const result = await origPerform(...args);
      await new Promise<void>((resolve) => {
        releasePerform = resolve;
      });
      return result;
    });

    const startSession = useWorkbenchStore.getState().connectionSessionId;
    const perfPromise = useWorkbenchStore
      .getState()
      .performIpv('local-lambda-365-plus', 'EP Wavelength Accuracy', undefined, undefined, undefined, startSession);
    await vi.waitFor(() => expect(releasePerform).toBeTypeOf('function'));

    await useWorkbenchStore.getState().disconnectInstrument('local-lambda-365-plus');
    await useWorkbenchStore.getState().connectInstrument('local-lambda-365-plus');
    releasePerform();
    const perf = await perfPromise;
    expect(perf.ok).toBe(true);
    expect(useWorkbenchStore.getState().pendingIpvResultByInstrument['local-lambda-365-plus']?.sessionId).toBe(
      startSession
    );
    const saveExpired = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'Expired',
        'ticket-exp'
      );
    expect(saveExpired).toBe(false);

    // 2. Discard pending IPV result -> subsequent saveIpvResult with discarded performId is rejected (R10 P2-01)
    useWorkbenchStore.getState().discardPendingIpvResult('local-lambda-365-plus');
    const saveDiscarded = await useWorkbenchStore
      .getState()
      .saveIpvResult(
        'local-lambda-365-plus',
        perf.performId!,
        'EP Wavelength Accuracy',
        perf.status!,
        'qa_lead',
        'After discard',
        'ticket-disc'
      );
    expect(saveDiscarded).toBe(false);

    // 3. Startup with non-default instrument connected re-binds telemetry to that instrument (R10 P1-05)
    resetWorkbenchServices();
    const freshServices = getWorkbenchServices();
    await freshServices.instruments.lockAndConnect('local-lambda-35-peak');
    // Simulate telemetry initially subscribed to default Bench A before loadInstruments runs
    await useWorkbenchStore.getState().connectInstrumentTelemetry('local-lambda-365-plus');
    useWorkbenchStore.setState({ instrumentsLoaded: false, connectedInstrumentId: null });
    await useWorkbenchStore.getState().loadInstruments();
    expect(useWorkbenchStore.getState().connectedInstrumentId).toBe('local-lambda-35-peak');
    expect(useWorkbenchStore.getState().instrumentTelemetry.instrumentId).toBe('local-lambda-35-peak');
  });
});
