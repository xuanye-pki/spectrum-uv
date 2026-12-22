import { useEffect, useMemo, type MouseEvent } from 'react';
import { Box, CssBaseline, GlobalStyles } from '@mui/material';
import { ThemeProvider } from '@mui/material/styles';
import { I18nextProvider } from 'react-i18next';
import { i18n } from '@/i18n';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { colors, radii, spacing, typography } from '@/theme/designTokens';
import { createWorkbenchTheme } from '@/theme/desktopTheme';
import { TopTelemetryBar } from '@/components/layout/TopTelemetryBar';
import { WorkbenchRoutes } from '@/app/WorkbenchRoutes';
import { SystemSidebar } from '@/workbench/navigation/SystemSidebar';
import { BottomStatusBar } from '@/components/layout/BottomStatusBar';
import { AuditTrailDialog } from '@/components/dialogs/AuditTrailDialog';
import { WorkbenchToast } from '@/components/common/WorkbenchToast';

const px = (value: number) => `${value}px`;

function handleContextMenu(event: MouseEvent) {
  const { target, clientX, clientY } = event;
  if (event.defaultPrevented || !(target instanceof Element)) return;
  if (target instanceof HTMLTextAreaElement || (target instanceof HTMLElement && target.isContentEditable)) return;
  if (target instanceof HTMLInputElement && ['text', 'search', 'email', 'url', 'tel', 'password', 'number'].includes(target.type)) return;

  // A selection elsewhere must not enable the browser menu across the workbench.
  const selection = window.getSelection();
  if (selection && !selection.isCollapsed && selection.containsNode(target, true)) {
    if (event.button === 0 || Array.from(selection.getRangeAt(0).getClientRects()).some(
      (rect) => clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom
    )) return;
  }
  event.preventDefault();
}

export default function App() {
  const locale = useWorkbenchStore((s) => s.locale);
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const density = useWorkbenchStore((s) => s.density);

  const theme = useMemo(() => createWorkbenchTheme(themeMode, density, locale), [themeMode, density, locale]);
  const color = colors[themeMode];
  const sizes = spacing.density[density];

  // Sync root document lang and color-scheme with active workbench preferences
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    document.documentElement.style.colorScheme = themeMode;
  }, [themeMode]);

  // Initialize instrument fleet & default connection at workbench startup so Methods AutoZero
  // and global status indicators work immediately without visiting /instrument first.
  useEffect(() => {
    const store = useWorkbenchStore.getState();
    if (!store.instrumentsLoaded) {
      void store.loadInstruments();
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        useWorkbenchStore.getState().toggleSidebarCollapsed();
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
      '--wb-rule-header': 'color-mix(in srgb, var(--wb-rule) 85%, var(--wb-surface))',
      '--wb-rule-subtle': 'color-mix(in srgb, var(--wb-rule) 65%, var(--wb-surface))',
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
      '--wb-tree-row': px(sizes.treeRow),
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
    <I18nextProvider i18n={i18n}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        <GlobalStyles styles={{ ':root': { ...wbCssVars, colorScheme: themeMode } }} />
        <Box
          className="wb-shell"
          onContextMenu={handleContextMenu}
          data-density={density}
          data-theme={themeMode}
          sx={{ colorScheme: themeMode }}
        >
          <TopTelemetryBar />
          <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
            <SystemSidebar />
            <Box sx={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
              <WorkbenchRoutes />
            </Box>
          </Box>
          <BottomStatusBar />

          <AuditTrailDialog />

          {/* Toast Notification */}
          <WorkbenchToast />
        </Box>
      </ThemeProvider>
    </I18nextProvider>
  );
}
