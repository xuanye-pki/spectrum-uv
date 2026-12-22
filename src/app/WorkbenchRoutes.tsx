import { Activity, lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { ESignDialog } from '@/components/dialogs/ESignDialog';
import { AuditTrailWorkspace } from '@/features/audit-trail/AuditTrailWorkspace';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { DocumentTabBar } from '@/workbench/layout/DocumentTabBar';
import { ModulePlaceholder } from '@/workbench/layout/ModulePlaceholder';
import { METHODS_PATH, modules, type MenuItem } from '@/workbench/navigation/systemMenu';

const InstrumentWorkspace = lazy(() => import('@/features/instrument/InstrumentWorkspace'));
const MethodsWorkspace = lazy(() => import('@/features/methods/MethodsWorkspace'));
const TasksWorkspace = lazy(() => import('@/features/tasks/TasksWorkspace'));

function Workspace({ item }: { item: MenuItem }) {
  if (item.path === '/instrument') return <InstrumentWorkspace />;
  if (item.path === METHODS_PATH) return <MethodsWorkspace />;
  if (item.path === '/tasks') return <TasksWorkspace />;
  if (item.path === '/audit-trail') return <AuditTrailWorkspace title={item.title} />;
  return <ModulePlaceholder title={item.title} />;
}

function Workbench({ current }: { current: MenuItem }) {
  const [opened, setOpened] = useState([current]);
  const [pendingClose, setPendingClose] = useState<{
    items: MenuItem[];
    onConfirmed: (commitWorkspaces: () => void) => void;
  } | null>(null);
  const instrumentManualDirty = useWorkbenchStore((s) => s.instrumentManualDirty);
  const setInstrumentManualDirty = useWorkbenchStore((s) => s.setInstrumentManualDirty);

  // Direct links and browser history can activate a previously closed workspace.
  useEffect(() => {
    setOpened((items) => items.includes(current) ? items : [...items, current]);
  }, [current]);

  const tabs = opened.filter((item) => item.path !== METHODS_PATH);
  function close(items: MenuItem[], onConfirmed: (commitWorkspaces: () => void) => void): void {
    const commitWorkspaces = () => {
      setOpened((prev) => prev.filter((entry) => !items.includes(entry)));
    };
    if (instrumentManualDirty && items.some((entry) => entry.path === '/instrument')) {
      setPendingClose({ items, onConfirmed });
      return;
    }
    onConfirmed(commitWorkspaces);
  }

  return (
    <>
      <DocumentTabBar current={current} tabs={tabs} onClose={close} />
      {opened.map((item) => (
        <Activity key={item.path} mode={item === current ? 'visible' : 'hidden'}>
          <Suspense fallback={null}>
            <Workspace item={item} />
          </Suspense>
        </Activity>
      ))}
      <ESignDialog />
      <Dialog
        open={pendingClose !== null}
        onClose={() => setPendingClose(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Unsaved Manual Changes</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            Discard unapplied Instrument Manual Control changes and close this tab?
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setPendingClose(null)}>
            Stay
          </Button>
          <Button
            variant="contained"
            color="warning"
            onClick={() => {
              const pending = pendingClose;
              setPendingClose(null);
              if (!pending) return;
              pending.onConfirmed(() => {
                setInstrumentManualDirty(false);
                setOpened((prev) => prev.filter((entry) => !pending.items.includes(entry)));
              });
            }}
          >
            Discard &amp; Close
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

export function WorkbenchRoutes() {
  return (
    <Routes>
      {modules.map((item) => (
        <Route key={item.path} path={item.path} element={<Workbench current={item} />} />
      ))}
      <Route path="*" element={<Navigate to={METHODS_PATH} replace />} />
    </Routes>
  );
}
