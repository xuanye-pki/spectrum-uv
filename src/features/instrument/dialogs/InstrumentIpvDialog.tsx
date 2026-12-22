import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['instrument', 'common']);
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
        <span>{t('instrument:dialogs.ipv.title')}</span>
      </DialogTitle>

      <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {instrument.displayName}
          </Typography>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Typography variant="caption" color="text.secondary">
              {t('instrument:dialogs.ipv.lastSaved')}
            </Typography>
            <InstrumentIpvBadge status={instrument.ipvStatus} />
          </Stack>
        </Stack>

        <FormField
          label={t('instrument:dialogs.ipv.setupLabel')}
          meta={isSelectedDefault ? t('instrument:common.default') : undefined}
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
            {t('instrument:dialogs.ipv.setupMeta', { standard: selectedSetup.standard, days: selectedSetup.intervalDays })}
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
                {t('instrument:dialogs.ipv.savingPrefix')}
                <strong>{pendingResult.status}</strong>
                {t('instrument:dialogs.ipv.savingSuffix', { performId: pendingResult.performId })}
              </>
            ) : sessionExpired ? (
              <>
                {t('instrument:dialogs.ipv.expiredPrefix')}
                <strong>{pendingResult.status}</strong>
                {t('instrument:dialogs.ipv.expiredSuffix', { performId: pendingResult.performId })}
              </>
            ) : (
              <>
                {t('instrument:dialogs.ipv.pendingPrefix')}
                <strong>{pendingResult.status}</strong>
                {t('instrument:dialogs.ipv.pendingSuffix', { performId: pendingResult.performId })}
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
                  {t('instrument:dialogs.ipv.keep')}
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
                  {t('instrument:dialogs.ipv.confirmDiscard')}
                </Button>
              </Stack>
            }
          >
            {t('instrument:dialogs.ipv.discardPrompt', { performId: pendingResult.performId })}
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
            {t('instrument:dialogs.ipv.discardResult')}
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
            {isSelectedDefault ? t('instrument:actions.clearDefault') : t('instrument:actions.setDefault')}
          </Button>
        )}

        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="inherit" disabled={saving || performing} onClick={onClose}>
            {pendingResult ? t('common:actions.close') : t('common:actions.cancel')}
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
              {isSavingPending ? t('instrument:dialogs.ipv.savingButton') : t('instrument:dialogs.ipv.saveResultsEs')}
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
              {performing ? t('instrument:dialogs.ipv.runningButton') : t('instrument:dialogs.ipv.perform')}
            </Button>
          )}
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
