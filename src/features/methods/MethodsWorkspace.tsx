import { useEffect } from 'react';
import { Box } from '@mui/material';
import { i18n } from '@/i18n';
import { getValidationIssuesWithPendingDraft, useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodsExplorer } from '@/components/explorer/MethodsExplorer';
import { MethodWorkbench } from '@/components/workbench/MethodWorkbench';
import { NewMethodDialog } from '@/components/dialogs/NewMethodDialog';
import { SaveMethodDialog } from '@/components/dialogs/SaveMethodDialog';

export default function MethodsWorkspace() {
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);

  const activeMethod = activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);

  // Method keyboard shortcuts (Ctrl+S, Ctrl+Shift+S, Ctrl+Z, Ctrl+Y, F5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useWorkbenchStore.getState();
      if (
        (store.activeTab !== 'explorer' && store.formatDrafts[store.activeTab]) ||
        store.eSignRequest ||
        store.equationStudioOpen
      ) {
        if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) e.preventDefault();
        return;
      }
      const targetTag = (document.activeElement as HTMLElement | null)?.tagName;
      const inInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (store.activeTab === 'explorer') return;
        if (e.shiftKey) {
          store.openSaveDialog(true);
        } else {
          store.saveCurrentMethodDirect();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput) {
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput) {
        e.preventDefault();
        store.redo();
      } else if (e.key === 'F5') {
        e.preventDefault();
        if (store.activeTab === 'explorer') return;
        const flush = store.flushEquationVarDraft();
        const latest = useWorkbenchStore.getState();
        const cur = latest.methods.find((m) => m.id === latest.activeTab) ?? null;
        if (!cur) return;
        const issues = getValidationIssuesWithPendingDraft(cur, latest.referenceSpectra, latest.equationVarDrafts);
        if (!flush.ok || issues.length > 0) {
          latest.setRightDockOpen(true);
          latest.setRightDockTab('validation');
          latest.notify(i18n.t('methods:workspace.validationBlocked', { count: issues.length }), 'error');
        } else {
          void latest.runMethodAsTask(cur.id).then((res) => {
            if (!res.ok) {
              latest.notify(res.error ?? i18n.t('methods:workspace.startFailed'), 'error');
              return;
            }
            latest.notify(
              i18n.t('methods:workspace.runningOnInstrument', {
                name: cur.name,
                instrument: cur.instrumentSubType,
              }),
              'success',
              {
                actions: [
                  {
                    label: i18n.t('methods:workspace.openTasks'),
                    to: '/tasks',
                    onClick: () => {
                      if (res.taskId !== undefined) {
                        useWorkbenchStore.getState().selectTask(res.taskId);
                      }
                    },
                  },
                ],
                durationMs: 5000,
              }
            );
          });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <>
      <Box component="main" sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        {activeMethod ? <MethodWorkbench method={activeMethod} /> : <MethodsExplorer />}
      </Box>
      <NewMethodDialog />
      <SaveMethodDialog />
    </>
  );
}
