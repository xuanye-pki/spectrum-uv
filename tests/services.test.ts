import { afterEach, describe, expect, it, vi } from 'vitest';
import { methodRecordToDto } from '@/adapters';
import { EnumTaskStatus, EnumValidationSpectrumType, type ISpectrumFileDecoder } from '@/contracts';
import {
  configureWorkbenchServices,
  createWorkbenchServices,
  DefaultSpectrumDecoderRegistry,
  getWorkbenchServices,
  LocalInstrumentTelemetryService,
  LocalMethodService,
  LocalReportService,
  LocalTaskService,
  LocalTrayHardwareService,
  resetWorkbenchServices,
  TOUCH_UI_ENDPOINTS,
} from '@/services';
import { createMethodSeed, useWorkbenchStore } from '@/store/useWorkbenchStore';

afterEach(() => {
  resetWorkbenchServices();
});

describe('Local / Mock Services', () => {
  it('supports LocalMethodService CRUD, folder ops, and ES lock guard', async () => {
    const service = new LocalMethodService();
    const initial = await service.listFoldersAndMethods();
    expect(initial.methods.length).toBeGreaterThanOrEqual(7);
    expect(initial.folders.length).toBeGreaterThan(2);

    // Folder filter + search
    const favs = await service.listFoldersAndMethods({ folderId: 'fav' });
    expect(favs.methods.every((m) => m.isFavorited)).toBe(true);

    // Create & save new method
    const draft = await service.getDefaultMethodSettings('Lambda 365+', 'Scan');
    draft.name = 'Service_Test_Scan';
    const saved = await service.saveNewMethod(draft);
    expect(saved.ok).toBe(true);
    expect(saved.data?.dirty).toBe(false);

    const fetched = await service.getMethodDetail(saved.data!.id);
    expect(fetched?.name).toBe('Service_Test_Scan');

    // Lock method -> subsequent update & delete are rejected
    const locked = await service.lockESMethod({
      methodId: saved.data!.id,
      revision: 1,
      targetStatus: 'Locked',
      signer: 'QA_Reviewer',
    });
    expect(locked.ok).toBe(true);
    expect(locked.data?.status).toBe('Locked');

    const blockedUpdate = await service.updateMethod(locked.data!);
    expect(blockedUpdate.ok).toBe(false);

    const blockedDelete = await service.deleteMethod(locked.data!.id);
    expect(blockedDelete.ok).toBe(false);

    // Unlock increments version
    const unlocked = await service.lockESMethod({
      methodId: locked.data!.id,
      revision: 1,
      targetStatus: 'Unlocked',
    });
    expect(unlocked.ok).toBe(true);
    expect(unlocked.data?.version).toBe(2);

    // Folder lifecycle
    const folder = await service.createFolder('Service_Folder', 'f_qc');
    expect(folder.ok).toBe(true);
    const renamed = await service.renameFolder(folder.data!.id, 'Service_Folder_Renamed');
    expect(renamed.ok).toBe(true);
    const moved = await service.moveMethodToFolder(unlocked.data!.id, folder.data!.id);
    expect(moved.ok).toBe(true);
    const deletedFolder = await service.deleteFolder(folder.data!.id, 'f_qc');
    expect(deletedFolder.ok).toBe(true);
  });

  it('supports LocalTaskService validation, saving, and calibration storage', async () => {
    const tasks = new LocalTaskService();
    const method = createMethodSeed({ id: 501, methodType: 'ScanningQuant' });

    const validation = await tasks.validateMethodForTask(method);
    expect(validation.valid).toBe(true);

    const saved = await tasks.saveTask({ name: 'Run_DNA_Batch_01', method });
    expect(saved.ok).toBe(true);
    expect(saved.data?.status).toBe(EnumTaskStatus.InProgress);

    const completed = await tasks.updateTaskStatus(saved.data!.id, EnumTaskStatus.Complete);
    expect(completed.data?.status).toBe(EnumTaskStatus.Complete);

    const listed = await tasks.listTasks({ search: 'DNA_Batch' });
    expect(listed).toHaveLength(1);
  });

  it('supports LocalReportService templates and downloads', async () => {
    const reports = new LocalReportService();
    const initialTemplates = await reports.listReportTemplates();
    expect(initialTemplates.total).toBeGreaterThanOrEqual(2);

    const created = await reports.saveReportTemplate({
      name: 'Custom_UV_COA_v1',
      contentBase64: 'UEsDBBQ=',
    });
    expect(created.ok).toBe(true);

    const blob = await reports.downloadReportTemplate(created.data!.id);
    expect(blob.size).toBeGreaterThan(0);

    const removed = await reports.deleteReportTemplate(created.data!.id);
    expect(removed.ok).toBe(true);
  });

  it('supports LocalInstrumentTelemetryService lifecycle and Peltier temperature telemetry', async () => {
    const telemetry = new LocalInstrumentTelemetryService();
    const states: string[] = [];
    const wavelengths: number[] = [];
    const peltierTemps: number[] = [];

    const unsubState = telemetry.onConnectionStateChange((s) => states.push(s));
    const unsubRt = telemetry.onRealTimeDisplay((rt) => wavelengths.push(rt.wavelengthNm));
    const unsubPeltier = telemetry.onPeltierDisplay((p) => {
      if (p && p.blockTempC !== null) peltierTemps.push(p.blockTempC);
    });

    await telemetry.connect('inst-365-01');
    expect(telemetry.getConnectionState()).toBe('connected');
    expect(states).toEqual(['connecting', 'connected']);

    await telemetry.setAlignment(true);
    expect(wavelengths.at(-1)).toBe(0);

    telemetry.emitPeltier({
      controllerKind: 'PTCK',
      statusDesc: 'Holding',
      targetTempC: 37.0,
      monitor: 'Block',
      isBlockOn: true,
      blockTempC: 36.98,
      isProbe1On: true,
      probe1TempC: 36.85,
      isProbe2On: false,
      probe2TempC: null,
      predictedTempC: 36.91,
      externalProbeTempC: null,
      unit: '°C',
      timestamp: new Date().toISOString(),
    });
    expect(peltierTemps).toEqual([36.98]);
    expect(telemetry.getLatestPeltier()?.predictedTempC).toBe(36.91);

    await telemetry.disconnect();
    expect(telemetry.getConnectionState()).toBe('disconnected');

    unsubState();
    unsubRt();
    unsubPeltier();
  });
});

