import type {
  AccessoryTelemetrySnapshot,
  AutosamplerControlSetting,
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  DtoReport,
  DtoReportTemplate,
  ISpectrumFileDecoder,
  ITrayHardwareService,
  InstrumentIpvSetup,
  InstrumentRecord,
  LampAfterSelfCheckSetting,
  ManualControlSetting,
  MethodDetailDto,
  PbDtoCalibration,
  PbDtoTask,
  PeltierControlSetting,
  PeltierTelemetrySnapshot,
  RealTimeInstrumentTelemetry,
  RegisterInstrumentInput,
  SelfCheckRunResult,
  SelfCheckStepState,
  SipperControlSetting,
  StirrerSpeed,
  TelemetryConnectionState,
  TestConnectionInput,
  TestConnectionResult,
  UpdateInstrumentInput,
} from '@/contracts';
import type {
  InstrumentSubType,
  MethodFolder,
  MethodRecord,
  MethodStatus,
  MethodType,
  ValidationIssue,
} from '@/schemas/methodSchema';

export type ServiceMode = 'local' | 'http';

export type SignedTicket = number | string;

export interface ServiceMutationResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface MethodListQuery {
  folderId?: string;
  search?: string;
  methodType?: 'ALL' | MethodType;
  status?: 'ALL' | MethodStatus;
  onlyFavorited?: boolean;
}

export interface MethodLibrarySnapshot {
  folders: MethodFolder[];
  methods: MethodRecord[];
}

export interface LockMethodRequest {
  methodId: number;
  revision: number;
  targetStatus: MethodStatus;
  reason?: string;
  signer?: string;
  signedTicket?: SignedTicket;
}

export interface MethodAuditDiffSummary {
  methodId: number;
  methodName: string;
  version: number;
  revision: number;
  updatedAt: string;
  updatedBy: string;
  entries: Array<{ group: string; field: string; before: string; after: string }>;
}

/**
 * Repository / Service boundary aligned with TouchUI `MethodServiceApi` + `FolderApi`.
 */
