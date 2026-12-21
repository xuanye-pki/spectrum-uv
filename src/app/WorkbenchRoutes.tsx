import { Activity, lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { AuditTrailWorkspace } from '@/features/audit-trail/AuditTrailWorkspace';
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

  // Direct links and browser history can activate a previously closed workspace.
  useEffect(() => {
    setOpened((items) => items.includes(current) ? items : [...items, current]);
  }, [current]);

  const tabs = opened.filter((item) => item.path !== METHODS_PATH);
  function close(items: MenuItem[]) {
    setOpened((opened) => opened.filter((entry) => !items.includes(entry)));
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
