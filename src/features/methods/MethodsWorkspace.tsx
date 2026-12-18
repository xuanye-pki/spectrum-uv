import { useEffect } from 'react';
import { Box } from '@mui/material';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { validateMethodRecord } from '@/schemas/methodSchema';
import { MethodsExplorer } from '@/components/explorer/MethodsExplorer';
import { MethodWorkbench } from '@/components/workbench/MethodWorkbench';
import { NewMethodDialog } from '@/components/dialogs/NewMethodDialog';
import { SaveMethodDialog } from '@/components/dialogs/SaveMethodDialog';
import { ESignDialog } from '@/components/dialogs/ESignDialog';

export default function MethodsWorkspace() {
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);

  const activeMethod = activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);

  // Method keyboard shortcuts (Ctrl+S, Ctrl+Shift+S, Ctrl+Z, Ctrl+Y, F5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useWorkbenchStore.getState();
      if ((store.activeTab !== 'explorer' && store.formatDrafts[store.activeTab]) || store.eSignRequest) {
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
          const cur = store.methods.find((m) => m.id === store.activeTab) ?? null;
          const issues = validateMethodRecord(cur).filter(issue => !issue.runOnly);
          if (issues.length > 0) {
            store.setRightDockOpen(true);
            store.setRightDockTab('validation');
            store.notify(`Fix ${issues.length} validation issue(s) before saving`, 'error');
          } else {
            store.saveCurrentMethodDirect();
          }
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
        const cur = store.methods.find((m) => m.id === store.activeTab) ?? null;
        if (!cur) return;
        const issues = validateMethodRecord(cur);
        if (issues.length > 0) {
          store.setRightDockOpen(true);
          store.setRightDockTab('validation');
          store.notify(`Cannot start run: ${issues.length} validation error(s) found`, 'error');
        } else {
          store.notify(`Running "${cur.name}" on Lambda 365+`, 'success');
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
      <ESignDialog />
    </>
  );
}
