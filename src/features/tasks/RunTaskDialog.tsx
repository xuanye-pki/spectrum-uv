import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { AlertTriangle, Play, Thermometer } from 'lucide-react';
import { FormInput, FormSelect } from '@/components/form';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { getValidationIssuesWithPendingDraft, useWorkbenchStore } from '@/store/useWorkbenchStore';
import { resolveTemperatureContext, routeMethodEquationsToResultTables } from '@/utils/taskResults';

interface RunTaskDialogProps {
  open: boolean;
  onClose: () => void;
  onStarted?: (taskId: number) => void;
}

export function RunTaskDialog({ open, onClose, onStarted }: RunTaskDialogProps) {
  const { t } = useTranslation(['tasks', 'common']);
  const methods = useWorkbenchStore((s) => s.methods);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const equationVarDrafts = useWorkbenchStore((s) => s.equationVarDrafts);
  const runMethodAsTask = useWorkbenchStore((s) => s.runMethodAsTask);
  const notify = useWorkbenchStore((s) => s.notify);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const interlockReason = selfCheckRunning
    ? t('tasks:runDialog.interlockSelfCheck')
    : instrumentStateUnknown
      ? t('tasks:runDialog.interlockUnverified')
      : null;

  const [selectedMethodId, setSelectedMethodId] = useState<number>(methods[0]?.id ?? 0);
  const [taskName, setTaskName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    const validMethod = methods.find((m) => m.id === selectedMethodId) ?? methods[0];
    if (validMethod) {
      setSelectedMethodId(validMethod.id);
      setTaskName(`${validMethod.name}_Run`);
    }
  }, [open, methods, selectedMethodId]);

  const selectedMethod = useMemo(
    () => methods.find((m) => m.id === selectedMethodId) ?? methods[0] ?? null,
    [methods, selectedMethodId]
  );

  const issues = useMemo(
    () =>
      selectedMethod
        ? getValidationIssuesWithPendingDraft(selectedMethod, referenceSpectra, equationVarDrafts)
        : [],
    [selectedMethod, referenceSpectra, equationVarDrafts]
  );

  const tempCtx = useMemo(
    () => (selectedMethod ? resolveTemperatureContext(selectedMethod) : null),
    [selectedMethod]
  );

  const routed = useMemo(
    () => (selectedMethod ? routeMethodEquationsToResultTables(selectedMethod) : null),
    [selectedMethod]
  );

  const handleMethodChange = (nextId: number) => {
    setSelectedMethodId(nextId);
    const nextMethod = methods.find((m) => m.id === nextId);
    if (nextMethod) {
      setTaskName(`${nextMethod.name}_Run`);
    }
  };

  const handleStart = async () => {
    if (!selectedMethod || issues.length > 0 || submitting) return;
    setSubmitting(true);
    try {
      const res = await runMethodAsTask(selectedMethod.id, { taskName: taskName.trim() });
      if (!res.ok || res.taskId === undefined) {
        notify(res.error ?? t('tasks:runDialog.unableToStart'), 'error');
        return;
      }
      notify(
        t('tasks:runDialog.runningToast', {
          name: taskName.trim() || selectedMethod.name,
          instrument: selectedMethod.instrumentSubType,
        }),
        'success'
      );
      onStarted?.(res.taskId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('tasks:runDialog.title')}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <FormSelect<number>
            id="run-task-method"
            label={t('tasks:runDialog.methodLabel')}
            required
            value={selectedMethod?.id ?? 0}
            onChange={(val) => handleMethodChange(Number(val))}
          >
            {methods.map((m) => (
              <MenuItem key={m.id} value={m.id}>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: '100%', justifyContent: 'space-between' }}>
                  <Typography variant="body2" noWrap sx={{ maxWidth: 320 }}>
                    {m.name} (v{m.version})
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {m.instrumentSubType}
                  </Typography>
                </Stack>
              </MenuItem>
            ))}
          </FormSelect>

          <FormInput
            id="run-task-name"
            label={t('tasks:runDialog.taskNameLabel')}
            value={taskName}
            onChange={(e) => setTaskName(e.target.value)}
            placeholder={t('tasks:runDialog.taskNamePlaceholder')}
          />

          {selectedMethod && (
            <Paper
              variant="outlined"
              sx={{
                p: 1.25,
                bgcolor: 'var(--wb-subtle)',
                borderColor: 'var(--wb-rule)',
              }}
            >
              <Stack spacing={1}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <MethodTypeBadge type={selectedMethod.methodType} />
                  <MethodStatusBadge status={selectedMethod.status} />
                  <span className="wb-pill">{selectedMethod.instrumentSubType}</span>
                  <span className="wb-pill tabular-nums">
                    {t('tasks:runDialog.samplesReplicates', {
                      samples: selectedMethod.samples.length,
                      replicates: selectedMethod.tableFormat.replicates,
                    })}
                  </span>
                </Stack>
                <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" className="tabular-nums">
                    {t('tasks:runDialog.routedEquationsLabel')} <strong style={{ color: 'var(--wb-text)' }}>{routed?.all.length ?? 0}</strong>
                  </Typography>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Thermometer size={12} style={{ color: 'var(--wb-muted)' }} aria-hidden="true" />
                    <Typography variant="caption" color="text.secondary" className="tabular-nums">
                      {tempCtx?.enabled
                        ? t('tasks:runDialog.peltierSummary', {
                            kind: tempCtx.controllerKind,
                            temp: tempCtx.targetTempC ?? 25,
                            monitor: tempCtx.monitor,
                          })
                        : t('tasks:runDialog.ambientSummary')}
                    </Typography>
                  </Stack>
                </Stack>
              </Stack>
            </Paper>
          )}

          {interlockReason && (
            <Alert severity="warning" icon={<AlertTriangle size={16} />}>
              {interlockReason}
            </Alert>
          )}

          {issues.length > 0 && (
            <Alert
              severity="error"
              icon={<AlertTriangle size={16} />}
              sx={{
                bgcolor: 'var(--wb-danger-bg)',
                color: 'var(--wb-text)',
                border: '1px solid var(--wb-danger)',
                '& .MuiAlert-icon': { color: 'var(--wb-danger)' },
              }}
            >
              {t('tasks:runDialog.validationError', { count: issues.length })}
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5, bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          variant="contained"
          startIcon={<Play size={14} />}
          disabled={!selectedMethod || issues.length > 0 || submitting || Boolean(interlockReason)}
          onClick={() => void handleStart()}
        >
          {t('tasks:runDialog.startTask')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
