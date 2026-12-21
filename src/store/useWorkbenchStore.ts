import { create } from 'zustand';
import { createComplianceSlice } from './slices/complianceSlice';
import { createDocumentSlice } from './slices/documentSlice';
import { createInstrumentSlice } from './slices/instrumentSlice';
import { createLibrarySlice } from './slices/librarySlice';
import { createProcessingSlice } from './slices/processingSlice';
import { createTaskSlice } from './slices/taskSlice';
import { createTelemetrySlice } from './slices/telemetrySlice';
import { createUiSlice } from './slices/uiSlice';
import type { WorkbenchStoreState } from './types';

export { createMethodSeed } from './seeds/methodSeeds';
export {
  getValidationIssuesWithPendingDraft,
  makeEquationVarDraftKey,
} from './slices/processingSlice';
export type {
  AuditLogItem,
  ComplianceSlice,
  DocumentSlice,
  ESignRequest,
  FolderDropFeedback,
  FolderMutationResult,
  HistoryStack,
  InstrumentControlSection,
  InstrumentSlice,
  LibrarySlice,
  PendingEquationVarDraft,
  ProcessingSlice,
  RightDockTab,
  TaskExecutionLogEntry,
  TaskRunRecord,
  TaskSlice,
  TelemetrySlice,
  ToastAction,
  ToastNotice,
  UiSlice,
  WorkbenchStoreState,
} from './types';

export const useWorkbenchStore = create<WorkbenchStoreState>()((...args) => ({
  ...createUiSlice(...args),
  ...createLibrarySlice(...args),
  ...createDocumentSlice(...args),
  ...createProcessingSlice(...args),
  ...createComplianceSlice(...args),
  ...createTelemetrySlice(...args),
  ...createTaskSlice(...args),
  ...createInstrumentSlice(...args),
}));
