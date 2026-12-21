import { useEffect, useId, useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Typography,
} from '@mui/material';
import { ClipboardCheck, Play, Star } from 'lucide-react';
import type { InstrumentIpvSetup, InstrumentRecord } from '@/contracts';
import { FormField, FormSelect } from '@/components/form';
import { InstrumentIpvBadge } from '../InstrumentBadges';

interface InstrumentIpvDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  setups: InstrumentIpvSetup[];
  canPerform?: boolean;
  onClose: () => void;
  onSetDefault: (setupName: string | null) => Promise<void>;
  onRequestPerform: (setupName: string) => void;
}

export function InstrumentIpvDialog({
  open,
  instrument,
  setups,
  canPerform = true,
  onClose,
  onSetDefault,
  onRequestPerform,
}: InstrumentIpvDialogProps) {
  const titleId = useId();
  const [selectedName, setSelectedName] = useState<string>('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !instrument) return;
    setSelectedName(instrument.defaultIpvName ?? setups[0]?.name ?? '');
  }, [open, instrument, setups]);

  if (!instrument) return null;

  const isSelectedDefault = Boolean(selectedName && instrument.defaultIpvName === selectedName);
  const selectedSetup = setups.find((s) => s.name === selectedName);

  return (
    <Dialog
      open={open}
      onClose={saving ? undefined : onClose}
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
          <InstrumentIpvBadge status={instrument.ipvStatus} />
        </Stack>

        <FormField
          label="IPV Setup"
          meta={isSelectedDefault ? 'Default' : undefined}
        >
          <FormSelect<string>
            value={selectedName}
            disabled={saving || setups.length === 0}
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
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.25, justifyContent: 'space-between' }}>
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<Star size={14} />}
          disabled={saving || !selectedName}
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
          <Button variant="outlined" color="inherit" disabled={saving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="contained"
            startIcon={<Play size={14} />}
            disabled={saving || !selectedName || !canPerform}
            onClick={() => {
              onClose();
              onRequestPerform(selectedName);
            }}
          >
            Perform (ES)
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
