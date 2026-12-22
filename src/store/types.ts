import type {
  AccessoryTelemetrySnapshot,
  AutosamplerControlSetting,
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  EnumTaskStatus,
  InstrumentCommandLogEntry,
  InstrumentIpvSetup,
  InstrumentRecord,
  LampAfterSelfCheckSetting,
  ManualControlSetting,
  PbDtoTask,
  PeltierControlSetting,
  PeltierTelemetrySnapshot,
  RealTimeInstrumentTelemetry,
  RegisterInstrumentInput,
  SelfCheckRunResult,
  SipperControlSetting,
  StirrerSpeed,
  TelemetryConnectionState,
  TestConnectionInput,
  TestConnectionResult,
  UpdateInstrumentInput,
} from '@/contracts';
import type { ResultTableKey, TaskResultBundle } from '@/utils/taskResults';
import type {
  InstrumentSubType,
  MethodFolder,
  MethodRecord,
  MethodStatus,
  MethodType,
  WorkbenchSection,
} from '@/schemas/methodSchema';
import type {
  FavoriteEquation,
  ProcessChainKey,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import type { DensityMode, ThemeMode } from '@/theme/designTokens';
import type { AppLocale } from '@/i18n';
import type { ModulePath } from '@/workbench/navigation/systemMenu';
import type { SignedTicket } from '@/services/contracts';
import type { StateCreator } from 'zustand';

export interface AuditLogItem {
  id: string;
  time: string;
  user: string;
  action: string;
  target: string;
  detail: string;
}

export interface ToastAction {
  to?: ModulePath;
  label: string;
  onClick: () => void;
}

export interface ToastNotice {
  id: number;
  message: string;
  severity: 'success' | 'info' | 'warning' | 'error';
  actions?: ToastAction[];
  durationMs?: number;
}

export interface FolderDropFeedback {
  id: number;
  folderId: string;
  kind: 'method' | 'folder';
  badge: string;
  count?: number;
  methodId?: number;
}

export type RightDockTab = 'visual' | 'inspector' | 'sop' | 'validation';

export interface ESignRequest {
  actionLabel: string;
  signatureName?: string;
  description: string;
  auditCode?: string;
  targetId?: string;
  targetName?: string;
  onConfirm: (reason: string, signer: string, signedTicket?: SignedTicket) => void;
}

export interface HistoryStack {
  undo: MethodRecord[];
  redo: MethodRecord[];
}

export interface FolderMutationResult {
  ok: boolean;
  folder?: MethodFolder;
  error?: string;
}

export interface PendingEquationVarDraft {
  methodId: number;
  chain: ProcessChainKey;
  stepId: string;
  draft: string;
  origin: string;
  error: string | null;
}

export interface UiSlice {
  locale: AppLocale;
  themeMode: ThemeMode;
  density: Extract<DensityMode, 'standard' | 'compact'>;
  sidebarCollapsed: boolean;
  openTabs: Array<'explorer' | number>;
  activeTab: 'explorer' | number;
  alignEnabled: boolean;
  activeSection: WorkbenchSection;
  rightDockOpen: boolean;
  rightDockTab: RightDockTab;
  selectedSampleId: string | null;
  sampleFocus?: { methodId: number; rowId: string; column: string };
  selectedProcessId: string | null;
  equationSubTabRequest?: { stepId: string; tab: 'formula' | 'column' | 'conditional'; nonce: number };
  equationStudioOpen: boolean;
  toast: ToastNotice | null;
  lastMoveFeedback: FolderDropFeedback | null;

  setLocale: (locale: AppLocale) => void;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
  setDensity: (density: Extract<DensityMode, 'standard' | 'compact'>) => void;
  toggleDensity: () => void;
  toggleSidebarCollapsed: () => void;
  setAlignEnabled: (v: boolean) => void;
  setActiveTab: (tab: 'explorer' | number) => void;
  openMethodTab: (id: number) => void;
  closeMethodTab: (id: number) => void;
  getBlockedMethodTabClose: (ids: number[]) => number | null;
  closeMethodTabs: (ids: number[]) => boolean;
  setActiveSection: (sec: WorkbenchSection) => void;
  setRightDockOpen: (v: boolean) => void;
  setRightDockTab: (tab: RightDockTab) => void;
  setSelectedSampleId: (id: string | null) => void;
  setSelectedProcessId: (id: string | null) => void;
  requestEquationSubTab: (stepId: string, tab: 'formula' | 'column' | 'conditional') => void;
  setEquationStudioOpen: (open: boolean) => void;
  notify: (
    message: string,
    severity?: ToastNotice['severity'],
    options?: { actions?: ToastAction[]; durationMs?: number }
  ) => void;
  clearToast: () => void;
  clearMoveFeedback: (id?: number) => void;
}

export interface LibrarySlice {
  folders: MethodFolder[];
  methods: MethodRecord[];
  explorerFolderId: string;
  explorerSearch: string;
  explorerTypeFilter: 'ALL' | MethodType;
  explorerStatusFilter: 'ALL' | MethodStatus;
  explorerSelectedId: number | null;
  explorerInspectorOpen: boolean;

  setExplorerFolder: (id: string) => void;
  setExplorerSearch: (q: string) => void;
  setExplorerTypeFilter: (t: 'ALL' | MethodType) => void;
  setExplorerStatusFilter: (s: 'ALL' | MethodStatus) => void;
  resetExplorerFilters: () => void;
  setExplorerSelectedId: (id: number | null) => void;
  setExplorerInspectorOpen: (open: boolean) => void;
  toggleExplorerInspector: () => void;
  toggleFavorite: (id: number) => void;
  deleteMethod: (id: number) => { ok: boolean; error?: string };

  createFolder: (params: { name: string; parentId: string | null }) => FolderMutationResult;
  renameFolder: (folderId: string, name: string) => FolderMutationResult;
  deleteFolder: (folderId: string, reassignFolderId?: string | null) => FolderMutationResult;
  moveFolder: (
    folderId: string,
    targetParentId: string | null,
    options?: { isUndo?: boolean }
  ) => FolderMutationResult;
  moveMethodToFolder: (
    methodId: number,
    targetFolderId: string,
    options?: { isUndo?: boolean }
  ) => FolderMutationResult;
}

export interface DocumentSlice {
  history: Record<number, HistoryStack>;
  newDialogOpen: boolean;
  newDialogMode: 'blank' | 'clone' | 'import';
  newDialogCloneId: number;
  saveDialogOpen: boolean;
  saveDialogIsSaveAs: boolean;
  wavelengthDrafts: Partial<Record<number, string>>;
  formatDrafts: Partial<Record<number, MethodRecord['tableFormat']>>;

  setWavelengthDraft: (id: number, text: string) => void;
  setFormatDraft: (id: number, format?: MethodRecord['tableFormat']) => void;
  mutateActiveMethod: (mutator: (m: MethodRecord) => void, options?: { recordUndo?: boolean }) => void;
  undo: () => void;
  redo: () => void;

  openNewDialog: (mode?: 'blank' | 'clone' | 'import', cloneId?: number) => void;
  closeNewDialog: () => void;
  createBlankMethod: (params: {
    instrumentSubType: InstrumentSubType;
    methodType: MethodType;
    name: string;
    folderId: string;
  }) => void;
  createClonedMethod: (sourceId: number, name: string, folderId?: string) => void;
  createImportedMethod: (fileName: string, folderId?: string) => void;

  openSaveDialog: (isSaveAs: boolean) => void;
  closeSaveDialog: () => void;
  saveCurrentMethodDirect: () => void;
  confirmSaveDialog: (params: {
    name: string;
    description: string;
    folderId: string;
    isSaveAs: boolean;
    saveCorrection?: boolean;
    saveCalibration?: boolean;
  }) => void;
}

export interface ProcessingSlice {
  favoriteEquations: FavoriteEquation[];
  referenceSpectra: ReferenceSpectrumRecord[];
  equationVarDrafts: Record<string, PendingEquationVarDraft>;

  setEquationVarDraft: (draft: PendingEquationVarDraft) => void;
  clearEquationVarDraft: (methodId: number, chain: ProcessChainKey, stepId: string) => void;
  flushEquationVarDraft: (target?: {
    methodId?: number;
    chain?: ProcessChainKey;
    stepId?: string;
  }) => { ok: boolean; renamedCount: number };
  saveFavoriteEquation: (fav: Omit<FavoriteEquation, 'id'>) => FavoriteEquation | null;
  addReferenceSpectrum: (rec: ReferenceSpectrumRecord) => void;
}

export interface ComplianceSlice {
  auditDialogOpen: boolean;
  eSignRequest: ESignRequest | null;
  auditLogs: AuditLogItem[];

  setAuditDialogOpen: (open: boolean) => void;
  requestESign: (req: ESignRequest) => void;
  closeESign: () => void;
  addAuditLog: (action: string, target: string, detail: string, user?: string) => void;
  updateActiveMethodStatus: (status: MethodRecord['status'], incrementVersion?: boolean) => void;
}

export interface TelemetrySlice {
  telemetryConnectionState: TelemetryConnectionState;
  instrumentTelemetry: RealTimeInstrumentTelemetry;
  peltierTelemetry: PeltierTelemetrySnapshot | null;
  accessoryTelemetry: AccessoryTelemetrySnapshot;

  connectInstrumentTelemetry: (instrumentId?: string) => Promise<void>;
  disconnectInstrumentTelemetry: () => Promise<void>;
  applyRealTimeTelemetry: (snapshot: RealTimeInstrumentTelemetry) => void;
  applyPeltierTelemetry: (snapshot: PeltierTelemetrySnapshot | null) => void;
}

export interface TaskExecutionLogEntry {
  id: string;
  time: string;
  level: 'info' | 'positive' | 'caution' | 'negative';
  stage: string;
  message: string;
}

export interface TaskRunRecord {
  id: number;
  dto: PbDtoTask;
  methodId: number;
  methodName: string;
  methodVersion: number;
  methodType: MethodType;
  instrumentSubType: InstrumentSubType;
  methodSnapshot: MethodRecord;
  progress: number;
  completedSamples: number;
  totalSamples: number;
  executionLogs: TaskExecutionLogEntry[];
  resultBundle: TaskResultBundle;
}

export interface TaskSlice {
  tasks: TaskRunRecord[];
  selectedTaskId: number | null;
  activeResultTable: ResultTableKey;
  selectedResultRowKey: string | null;
  selectedPeakKey: string | null;
  taskSearch: string;
  taskStatusFilter: 'ALL' | EnumTaskStatus;

  selectTask: (taskId: number | null) => void;
  setActiveResultTable: (table: ResultTableKey) => void;
  selectResultRow: (rowKey: string | null) => void;
  selectPeak: (peakKey: string | null) => void;
  setTaskSearch: (search: string) => void;
  setTaskStatusFilter: (status: 'ALL' | EnumTaskStatus) => void;
  runMethodAsTask: (
    methodId: number,
    options?: { taskName?: string; immediate?: boolean }
  ) => Promise<{ ok: boolean; taskId?: number; error?: string }>;
  abortTask: (taskId: number) => Promise<boolean>;
  updateTaskLifecycleStatus: (
    taskId: number,
    status: typeof EnumTaskStatus.Reviewed | typeof EnumTaskStatus.Approved
  ) => Promise<boolean>;
}

export type InstrumentControlSection =
  | 'fleet'
  | 'overview'
  | 'manual'
  | 'peltier'
  | 'cellChanger'
  | 'autoSampler'
  | 'sipper'
  | 'stirrer';

export type InstrumentControlStateKey =
  | 'manual'
  | 'peltier'
  | 'cellChanger'
  | 'autoSampler'
  | 'sipper'
  | 'stirrer'
  | 'ipv';

export interface PendingIpvResult {
  performId: string;
  instrumentId: string;
  setupName: string;
  status: InstrumentRecord['ipvStatus'];
  completedAt: string;
  sessionId: number;
  saving?: boolean;
}

export interface InstrumentSlice {
  instruments: InstrumentRecord[];
  instrumentsLoaded: boolean;
  selectedInstrumentId: string | null;
  connectedInstrumentId: string | null;
  connectionSessionId: number;
  defaultInstrumentId: string | null;
  instrumentSection: InstrumentControlSection;
  instrumentManualDirty: boolean;
  controlStateInstrumentId: string | null;
  controlStateLoading: boolean;
  controlSectionErrors: Partial<Record<InstrumentControlStateKey, string>>;
  preAlignWavelengthByInstrument: Record<string, number>;
  manualControl: ManualControlSetting | null;
  peltierControl: PeltierControlSetting | null;
  cellChangerControl: CellChangerControlSetting | null;
  cellChangerCalibrationTrace: CellChangerCalibrationPoint[];
  autosamplerControl: AutosamplerControlSetting | null;
  sipperControl: SipperControlSetting | null;
  stirrerSpeed: StirrerSpeed | null;
  ipvSetups: InstrumentIpvSetup[];
  pendingIpvResultByInstrument: Record<string, PendingIpvResult>;
  instrumentCommandLogs: InstrumentCommandLogEntry[];
  instrumentBusy: boolean;
  selfCheckRunning: boolean;
  instrumentStateUnknown: boolean;
  instrumentLoadError: string | null;
  instrumentPartialErrors: string[];

  loadInstruments: () => Promise<void>;
  retryControlState: (section?: InstrumentControlStateKey) => Promise<void>;
  selectInstrument: (id: string | null) => void;
  setInstrumentSection: (section: InstrumentControlSection) => void;
  setInstrumentManualDirty: (dirty: boolean) => void;
  setSelfCheckRunning: (running: boolean) => void;
  finalizeSelfCheckResult: (instrument: InstrumentRecord, result: SelfCheckRunResult) => Promise<void>;
  appendInstrumentLog: (entry: Omit<InstrumentCommandLogEntry, 'id' | 'time'>) => void;
  setDefaultInstrument: (id: string | null) => Promise<void>;
  testInstrumentConnection: (input: TestConnectionInput) => Promise<TestConnectionResult>;
  registerInstrument: (
    input: RegisterInstrumentInput
  ) => Promise<{ ok: boolean; data?: InstrumentRecord; error?: string }>;
  updateInstrument: (
    id: string,
    input: UpdateInstrumentInput
  ) => Promise<{ ok: boolean; data?: InstrumentRecord; error?: string }>;
  archiveInstrument: (id: string) => Promise<{ ok: boolean; error?: string }>;
  connectInstrument: (
    id: string,
    options?: { force?: boolean }
  ) => Promise<{ ok: boolean; data?: InstrumentRecord; error?: string }>;
  disconnectInstrument: (id?: string) => Promise<void>;
  updateLampAfterSelfCheck: (id: string, setting: LampAfterSelfCheckSetting) => Promise<void>;
  applyManualControl: (setting: ManualControlSetting) => Promise<boolean>;
  runAutoZero: () => Promise<void>;
  applyPeltierSetting: (setting: PeltierControlSetting) => Promise<void>;
  togglePeltierPower: (on: boolean, pendingSetting?: PeltierControlSetting) => Promise<void>;
  applyPeltierProbeOffset: (probe: 1 | 2, offsetC: number) => Promise<void>;
  runPeltierAutoTune: () => Promise<void>;
  moveCellChanger: (position: number) => Promise<void>;
  runCellChangerCalibration: () => Promise<{
    steps: number[];
    trace: CellChangerCalibrationPoint[];
  } | null>;
  saveCellChangerCalibration: (
    steps: number[],
    signer?: string,
    reason?: string,
    signedTicket?: SignedTicket,
    expectedInstrumentId?: string,
    expectedSessionId?: number
  ) => Promise<void>;
  fillSipper: (setting: SipperControlSetting) => Promise<void>;
  flushSipper: (setting: SipperControlSetting) => Promise<void>;
  applyStirrerSpeed: (speed: StirrerSpeed) => Promise<void>;
  updateAutosamplerSetting: (setting: AutosamplerControlSetting) => Promise<void>;
  gotoAutosamplerPosition: (position: number | 'home' | 'rinse') => Promise<void>;
  setAutosamplerProbeDepth: (depthMm: number) => Promise<void>;
  setDefaultIpvSetup: (instrumentId: string, setupName: string | null) => Promise<void>;
  performIpv: (
    instrumentId: string,
    setupName: string,
    signer?: string,
    reason?: string,
    signedTicket?: SignedTicket,
    expectedSessionId?: number
  ) => Promise<{
    ok: boolean;
    performId?: string;
    status?: InstrumentRecord['ipvStatus'];
    instrument?: InstrumentRecord;
    error?: string;
  }>;
  saveIpvResult: (
    instrumentId: string,
    performId: string,
    setupName: string,
    status: InstrumentRecord['ipvStatus'],
    signer?: string,
    reason?: string,
    signedTicket?: SignedTicket,
    expectedSessionId?: number
  ) => Promise<boolean>;
  discardPendingIpvResult: (instrumentId: string, reason?: string) => void;
}

export type WorkbenchStoreState = UiSlice &
  LibrarySlice &
  DocumentSlice &
  ProcessingSlice &
  ComplianceSlice &
  TelemetrySlice &
  TaskSlice &
  InstrumentSlice;

export type WorkbenchSliceCreator<T> = StateCreator<WorkbenchStoreState, [], [], T>;
