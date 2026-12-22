import { i18n } from '@/i18n';
import {
  isMethodReadOnly,
  validateMethodRecord,
  type MethodRecord,
  type ValidationIssue,
  type WorkbenchSection,
} from '@/schemas/methodSchema';
import type {
  FavoriteEquation,
  ProcessChainKey,
  ReferenceSpectrumRecord,
} from '@/schemas/processingSchema';
import { renameEquationReferences } from '@/utils/equationEngine';
import {
  DEFAULT_FAVORITE_EQUATIONS,
  REFERENCE_SPECTRUM_LIBRARY,
  syncEquationColumns,
  validateEquationVariableName,
} from '@/utils/processingChain';
import { nowIsoTimestamp } from '@/utils/dateTime';
import { deepClone } from '../seeds/methodSeeds';
import type {
  PendingEquationVarDraft,
  ProcessingSlice,
  WorkbenchSliceCreator,
} from '../types';

export function makeEquationVarDraftKey(
  methodId: number,
  chain: ProcessChainKey,
  stepId: string
): string {
  return `${methodId}:${chain}:${stepId}`;
}

export function removeEquationVarDraftsForMethod(
  drafts: Record<string, PendingEquationVarDraft>,
  methodId: number
): Record<string, PendingEquationVarDraft> {
  let changed = false;
  const next: Record<string, PendingEquationVarDraft> = {};
  for (const [k, d] of Object.entries(drafts)) {
    if (d.methodId === methodId) {
      changed = true;
    } else {
      next[k] = d;
    }
  }
  return changed ? next : drafts;
}

export function pruneEquationVarDraftsForMethod(
  drafts: Record<string, PendingEquationVarDraft>,
  method: MethodRecord,
  prevMethod?: MethodRecord
): Record<string, PendingEquationVarDraft> {
  if (isMethodReadOnly(method)) {
    return removeEquationVarDraftsForMethod(drafts, method.id);
  }
  let changed = false;
  const next: Record<string, PendingEquationVarDraft> = {};
  for (const [k, d] of Object.entries(drafts)) {
    if (d.methodId !== method.id) {
      next[k] = d;
      continue;
    }
    const step = method[d.chain].find((s) => s.id === d.stepId);
    if (!step || step.type !== 'Equation') {
      changed = true;
      continue;
    }
    if (prevMethod) {
      const prevStep = prevMethod[d.chain].find((s) => s.id === d.stepId);
      if (
        prevStep &&
        prevStep.type === 'Equation' &&
        prevStep.params.variableName !== step.params.variableName
      ) {
        changed = true;
        continue;
      }
    }
    const nextErr = validateEquationVariableName(method, d.stepId, d.draft);
    if (nextErr !== d.error) {
      changed = true;
      next[k] = { ...d, error: nextErr };
    } else {
      next[k] = d;
    }
  }
  return changed ? next : drafts;
}

export function getValidationIssuesWithPendingDraft(
  method: MethodRecord | null,
  referenceSpectra: ReferenceSpectrumRecord[],
  pendingDrafts: Record<string, PendingEquationVarDraft>
): ValidationIssue[] {
  const issues = validateMethodRecord(method, referenceSpectra);
  if (!method) return issues;

  const methodDrafts = Object.values(pendingDrafts).filter((d) => d.methodId === method.id);
  if (methodDrafts.length === 0) return issues;

  const draftNameCounts = new Map<string, number>();
  for (const d of methodDrafts) {
    const step = method[d.chain].find((s) => s.id === d.stepId);
    if (!step || step.type !== 'Equation' || !step.enabled) continue;
    const clean = d.draft.trim().toLowerCase();
    if (clean) {
      draftNameCounts.set(clean, (draftNameCounts.get(clean) ?? 0) + 1);
    }
  }

  const merged = [...issues];
  for (const pendingDraft of methodDrafts) {
    const steps = method[pendingDraft.chain];
    const stepIdx = steps.findIndex((s) => s.id === pendingDraft.stepId);
    if (stepIdx < 0) continue;
    const step = steps[stepIdx];
    if (step.type !== 'Equation' || !step.enabled) continue;

    const cleanLower = pendingDraft.draft.trim().toLowerCase();
    let err = validateEquationVariableName(method, pendingDraft.stepId, pendingDraft.draft);
    if (!err && cleanLower && (draftNameCounts.get(cleanLower) ?? 0) > 1) {
      err = i18n.t('methods:store.processing.duplicatePendingVar', { name: pendingDraft.draft.trim() });
    }
    if (!err) continue;

    const section: WorkbenchSection =
      pendingDraft.chain === 'postProcessChain' ? 'postProcessing' : 'processing';
    const label =
      pendingDraft.chain === 'postProcessChain'
        ? i18n.t('methods:store.processing.postProcessingLabel')
        : i18n.t('methods:store.processing.preProcessingLabel');
    const fieldId = `proc-${step.id}-variableName`;
    const message = `${label} #${stepIdx + 1} (${step.name}): ${err}`;
    const existingIdx = merged.findIndex((i) => i.fieldId === fieldId);
    const nextIssue: ValidationIssue = { section, fieldId, equationSubTab: 'formula', message };
    if (existingIdx >= 0) {
      merged[existingIdx] = nextIssue;
    } else {
      merged.push(nextIssue);
    }
  }
  return merged;
}

