import { useEffect, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { ShieldCheck, X } from 'lucide-react';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function ESignDialog() {
  const req = useWorkbenchStore((s) => s.eSignRequest);
  const closeESign = useWorkbenchStore((s) => s.closeESign);

  const [user, setUser] = useState('supervisor_lab01');
  const [pwd, setPwd] = useState('••••••••');
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (req) {
      setReason('');
    }
  }, [req]);

  const handleConfirm = () => {
    if (!req) return;
    const cb = req.onConfirm;
    closeESign();
    cb(reason.trim());
  };

  return (
    <Dialog open={Boolean(req)} onClose={closeESign} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ShieldCheck size={17} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6">ES Electronic Signature · {req?.actionLabel}</Typography>
        </Stack>
        <IconButton onClick={closeESign} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Alert severity="info" sx={{ py: 0.5, fontSize: 12.5 }}>
            {req?.description}
          </Alert>
          <TextField label="Username" value={user} onChange={(e) => setUser(e.target.value)} fullWidth />
          <TextField label="Password" type="password" value={pwd} onChange={(e) => setPwd(e.target.value)} fullWidth />
          <TextField
            label="Signature Reason / Audit Comment"
            placeholder="e.g., Validated per SOP and locked for routine testing"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
            fullWidth
          />
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={closeESign}>
          Cancel
        </Button>
        <Button variant="contained" onClick={handleConfirm}>
          Verify & Sign
        </Button>
      </DialogActions>
    </Dialog>
  );
}
