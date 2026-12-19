import { methodRecordToDto } from '@/adapters';
import type { MethodDetailDto } from '@/contracts';
import {
  canMoveFolder,
  canMoveMethod,
  getDescendantFolderIds,
  getRealFolders,
  isMethodReadOnly,
  METHOD_FOLDERS,
  validateFolderName,
  type InstrumentSubType,
  type MethodFolder,
  type MethodRecord,
  type MethodType,
} from '@/schemas/methodSchema';
import { createMethodSeed, deepClone, INITIAL_METHODS } from '@/store/seeds/methodSeeds';
import { nowIsoTimestamp } from '@/utils/dateTime';
import type {
  IMethodService,
  LockMethodRequest,
  MethodAuditDiffSummary,
  MethodLibrarySnapshot,
  MethodListQuery,
  ServiceMutationResult,
} from '../contracts';

export class LocalMethodService implements IMethodService {
  private folders: MethodFolder[];
  private methods: MethodRecord[];

  constructor(initial?: { folders?: MethodFolder[]; methods?: MethodRecord[] }) {
    this.folders = (initial?.folders ?? METHOD_FOLDERS).map((f) => ({ ...f }));
    this.methods = deepClone(initial?.methods ?? INITIAL_METHODS);
  }

  async listFoldersAndMethods(query?: MethodListQuery): Promise<MethodLibrarySnapshot> {
    let items = this.methods;
    if (query?.folderId && query.folderId !== 'all') {
      if (query.folderId === 'fav') {
        items = items.filter((m) => m.isFavorited);
      } else {
        const descendants = getDescendantFolderIds(query.folderId, this.folders);
        items = items.filter((m) => descendants.has(m.folderId));
      }
    }
    if (query?.onlyFavorited) {
      items = items.filter((m) => m.isFavorited);
    }
    if (query?.methodType && query.methodType !== 'ALL') {
      items = items.filter((m) => m.methodType === query.methodType);
    }
    if (query?.status && query.status !== 'ALL') {
      items = items.filter((m) => m.status === query.status);
    }
    if (query?.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      items = items.filter(
        (m) =>
          m.name.toLowerCase().includes(needle) || m.description.toLowerCase().includes(needle)
      );
    }
    return {
      folders: this.folders.map((f) => ({ ...f })),
      methods: deepClone(items),
    };
  }

  async getMethodDetail(id: number): Promise<MethodRecord | null> {
    const found = this.methods.find((m) => m.id === id);
    return found ? deepClone(found) : null;
  }

  async getMethodDetailDto(id: number): Promise<MethodDetailDto | null> {
    const found = this.methods.find((m) => m.id === id);
    return found ? methodRecordToDto(found) : null;
  }

  async getDefaultMethodSettings(
    instrumentSubType: InstrumentSubType,
    methodType: MethodType
  ): Promise<MethodRecord> {
    return createMethodSeed({
      instrumentSubType,
      methodType,
      name: `New_${methodType}`,
      isNew: true,
      dirty: true,
    });
  }

  async saveNewMethod(method: MethodRecord): Promise<ServiceMutationResult<MethodRecord>> {
    const nextId = Math.max(...this.methods.map((m) => m.id), 100) + 1;
    const saved: MethodRecord = {
      ...deepClone(method),
      id: method.id > 0 && !this.methods.some((m) => m.id === method.id) ? method.id : nextId,
      isNew: false,
      dirty: false,
      updatedAt: nowIsoTimestamp(),
    };
    this.methods = [saved, ...this.methods];
    return { ok: true, data: deepClone(saved) };
  }

  async updateMethod(method: MethodRecord): Promise<ServiceMutationResult<MethodRecord>> {
    const idx = this.methods.findIndex((m) => m.id === method.id);
    if (idx === -1) return { ok: false, error: 'Method not found' };
    if (isMethodReadOnly(this.methods[idx])) {
      return { ok: false, error: `Cannot update controlled ${this.methods[idx].status} method` };
    }
    const updated: MethodRecord = {
      ...deepClone(method),
      dirty: false,
      isNew: false,
      updatedAt: nowIsoTimestamp(),
    };
    this.methods[idx] = updated;
    return { ok: true, data: deepClone(updated) };
  }

  async deleteMethod(id: number): Promise<ServiceMutationResult> {
    const target = this.methods.find((m) => m.id === id);
    if (!target) return { ok: false, error: 'Method not found' };
    if (isMethodReadOnly(target)) {
      return { ok: false, error: `Cannot delete controlled ${target.status.toLowerCase()} method` };
    }
    this.methods = this.methods.filter((m) => m.id !== id);
    return { ok: true };
  }

  async toggleFavorite(id: number, isFavorited: boolean): Promise<ServiceMutationResult<MethodRecord>> {
    const idx = this.methods.findIndex((m) => m.id === id);
    if (idx === -1) return { ok: false, error: 'Method not found' };
    this.methods[idx] = { ...this.methods[idx], isFavorited };
    return { ok: true, data: deepClone(this.methods[idx]) };
  }

