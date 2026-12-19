import { useEffect, useState, type FormEvent } from 'react';
import {
  Alert,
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
import { Eye, EyeOff, ShieldCheck, X } from 'lucide-react';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormInput } from '@/components/form';

export function ESignDialog() {
  const req = useWorkbenchStore((s) => s.eSignRequest);
  const closeESign = useWorkbenchStore((s) => s.closeESign);

  const [user, setUser] = useState('supervisor_lab01');
  const [pwd, setPwd] = useState('••••••••');
  const [showPwd, setShowPwd] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (req) {
      setReason('');
      setShowPwd(false);
      setError('');
    }
  }, [req]);

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault();
    if (!req) return;
    const signer = user.trim();
    const secret = pwd.trim();
    if (!signer || !secret) {
      setError('Username and password are required.');
      return;
    }
    const cb = req.onConfirm;
    closeESign();
    cb(reason.trim(), signer);
  };

  return (
    <Dialog open={Boolean(req)} onClose={closeESign} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ShieldCheck size={17} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">ES Electronic Signature · {req?.actionLabel}</Typography>
        </Stack>
        <IconButton onClick={closeESign} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleConfirm}>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <Alert severity="info" sx={{ py: 0.5, fontSize: 12.5 }}>
              {req?.description}
            </Alert>
            {error && (
              <Alert severity="error" sx={{ py: 0.5, fontSize: 12.5 }}>
                {error}
              </Alert>
            )}
            <FormInput
              label="Username"
              name="username"
              required
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={user}
              onChange={(e) => {
                setUser(e.target.value);
                if (error) setError('');
              }}
            />
            <FormInput
              label="Password"
              name="password"
              type={showPwd ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={pwd}
              onChange={(e) => {
                setPwd(e.target.value);
                if (error) setError('');
              }}
              endAction={
                <IconButton
                  type="button"
                  size="small"
                  aria-label={showPwd ? 'Hide password' : 'Show password'}
                  aria-pressed={showPwd}
                  onClick={() => setShowPwd((v) => !v)}
                  sx={{ p: 0.5, color: 'var(--wb-muted)' }}
                >
                  {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
              }
            />
            <FormInput
              label="Signature Reason / Audit Comment"
              name="reason"
              placeholder="e.g., Validated per SOP and locked for routine testing"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={closeESign}>
            Cancel
          </Button>
          <Button type="submit" variant="contained">
            Verify &amp; Sign
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
