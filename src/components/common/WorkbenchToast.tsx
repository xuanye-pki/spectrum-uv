import { useNavigate } from 'react-router';
import { useEffect, useState } from 'react';
import { Alert, Button, IconButton, Snackbar, Stack } from '@mui/material';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useWorkbenchStore, type ToastNotice } from '@/store/useWorkbenchStore';

const TOAST_TONES: Record<ToastNotice['severity'], { fg: string; bg: string }> = {
  success: { fg: 'var(--wb-good)', bg: 'var(--wb-good-bg)' },
  info: { fg: 'var(--wb-info)', bg: 'var(--wb-info-bg)' },
  warning: { fg: 'var(--wb-warning)', bg: 'var(--wb-warning-bg)' },
  error: { fg: 'var(--wb-danger)', bg: 'var(--wb-danger-bg)' },
};

const TOAST_ICONS = {
  success: <CheckCircle2 size={16} aria-hidden="true" />,
  info: <Info size={16} aria-hidden="true" />,
  warning: <AlertTriangle size={16} aria-hidden="true" />,
  error: <AlertCircle size={16} aria-hidden="true" />,
};

type DocumentWithAriaNotify = Document & {
  ariaNotify?: (message: string) => void;
};

export function WorkbenchToast() {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const toast = useWorkbenchStore((s) => s.toast);
  const clearToast = useWorkbenchStore((s) => s.clearToast);
  const [paused, setPaused] = useState(false);

  const supportsAriaNotify =
    typeof document !== 'undefined' &&
    typeof (document as DocumentWithAriaNotify).ariaNotify === 'function';

  useEffect(() => {
    setPaused(false);
    if (!toast || !supportsAriaNotify) return;
    const suffix = toast.actions && toast.actions.length > 0 ? t('notifications.actionsAvailableSuffix') : '';
    (document as DocumentWithAriaNotify).ariaNotify?.(`${toast.message}${suffix}`);
  }, [toast, supportsAriaNotify, t]);

  const tone = toast ? TOAST_TONES[toast.severity] : null;

  return (
    <Snackbar
      key={toast?.id}
      role="region"
      aria-label={t('notifications.regionLabel')}
      open={Boolean(toast)}
      autoHideDuration={paused ? null : (toast?.durationMs ?? 3600)}
      onClose={(_, reason) => {
        if (reason !== 'clickaway') clearToast();
      }}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      sx={{ mb: 3.5 }}
    >
      {toast && tone ? (
        <Alert
          severity={toast.severity}
          variant="outlined"
          role={supportsAriaNotify ? undefined : toast.severity === 'error' ? 'alert' : 'status'}
          aria-live={
            supportsAriaNotify ? 'off' : toast.severity === 'error' ? 'assertive' : 'polite'
          }
          iconMapping={TOAST_ICONS}
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
              setPaused(false);
            }
          }}
          action={
            <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', ml: 0.75 }}>
              {toast.actions?.map((act) => (
                <Button
                  key={act.label}
                  size="small"
                  variant="outlined"
                  onClick={() => {
                    act.onClick();
                    if (act.to) navigate(act.to);
                  }}
                  sx={{
                    minHeight: 24,
                    height: 24,
                    px: 1,
                    fontSize: 12,
                    fontWeight: 600,
                    color: tone.fg,
                    borderColor: `color-mix(in srgb, ${tone.fg} 55%, transparent)`,
                    bgcolor: 'var(--wb-surface)',
                    '&:hover': {
                      borderColor: tone.fg,
                      bgcolor: 'var(--wb-surface)',
                    },
                  }}
                >
                  {act.label}
                </Button>
              ))}
              <IconButton
                size="small"
                aria-label={t('notifications.closeLabel')}
                onClick={clearToast}
                sx={{
                  width: 24,
                  height: 24,
                  color: 'var(--wb-muted)',
                  '&:hover': { color: 'var(--wb-text)', bgcolor: 'action.hover' },
                }}
              >
                <X size={14} />
              </IconButton>
            </Stack>
          }
          sx={{
            maxWidth: 'min(620px, calc(100vw - 32px))',
            alignItems: 'center',
            py: 0.625,
            px: 1.25,
            borderRadius: 'var(--wb-radius)',
            bgcolor: tone.bg,
            color: 'var(--wb-text)',
            border: '1px solid',
            borderColor: `color-mix(in srgb, ${tone.fg} 65%, var(--wb-rule))`,
            borderLeftWidth: 3,
            borderLeftColor: tone.fg,
            boxShadow:
              themeMode === 'dark'
                ? '0 8px 24px rgba(0, 0, 0, 0.48)'
                : '0 8px 24px rgba(32, 36, 45, 0.14)',
            '& .MuiAlert-icon': {
              color: tone.fg,
              mr: 1,
              py: 0,
              alignItems: 'center',
            },
            '& .MuiAlert-message': {
              py: 0.25,
              fontWeight: 500,
              overflowWrap: 'anywhere',
            },
            '& .MuiAlert-action': {
              pt: 0,
              pl: 1,
              mr: -0.25,
              alignItems: 'center',
            },
          }}
        >
          {toast.message}
        </Alert>
      ) : undefined}
    </Snackbar>
  );
}
