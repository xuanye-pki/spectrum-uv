import { i18n } from '@/i18n';
import { isMethodReadOnly, type MethodRecord } from '@/schemas/methodSchema';
import { syncAccessories } from '@/utils/accessories';
import { nowIsoTimestamp } from '@/utils/dateTime';
import { syncEquationColumns } from '@/utils/processingChain';
import { createMethodSeed, deepClone } from '../seeds/methodSeeds';
import type { DocumentSlice, WorkbenchSliceCreator, WorkbenchStoreState } from '../types';
import {
  getValidationIssuesWithPendingDraft,
  pruneEquationVarDraftsForMethod,
} from './processingSlice';

function getSaveBlockedMessage(): string {
  return i18n.t('methods:store.document.saveBlocked');
}

function canSave(state: WorkbenchStoreState, method: MethodRecord): boolean {
  const issues = getValidationIssuesWithPendingDraft(
    method,
    state.referenceSpectra,
    state.equationVarDrafts
  );
  if (!issues.some((issue) => !issue.runOnly)) return true;
  state.closeSaveDialog();
  state.setRightDockOpen(true);
  state.setRightDockTab('validation');
  state.notify(getSaveBlockedMessage(), 'error');
  return false;
}

export const createDocumentSlice: WorkbenchSliceCreator<DocumentSlice> = (set, get) => ({
  history: {
    101: { undo: [], redo: [] },
    102: { undo: [], redo: [] },
  },
  newDialogOpen: false,
  newDialogMode: 'blank',
  newDialogCloneId: 101,
  saveDialogOpen: false,
  saveDialogIsSaveAs: false,
  wavelengthDrafts: {},
  formatDrafts: {},

  setWavelengthDraft: (id, text) =>
    set((state) => ({
      wavelengthDrafts: { ...state.wavelengthDrafts, [id]: text },
    })),

  setFormatDraft: (id, format) =>
    set((state) => ({
      formatDrafts: { ...state.formatDrafts, [id]: format },
    })),

  mutateActiveMethod: (mutator, options = {}) => {
    const { recordUndo = true } = options;
    const state = get();
    if (state.activeTab === 'explorer') return;
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const current = state.methods[idx];
    if (isMethodReadOnly(current)) return;

    const prevSnapshot = deepClone(current);
    const nextDraft = deepClone(current);
    const { samples, tableFormat } = nextDraft;
    const rowCount = samples.length;
    mutator(nextDraft);
    syncEquationColumns(nextDraft);
    const a = nextDraft.accessories;
    const rowsChanged =
      samples !== nextDraft.samples ||
      rowCount !== samples.length ||
      tableFormat !== nextDraft.tableFormat;
    if (
      rowsChanged ||
      current.instrumentSubType !== nextDraft.instrumentSubType ||
      JSON.stringify(a) !== JSON.stringify(current.accessories)
    ) {
      syncAccessories(nextDraft, current, rowsChanged);
    }
    nextDraft.dirty = true;
    nextDraft.updatedAt = nowIsoTimestamp();

    const nextMethods = [...state.methods];
    nextMethods[idx] = nextDraft;

    const nextHistory = { ...state.history };
    if (recordUndo) {
      const existing = nextHistory[current.id] ?? { undo: [], redo: [] };
      const undo = [...existing.undo, prevSnapshot].slice(-30);
      nextHistory[current.id] = { undo, redo: [] };
    }

    set({
      methods: nextMethods,
      history: nextHistory,
      equationVarDrafts: pruneEquationVarDraftsForMethod(state.equationVarDrafts, nextDraft),
      toast: state.toast?.message === getSaveBlockedMessage() ? null : state.toast,
    });
  },

  undo: () => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const id = state.activeTab;
    const idx = state.methods.findIndex((m) => m.id === id);
    if (idx === -1 || isMethodReadOnly(state.methods[idx])) return;
    const stack = state.history[id];
    if (!stack || stack.undo.length === 0) return;

    const currentSnapshot = deepClone(state.methods[idx]);
    const prev = stack.undo[stack.undo.length - 1];
    const nextMethods = [...state.methods];
    nextMethods[idx] = prev;

    set({
      methods: nextMethods,
      equationVarDrafts: pruneEquationVarDraftsForMethod(
        state.equationVarDrafts,
        prev,
        currentSnapshot
      ),
      history: {
        ...state.history,
        [id]: {
          undo: stack.undo.slice(0, -1),
          redo: [...stack.redo, currentSnapshot],
        },
      },
    });
    get().notify(i18n.t('methods:store.document.undidLastChange'), 'info');
  },

  redo: () => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const id = state.activeTab;
    const idx = state.methods.findIndex((m) => m.id === id);
    if (idx === -1 || isMethodReadOnly(state.methods[idx])) return;
    const stack = state.history[id];
    if (!stack || stack.redo.length === 0) return;

    const currentSnapshot = deepClone(state.methods[idx]);
    const next = stack.redo[stack.redo.length - 1];
    const nextMethods = [...state.methods];
    nextMethods[idx] = next;

    set({
      methods: nextMethods,
      equationVarDrafts: pruneEquationVarDraftsForMethod(
        state.equationVarDrafts,
        next,
        currentSnapshot
      ),
      history: {
        ...state.history,
        [id]: {
          undo: [...stack.undo, currentSnapshot],
          redo: stack.redo.slice(0, -1),
        },
      },
    });
    get().notify(i18n.t('methods:store.document.redidChange'), 'info');
  },

  openNewDialog: (mode = 'blank', cloneId) =>
    set((state) => ({
      newDialogOpen: true,
      newDialogMode: mode,
      newDialogCloneId: cloneId ?? state.newDialogCloneId,
    })),

  closeNewDialog: () => set({ newDialogOpen: false }),

  createBlankMethod: ({ instrumentSubType, methodType, name, folderId }) => {
    const state = get();
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const created = createMethodSeed({
      id: newId,
      name: name.trim() || `New_${methodType}_${newId}`,
      folderId,
      methodType,
      instrumentSubType,
      status: 'Draft',
      isNew: true,
      dirty: true,
      updatedAt: nowIsoTimestamp(),
    });
    set({
      methods: [created, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      selectedSampleId: created.samples[0]?.id ?? null,
      selectedProcessId: created.preProcessChain[0]?.id ?? created.postProcessChain[0]?.id ?? null,
      newDialogOpen: false,
    });
    get().notify(i18n.t('methods:store.document.createdAndOpened', { name: created.name }), 'success');
  },

  createClonedMethod: (sourceId, name, folderId) => {
    get().flushEquationVarDraft({ methodId: sourceId });
    const state = get();
    const src = state.methods.find((m) => m.id === sourceId) ?? state.methods[0];
    if (!src) return;
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const cloned = deepClone(src);
    cloned.id = newId;
    cloned.name = name.trim() || `${src.name}_Copy`;
    if (folderId && state.folders.some((f) => f.id === folderId && !f.virtual)) {
      cloned.folderId = folderId;
    }
    cloned.status = 'Draft';
    cloned.version = 1;
    cloned.dirty = true;
    cloned.isNew = true;
    cloned.updatedAt = nowIsoTimestamp();
    set({
      methods: [cloned, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      selectedSampleId: cloned.samples[0]?.id ?? null,
      selectedProcessId: cloned.preProcessChain[0]?.id ?? cloned.postProcessChain[0]?.id ?? null,
      newDialogOpen: false,
    });
    get().notify(
      i18n.t('methods:store.document.clonedFrom', { name: cloned.name, source: src.name }),
      'success'
    );
  },

  createImportedMethod: (fileName, folderId) => {
    const state = get();
    const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
    const resolvedFolderId =
      folderId && state.folders.some((f) => f.id === folderId && !f.virtual) ? folderId : undefined;
    const created = createMethodSeed({
      id: newId,
      name: (fileName || 'Imported_UV_SOP').replace(/\.wlmx$/i, ''),
      folderId: resolvedFolderId,
      methodType: 'Scan',
      description: i18n.t('methods:store.document.importedDescription'),
      status: 'Draft',
      dirty: true,
      isNew: true,
      updatedAt: nowIsoTimestamp(),
    });
    set({
      methods: [created, ...state.methods],
      openTabs: [...state.openTabs, newId],
      activeTab: newId,
      activeSection: 'dataCollection',
      newDialogOpen: false,
    });
    get().notify(i18n.t('methods:store.document.importedMethod', { name: created.name }), 'success');
  },

  openSaveDialog: (isSaveAs) => {
    const flush = get().flushEquationVarDraft();
    const state = get();
    if (!flush.ok) {
      state.closeSaveDialog();
      state.setRightDockOpen(true);
      state.setRightDockTab('validation');
      state.notify(getSaveBlockedMessage(), 'error');
      return;
    }
    const method = state.methods.find((m) => m.id === state.activeTab);
    if (!method || !canSave(state, method)) return;
    set({ saveDialogOpen: true, saveDialogIsSaveAs: isSaveAs });
  },

  closeSaveDialog: () => set({ saveDialogOpen: false }),

  saveCurrentMethodDirect: () => {
    const flush = get().flushEquationVarDraft();
    const state = get();
    if (state.activeTab === 'explorer') return;
    if (!flush.ok) {
      state.closeSaveDialog();
      state.setRightDockOpen(true);
      state.setRightDockTab('validation');
      state.notify(getSaveBlockedMessage(), 'error');
      return;
    }
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const cur = state.methods[idx];
    if (!canSave(state, cur)) return;
    if (cur.isNew) {
      set({ saveDialogOpen: true, saveDialogIsSaveAs: false });
      return;
    }
    const nextMethods = [...state.methods];
    nextMethods[idx] = { ...cur, dirty: false, updatedAt: nowIsoTimestamp() };
    set({ methods: nextMethods });
    get().addAuditLog('SAVE_METHOD', cur.name, `Saved method changes (v${cur.version})`);
    get().notify(i18n.t('methods:store.document.savedMethod', { name: cur.name }), 'success');
  },

  confirmSaveDialog: ({
    name,
    description,
    folderId,
    isSaveAs,
    saveCorrection = true,
    saveCalibration = true,
  }) => {
    const state = get();
    if (state.activeTab === 'explorer') return;
    const idx = state.methods.findIndex((m) => m.id === state.activeTab);
    if (idx === -1) return;
    const cur = state.methods[idx];

    if (!canSave(state, cur)) return;
    const nextCorrection = saveCorrection
      ? cur.correction
      : { ...cur.correction, use100Baseline: false, use0Baseline: false };
    if (isSaveAs) {
      const newId = Math.max(...state.methods.map((m) => m.id), 100) + 1;
      const copy = deepClone(cur);
      copy.correction = deepClone(nextCorrection);
      copy.responses = saveCalibration ? copy.responses : {};
      copy.id = newId;
      copy.name = name.trim();
      copy.description = description.trim();
      copy.folderId = folderId;
      copy.status = 'Draft';
      copy.version = 1;
      copy.dirty = false;
      copy.isNew = false;
      copy.updatedAt = nowIsoTimestamp();
      set({
        methods: [copy, ...state.methods],
        openTabs: [...state.openTabs, newId],
        activeTab: newId,
        saveDialogOpen: false,
      });
      get().addAuditLog('SAVE_AS_METHOD', copy.name, `Saved as copy of ${cur.name}`);
      get().notify(i18n.t('methods:store.document.savedAsMethod', { name: copy.name }), 'success');
    } else {
      const nextMethods = [...state.methods];
      nextMethods[idx] = {
        ...cur,
        correction: nextCorrection,
        responses: saveCalibration ? cur.responses : {},
        name: name.trim(),
        description: description.trim(),
        folderId,
        dirty: false,
        isNew: false,
        updatedAt: nowIsoTimestamp(),
      };
      set({ methods: nextMethods, saveDialogOpen: false });
      get().addAuditLog('CREATE_METHOD', name.trim(), 'Initial method save');
      get().notify(i18n.t('methods:store.document.newMethodSaved', { name: name.trim() }), 'success');
    }
  },
});
