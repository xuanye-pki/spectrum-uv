import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['instrument', 'common']);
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
        <span>{t('instrument:dialogs.lampAfterSelfCheck.title')}</span>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={1.25}>
          <FormSwitchRow
            label={t('instrument:dialogs.lampAfterSelfCheck.uvLamp')}
            checked={uvLamp}
            disabled={saving}
            onChange={setUvLamp}
          />
          <FormSwitchRow
            label={t('instrument:dialogs.lampAfterSelfCheck.visLamp')}
            checked={visLamp}
            disabled={saving}
            onChange={setVisLamp}
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 2, py: 1.25 }}>
        <Button variant="outlined" color="inherit" disabled={saving} onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button variant="contained" disabled={saving} onClick={handleSave}>
          {t('instrument:common.save')}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
