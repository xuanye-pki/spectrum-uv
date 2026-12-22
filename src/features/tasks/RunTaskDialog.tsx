import { useEffect, useMemo, useState } from 'react';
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
  const methods = useWorkbenchStore((s) => s.methods);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const equationVarDrafts = useWorkbenchStore((s) => s.equationVarDrafts);
  const runMethodAsTask = useWorkbenchStore((s) => s.runMethodAsTask);
  const notify = useWorkbenchStore((s) => s.notify);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const interlockReason = selfCheckRunning
    ? 'Cannot start acquisition while System Self-Check is running.'
    : instrumentStateUnknown
      ? 'Instrument state is unverified. Reconnect the instrument before starting acquisition.'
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
        notify(res.error ?? 'Unable to start task', 'error');
        return;
      }
      notify(`Running "${taskName.trim() || selectedMethod.name}" on ${selectedMethod.instrumentSubType}`, 'success');
      onStarted?.(res.taskId);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>Run Method</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2} sx={{ pt: 0.5 }}>
          <FormSelect<number>
            id="run-task-method"
            label="Method"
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
            label="Task Name"
            value={taskName}
            onChange={(e) => setTaskName(e.target.value)}
            placeholder="e.g., DNA_Batch_20261219"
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
                    {selectedMethod.samples.length} samples · {selectedMethod.tableFormat.replicates} rep
                  </span>
                </Stack>
                <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
                  <Typography variant="caption" color="text.secondary" className="tabular-nums">
                    Routed equations: <strong style={{ color: 'var(--wb-text)' }}>{routed?.all.length ?? 0}</strong>
                  </Typography>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Thermometer size={12} style={{ color: 'var(--wb-muted)' }} aria-hidden="true" />
                    <Typography variant="caption" color="text.secondary" className="tabular-nums">
                      {tempCtx?.enabled
                        ? `${tempCtx.controllerKind} Peltier (${tempCtx.targetTempC ?? 25} °C · ${tempCtx.monitor})`
                        : 'Ambient (temp columns reserved)'}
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
              {issues.length} validation error(s) must be resolved in the method before running.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5, bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="contained"
          startIcon={<Play size={14} />}
          disabled={!selectedMethod || issues.length > 0 || submitting || Boolean(interlockReason)}
          onClick={() => void handleStart()}
        >
          Start Task
        </Button>
      </DialogActions>
    </Dialog>
  );
}