export interface IMethodService {
  listFoldersAndMethods(query?: MethodListQuery): Promise<MethodLibrarySnapshot>;
  getMethodDetail(id: number): Promise<MethodRecord | null>;
  getMethodDetailDto(id: number): Promise<MethodDetailDto | null>;
  getDefaultMethodSettings(
    instrumentSubType: InstrumentSubType,
    methodType: MethodType
  ): Promise<MethodRecord>;
  saveNewMethod(
    method: MethodRecord,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>>;
  updateMethod(
    method: MethodRecord,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>>;
  deleteMethod(id: number, signedTicket?: SignedTicket): Promise<ServiceMutationResult>;
  toggleFavorite(id: number, isFavorited: boolean): Promise<ServiceMutationResult<MethodRecord>>;
  lockESMethod(req: LockMethodRequest): Promise<ServiceMutationResult<MethodRecord>>;
  getMethodAudit(methodId: number): Promise<MethodAuditDiffSummary | null>;
  exportMethod(id: number, signedTicket?: SignedTicket): Promise<Blob>;
  importMethod(
    fileName: string,
    payload?: string | Blob,
    folderId?: string,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>>;
  createFolder(name: string, parentId: string | null): Promise<ServiceMutationResult<MethodFolder>>;
  renameFolder(folderId: string, name: string): Promise<ServiceMutationResult<MethodFolder>>;
  deleteFolder(
    folderId: string,
    reassignFolderId?: string | null
  ): Promise<ServiceMutationResult>;
  moveFolder(
    folderId: string,
    targetParentId: string | null
  ): Promise<ServiceMutationResult<MethodFolder>>;
  moveMethodToFolder(methodId: number, targetFolderId: string): Promise<ServiceMutationResult>;
}

/**
 * Service boundary aligned with TouchUI `TaskServiceApi`.
 */
export interface TaskListQuery {
  search?: string;
  methodType?: 'ALL' | MethodType;
}

export interface SaveTaskRequest {
  name: string;
  description?: string;
  method: MethodRecord;
  signedTicket?: SignedTicket;
}

export interface ITaskService {
  listTasks(query?: TaskListQuery): Promise<PbDtoTask[]>;
  getTask(id: number): Promise<PbDtoTask | null>;
  validateMethodForTask(method: MethodRecord): Promise<{ valid: boolean; issues: ValidationIssue[] }>;
  saveTask(req: SaveTaskRequest): Promise<ServiceMutationResult<PbDtoTask>>;
  updateTaskStatus(
    id: number,
    status: PbDtoTask['status'],
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<PbDtoTask>>;
  getCalibration(taskId: number): Promise<PbDtoCalibration | null>;
  saveCalibration(
    calibration: PbDtoCalibration,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<PbDtoCalibration>>;
}

/**
 * Service boundary aligned with TouchUI `ReportServiceApi`.
 */
export interface ReportQuery {
  filter?: string;
  limit?: number;
  offset?: number;
}

export interface SaveReportTemplateRequest {
  name: string;
  contentBase64: string;
  forceNew?: boolean;
  signedTicket?: SignedTicket;
}

export interface IReportService {
  listReports(query?: ReportQuery): Promise<{ total: number; list: DtoReport[] }>;
  downloadReport(id: number): Promise<Blob>;
  updateReportStatus(
    id: number,
    status: number,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<DtoReport>>;
  deleteReport(id: number, signedTicket?: SignedTicket): Promise<ServiceMutationResult>;
  listReportTemplates(query?: ReportQuery): Promise<{ total: number; list: DtoReportTemplate[] }>;
  saveReportTemplate(
    req: SaveReportTemplateRequest
  ): Promise<ServiceMutationResult<DtoReportTemplate>>;
  deleteReportTemplate(id: number, signedTicket?: SignedTicket): Promise<ServiceMutationResult>;
  downloadReportTemplate(id: number): Promise<Blob>;
}

/**
 * SignalR / WebSocket instrument telemetry boundary aligned with TouchUI `instrumentWsApi` + `TopBar.jsx`.
 */
export interface ServiceMessageEvent {
  messageId: string;
  buttonType: number;
  message: string;
}

export interface IInstrumentTelemetryService {
  connect(instrumentId: string): Promise<void>;
  disconnect(): Promise<void>;
  getConnectionState(): TelemetryConnectionState;
  getLatestRealTime(): RealTimeInstrumentTelemetry;
  getLatestPeltier(): PeltierTelemetrySnapshot | null;
  getLatestAccessories(): AccessoryTelemetrySnapshot;
  setAlignment(enabled: boolean): Promise<{ ok: boolean; message?: string }>;
  onConnectionStateChange(listener: (state: TelemetryConnectionState) => void): () => void;
  onRealTimeDisplay(listener: (telemetry: RealTimeInstrumentTelemetry) => void): () => void;
  onPeltierDisplay(listener: (snapshot: PeltierTelemetrySnapshot | null) => void): () => void;
  onAccessoryStatus(listener: (snapshot: AccessoryTelemetrySnapshot) => void): () => void;
  onServiceMessage(listener: (event: ServiceMessageEvent) => void): () => void;
  onConnectionConflict(listener: (message: string) => void): () => void;
}

export interface IInstrumentService {
  listInstruments(): Promise<InstrumentRecord[]>;
  getDefaultInstrumentId(): Promise<string | null>;
  setDefaultInstrument(id: string | null): Promise<ServiceMutationResult<string | null>>;
  testConnection(input: TestConnectionInput): Promise<TestConnectionResult>;
  registerInstrument(input: RegisterInstrumentInput): Promise<ServiceMutationResult<InstrumentRecord>>;
  updateInstrument(id: string, input: UpdateInstrumentInput): Promise<ServiceMutationResult<InstrumentRecord>>;
  archiveInstrument(id: string): Promise<ServiceMutationResult>;
  lockAndConnect(id: string, options?: { force?: boolean }): Promise<ServiceMutationResult<InstrumentRecord>>;
  unlockAndDisconnect(id: string): Promise<ServiceMutationResult>;
  updateLampAfterSelfCheck(
    id: string,
    setting: LampAfterSelfCheckSetting
  ): Promise<ServiceMutationResult<InstrumentRecord>>;
  runSelfCheck(
    id: string,
    options?: {
      onStep?: (steps: SelfCheckStepState[]) => void;
      signal?: AbortSignal;
      timeoutMs?: number;
    }
  ): Promise<SelfCheckRunResult>;

  getManualSetting(id: string): Promise<ManualControlSetting>;
  applyManualSetting(
    id: string,
    setting: ManualControlSetting
  ): Promise<ServiceMutationResult<ManualControlSetting>>;
  autoZero(id: string): Promise<ServiceMutationResult<{ measurementValue: number }>>;

  getPeltierSetting(id: string): Promise<PeltierControlSetting>;
  applyPeltierSetting(
    id: string,
    setting: PeltierControlSetting
  ): Promise<ServiceMutationResult<PeltierControlSetting>>;
  setPeltierPower(id: string, on: boolean): Promise<ServiceMutationResult<PeltierControlSetting>>;
  setPeltierProbeOffset(
    id: string,
    probe: 1 | 2,
    offsetC: number
  ): Promise<ServiceMutationResult<PeltierControlSetting>>;
  autoTunePeltier(id: string): Promise<ServiceMutationResult>;

  getCellChangerSetting(id: string): Promise<CellChangerControlSetting>;
  moveCellChanger(id: string, position: number): Promise<ServiceMutationResult<CellChangerControlSetting>>;
  runCellChangerCalibration(
    id: string
  ): Promise<ServiceMutationResult<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>>;
  saveCellChangerCalibration(
    id: string,
    steps: number[],
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<CellChangerControlSetting>>;

  getSipperSetting(id: string): Promise<SipperControlSetting>;
  fillSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult>;
  flushSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult>;

  getStirrerSpeed(id: string): Promise<StirrerSpeed>;
  applyStirrerSpeed(id: string, speed: StirrerSpeed): Promise<ServiceMutationResult<StirrerSpeed>>;

  getAutosamplerSetting(id: string): Promise<AutosamplerControlSetting>;
  updateAutosamplerSetting(
    id: string,
    setting: AutosamplerControlSetting
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>>;
  gotoAutosamplerPosition(
    id: string,
    position: number | 'home' | 'rinse'
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>>;
  setAutosamplerProbeDepth(
    id: string,
    depthMm: number
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>>;

  listIpvSetups(subType: InstrumentSubType): Promise<InstrumentIpvSetup[]>;
  setDefaultIpvSetup(
    id: string,
    setupName: string | null
  ): Promise<ServiceMutationResult<InstrumentRecord>>;
  performIpv(
    id: string,
    setupName: string,
    signedTicket?: SignedTicket,
    performId?: string
  ): Promise<ServiceMutationResult<InstrumentRecord>>;
  saveIpvResult(
    id: string,
    performId: string,
    setupName: string,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<InstrumentRecord>>;
}

export interface ESignVerificationRequest {
  username: string;
  password: string;
  actionLabel: string;
  signatureName?: string;
  reason?: string;
  signType?: number;
  auditCode?: string;
  targetId?: string;
  targetName?: string;
  timeoutMs?: number;
}

export interface ESignVerificationResult {
  ok: boolean;
  signedTicket?: SignedTicket;
  signer?: string;
  simulated?: boolean;
  error?: string;
}

export interface IAuthService {
  verifyESign(req: ESignVerificationRequest): Promise<ESignVerificationResult>;
}

export interface WorkbenchServices {
  readonly mode: ServiceMode;
  readonly auth: IAuthService;
  readonly instruments: IInstrumentService;
  readonly methods: IMethodService;
  readonly tasks: ITaskService;
  readonly reports: IReportService;
  readonly telemetry: IInstrumentTelemetryService;
  readonly trays: ITrayHardwareService;
  readonly spectrumDecoders: {
    register(decoder: ISpectrumFileDecoder): void;
    getDecoder(fileName: string, headerBytes?: Uint8Array): ISpectrumFileDecoder | null;
    decodeFile(fileName: string, content: string | ArrayBuffer): ReturnType<ISpectrumFileDecoder['decode']>;
    listSupportedExtensions(): string[];
  };
}

export interface ServiceRegistryConfig {
  mode: ServiceMode;
  baseUrl?: string;
  getAuthToken?: () => string | null;
  fetchImpl?: typeof fetch;
  initialMethods?: MethodRecord[];
  initialFolders?: MethodFolder[];
}

export const TOUCH_UI_ENDPOINTS = {
  auth: {
    verifyESign: '/api/eventlog/signature/sign',
  },
  method: {
    searchMethods: '/api/datastorage/methods',
    removeMethod: '/api/datastorage/method/delete',
    saveNewMethod: '/api/datastorage/method',
    updateMethod: '/api/datastorage/method/settings',
    listMethod: '/api/datastorage/method/list',
    queryMethodSpectra: '/api/datastorage/method/spectrums',
    queryMethodDetail: '/api/datastorage/method/detail',
    getDefaultMethodSettings: '/api/datastorage/method/settings/default',
    getFoldersAndMethods: '/api/datastorage/method/folders-methods',
    exportMethod: '/api/datastorage/method/export',
    importMethod: '/api/datastorage/method/import',
    updateFavorite: '/api/datastorage/method/favorite',
    getMethodAudit: '/api/datastorage/method/audit',
    lockESMethod: '/api/datastorage/method/lock-es',
  },
  folder: {
    createFolder: '/api/datastorage/folder/add',
    deleteFolder: '/api/datastorage/folder/delete',
    moveFolderTo: '/api/datastorage/folder/move',
    moveItemTo: '/api/datastorage/folder/item/move',
  },
  task: {
    searchTasks: '/api/datastorage/tasks',
    getTask: '/api/datastorage/task/get',
    validateSetting: '/api/datastorage/task/validate',
    saveTask: '/api/datastorage/task',
    updateTaskStatus: '/api/datastorage/task/status/update',
    getCalibration: '/api/datastorage/task/calibration',
    saveCalibration: '/api/datastorage/task/calibration',
  },
  report: {
    queryReports: '/api/reporting/reports',
    downloadReport: '/api/reporting/report/:id/download',
    updateReport: '/api/reporting/report/:id',
    deleteReport: '/api/reporting/report/:id',
    queryReportTemplates: '/api/reporting/templates',
    saveReportTemplate: '/api/reporting/template',
    deleteReportTemplate: '/api/reporting/template/:id',
    downloadReportTemplate: '/api/reporting/template/download/:id',
  },
  accessory: {
    queryTrayLayouts: '/api/datastorage/accessory/autosampler/traylayouts',
  },
  instrument: {
    list: '/api/instruments',
    selection: '/api/instruments/selection',
    testConnection: '/api/instruments/test-connection',
    defaultInstrumentRoot: '/api/instruments/default',
    defaultInstrument: '/api/instruments/:id/default',
    selfCheck: '/api/instruments/:id/self-check',
    lampAfterSelfCheck: '/api/datastorage/instrument/lamp-after-self-check',
    ipvSetups: '/api/datastorage/ipv/setups',
    ipvPerform: '/api/datastorage/ipv/perform',
    ipvSaveResult: '/api/datastorage/ipv/savesetupresult',
  },
  signalR: {
    instrumentHub: '/ws/instrument/instrctrl',
  },
} as const;
