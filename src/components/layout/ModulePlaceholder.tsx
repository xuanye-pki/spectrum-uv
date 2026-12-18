import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { ArrowRight, FlaskConical, ScrollText } from 'lucide-react';
import { SYSTEM_MODULE_META } from '@/components/layout/SystemSidebar';
import { useWorkbenchStore, type SystemModuleId } from '@/store/useWorkbenchStore';

export function ModulePlaceholder({ moduleId }: { moduleId: SystemModuleId }) {
  const setActiveModule = useWorkbenchStore((s) => s.setActiveModule);
  const setAuditDialogOpen = useWorkbenchStore((s) => s.setAuditDialogOpen);
  const auditLogs = useWorkbenchStore((s) => s.auditLogs);
  const meta = SYSTEM_MODULE_META[moduleId];

  if (moduleId === 'auditTrail') {
    return (
      <Box sx={{ flex: 1, p: 'var(--wb-workspace-inset)', overflowY: 'auto', bgcolor: 'background.default' }}>
        <Stack spacing={2} sx={{ maxWidth: 920 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
            <Box>
              <Typography variant="h2">{meta.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {meta.description}
              </Typography>
            </Box>
            <Button variant="outlined" startIcon={<FlaskConical size={14} />} onClick={() => setActiveModule('methods')}>
              Back to Methods
            </Button>
          </Stack>

          <Stack spacing={1}>
            {auditLogs.map((log) => (
              <Paper
                key={log.id}
                variant="outlined"
                sx={{
                  p: 'var(--wb-inset)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 2,
                  borderColor: 'divider',
                  bgcolor: 'background.paper',
                }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                  <ScrollText size={16} style={{ color: 'var(--wb-accent)', flexShrink: 0 }} aria-hidden="true" />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle2" noWrap>
                      {log.action} · {log.target}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {log.detail}
                    </Typography>
                  </Box>
                </Stack>
                <Box sx={{ textAlign: 'right', flexShrink: 0 }} className="tabular-nums">
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {log.user}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" className="wb-mono">
                    {log.time}
                  </Typography>
                </Box>
              </Paper>
            ))}
          </Stack>
        </Stack>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        flex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        p: 'var(--wb-workspace-inset)',
        bgcolor: 'background.default',
      }}
    >
      <Paper
        variant="outlined"
        sx={{
          p: 3,
          maxWidth: 460,
          width: '100%',
          textAlign: 'center',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        }}
      >
        <Typography variant="h2" gutterBottom>
          {meta.title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          {meta.description}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
          <Button variant="contained" endIcon={<ArrowRight size={14} />} onClick={() => setActiveModule('methods')}>
            Open Methods Workbench
          </Button>
          <Button variant="outlined" color="inherit" onClick={() => setAuditDialogOpen(true)}>
            View Audit Trail
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
