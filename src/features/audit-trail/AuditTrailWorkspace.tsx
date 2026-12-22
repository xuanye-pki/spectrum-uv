import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { FlaskConical, ScrollText } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';
import { METHODS_PATH } from '@/workbench/navigation/systemMenu';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function AuditTrailWorkspace({ title }: { title: string }) {
  const { t } = useTranslation('audit');
  const auditLogs = useWorkbenchStore((s) => s.auditLogs);

  return (
    <Box sx={{ flex: 1, p: 'var(--wb-workspace-inset)', overflowY: 'auto', bgcolor: 'background.default' }}>
      <Stack spacing={2} sx={{ maxWidth: 920 }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2 }}>
          <Typography variant="h2">{title}</Typography>
          <Button variant="outlined" startIcon={<FlaskConical size={14} />} component={Link} to={METHODS_PATH}>
            {t('actions.backToMethods')}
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
