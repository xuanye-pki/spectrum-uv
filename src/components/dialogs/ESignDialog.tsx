import { useEffect, useRef, useState, type FormEvent } from 'react';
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
import { useTranslation } from 'react-i18next';
import { getWorkbenchServices } from '@/services';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormInput } from '@/components/form';

export function ESignDialog() {
  const { t } = useTranslation('common');
  const req = useWorkbenchStore((s) => s.eSignRequest);
  const closeESign = useWorkbenchStore((s) => s.closeESign);

  const [user, setUser] = useState('supervisor_lab01');
  const [pwd, setPwd] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const reqGenRef = useRef(0);

  useEffect(() => {
    reqGenRef.current += 1;
    setPwd('');
    setReason('');
    setShowPwd(false);
    setError('');
    setVerifying(false);
  }, [req]);

  const handleDismiss = () => {
    if (verifying) return;
    reqGenRef.current += 1;
    setPwd('');
    setReason('');
    setError('');
    closeESign();
  };

  const handleConfirm = async (e: FormEvent) => {
    e.preventDefault();
    if (!req || verifying) return;
    const signer = user.trim();
    if (!signer || !pwd) {
      setError(t('eSignDialog.credentialsRequired'));
      return;
    }
    const activeReq = req;
    const activeGen = reqGenRef.current;
    setVerifying(true);
    setError('');
    try {
      const res = await getWorkbenchServices().auth.verifyESign({
        username: signer,
        password: pwd,
        actionLabel: activeReq.actionLabel,
        signatureName: activeReq.signatureName,
        reason: reason.trim() || undefined,
        auditCode: activeReq.auditCode,
        targetId: activeReq.targetId,
        targetName: activeReq.targetName,
      });
      // Ignore stale verification results if the request was dismissed or superseded
      if (
        activeGen !== reqGenRef.current ||
        useWorkbenchStore.getState().eSignRequest !== activeReq
      ) {
        return;
      }
      if (!res.ok || res.signedTicket === undefined) {
        setError(res.error ?? t('eSignDialog.verificationFailed'));
        return;
      }
      const cb = activeReq.onConfirm;
      const finalReason = reason.trim();
      reqGenRef.current += 1;
      setPwd('');
      setReason('');
      closeESign();
      cb(finalReason, res.signer ?? signer, res.signedTicket);
    } finally {
      if (activeGen === reqGenRef.current) {
        setVerifying(false);
      }
    }
  };

  return (
    <Dialog open={Boolean(req)} onClose={verifying ? undefined : handleDismiss} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ShieldCheck size={17} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {t('eSignDialog.title', { actionLabel: req?.actionLabel ?? '' })}
          </Typography>
        </Stack>
        <IconButton onClick={handleDismiss} disabled={verifying} aria-label={t('actions.close')}>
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
              label={t('eSignDialog.username')}
              name="username"
              required
              disabled={verifying}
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
              label={t('eSignDialog.password')}
              name="password"
              type={showPwd ? 'text' : 'password'}
              required
              disabled={verifying}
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
                  disabled={verifying}
                  aria-label={showPwd ? t('eSignDialog.hidePassword') : t('eSignDialog.showPassword')}
                  aria-pressed={showPwd}
                  onClick={() => setShowPwd((v) => !v)}
                  sx={{ p: 0.5, color: 'var(--wb-muted)' }}
                >
                  {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
                </IconButton>
              }
            />
            <FormInput
              label={t('eSignDialog.reasonLabel')}
              name="reason"
              disabled={verifying}
              placeholder={t('eSignDialog.reasonPlaceholder')}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              autoFocus
            />
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" disabled={verifying} onClick={handleDismiss}>
            {t('actions.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={verifying}>
            {verifying ? t('actions.verifying') : t('actions.verifyAndSign')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
