import { Box, Button, Stack, Typography } from '@mui/material';
import { ScrollText } from 'lucide-react';
import { isMethodReadOnly, validateMethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function BottomStatusBar() {
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const auditLogs = useWorkbenchStore((s) => s.auditLogs);
  const setAuditDialogOpen = useWorkbenchStore((s) => s.setAuditDialogOpen);

  const activeMethod = activeTab === 'explorer' ? null : (methods.find((m) => m.id === activeTab) ?? null);
  const issues = validateMethodRecord(activeMethod);

  return (
    <Box
      component="footer"
      sx={{
        height: 28,
        flexShrink: 0,
        px: 1.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        bgcolor: '#F1F3F9',
        borderTop: '1px solid',
        borderColor: 'divider',
        color: 'text.secondary',
      }}
    >
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
        <Typography variant="body2" noWrap sx={{ fontSize: 12 }}>
          {activeMethod
            ? `${activeMethod.name} (v${activeMethod.version}) · ${activeMethod.instrumentSubType} · ${isMethodReadOnly(activeMethod) ? 'Read-Only Controlled' : 'Editing'}`
            : `Methods Library · ${methods.length} methods`}
        </Typography>
        <Typography variant="body2" noWrap sx={{ fontSize: 12, display: { xs: 'none', md: 'block' }, opacity: 0.85 }}>
          · Shortcuts: Ctrl+S Save · Ctrl+Z/Y Undo/Redo · Single-click & Tab editing in AG Grid
        </Typography>
      </Stack>

      <Stack direction="row" spacing={2} sx={{ alignItems: 'center', flexShrink: 0 }}>
        {activeMethod && (
          <Typography variant="body2" className="tabular-nums" sx={{ fontSize: 12 }}>
            <Box component="span" sx={{ color: activeMethod.dirty ? 'warning.main' : 'success.main', fontWeight: 600 }}>
              {activeMethod.dirty ? '● Unsaved Changes' : '● Saved'}
            </Box>
            {' · '}
            Issues:{' '}
            <Box component="strong" sx={{ color: issues.length > 0 ? 'error.main' : 'text.primary' }}>
              {issues.length}
            </Box>
          </Typography>
        )}

        <Button
          size="small"
          variant="text"
          startIcon={<ScrollText size={13} />}
          onClick={() => setAuditDialogOpen(true)}
          sx={{ height: 22, minHeight: 22, px: 1, fontSize: 12, color: 'text.secondary' }}
        >
          Audit Trail ({auditLogs.length})
        </Button>
      </Stack>
    </Box>
  );
}
