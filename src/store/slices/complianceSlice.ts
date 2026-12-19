import { nowIsoTimestamp } from '@/utils/dateTime';
import { INITIAL_AUDIT_LOGS, nowTimeStr } from '../seeds/methodSeeds';
import type { ComplianceSlice, WorkbenchSliceCreator } from '../types';
import { pruneEquationVarDraftsForMethod } from './processingSlice';

export const createComplianceSlice: WorkbenchSliceCreator<ComplianceSlice> = (set) => ({
  auditDialogOpen: false,
  eSignRequest: null,
  auditLogs: INITIAL_AUDIT_LOGS,

  setAuditDialogOpen: (open) => set({ auditDialogOpen: open }),
  requestESign: (req) => set({ eSignRequest: req }),
  closeESign: () => set({ eSignRequest: null }),

  addAuditLog: (action, target, detail, user) =>
    set((state) => ({
      auditLogs: [
        {
          id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          time: nowTimeStr(),
          user: user?.trim() || 'Supervisor',
          action,
          target,
          detail,
        },
        ...state.auditLogs,
      ],
    })),

  updateActiveMethodStatus: (status, incrementVersion = false) =>
    set((state) => {
      if (state.activeTab === 'explorer') return state;
      const nextMethods = state.methods.map((m) =>
        m.id === state.activeTab
          ? {
              ...m,
              status,
              version: incrementVersion ? m.version + 1 : m.version,
              updatedAt: nowIsoTimestamp(),
            }
          : m
      );
      const updated = nextMethods.find((m) => m.id === state.activeTab);
      return {
        methods: nextMethods,
        equationVarDrafts: updated
          ? pruneEquationVarDraftsForMethod(state.equationVarDrafts, updated)
          : state.equationVarDrafts,
      };
    }),
});
