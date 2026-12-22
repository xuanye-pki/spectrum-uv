import { matchPath, useLocation } from 'react-router';
import { METHODS_PATH, modules } from '@/workbench/navigation/systemMenu';
import { Box, Stack, Typography } from '@mui/material';
import { ScrollText } from 'lucide-react';
import { isMethodReadOnly } from '@/schemas/methodSchema';
import { getValidationIssuesWithPendingDraft, useWorkbenchStore } from '@/store/useWorkbenchStore';

export function BottomStatusBar() {
  const { pathname } = useLocation();
  const current = modules.find(({ path }) => matchPath(path, pathname));
  const inMethods = current?.path === METHODS_PATH;
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const instrumentTelemetry = useWorkbenchStore((s) => s.instrumentTelemetry);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const statusLabel = instrumentStateUnknown
    ? 'State Unverified'
    : selfCheckRunning
      ? 'Self-Check'
      : instrumentTelemetry.instrumentStatus;
  const statusDot = instrumentStateUnknown || selfCheckRunning
    ? 'warning'
    : instrumentTelemetry.instrumentStatus === 'Acquiring'
      ? 'info'
      : 'good';
  const auditLogs = useWorkbenchStore((s) => s.auditLogs);
  const setAuditDialogOpen = useWorkbenchStore((s) => s.setAuditDialogOpen);

  const activeMethod = !inMethods || activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);
  const methodModel = activeMethod && activeMethod.instrumentSubType !== instrumentTelemetry.instrumentSubType
    ? activeMethod.instrumentSubType
    : null;
  const formatting = useWorkbenchStore(s => !!activeMethod && !!s.formatDrafts[activeMethod.id]);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const equationVarDrafts = useWorkbenchStore((s) => s.equationVarDrafts);
  const issues = getValidationIssuesWithPendingDraft(activeMethod, referenceSpectra, equationVarDrafts);

  return (
    <Box
      component="footer"
      aria-label="Workbench Status"
      sx={{
        height: 'var(--wb-status)',
        flexShrink: 0,
        px: 'var(--wb-inset)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 2,
        bgcolor: 'var(--wb-surface)',
        borderTop: '1px solid var(--wb-rule)',
        color: 'var(--wb-muted)',
        fontSize: 12,
        lineHeight: '18px',
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
        <Typography variant="body2" noWrap sx={{ color: 'inherit' }}>
          {activeMethod
            ? [
                `${activeMethod.name} (v${activeMethod.version})`,
                methodModel,
                isMethodReadOnly(activeMethod) ? 'Read-only controlled' : 'Editing',
              ].filter(Boolean).join(' · ')
            : inMethods ? `Methods library · ${methods.length} methods` : current?.label}
        </Typography>
        <Typography
          variant="body2"
          noWrap
          sx={{ color: 'inherit', display: { xs: 'none', lg: 'block' } }}
        >
          {activeMethod && !formatting
            ? selfCheckRunning || instrumentStateUnknown
              ? 'Ctrl+S Save · Ctrl+Z / Ctrl+Y Undo/Redo · Ctrl+B Sidebar'
              : 'Ctrl+S Save · Ctrl+Z / Ctrl+Y Undo/Redo · Ctrl+B Sidebar · F5 Start'
            : 'Ctrl+B Sidebar'}
        </Typography>
      </Stack>

      <Stack direction="row" spacing={2} className="tabular-nums" sx={{ alignItems: 'center', flexShrink: 0 }}>
        {formatting && <Typography variant="body2">Table preview mode</Typography>}
        {activeMethod && !formatting && (
          <>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Box
                component="i"
                className={`wb-dot ${activeMethod.dirty ? 'warning' : 'good'}`}
                aria-hidden="true"
              />
              <Typography
                variant="body2"
                sx={{
                  color: activeMethod.dirty ? 'var(--wb-warning)' : 'var(--wb-good)',
                  fontWeight: 500,
                }}
              >
                {activeMethod.dirty ? 'Unsaved draft' : 'Saved'}
              </Typography>
            </Stack>

            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Box
                component="i"
                className={`wb-dot ${issues.length > 0 ? 'danger' : 'good'}`}
                aria-hidden="true"
              />
              <Typography
                variant="body2"
                sx={{ color: issues.length > 0 ? 'var(--wb-danger)' : 'var(--wb-muted)' }}
              >
                Validation issues: <Box component="strong" sx={{ color: issues.length > 0 ? 'var(--wb-danger)' : 'var(--wb-text)' }}>{issues.length}</Box>
              </Typography>
            </Stack>
          </>
        )}

        <Box
          component="button"
          type="button"
          onClick={() => setAuditDialogOpen(true)}
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 0.5,
            border: 0,
            p: 0,
            bgcolor: 'transparent',
            color: 'var(--wb-muted)',
            font: 'inherit',
            cursor: 'pointer',
            '&:hover': { color: 'var(--wb-text)', textDecoration: 'underline' },
          }}
        >
          <ScrollText size={13} aria-hidden="true" />
          <span>Audit trail ({auditLogs.length})</span>
        </Box>

        <Stack
          direction="row"
          spacing={0.75}
          role="status"
          aria-label="Instrument status"
          sx={{ alignItems: 'center', borderLeft: '1px solid var(--wb-rule-strong)', pl: 2, whiteSpace: 'nowrap' }}
        >
          <Box
            component="i"
            className={`wb-dot ${statusDot}`}
            aria-hidden="true"
          />
          <Typography variant="body2" sx={{ color: 'var(--wb-text)', fontWeight: 600 }}>
            {instrumentTelemetry.instrumentSubType}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {statusLabel}
          </Typography>
        </Stack>
      </Stack>
    </Box>
  );
}
