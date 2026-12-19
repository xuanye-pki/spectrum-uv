import type { ServiceRegistryConfig, WorkbenchServices } from './contracts';
import { HttpClient } from './http/httpClient';
import { HttpMethodService, HttpReportService, HttpTaskService } from './http/httpServices';
import {
  DefaultSpectrumDecoderRegistry,
  LocalTrayHardwareService,
} from './local/localHardwareServices';
import { LocalMethodService } from './local/localMethodService';
import { LocalReportService } from './local/localReportService';
import { LocalTaskService } from './local/localTaskService';
import { LocalInstrumentTelemetryService } from './local/localTelemetryService';

export function createWorkbenchServices(
  config: ServiceRegistryConfig = { mode: 'local' }
): WorkbenchServices {
  const telemetry = new LocalInstrumentTelemetryService();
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
