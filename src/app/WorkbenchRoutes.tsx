import { Activity, lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router';
import { AuditTrailWorkspace } from '@/features/audit-trail/AuditTrailWorkspace';
import { DocumentTabBar } from '@/workbench/layout/DocumentTabBar';
import { ModulePlaceholder } from '@/workbench/layout/ModulePlaceholder';
import { METHODS_PATH, modules, type MenuItem } from '@/workbench/navigation/systemMenu';

const MethodsWorkspace = lazy(() => import('@/features/methods/MethodsWorkspace'));
const TasksWorkspace = lazy(() => import('@/features/tasks/TasksWorkspace'));

function Workspace({ item }: { item: MenuItem }) {
  if (item.path === METHODS_PATH) return <MethodsWorkspace />;
  if (item.path === '/tasks') return <TasksWorkspace />;
  if (item.path === '/audit-trail') return <AuditTrailWorkspace title={item.title} />;
  return <ModulePlaceholder title={item.title} />;
}

function Workbench({ current }: { current: MenuItem }) {
  const navigate = useNavigate();
  const [opened, setOpened] = useState([current]);

  // Direct links and browser history can activate a previously closed workspace.
  useEffect(() => {
    setOpened((items) => items.includes(current) ? items : [...items, current]);
  }, [current]);

  const tabs = opened.filter((item) => item.path !== METHODS_PATH);
  function close(item: MenuItem) {
    if (item.path === METHODS_PATH) return;
    const index = tabs.indexOf(item);
    if (item === current) {
      const next = tabs[index + 1] ?? tabs[index - 1];
      navigate(next?.path ?? METHODS_PATH, { replace: true });
    }
    setOpened((items) => items.filter((entry) => entry !== item));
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
