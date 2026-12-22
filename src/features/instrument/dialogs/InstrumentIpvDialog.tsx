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
import { ClipboardCheck, Play, Save, Star } from 'lucide-react';
import type { InstrumentIpvSetup, InstrumentRecord } from '@/contracts';
import { FormField, FormSelect } from '@/components/form';
import { InstrumentIpvBadge } from '../InstrumentBadges';

interface PendingIpvResult {
  performId: string;
  setupName: string;
  status: InstrumentRecord['ipvStatus'];
}

interface InstrumentIpvDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  setups: InstrumentIpvSetup[];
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
    status: InstrumentRecord['ipvStatus']
  ) => void;
}

export function InstrumentIpvDialog({
  open,
  instrument,
  setups,
  canPerform = true,
  onClose,
  onSetDefault,
  onPerform,
  onRequestSaveResult,
}: InstrumentIpvDialogProps) {
  const titleId = useId();
  const [selectedName, setSelectedName] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [performing, setPerforming] = useState(false);
  const [pendingResult, setPendingResult] = useState<PendingIpvResult | null>(null);

  useEffect(() => {
    if (!open || !instrument) return;
    setSelectedName(instrument.defaultIpvName ?? setups[0]?.name ?? '');
    setPendingResult(null);
    setPerforming(false);
  }, [open, instrument?.id, setups]);

  if (!instrument) return null;

  const isSelectedDefault = Boolean(selectedName && instrument.defaultIpvName === selectedName);
  const selectedSetup = setups.find((s) => s.name === selectedName);
  const busy = saving || performing;

  return (
    <Dialog
      open={open}
      onClose={busy ? undefined : onClose}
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
          <InstrumentIpvBadge status={pendingResult?.status ?? instrument.ipvStatus} />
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
              pendingResult.status === 'Pass'
                ? 'success'
                : pendingResult.status === 'Fail'
                  ? 'error'
                  : 'warning'
            }
          >
            Result: <strong>{pendingResult.status}</strong> ({pendingResult.performId}). Sign to save verified results.
          </Alert>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.25, justifyContent: 'space-between' }}>
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<Star size={14} />}
          disabled={busy || !selectedName || pendingResult !== null}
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

        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="inherit" disabled={busy} onClick={onClose}>
            {pendingResult ? 'Close' : 'Cancel'}
          </Button>
          {pendingResult ? (
            <Button
              variant="contained"
              startIcon={<Save size={14} />}
              disabled={busy || !canPerform}
              onClick={() => {
                const res = pendingResult;
                onClose();
                onRequestSaveResult(res.performId, res.setupName, res.status);
              }}
            >
              Save Results (ES)
            </Button>
          ) : (
            <Button
              variant="contained"
              startIcon={<Play size={14} />}
              disabled={busy || !selectedName || !canPerform}
              onClick={async () => {
                setPerforming(true);
                try {
                  const res = await onPerform(selectedName);
                  if (res.ok && res.performId && res.status) {
                    setPendingResult({
                      performId: res.performId,
                      setupName: selectedName,
                      status: res.status,
                    });
                  }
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
