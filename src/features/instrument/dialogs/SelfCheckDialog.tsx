import { useEffect, useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type {
  InstrumentRecord,
  SelfCheckRunResult,
  SelfCheckStepState,
} from '@/contracts';
import { getInstrumentCapabilities } from '@/contracts';
import { getWorkbenchServices } from '@/services';

interface SelfCheckDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  onClose: () => void;
  onRunningChange?: (running: boolean) => void;
  onComplete: (result: SelfCheckRunResult) => void;
}

export function SelfCheckDialog({
  open,
  instrument,
  onClose,
  onRunningChange,
  onComplete,
}: SelfCheckDialogProps) {
  const { t } = useTranslation('instrument');
  const titleId = useId();
  const abortRef = useRef<AbortController | null>(null);
  const onRunningRef = useRef(onRunningChange);
  onRunningRef.current = onRunningChange;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const finalizedRef = useRef(false);

  const [steps, setSteps] = useState<SelfCheckStepState[]>([]);
  const [result, setResult] = useState<SelfCheckRunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [aborting, setAborting] = useState(false);

  useEffect(() => {
    if (!open || !instrument) return;

    const initialSteps: SelfCheckStepState[] = getInstrumentCapabilities(
      instrument.subType
    ).selfCheckSteps.map((s) => ({
      key: s.key,
      label: s.label,
      status: 'waiting',
    }));

    const controller = new AbortController();
    abortRef.current = controller;
    finalizedRef.current = false;
    setSteps(initialSteps);
    setResult(null);
    setRunning(true);
    setAborting(false);
    onRunningRef.current?.(true);

    let active = true;
    const finalizeOnce = (finalRes: SelfCheckRunResult) => {
      if (finalizedRef.current) return;
      finalizedRef.current = true;
      onCompleteRef.current(finalRes);
    };

    void getWorkbenchServices()
      .instruments.runSelfCheck(instrument.id, {
        signal: controller.signal,
        onStep: (nextSteps) => {
          if (active) setSteps(nextSteps);
        },
      })
      .then((res) => {
        if (!active) return;
        if (res.steps.length > 0) setSteps(res.steps);
        setResult(res);
        finalizeOnce(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        const failRes: SelfCheckRunResult = {
          ok: false,
          simulated: getWorkbenchServices().mode === 'local',
          steps: initialSteps,
          summary: t('dialogs.selfCheck.failedSummary'),
          error: err instanceof Error ? err.message : t('dialogs.selfCheck.unexpectedError'),
        };
        setResult(failRes);
        finalizeOnce(failRes);
      })
      .finally(() => {
        if (active) {
          setRunning(false);
          setAborting(false);
          onRunningRef.current?.(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
      onRunningRef.current?.(false);
    };
  }, [open, instrument, t]);

  const handleAbort = () => {
    setAborting(true);
    abortRef.current?.abort();
  };

  const renderStatus = (status: SelfCheckStepState['status']) => {
    switch (status) {
      case 'pass':
        return (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'var(--wb-good)' }}>
            <CheckCircle2 size={14} aria-hidden="true" />
            <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 500 }}>
              {t('dialogs.selfCheck.status.pass')}
            </Typography>
          </Stack>
        );
      case 'warning':
        return (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'var(--wb-warning)' }}>
            <AlertTriangle size={14} aria-hidden="true" />
            <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 500 }}>
              {t('dialogs.selfCheck.status.warning')}
            </Typography>
          </Stack>
        );
      case 'fail':
        return (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'var(--wb-danger)' }}>
            <XCircle size={14} aria-hidden="true" />
            <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 500 }}>
              {t('dialogs.selfCheck.status.fail')}
            </Typography>
          </Stack>
        );
      case 'testing':
        return (
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', color: 'var(--wb-info)' }}>
            <CircularProgress size={12} color="inherit" />
            <Typography variant="body2" sx={{ color: 'inherit', fontWeight: 500 }}>
              {t('dialogs.selfCheck.status.testing')}
            </Typography>
          </Stack>
        );
      default:
        return (
          <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', color: 'var(--wb-muted)' }}>
            <Clock size={14} aria-hidden="true" />
            <Typography variant="body2" sx={{ color: 'inherit' }}>
              {t('dialogs.selfCheck.status.waiting')}
            </Typography>
          </Stack>
        );
    }
  };

  const isSimulated = result?.simulated ?? getWorkbenchServices().mode === 'local';

  return (
    <Dialog
      open={open}
      onClose={running ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId} sx={{ py: 1.5 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <ShieldAlert size={16} aria-hidden="true" />
          <span>{t('dialogs.selfCheck.title')}</span>
          {isSimulated && (
            <span className="wb-pill" style={{ marginLeft: 'auto' }}>
              {t('dialogs.selfCheck.simulated')}
            </span>
          )}
        </Stack>
        {instrument && (
          <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ display: 'block', mt: 0.25 }}>
            {instrument.displayName} · {instrument.subType} · {instrument.serialNumber || t('common.unverified')}
          </Typography>
        )}
      </DialogTitle>

      <DialogContent dividers>
        <Stack spacing={1}>
          {steps.map((step, index) => (
            <Box
              key={step.key}
              sx={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                px: 1.25,
                py: 0.75,
                borderRadius: 'var(--wb-radius)',
                border: '1px solid var(--wb-rule)',
                bgcolor: step.status === 'testing' ? 'var(--wb-selection)' : 'var(--wb-surface)',
              }}
            >
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Typography variant="caption" className="tabular-nums" color="text.secondary">
                  {String(index + 1).padStart(2, '0')}
                </Typography>
                <Typography variant="body2" sx={{ fontWeight: step.status === 'testing' ? 600 : 400 }}>
                  {step.label}
                </Typography>
              </Stack>
              {renderStatus(step.status)}
            </Box>
          ))}
        </Stack>

        {result && (
          <Alert
            severity={result.ok ? 'success' : result.aborted ? 'warning' : 'error'}
            sx={{ mt: 1.5 }}
          >
            {result.ok
              ? result.summary
              : result.error ?? result.summary}
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.25 }}>
        {running ? (
          <Button
            variant="outlined"
            color="inherit"
            disabled={aborting || !isSimulated}
            onClick={handleAbort}
          >
            {aborting
              ? t('dialogs.selfCheck.aborting')
              : isSimulated
                ? t('dialogs.selfCheck.abort')
                : t('dialogs.selfCheck.awaitingInstrument')}
          </Button>
        ) : (
          <Button variant="contained" disabled={!result} onClick={onClose}>
            {t('common.ok')}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
