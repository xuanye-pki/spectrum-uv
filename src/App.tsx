import { useEffect } from 'react';
import { Alert, Box, Snackbar } from '@mui/material';
import { validateMethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { TopTelemetryBar } from '@/components/layout/TopTelemetryBar';
import { SystemSidebar } from '@/components/layout/SystemSidebar';
import { ModulePlaceholder } from '@/components/layout/ModulePlaceholder';
import { DocumentTabBar } from '@/components/layout/DocumentTabBar';
import { BottomStatusBar } from '@/components/layout/BottomStatusBar';
import { MethodsExplorer } from '@/components/explorer/MethodsExplorer';
import { MethodWorkbench } from '@/components/workbench/MethodWorkbench';
import { NewMethodDialog } from '@/components/dialogs/NewMethodDialog';
import { SaveMethodDialog } from '@/components/dialogs/SaveMethodDialog';
import { ESignDialog } from '@/components/dialogs/ESignDialog';
import { FormatTableDialog } from '@/components/dialogs/FormatTableDialog';
import { AuditTrailDialog } from '@/components/dialogs/AuditTrailDialog';

export default function App() {
  const activeModule = useWorkbenchStore((s) => s.activeModule);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const toast = useWorkbenchStore((s) => s.toast);
  const clearToast = useWorkbenchStore((s) => s.clearToast);

  const activeMethod = activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);

  // Desktop keyboard shortcuts (Ctrl+S, Ctrl+Shift+S, Ctrl+Z, Ctrl+Y, F5)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const store = useWorkbenchStore.getState();
      const targetTag = (document.activeElement as HTMLElement | null)?.tagName;
      const inInput = targetTag === 'INPUT' || targetTag === 'TEXTAREA';

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        store.toggleSidebarCollapsed();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        if (store.activeTab === 'explorer') return;
        if (e.shiftKey) {
          store.openSaveDialog(true);
        } else {
          const cur = store.methods.find((m) => m.id === store.activeTab) ?? null;
          const issues = validateMethodRecord(cur);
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
    <Box sx={{ height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <TopTelemetryBar />
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <SystemSidebar />
        <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {activeModule === 'methods' ? (
            <>
              <DocumentTabBar />
              <Box component="main" sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
                {activeMethod ? <MethodWorkbench method={activeMethod} /> : <MethodsExplorer />}
              </Box>
            </>
          ) : (
            <ModulePlaceholder moduleId={activeModule} />
          )}
        </Box>
      </Box>
      <BottomStatusBar />

      {/* Modals */}
      <NewMethodDialog />
      <SaveMethodDialog />
      <ESignDialog />
      <FormatTableDialog />
      <AuditTrailDialog />

      {/* Toast Notification */}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={2800}
        onClose={clearToast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        sx={{ mb: 3 }}
      >
        {toast ? (
          <Alert onClose={clearToast} severity={toast.severity} variant="filled" sx={{ fontSize: 12.5 }}>
            {toast.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </Box>
  );
}