  async lockESMethod(req: LockMethodRequest): Promise<ServiceMutationResult<MethodRecord>> {
    const idx = this.methods.findIndex((m) => m.id === req.methodId);
    if (idx === -1) return { ok: false, error: 'Method not found' };
    const current = this.methods[idx];
    const shouldBumpVersion = req.targetStatus === 'Unlocked' && current.status !== 'Unlocked';
    const next: MethodRecord = {
      ...current,
      status: req.targetStatus,
      version: shouldBumpVersion ? current.version + 1 : current.version,
      updatedBy: req.signer?.trim() || current.updatedBy,
      updatedAt: nowIsoTimestamp(),
    };
    this.methods[idx] = next;
    return { ok: true, data: deepClone(next) };
  }

  async getMethodAudit(methodId: number): Promise<MethodAuditDiffSummary | null> {
    const method = this.methods.find((m) => m.id === methodId);
    if (!method) return null;
    return {
      methodId: method.id,
      methodName: method.name,
      version: method.version,
      revision: method.version,
      updatedAt: method.updatedAt,
      updatedBy: method.updatedBy,
      entries: [],
    };
  }

  async exportMethod(id: number): Promise<Blob> {
    const dto = await this.getMethodDetailDto(id);
    if (!dto) {
      throw new Error(`Method ${id} not found`);
    }
    return new Blob([JSON.stringify(dto, null, 2)], { type: 'application/json' });
  }

  async importMethod(
    fileName: string,
    _payload?: string | Blob,
    folderId?: string
  ): Promise<ServiceMutationResult<MethodRecord>> {
    const nextId = Math.max(...this.methods.map((m) => m.id), 100) + 1;
    const validFolder =
      folderId && this.folders.some((f) => f.id === folderId && !f.virtual) ? folderId : undefined;
    const imported = createMethodSeed({
      id: nextId,
      name: (fileName || 'Imported_UV_SOP').replace(/\.wlmx$/i, ''),
      folderId: validFolder,
      methodType: 'Scan',
      description: 'Imported from .wlmx method package',
      status: 'Draft',
      isNew: false,
      dirty: false,
    });
    this.methods = [imported, ...this.methods];
    return { ok: true, data: deepClone(imported) };
  }

  async createFolder(
    name: string,
    parentId: string | null
  ): Promise<ServiceMutationResult<MethodFolder>> {
    const normalizedParentId = parentId ?? null;
    if (
      normalizedParentId !== null &&
      !this.folders.some((f) => f.id === normalizedParentId && !f.virtual)
    ) {
      return { ok: false, error: 'Selected parent folder no longer exists' };
    }
    const err = validateFolderName(name, normalizedParentId, this.folders);
    if (err) return { ok: false, error: err };
    const created: MethodFolder = {
      id: `f_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      parentId: normalizedParentId,
    };
    this.folders = [...this.folders, created];
    return { ok: true, data: { ...created } };
  }

  async renameFolder(folderId: string, name: string): Promise<ServiceMutationResult<MethodFolder>> {
    const target = this.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) return { ok: false, error: 'Folder not found' };
    const trimmed = name.trim();
    const err = validateFolderName(trimmed, target.parentId ?? null, this.folders, folderId);
    if (err) return { ok: false, error: err };
    const updated: MethodFolder = { ...target, name: trimmed };
    this.folders = this.folders.map((f) => (f.id === folderId ? updated : f));
    return { ok: true, data: { ...updated } };
  }

  async deleteFolder(
    folderId: string,
    reassignFolderId?: string | null
  ): Promise<ServiceMutationResult> {
    const target = this.folders.find((f) => f.id === folderId && !f.virtual);
    if (!target) return { ok: false, error: 'Folder not found' };
    const descendants = getDescendantFolderIds(folderId, this.folders);
    const remaining = this.folders.filter((f) => !descendants.has(f.id));
    const real = getRealFolders(remaining);
    let destination = '';
    if (reassignFolderId && real.some((f) => f.id === reassignFolderId)) {
      destination = reassignFolderId;
    } else if (reassignFolderId === null) {
      destination = '';
    } else if (target.parentId && real.some((f) => f.id === target.parentId)) {
      destination = target.parentId;
    } else if (real[0]) {
      destination = real[0].id;
    }
    this.folders = remaining;
    this.methods = this.methods.map((m) =>
      descendants.has(m.folderId) ? { ...m, folderId: destination } : m
    );
    return { ok: true };
  }

  async moveFolder(
    folderId: string,
    targetParentId: string | null
  ): Promise<ServiceMutationResult<MethodFolder>> {
    const check = canMoveFolder(folderId, targetParentId, this.folders);
    if (!check.ok) return { ok: false, error: check.error };
    const source = this.folders.find((f) => f.id === folderId && !f.virtual);
    if (!source) return { ok: false, error: 'Folder not found' };
    const updated: MethodFolder = { ...source, parentId: targetParentId ?? null };
    this.folders = this.folders.map((f) => (f.id === folderId ? updated : f));
    return { ok: true, data: { ...updated } };
  }

  async moveMethodToFolder(
    methodId: number,
    targetFolderId: string
  ): Promise<ServiceMutationResult> {
    const method = this.methods.find((m) => m.id === methodId);
    if (!method) return { ok: false, error: 'Method not found' };
    const check = canMoveMethod(method, targetFolderId, this.folders);
    if (!check.ok) return { ok: false, error: check.error };
    this.methods = this.methods.map((m) =>
      m.id === methodId ? { ...m, folderId: targetFolderId } : m
    );
    return { ok: true };
  }
}