export const createProcessingSlice: WorkbenchSliceCreator<ProcessingSlice> = (set, get) => ({
  favoriteEquations: DEFAULT_FAVORITE_EQUATIONS,
  referenceSpectra: REFERENCE_SPECTRUM_LIBRARY,
  equationVarDrafts: {},

  setEquationVarDraft: (draft) =>
    set((state) => {
      const key = makeEquationVarDraftKey(draft.methodId, draft.chain, draft.stepId);
      return {
        equationVarDrafts: {
          ...state.equationVarDrafts,
          [key]: draft,
        },
      };
    }),

  clearEquationVarDraft: (methodId, chain, stepId) =>
    set((state) => {
      const key = makeEquationVarDraftKey(methodId, chain, stepId);
      if (!(key in state.equationVarDrafts)) return state;
      const next = { ...state.equationVarDrafts };
      delete next[key];
      return { equationVarDrafts: next };
    }),

  flushEquationVarDraft: (target) => {
    const initialState = get();
    const targetMethodId =
      target?.methodId ?? (typeof initialState.activeTab === 'number' ? initialState.activeTab : null);
    if (targetMethodId === null) return { ok: true, renamedCount: 0 };

    const matchingKeys = Object.entries(initialState.equationVarDrafts)
      .filter(([, d]) => {
        if (d.methodId !== targetMethodId) return false;
        if (target?.chain && d.chain !== target.chain) return false;
        if (target?.stepId && d.stepId !== target.stepId) return false;
        return true;
      })
      .map(([k]) => k);

    if (matchingKeys.length === 0) return { ok: true, renamedCount: 0 };

    let totalRenamed = 0;
    let remainingKeys = [...matchingKeys];
    const maxPasses = matchingKeys.length + 1;

    // Iterate until convergence so arbitrary-length chained renames resolve in one save while cycles terminate.
    for (let pass = 0; pass < maxPasses && remainingKeys.length > 0; pass++) {
      let committedInPass = false;
      const nextRemaining: string[] = [];

      for (const key of remainingKeys) {
        const state = get();
        const draft = state.equationVarDrafts[key];
        if (!draft) continue;
        const method = state.methods.find((m) => m.id === draft.methodId);
        if (!method || isMethodReadOnly(method)) {
          set((s) => ({
            equationVarDrafts: removeEquationVarDraftsForMethod(s.equationVarDrafts, draft.methodId),
          }));
          continue;
        }
        const targetStep = method[draft.chain].find((s) => s.id === draft.stepId);
        if (!targetStep || targetStep.type !== 'Equation') {
          set((s) => {
            const copy = { ...s.equationVarDrafts };
            delete copy[key];
            return { equationVarDrafts: copy };
          });
          continue;
        }

        const clean = draft.draft.trim();
        const err = validateEquationVariableName(method, draft.stepId, clean);
        if (err) {
          set((s) => ({
            equationVarDrafts: {
              ...s.equationVarDrafts,
              [key]: { ...draft, error: err },
            },
          }));
          nextRemaining.push(key);
          continue;
        }

        const origin = draft.origin.trim() || targetStep.params.variableName.trim();
        let renamedCount = 0;
        if (clean !== targetStep.params.variableName.trim() || clean !== origin) {
          if (state.activeTab === draft.methodId) {
            state.mutateActiveMethod((m) => {
              const targetEq = m[draft.chain].find((s) => s.id === draft.stepId);
              if (!targetEq || targetEq.type !== 'Equation') return;
              targetEq.params.variableName = clean;
              renamedCount = renameEquationReferences(m, origin, clean, draft.chain, draft.stepId);
            });
          } else {
            set((s) => {
              const idx = s.methods.findIndex((m) => m.id === draft.methodId);
              if (idx === -1) return s;
              const copy = deepClone(s.methods[idx]);
              const targetEq = copy[draft.chain].find((x) => x.id === draft.stepId);
              if (targetEq && targetEq.type === 'Equation') {
                targetEq.params.variableName = clean;
                renamedCount = renameEquationReferences(copy, origin, clean, draft.chain, draft.stepId);
                syncEquationColumns(copy);
                copy.dirty = true;
                copy.updatedAt = nowIsoTimestamp();
              }
              const nextMethods = [...s.methods];
              nextMethods[idx] = copy;
              return { methods: nextMethods };
            });
          }
          totalRenamed += renamedCount;
        }
        set((s) => {
          const copy = { ...s.equationVarDrafts };
          delete copy[key];
          return { equationVarDrafts: copy };
        });
        committedInPass = true;
      }

      remainingKeys = nextRemaining;
      if (!committedInPass) break;
    }

    const finalState = get();
    const hasEnabledBlockingError = remainingKeys.some((key) => {
      const draft = finalState.equationVarDrafts[key];
      if (!draft) return false;
      const method = finalState.methods.find((m) => m.id === draft.methodId);
      const step = method?.[draft.chain].find((s) => s.id === draft.stepId);
      return Boolean(step && step.type === 'Equation' && step.enabled);
    });

    return { ok: !hasEnabledBlockingError, renamedCount: totalRenamed };
  },

  addReferenceSpectrum: (rec) =>
    set((state) => ({
      referenceSpectra: [rec, ...state.referenceSpectra.filter((r) => r.id !== rec.id)],
    })),

  saveFavoriteEquation: (fav) => {
    const state = get();
    const trimmed = fav.name.trim();
    if (!trimmed) return null;
    if (
      state.favoriteEquations.some(
        (item) => item.name.trim().toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      state.notify(i18n.t('methods:store.processing.favoriteExists', { name: trimmed }), 'warning');
      return null;
    }
    const created: FavoriteEquation = {
      ...deepClone(fav),
      id: `fav_${Date.now()}`,
      name: trimmed,
    };
    set({ favoriteEquations: [...state.favoriteEquations, created] });
    state.notify(i18n.t('methods:store.processing.favoriteSaved', { name: trimmed }), 'success');
    return created;
  },
});
