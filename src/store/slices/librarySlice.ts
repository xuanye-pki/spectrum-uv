import { i18n } from '@/i18n';
import {
  canMoveFolder,
  canMoveMethod,
  getDescendantFolderIds,
  getFolderPath,
  getRealFolders,
  isMethodReadOnly,
  METHOD_FOLDERS,
  validateFolderName,
  type MethodFolder,
} from '@/schemas/methodSchema';
import { METHODS_PATH } from '@/workbench/navigation/systemMenu';
import { deepClone, INITIAL_METHODS, readPref, writePref } from '../seeds/methodSeeds';
import type { LibrarySlice, ToastAction, WorkbenchSliceCreator } from '../types';
import { removeEquationVarDraftsForMethod } from './processingSlice';
import { allocateNoticeId } from './uiSlice';

export const createLibrarySlice: WorkbenchSliceCreator<LibrarySlice> = (set, get) => ({
  folders: METHOD_FOLDERS.map((f) => ({ ...f })),
  methods: INITIAL_METHODS,
  explorerFolderId: 'all',
  explorerSearch: '',
  explorerTypeFilter: 'ALL',
  explorerStatusFilter: 'ALL',
  explorerSelectedId: 101,
  explorerInspectorOpen: readPref('explorer-inspector') !== 'false',

  setExplorerFolder: (id) => set({ explorerFolderId: id }),
  setExplorerSearch: (q) => set({ explorerSearch: q }),
  setExplorerTypeFilter: (t) => set({ explorerTypeFilter: t }),
  setExplorerStatusFilter: (status) => set({ explorerStatusFilter: status }),
  resetExplorerFilters: () =>
    set({ explorerSearch: '', explorerTypeFilter: 'ALL', explorerStatusFilter: 'ALL' }),
  setExplorerSelectedId: (id) => set({ explorerSelectedId: id }),
  setExplorerInspectorOpen: (open) => {
    writePref('explorer-inspector', String(open));
    set({ explorerInspectorOpen: open });
  },
  toggleExplorerInspector: () => {
    const next = !get().explorerInspectorOpen;
    writePref('explorer-inspector', String(next));
    set({ explorerInspectorOpen: next });
  },

  toggleFavorite: (id) =>
    set((state) => ({
      methods: state.methods.map((m) => (m.id === id ? { ...m, isFavorited: !m.isFavorited } : m)),
    })),

  deleteMethod: (id) => {
    const state = get();
    const index = state.methods.findIndex((m) => m.id === id);
    if (index === -1) {
      return { ok: false, error: i18n.t('methods:store.library.methodNotFound') };
    }
    const target = state.methods[index];
    if (isMethodReadOnly(target)) {
      const error = i18n.t('methods:store.library.cannotDeleteControlled', {
        status: target.status.toLowerCase(),
      });
      get().notify(error, 'warning');
      return { ok: false, error };
    }

    const snapshot = deepClone(target);
    const nextMethods = state.methods.filter((m) => m.id !== id);
    const openTabs = state.openTabs.filter((t) => t !== id);
    const activeTab = state.activeTab === id ? (openTabs[openTabs.length - 1] ?? 'explorer') : state.activeTab;
    const explorerSelectedId = state.explorerSelectedId === id ? (nextMethods[0]?.id ?? null) : state.explorerSelectedId;
    const wavelengthDrafts = { ...state.wavelengthDrafts };
    delete wavelengthDrafts[id];

    set({
      methods: nextMethods,
      openTabs,
      activeTab,
      explorerSelectedId,
      wavelengthDrafts,
      equationVarDrafts: removeEquationVarDraftsForMethod(state.equationVarDrafts, id),
      formatDrafts: { ...state.formatDrafts, [id]: undefined },
    });

    get().addAuditLog('DELETE_METHOD', target.name, `Moved draft method (v${target.version}) to Recycle Bin`);
    get().notify(i18n.t('methods:store.library.deletedMethod', { name: target.name }), 'info', {
      durationMs: 5200,
      actions: [
        {
          label: i18n.t('methods:store.library.undo'),
          onClick: () => {
            const current = get();
            if (current.methods.some((m) => m.id === snapshot.id)) return;
            const restored = [...current.methods];
            restored.splice(Math.min(index, restored.length), 0, snapshot);
            set({ methods: restored, explorerSelectedId: snapshot.id });
            get().addAuditLog('RESTORE_METHOD', snapshot.name, `Restored method (v${snapshot.version})`);
            get().notify(i18n.t('methods:store.library.restoredMethod', { name: snapshot.name }), 'success');
          },
        },
      ],
    });
    return { ok: true };
  },

  createFolder: ({ name, parentId }) => {
    const state = get();
    const normalizedParentId = parentId ?? null;
    if (normalizedParentId !== null) {
      const parent = state.folders.find((f) => f.id === normalizedParentId && !f.virtual);
      if (!parent) {
        return { ok: false, error: i18n.t('methods:store.library.parentFolderMissing') };
      }
    }

    const error = validateFolderName(name, normalizedParentId, state.folders);
    if (error) {
      return { ok: false, error };
    }

    const trimmed = name.trim();
    const newFolder: MethodFolder = {
      id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      parentId: normalizedParentId,
    };

    const nextFolders = [...state.folders, newFolder];
    const fullPath = getFolderPath(newFolder.id, nextFolders);
    const parentLabel = normalizedParentId
      ? getFolderPath(normalizedParentId, state.folders)
      : i18n.t('methods:store.library.libraryRoot');

    set({ folders: nextFolders });
    get().addAuditLog('CREATE_FOLDER', fullPath, `Created folder under ${parentLabel}`);
    get().notify(i18n.t('methods:store.library.createdFolder', { name: trimmed }), 'success');
    return { ok: true, folder: newFolder };
  },

  renameFolder: (folderId, name) => {
    const state = get();
    const target = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) {
      return { ok: false, error: i18n.t('methods:store.library.folderNotFound') };
    }

    const trimmed = name.trim();
    if (trimmed === target.name) {
      return { ok: true, folder: target };
    }

    const error = validateFolderName(trimmed, target.parentId ?? null, state.folders, folderId);
    if (error) {
      return { ok: false, error };
    }

    const updatedFolder: MethodFolder = { ...target, name: trimmed };
    const nextFolders = state.folders.map((f) => (f.id === folderId ? updatedFolder : f));
    const newPath = getFolderPath(folderId, nextFolders);

    set({ folders: nextFolders });
    get().addAuditLog('RENAME_FOLDER', newPath, `Renamed from "${target.name}" to "${trimmed}"`);
    get().notify(i18n.t('methods:store.library.renamedFolder', { name: trimmed }), 'success');
    return { ok: true, folder: updatedFolder };
  },

  deleteFolder: (folderId, reassignFolderId) => {
    const state = get();
    const target = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) {
      return { ok: false, error: i18n.t('methods:store.library.folderNotFound') };
    }

    const oldPath = getFolderPath(folderId, state.folders);
    const descendantIds = getDescendantFolderIds(folderId, state.folders);
    const subfolderCount = Math.max(0, descendantIds.size - 1);
    const affectedCount = state.methods.filter((m) => descendantIds.has(m.folderId)).length;
    const remainingFolders = state.folders.filter((f) => !descendantIds.has(f.id));
    const remainingRealFolders = getRealFolders(remainingFolders);

    let destinationFolderId = '';
    if (affectedCount > 0) {
      if (reassignFolderId && remainingRealFolders.some((f) => f.id === reassignFolderId)) {
        destinationFolderId = reassignFolderId;
      } else if (reassignFolderId === null) {
        destinationFolderId = '';
      } else if (target.parentId && remainingRealFolders.some((f) => f.id === target.parentId)) {
        destinationFolderId = target.parentId;
      } else if (remainingRealFolders[0]) {
        destinationFolderId = remainingRealFolders[0].id;
      }
    }

    const nextMethods =
      affectedCount > 0
        ? state.methods.map((m) =>
            descendantIds.has(m.folderId) ? { ...m, folderId: destinationFolderId } : m
          )
        : state.methods;

    const nextExplorerFolderId = descendantIds.has(state.explorerFolderId)
      ? (target.parentId ?? 'all')
      : state.explorerFolderId;

    set({
      folders: remainingFolders,
      methods: nextMethods,
      explorerFolderId: nextExplorerFolderId,
    });

    const destinationLabel = destinationFolderId
      ? getFolderPath(destinationFolderId, remainingFolders)
      : i18n.t('methods:store.library.unassigned');

    const detailParts: string[] = [];
    if (subfolderCount > 0) {
      detailParts.push(`removed ${subfolderCount} ${subfolderCount === 1 ? 'subfolder' : 'subfolders'}`);
    }
    if (affectedCount > 0) {
      detailParts.push(
        `moved ${affectedCount} ${affectedCount === 1 ? 'method' : 'methods'} to ${destinationLabel}`
      );
    }

    get().addAuditLog(
      'DELETE_FOLDER',
      oldPath,
      detailParts.length > 0 ? `Deleted folder (${detailParts.join('; ')})` : 'Deleted empty folder'
    );
    get().notify(
      affectedCount > 0
        ? i18n.t('methods:store.library.deletedFolderMoved', {
            name: target.name,
            count: affectedCount,
            unit:
              affectedCount === 1
                ? i18n.t('methods:store.library.methodSingular')
                : i18n.t('methods:store.library.methodPlural'),
            destination: destinationLabel,
          })
        : i18n.t('methods:store.library.deletedFolder', { name: target.name }),
      'info'
    );
    return { ok: true };
  },

  moveFolder: (folderId, targetParentId, options) => {
    const state = get();
    const check = canMoveFolder(folderId, targetParentId, state.folders);
    if (!check.ok) {
      if (check.error) {
        get().notify(check.error, 'warning');
      }
      return { ok: false, error: check.error };
    }

    const source = state.folders.find((f) => f.id === folderId && !f.virtual);
    if (!source) {
      return { ok: false, error: i18n.t('methods:store.library.folderNotFound') };
    }

    const prevParentId = source.parentId ?? null;
    const normalizedTarget = targetParentId ?? null;
    const oldPath = getFolderPath(folderId, state.folders);
    const updatedFolder: MethodFolder = { ...source, parentId: normalizedTarget };
    const nextFolders = state.folders.map((f) => (f.id === folderId ? updatedFolder : f));
    const newPath = getFolderPath(folderId, nextFolders);
    const destLabel = normalizedTarget
      ? getFolderPath(normalizedTarget, state.folders)
      : i18n.t('methods:store.library.libraryRoot');
    const feedbackId = allocateNoticeId();

    set({
      folders: nextFolders,
      lastMoveFeedback: {
        id: feedbackId,
        folderId,
        kind: 'folder',
        badge: options?.isUndo
          ? i18n.t('methods:store.library.badgeRestored')
          : i18n.t('methods:store.library.badgeMoved'),
      },
    });
    get().addAuditLog('MOVE_FOLDER', newPath, `Moved from "${oldPath}" to "${destLabel}"`);

    const actions: ToastAction[] = [];
    if (!options?.isUndo && prevParentId !== normalizedTarget) {
      actions.push({
        label: i18n.t('methods:store.library.undo'),
        onClick: () => {
          const s = get();
          if (prevParentId && !s.folders.some((f) => f.id === prevParentId && !f.virtual)) {
            s.notify(i18n.t('methods:store.library.prevParentMissing'), 'warning');
            return;
          }
          s.moveFolder(folderId, prevParentId, { isUndo: true });
        },
      });
    }

    get().notify(
      options?.isUndo
        ? i18n.t('methods:store.library.restoredFolderTo', { name: source.name, destination: destLabel })
        : i18n.t('methods:store.library.movedFolderTo', { name: source.name, destination: destLabel }),
      'success',
      { actions, durationMs: actions.length > 0 ? 4800 : 3600 }
    );
    return { ok: true, folder: updatedFolder };
  },

  moveMethodToFolder: (methodId, targetFolderId, options) => {
    const state = get();
    const method = state.methods.find((m) => m.id === methodId);
    if (!method) {
      return { ok: false, error: i18n.t('methods:store.library.methodNotFound') };
    }
    const check = canMoveMethod(method, targetFolderId, state.folders);
    if (!check.ok) {
      if (check.error) {
        get().notify(check.error, 'warning');
      }
      return { ok: false, error: check.error };
    }
    const targetFolder = state.folders.find((f) => f.id === targetFolderId && !f.virtual);
    if (!targetFolder) {
      return { ok: false, error: i18n.t('methods:store.library.destinationFolderMissing') };
    }

    const prevFolderId = method.folderId;
    const oldPath = getFolderPath(prevFolderId, state.folders);
    const newPath = getFolderPath(targetFolderId, state.folders);
    const nextMethods = state.methods.map((m) =>
      m.id === methodId ? { ...m, folderId: targetFolderId } : m
    );

    const prevFeedback = state.lastMoveFeedback;
    const isConsecutiveSameFolder =
      !options?.isUndo &&
      prevFeedback?.kind === 'method' &&
      prevFeedback.folderId === targetFolderId;
    const nextCount = isConsecutiveSameFolder ? (prevFeedback.count ?? 1) + 1 : 1;
    const feedbackId = allocateNoticeId();

    set({
      methods: nextMethods,
      lastMoveFeedback: {
        id: feedbackId,
        folderId: targetFolderId,
        kind: 'method',
        badge: options?.isUndo ? i18n.t('methods:store.library.badgeRestored') : `+${nextCount}`,
        count: nextCount,
        methodId,
      },
    });
    get().addAuditLog('MOVE_METHOD', method.name, `Moved from "${oldPath}" to "${newPath}"`);

    const actions: ToastAction[] = [];
    if (state.explorerFolderId !== targetFolderId) {
      actions.push({
        label: i18n.t('methods:store.library.openFolder'),
        to: METHODS_PATH,
        onClick: () => {
          const s = get();
          s.setActiveTab('explorer');
          s.setExplorerFolder(targetFolderId);
          s.setExplorerSelectedId(methodId);
          s.clearToast();
        },
      });
    }
    if (!options?.isUndo && prevFolderId && prevFolderId !== targetFolderId) {
      actions.push({
        label: i18n.t('methods:store.library.undo'),
        onClick: () => {
          const s = get();
          if (!s.folders.some((f) => f.id === prevFolderId && !f.virtual)) {
            s.notify(i18n.t('methods:store.library.prevFolderMissing'), 'warning');
            return;
          }
          s.moveMethodToFolder(methodId, prevFolderId, { isUndo: true });
        },
      });
    }

    get().notify(
      options?.isUndo
        ? i18n.t('methods:store.library.restoredMethodTo', { name: method.name, folder: targetFolder.name })
        : i18n.t('methods:store.library.movedMethodTo', { name: method.name, folder: targetFolder.name }),
      'success',
      { actions, durationMs: actions.length > 0 ? 5200 : 3600 }
    );
    return { ok: true, folder: targetFolder };
  },
});
