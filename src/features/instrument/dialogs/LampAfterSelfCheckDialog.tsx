import { useEffect, useId, useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from '@mui/material';
import { Lightbulb } from 'lucide-react';
import type { InstrumentRecord, LampAfterSelfCheckSetting } from '@/contracts';
import { FormSwitchRow } from '@/components/form';

interface LampAfterSelfCheckDialogProps {
  open: boolean;
  instrument: InstrumentRecord | null;
  onClose: () => void;
  onSave: (setting: LampAfterSelfCheckSetting) => Promise<void>;
}

export function LampAfterSelfCheckDialog({
  open,
  instrument,
  onClose,
  onSave,
}: LampAfterSelfCheckDialogProps) {
  const titleId = useId();
  const [uvLamp, setUvLamp] = useState(true);
  const [visLamp, setVisLamp] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !instrument) return;
    setUvLamp(instrument.uvLampAfterSelfCheck);
    setVisLamp(instrument.visibleLampAfterSelfCheck);
  }, [open, instrument]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        uvLampAfterSelfCheck: uvLamp,
        visibleLampAfterSelfCheck: visLamp,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <DialogTitle id={titleId} sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1.5 }}>
        <Lightbulb size={16} aria-hidden="true" />
        <span>Lamp After Self-Check</span>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25}>
          <FormSwitchRow
            label="Deuterium Lamp (UV)"
            checked={uvLamp}
            disabled={saving}
            onChange={setUvLamp}
          />
          <FormSwitchRow
            label="Tungsten Lamp (Vis)"
            checked={visLamp}
            disabled={saving}
            onChange={setVisLamp}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25 }}>
        <Button variant="outlined" color="inherit" disabled={saving} onClick={onClose}>
          Cancel
        </Button>
        <Button variant="contained" disabled={saving} onClick={handleSave}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
