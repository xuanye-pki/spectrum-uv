import { useEffect, useId, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { ClipboardCheck, Play, Save, Star, Trash2 } from 'lucide-react';
import type { InstrumentIpvSetup, InstrumentRecord } from '@/contracts';
import type { PendingIpvResult } from '@/store/types';
import { FormField, FormSelect } from '@/components/form';
import { InstrumentIpvBadge } from '../InstrumentBadges';

interface InstrumentIpvDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  setups: InstrumentIpvSetup[];
  pendingResult: PendingIpvResult | null;
  currentSessionId?: number;
  canPerform?: boolean;
  onClose: () => void;
  onSetDefault: (setupName: string | null) => Promise<void>;
  onPerform: (setupName: string) => Promise<{
    ok: boolean;
    performId?: string;
    status?: InstrumentRecord['ipvStatus'];
    error?: string;
  }>;
  onRequestSaveResult: (
    performId: string,
    setupName: string,
    status: InstrumentRecord['ipvStatus'],
    runSessionId: number
  ) => void;
  onDiscardPending: () => void;
}

export function InstrumentIpvDialog({
  open,
  instrument,
  setups,
  pendingResult,
  currentSessionId,
  canPerform = true,
  onClose,
  onSetDefault,
  onPerform,
  onRequestSaveResult,
  onDiscardPending,
}: InstrumentIpvDialogProps) {
  const titleId = useId();
  const [selectedName, setSelectedName] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [performing, setPerforming] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    if (!open || !instrument) return;
    setSelectedName(pendingResult?.setupName ?? instrument.defaultIpvName ?? setups[0]?.name ?? '');
    setPerforming(false);
    setConfirmDiscard(false);
  }, [open, instrument?.id, pendingResult?.performId, setups]);

  if (!instrument) return null;

  const isSelectedDefault = Boolean(selectedName && instrument.defaultIpvName === selectedName);
  const selectedSetup = setups.find((s) => s.name === selectedName);
  const isSavingPending = Boolean(pendingResult?.saving);
  const sessionExpired = Boolean(
    pendingResult &&
      currentSessionId !== undefined &&
      pendingResult.sessionId !== currentSessionId
  );
  const busy = saving || performing || isSavingPending;

  return (
    <Dialog
      open={open}
      onClose={saving || performing ? undefined : onClose}
      fullWidth
      maxWidth="xs"
      aria-labelledby={titleId}
    >
      <DialogTitle id={titleId} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1.5 }}>
        <ClipboardCheck size={16} aria-hidden="true" />
        <span>Instrument Performance Verification (IPV)</span>
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {instrument.displayName}
          </Typography>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              Last Saved
            </Typography>
            <InstrumentIpvBadge status={instrument.ipvStatus} />
          </Stack>
        </Stack>

        <FormField
          label="IPV Setup"
          meta={isSelectedDefault ? 'Default' : undefined}
        >
          <FormSelect<string>
            value={selectedName}
            disabled={busy || setups.length === 0 || pendingResult !== null}
            options={setups.map((s) => ({
              value: s.name,
              label: `${s.name} (${s.standard})`,
            }))}
            onChange={setSelectedName}
          />
        </FormField>

        {selectedSetup && (
          <Typography variant="caption" color="text.secondary">
            Standard: {selectedSetup.standard} · Re-qualification interval: {selectedSetup.intervalDays} days
          </Typography>
        )}

        {pendingResult && (
          <Alert
            severity={
              isSavingPending
                ? 'info'
                : sessionExpired
                  ? 'warning'
                  : pendingResult.status === 'Pass'
                    ? 'success'
                    : pendingResult.status === 'Fail'
                      ? 'error'
                      : 'warning'
            }
          >
            {isSavingPending ? (
              <>
                Saving verified result: <strong>{pendingResult.status}</strong> ({pendingResult.performId})…
              </>
            ) : sessionExpired ? (
              <>
                Latest Run: <strong>{pendingResult.status}</strong> ({pendingResult.performId}) — connection session
                changed. Discard and re-run IPV before signing.
              </>
            ) : (
              <>
                Latest Run: <strong>{pendingResult.status}</strong> ({pendingResult.performId}) · Pending Signature.
              </>
            )}
          </Alert>
        )}

        {pendingResult && !isSavingPending && confirmDiscard && (
          <Alert
            severity="warning"
            action={
              <Stack direction="row" spacing={0.5}>
                <Button size="small" color="inherit" onClick={() => setConfirmDiscard(false)}>
                  Keep
                </Button>
                <Button
                  size="small"
                  color="error"
                  variant="contained"
                  onClick={() => {
                    setConfirmDiscard(false);
                    onDiscardPending();
                  }}
                >
                  Confirm Discard
                </Button>
              </Stack>
            }
          >
            Discard unsigned result ({pendingResult.performId})? This will be logged in Audit Trail.
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.25, justifyContent: 'space-between' }}>
        {pendingResult ? (
          <Button
            variant="outlined"
            color="error"
            startIcon={<Trash2 size={14} />}
            disabled={busy || confirmDiscard}
            onClick={() => setConfirmDiscard(true)}
          >
            Discard Result
          </Button>
        ) : (
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<Star size={14} />}
            disabled={busy || !selectedName}
            onClick={async () => {
              setSaving(true);
              try {
                await onSetDefault(isSelectedDefault ? null : selectedName);
              } finally {
                setSaving(false);
              }
            }}
          >
            {isSelectedDefault ? 'Clear Default' : 'Set Default'}
          </Button>
        )}

        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="inherit" disabled={saving || performing} onClick={onClose}>
            {pendingResult ? 'Close' : 'Cancel'}
          </Button>
          {pendingResult ? (
            <Button
              variant="contained"
              startIcon={<Save size={14} />}
              disabled={busy || !canPerform || sessionExpired}
              onClick={() => {
                const res = pendingResult;
                onClose();
                onRequestSaveResult(res.performId, res.setupName, res.status, res.sessionId);
              }}
            >
              {isSavingPending ? 'Saving…' : 'Save Results (ES)'}
            </Button>
          ) : (
            <Button
              variant="contained"
              startIcon={<Play size={14} />}
              disabled={busy || !selectedName || !canPerform}
              onClick={async () => {
                setPerforming(true);
                try {
                  await onPerform(selectedName);
                } finally {
                  setPerforming(false);
                }
              }}
            >
              {performing ? 'Running…' : 'Perform'}
            </Button>
          )}
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
