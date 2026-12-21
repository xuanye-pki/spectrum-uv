import { describe, expect, it } from 'vitest';
import { getInstrumentCapabilities } from '@/contracts';
import {
  HttpInstrumentService,
  LocalInstrumentService,
  LocalInstrumentTelemetryService,
  createWorkbenchServices,
} from '@/services';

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
