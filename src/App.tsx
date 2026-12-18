import { useEffect, useMemo } from 'react';
import { Alert, Box, CssBaseline, GlobalStyles, Snackbar } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { validateMethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { colors, radii, spacing, typography } from '@/theme/designTokens';
import { createWorkbenchTheme } from '@/theme/desktopTheme';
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

const px = (value: number) => `${value}px`;

export default function App() {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const density = useWorkbenchStore((s) => s.density);
  const activeModule = useWorkbenchStore((s) => s.activeModule);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const toast = useWorkbenchStore((s) => s.toast);
  const clearToast = useWorkbenchStore((s) => s.clearToast);

  const theme = useMemo(() => createWorkbenchTheme(themeMode, density), [themeMode, density]);
  const color = colors[themeMode];
  const sizes = spacing.density[density];

  const activeMethod = activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);

  // Sync root document color-scheme so native scrollbars and form controls follow manual theme selection
  useEffect(() => {
    document.documentElement.style.colorScheme = themeMode;
  }, [themeMode]);

  // Desktop keyboard shortcuts (Ctrl+B, Ctrl+S, Ctrl+Shift+S, Ctrl+Z, Ctrl+Y, F5)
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

  const wbCssVars = useMemo(
    () => ({
      '--wb-bg': color.canvas,
      '--wb-surface': color.surface,
      '--wb-subtle': color.surfaceSubtle,
      '--wb-chrome': color.chrome,
      '--wb-rule': color.border,
      '--wb-rule-strong': color.borderStrong,
      '--wb-text': color.onSurface,
      '--wb-muted': color.textSecondary,
      '--wb-accent': color.accent,
      '--wb-accent-hover': color.accentHover,
      '--wb-on-accent': color.onAccent,
      '--wb-selection': color.accentSurface,
      '--wb-selection-border': color.accentBorder,
      '--wb-focus': color.focus,
      '--wb-brand': colors.brand.primary,
      '--wb-on-brand': colors.brand.onPrimary,
      '--wb-good': color.status.positive,
      '--wb-warning': color.status.caution,
      '--wb-danger': color.status.negative,
      '--wb-info': color.status.information,
      '--wb-neutral': color.status.neutral,
      '--wb-good-bg': color.statusSurface.positive,
      '--wb-warning-bg': color.statusSurface.caution,
      '--wb-danger-bg': color.statusSurface.negative,
      '--wb-info-bg': color.statusSurface.information,
      '--wb-neutral-bg': color.statusSurface.neutral,
      '--wb-scrollbar-thumb': color.borderStrong,
      '--wb-scrollbar-track': color.canvas,
      '--wb-activity': px(spacing.shell.activityBar),
      '--wb-toolbar-top': px(spacing.shell.globalToolbar),
      '--wb-toolbar': px(spacing.shell.workspaceToolbar),
      '--wb-tabs': px(spacing.shell.documentTabStrip),
      '--wb-status': px(spacing.shell.statusBar),
      '--wb-splitter': px(spacing.shell.splitterLine),
      '--wb-hit-area': px(spacing.shell.splitterHitArea),
      '--wb-control': px(sizes.control),
      '--wb-panel-header': px(sizes.panelHeader),
      '--wb-form-gap': px(sizes.formGap),
      '--wb-label-gap': px(sizes.labelGap),
      '--wb-field-gap': px(sizes.fieldGap),
      '--wb-card-pad': px(sizes.cardPadding),
      '--wb-inset': px(spacing.panelPadding),
      '--wb-workspace-inset': px(spacing.workspacePadding),
      '--wb-radius': px(radii.sm),
      '--wb-radius-panel': px(radii.panel),
      '--wb-focus-ring': px(spacing.focusRing),
      '--wb-focus-offset': px(spacing.focusOffset),
      '--wb-mono-font': typography.code.fontFamily,
    }),
    [color, sizes]
  );

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      <GlobalStyles styles={{ ':root': { ...wbCssVars, colorScheme: themeMode } }} />
      <Box
        className="wb-shell"
        data-density={density}
        data-theme={themeMode}
        sx={{ colorScheme: themeMode }}
      >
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
          autoHideDuration={3200}
          onClose={clearToast}
          anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
          sx={{ mb: 3 }}
        >
          {toast ? (
            <Alert
              onClose={clearToast}
              severity={toast.severity}
              variant="outlined"
              sx={{
                bgcolor: 'background.paper',
                borderColor: 'var(--wb-rule-strong)',
                color: 'text.primary',
              }}
            >
              {toast.message}
            </Alert>
          ) : undefined}
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}
