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
      <Box sx={{ flex: 1, p: 3, overflowY: 'auto', bgcolor: '#F6F7FB' }}>
        <Stack spacing={2} sx={{ maxWidth: 920 }}>
          <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
            <Box>
              <Typography variant="h6">{meta.title}</Typography>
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
                sx={{ p: 1.5, display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderColor: 'divider' }}
              >
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center' }}>
                  <ScrollText size={16} color="#4600B9" />
                  <Box>
                    <Typography variant="subtitle2">
                      {log.action} · {log.target}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {log.detail}
                    </Typography>
                  </Box>
                </Stack>
                <Box sx={{ textAlign: 'right' }} className="tabular-nums">
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>{log.user}</Typography>
                  <Typography variant="caption" color="text.secondary">{log.time}</Typography>
                </Box>
              </Paper>
            ))}
          </Stack>
        </Stack>
      </Box>
    );
  }

  return (
    <Box sx={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', p: 3, bgcolor: '#F6F7FB' }}>
      <Paper variant="outlined" sx={{ p: 3.5, maxWidth: 460, width: '100%', textAlign: 'center', borderColor: 'divider' }}>
        <Typography variant="h6" gutterBottom>
          {meta.title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, lineHeight: 1.6 }}>
          {meta.description}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ justifyContent: 'center' }}>
          <Button variant="contained" endIcon={<ArrowRight size={14} />} onClick={() => setActiveModule('methods')}>
            Go to Methods Workbench
          </Button>
          <Button variant="outlined" color="inherit" onClick={() => setAuditDialogOpen(true)}>
            View Audit Trail
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
