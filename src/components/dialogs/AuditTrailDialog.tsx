import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { ScrollText, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function AuditTrailDialog() {
  const { t } = useTranslation('common');
  const open = useWorkbenchStore((s) => s.auditDialogOpen);
  const auditLogs = useWorkbenchStore((s) => s.auditLogs);
  const setAuditDialogOpen = useWorkbenchStore((s) => s.setAuditDialogOpen);

  return (
    <Dialog open={open} onClose={() => setAuditDialogOpen(false)} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ScrollText size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">{t('auditTrailDialog.title')}</Typography>
        </Stack>
        <IconButton onClick={() => setAuditDialogOpen(false)} aria-label={t('actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2.5 }}>
        <Stack spacing={1.25} sx={{ maxHeight: 360, overflowY: 'auto' }}>
          {auditLogs.map((log) => (
            <Box
              key={log.id}
              sx={{
                p: 'var(--wb-inset)',
                borderRadius: 'var(--wb-radius)',
                bgcolor: 'var(--wb-subtle)',
                border: '1px solid var(--wb-rule)',
                display: 'flex',
                justifyContent: 'space-between',
                gap: 2,
              }}
            >
              <Box>
                <Typography variant="subtitle2">
                  {log.action} · {log.target}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  {log.detail}
                </Typography>
              </Box>
              <Box sx={{ textAlign: 'right', flexShrink: 0 }} className="tabular-nums">
                <Typography variant="body2" sx={{ fontWeight: 500 }}>
                  {log.user}
                </Typography>
                <Typography variant="body2" color="text.secondary" className="wb-mono">
                  {log.time}
                </Typography>
              </Box>
            </Box>
          ))}
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.25, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={() => setAuditDialogOpen(false)}>
          {t('actions.close')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
