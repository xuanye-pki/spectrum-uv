import type { ThemeMode } from '@/theme/designTokens';
import { i18n, resolveLocale, setAppLocale } from '@/i18n';
import { getWorkbenchServices } from '@/services';
import { readPref, writePref } from '../seeds/methodSeeds';
import type { UiSlice, WorkbenchSliceCreator } from '../types';
import { removeEquationVarDraftsForMethod } from './processingSlice';

let nextNoticeId = 1;

export function allocateNoticeId(): number {
  return nextNoticeId++;
}

export const createUiSlice: WorkbenchSliceCreator<UiSlice> = (set, get) => {
  const initialLocale = resolveLocale(readPref('locale'));
  void setAppLocale(initialLocale);

  return {
    locale: initialLocale,
    themeMode: readPref('theme') === 'dark' ? 'dark' : 'light',
    density: readPref('density') === 'compact' ? 'compact' : 'standard',
  sidebarCollapsed: false,
  openTabs: ['explorer', 101, 102],
  activeTab: 101,
  alignEnabled: false,
  activeSection: 'dataCollection',
  rightDockOpen: true,
  rightDockTab: 'visual',
  selectedSampleId: 's5',
  selectedProcessId: 'p1',
  equationStudioOpen: false,
  toast: null,
  lastMoveFeedback: null,

  setLocale: (locale) => {
    const resolved = resolveLocale(locale);
    writePref('locale', resolved);
    void setAppLocale(resolved);
    set({ locale: resolved });
  },
  setThemeMode: (mode) => {
    writePref('theme', mode);
    set({ themeMode: mode });
  },
  toggleThemeMode: () => {
    const next: ThemeMode = get().themeMode === 'dark' ? 'light' : 'dark';
    writePref('theme', next);
    set({ themeMode: next });
  },
  setDensity: (density) => {
    writePref('density', density);
    set({ density });
  },
  toggleDensity: () => {
    const next = get().density === 'compact' ? 'standard' : 'compact';
    writePref('density', next);
    set({ density: next });
  },

  toggleSidebarCollapsed: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  setAlignEnabled: (v) => {
    const state = get();
    if (state.selfCheckRunning) {
      state.notify(i18n.t('shell:toasts.alignBlockedSelfCheck'), 'warning');
      return;
    }
    if (state.instrumentStateUnknown) {
      state.notify(i18n.t('shell:toasts.alignBlockedStateUnknown'), 'warning');
      return;
    }
    if (state.instrumentTelemetry.instrumentStatus === 'Acquiring') {
      state.notify(i18n.t('shell:toasts.alignBlockedAcquiring'), 'warning');
      return;
    }
    if (state.instrumentManualDirty) {
      state.notify(i18n.t('shell:toasts.alignBlockedManualDirty'), 'warning');
      return;
    }
    const manual = state.manualControl;
    const connectedId = state.connectedInstrumentId;
    if (connectedId && manual && manual.alignmentMode !== v) {
      const nextWavelength = v
        ? 0
        : (state.preAlignWavelengthByInstrument[connectedId] ??
            (manual.wavelengthNm >= 190 ? manual.wavelengthNm : 260));
      void state.applyManualControl({ ...manual, alignmentMode: v, wavelengthNm: nextWavelength });
      return;
    }
    set({ alignEnabled: v });
    void getWorkbenchServices().telemetry.setAlignment(v).then(() => {
      set({ instrumentTelemetry: getWorkbenchServices().telemetry.getLatestRealTime() });
    });
    state.notify(
      i18n.t(v ? 'shell:toasts.alignEnabled' : 'shell:toasts.alignDisabled'),
      'info'
    );
  },

  setActiveTab: (tab) => {
    const state = get();
    if (state.activeTab !== tab && typeof state.activeTab === 'number') {
      state.flushEquationVarDraft({ methodId: state.activeTab });
    }
    set({ activeTab: tab });
  },

  openMethodTab: (id) => {
    const curState = get();
    if (curState.activeTab !== id && typeof curState.activeTab === 'number') {
      curState.flushEquationVarDraft({ methodId: curState.activeTab });
    }
    set((state) => {
      const m = state.methods.find((x) => x.id === id);
      const openTabs = state.openTabs.includes(id) ? state.openTabs : [...state.openTabs, id];
      return {
        openTabs,
        activeTab: id,
        selectedSampleId: m?.samples[0]?.id ?? null,
        selectedProcessId: m?.preProcessChain[0]?.id ?? m?.postProcessChain[0]?.id ?? null,
      };
    });
  },

  closeMethodTab: (id) => {
    get().closeMethodTabs([id]);
  },

  getBlockedMethodTabClose: (ids) => {
    const state = get();
    const blocked = ids.find((id) => {
      const draft = state.formatDrafts[id];
      return draft && JSON.stringify(draft) !== JSON.stringify(state.methods.find((m) => m.id === id)?.tableFormat);
    });
    return blocked ?? null;
  },

  closeMethodTabs: (ids) => {
    const state = get();
    const blocked = state.getBlockedMethodTabClose(ids);
    if (blocked !== null) {
      set({ activeTab: blocked });
      state.notify(i18n.t('shell:toasts.tableChangesBeforeClose'), 'warning');
      return false;
    }
    set((s) => {
      const closing = new Set(ids);
      const openTabs = s.openTabs.filter((t) => t === 'explorer' || !closing.has(t));
      const activeTab = openTabs.includes(s.activeTab) ? s.activeTab : (openTabs.at(-1) ?? 'explorer');
      const wavelengthDrafts = { ...s.wavelengthDrafts };
      const formatDrafts = { ...s.formatDrafts };
      let equationVarDrafts = s.equationVarDrafts;
      for (const id of closing) {
        delete wavelengthDrafts[id];
        delete formatDrafts[id];
        equationVarDrafts = removeEquationVarDraftsForMethod(equationVarDrafts, id);
      }
      return { openTabs, activeTab, wavelengthDrafts, equationVarDrafts, formatDrafts };
    });
    return true;
  },

  setActiveSection: (sec) => {
    const state = get();
    if (typeof state.activeTab === 'number') {
      state.flushEquationVarDraft({ methodId: state.activeTab });
    }
    set({ activeSection: sec });
  },
  setRightDockOpen: (v) => set({ rightDockOpen: v }),
  setRightDockTab: (tab) => set({ rightDockTab: tab }),
  setSelectedSampleId: (id) => set({ selectedSampleId: id }),
  setSelectedProcessId: (id) => {
    const state = get();
    if (state.selectedProcessId !== id && typeof state.activeTab === 'number' && state.selectedProcessId) {
      state.flushEquationVarDraft({ methodId: state.activeTab, stepId: state.selectedProcessId });
    }
    set({ selectedProcessId: id });
  },
  requestEquationSubTab: (stepId, tab) =>
    set({ equationSubTabRequest: { stepId, tab, nonce: Date.now() } }),
  setEquationStudioOpen: (open) => set({ equationStudioOpen: open }),

  notify: (message, severity = 'success', options) =>
    set({
      toast: {
        id: allocateNoticeId(),
        message,
        severity,
        actions: options?.actions,
        durationMs: options?.durationMs,
      },
    }),
  clearToast: () => set({ toast: null }),
  clearMoveFeedback: (id) =>
    set((state) =>
      id === undefined || state.lastMoveFeedback?.id === id ? { lastMoveFeedback: null } : state
    ),
  };
};