describe('Reserved Hardware & File Format Contracts', () => {
  it('enforces S10 instrument exclusion (Lambda 35 Peak) and per-model maxZ limits', async () => {
    const trays = new LocalTrayHardwareService();

    const l365Specs = await trays.queryTrayLayouts('Lambda 365+');
    expect(l365Specs.map((s) => s.model)).toEqual(['S10', 'S23', 'S25']);

    const l35PeakSpecs = await trays.queryTrayLayouts('Lambda 35 Peak');
    expect(l35PeakSpecs.map((s) => s.model)).toEqual(['S23', 'S25']);
    expect(await trays.getModelSpec('S10', 'Lambda 35 Peak')).toBeNull();

    expect(await trays.getMaxProbeDepth('S10', 'Lambda 365+')).toBe(120);
    expect(await trays.getMaxProbeDepth('S23', 'Lambda 365+')).toBe(152);

    const custom = await trays.importCustomTray(
      'S23',
      'plate48.tray',
      JSON.stringify({ name: 'Custom_48', capacity: 48 })
    );
    expect(custom.ok).toBe(true);
    expect(custom.tray?.capacity).toBe(48);

    const wire = await trays.toWireResponse();
    expect(wire.list.some((item) => item.type === 'S10' && item.maxZ === 120)).toBe(true);
  });

  it('decodes CSV/TSV spectra locally and exposes explicit .sp binary decoder contract', async () => {
    const registry = new DefaultSpectrumDecoderRegistry();
    expect(registry.listSupportedExtensions()).toEqual(expect.arrayContaining(['csv', 'tsv', 'txt', 'sp']));

    const csv = 'Wavelength,Absorbance\n260,0.512\n280,0.271\n320,0.014\n';
    const parsed = await registry.decodeFile('dna_ref.csv', csv);
    expect(parsed.ok).toBe(true);
    expect(parsed.payload?.points).toHaveLength(3);
    expect(parsed.payload?.minX).toBe(260);
    expect(parsed.payload?.maxX).toBe(320);

    // PerkinElmer .sp magic header "PEPE"
    const peBytes = new Uint8Array([0x50, 0x45, 0x50, 0x45, 0x00, 0x01]);
    const spDecoder = registry.getDecoder('sample.sp', peBytes);
    expect(spDecoder?.id).toBe('pe-sp-binary-stub');
    const validation = await spDecoder!.validateFile('sample.sp', peBytes.buffer);
    expect(validation.hasCheckSum).toBe(true);
    expect(validation.spectrumType).toBe(EnumValidationSpectrumType.Scan);

    const spDecode = await registry.decodeFile('sample.sp', peBytes.buffer);
    expect(spDecode.ok).toBe(false);
    expect(spDecode.requiresBackend).toBe(true);

    // Custom .sp decoder can be plugged in cleanly without modifying callers
    const customSpDecoder: ISpectrumFileDecoder = {
      id: 'custom-sp-wasm',
      supportedExtensions: ['sp'],
      canDecode: (name) => name.toLowerCase().endsWith('.sp'),
      validateFile: async () => ({
        hasCheckSum: true,
        spectrumType: EnumValidationSpectrumType.Scan,
      }),
      decode: async (name) => ({
        ok: true,
        payload: {
          name,
          format: 'sp',
          abscissaUnit: 'nm',
          ordinateUnit: 'A',
          points: [
            { x: 200, y: 0.1 },
            { x: 400, y: 0.2 },
          ],
          minX: 200,
          maxX: 400,
          checksumValid: true,
        },
      }),
    };
    registry.register(customSpDecoder);
    const customDecode = await registry.decodeFile('sample.sp', peBytes.buffer);
    expect(customDecode.ok).toBe(true);
    expect(customDecode.payload?.format).toBe('sp');
  });
});

