import { Activity, lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation('shell');
  if (item.path === '/instrument') return <InstrumentWorkspace />;
  if (item.path === METHODS_PATH) return <MethodsWorkspace />;
  if (item.path === '/tasks') return <TasksWorkspace />;
  if (item.path === '/audit-trail') return <AuditTrailWorkspace title={t(item.titleKey)} />;
  return <ModulePlaceholder title={t(item.titleKey)} />;
}

function Workbench({ current }: { current: MenuItem }) {
  const { t } = useTranslation(['shell', 'common']);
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
        <DialogTitle>{t('shell:dialogs.unsavedManualChanges.title')}</DialogTitle>
        <DialogContent dividers>
          <Typography variant="body2">
            {t('shell:dialogs.unsavedManualChanges.message')}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button variant="outlined" color="inherit" onClick={() => setPendingClose(null)}>
            {t('common:actions.stay')}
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
            {t('common:actions.discardAndClose')}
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
