import type { ServiceRegistryConfig, WorkbenchServices } from './contracts';
import { HttpAuthService } from './http/httpAuthService';
import { HttpClient } from './http/httpClient';
import { HttpInstrumentService } from './http/httpInstrumentService';
import { HttpMethodService, HttpReportService, HttpTaskService } from './http/httpServices';
import {
  DefaultSpectrumDecoderRegistry,
  LocalTrayHardwareService,
} from './local/localHardwareServices';
import { LocalAuthService } from './local/localAuthService';
import { LocalInstrumentService } from './local/localInstrumentService';
import { LocalMethodService } from './local/localMethodService';
import { LocalReportService } from './local/localReportService';
import { LocalTaskService } from './local/localTaskService';
import { LocalInstrumentTelemetryService } from './local/localTelemetryService';

export function createWorkbenchServices(
  config: ServiceRegistryConfig = { mode: 'local' }
): WorkbenchServices {
  const telemetry = new LocalInstrumentTelemetryService();
  const instruments = new LocalInstrumentService(telemetry);
  const trays = new LocalTrayHardwareService();
  const spectrumDecoders = new DefaultSpectrumDecoderRegistry();

  if (config.mode === 'http') {
    const http = new HttpClient({
      baseUrl: config.baseUrl,
      getAuthToken: config.getAuthToken,
      fetchImpl: config.fetchImpl,
    });
    return {
      mode: 'http',
      auth: new HttpAuthService(http),
      instruments: new HttpInstrumentService(http),
      methods: new HttpMethodService(http),
      tasks: new HttpTaskService(http),
      reports: new HttpReportService(http),
      telemetry,
      trays,
      spectrumDecoders,
    };
  }

  return {
    mode: 'local',
    auth: new LocalAuthService(),
    instruments,
    methods: new LocalMethodService({
      methods: config.initialMethods,
      folders: config.initialFolders,
    }),
    tasks: new LocalTaskService(),
    reports: new LocalReportService(),
    telemetry,
    trays,
    spectrumDecoders,
  };
}

let activeServices: WorkbenchServices = createWorkbenchServices({ mode: 'local' });

export function getWorkbenchServices(): WorkbenchServices {
  return activeServices;
}

export function configureWorkbenchServices(config: ServiceRegistryConfig): WorkbenchServices {
  activeServices = createWorkbenchServices(config);
  return activeServices;
}

export function resetWorkbenchServices(): WorkbenchServices {
  activeServices = createWorkbenchServices({ mode: 'local' });
  return activeServices;
}