describe('ServiceRegistry Mode Switching & HTTP Adapters', () => {
  it('defaults to local mode and switches cleanly to http mode with mocked fetch', async () => {
    expect(getWorkbenchServices().mode).toBe('local');

    const seed = createMethodSeed({ id: 777, name: 'Remote_Method_777', methodType: 'Scan' });
    const seedDto = methodRecordToDto(seed);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(TOUCH_UI_ENDPOINTS.method.queryMethodDetail)) {
        return new Response(JSON.stringify(seedDto), { status: 200 });
      }
      if (url.includes(TOUCH_UI_ENDPOINTS.method.saveNewMethod)) {
        expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer test-token');
        expect((init?.headers as Record<string, string>)?.signedTicket).toBe('9988');
        return new Response(JSON.stringify(seedDto), { status: 200 });
      }
      return new Response(JSON.stringify({ total: 0, list: [] }), { status: 200 });
    });

    const httpServices = configureWorkbenchServices({
      mode: 'http',
      baseUrl: 'https://uv-touch.local',
      getAuthToken: () => 'test-token',
      fetchImpl: fetchMock as unknown as typeof fetch,
    });

    expect(getWorkbenchServices().mode).toBe('http');

    const loaded = await httpServices.methods.getMethodDetail(777);
    expect(loaded?.id).toBe(777);
    expect(loaded?.name).toBe('Remote_Method_777');

    const saved = await httpServices.methods.saveNewMethod(seed, 9988);
    expect(saved.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    const factoryLocal = createWorkbenchServices({ mode: 'local' });
    expect(factoryLocal.mode).toBe('local');
  });

  it('wires split store telemetry slice to active WorkbenchServices without affecting method state', async () => {
    const store = useWorkbenchStore.getState();
    await store.connectInstrumentTelemetry('inst-test-01');
    expect(useWorkbenchStore.getState().telemetryConnectionState).toBe('connected');
    expect(useWorkbenchStore.getState().instrumentTelemetry.instrumentId).toBe('inst-test-01');

    const telemetry = getWorkbenchServices().telemetry as LocalInstrumentTelemetryService;
    telemetry.emitPeltier({
      controllerKind: 'Routine',
      statusDesc: 'Ready',
      targetTempC: 25.0,
      monitor: 'Block',
      isBlockOn: true,
      blockTempC: 25.02,
      isProbe1On: false,
      probe1TempC: null,
      isProbe2On: false,
      probe2TempC: null,
      predictedTempC: null,
      externalProbeTempC: 24.95,
      unit: '°C',
      timestamp: new Date().toISOString(),
    });
    expect(useWorkbenchStore.getState().peltierTelemetry?.externalProbeTempC).toBe(24.95);

    await useWorkbenchStore.getState().disconnectInstrumentTelemetry();
    expect(useWorkbenchStore.getState().telemetryConnectionState).toBe('disconnected');
  });
});
