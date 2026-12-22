import { useEffect, useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Stack } from '@mui/material';
import { ArrowDownToLine, RefreshCw } from 'lucide-react';
import type { SipperControlSetting, SipperFlushMode } from '@/contracts';
import {
  FormCardGrid,
  FormField,
  FormInput,
  FormRadioGroup,
  FormSectionCard,
} from '@/components/form';

interface SipperControlSectionProps {
  setting: SipperControlSetting;
  interlocked?: boolean;
  onFill: (setting: SipperControlSetting) => Promise<void>;
  onFlush: (setting: SipperControlSetting) => Promise<void>;
}

export function SipperControlSection({
  setting,
  interlocked = false,
  onFill,
  onFlush,
}: SipperControlSectionProps) {
  const { t } = useTranslation('instrument');
  const idPrefix = useId();

  const validateNumber = (raw: string, min: number, max: number, unit: string): { value: number | null; error?: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { value: null, error: t('common.required') };
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return { value: null, error: t('common.invalidNumber') };
    if (num < min || num > max) return { value: null, error: t('common.rangeUnits', { min, max, unit }) };
    return { value: num };
  };
  const [flushMode, setFlushMode] = useState<SipperFlushMode>(setting.flushMode);
  const [sampleTimeText, setSampleTimeText] = useState(String(setting.sampleTimeSec));
  const [delayTimeText, setDelayTimeText] = useState(String(setting.delayTimeSec));
  const [flushTimeText, setFlushTimeText] = useState(String(setting.flushTimeSec));
  const [pumpSpeedText, setPumpSpeedText] = useState(String(setting.pumpSpeedRpm));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setFlushMode(setting.flushMode);
    setSampleTimeText(String(setting.sampleTimeSec));
    setDelayTimeText(String(setting.delayTimeSec));
    setFlushTimeText(String(setting.flushTimeSec));
    setPumpSpeedText(String(setting.pumpSpeedRpm));
  }, [setting]);

  const sampleCheck = validateNumber(sampleTimeText, 0, 9999, 's');
  const delayCheck = validateNumber(delayTimeText, 0, 9999, 's');
  const flushCheck = validateNumber(flushTimeText, 0, 9999, 's');
  const speedCheck = validateNumber(pumpSpeedText, 0.01, setting.maxPumpSpeedRpm, 'rpm');

  const disabledAll = busy || interlocked;
  const canFill = !disabledAll && !sampleCheck.error && !delayCheck.error && !speedCheck.error;
  const canFlush = !disabledAll && !flushCheck.error && !speedCheck.error;

  const handleAction = async (kind: 'fill' | 'flush') => {
    const payload: SipperControlSetting = {
      sampleTimeSec: sampleCheck.value ?? setting.sampleTimeSec,
      delayTimeSec: delayCheck.value ?? setting.delayTimeSec,
      flushMode,
      flushTimeSec: flushCheck.value ?? setting.flushTimeSec,
      pumpSpeedRpm: speedCheck.value ?? setting.pumpSpeedRpm,
      maxPumpSpeedRpm: setting.maxPumpSpeedRpm,
    };
    setBusy(true);
    try {
      if (kind === 'fill') await onFill(payload);
      else await onFlush(payload);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
        <Button
          size="small"
          variant="contained"
          startIcon={<ArrowDownToLine size={14} />}
          disabled={!canFill}
          onClick={() => void handleAction('fill')}
        >
          {t('sipper.fill')}
        </Button>
        <Button
          size="small"
          variant="outlined"
          startIcon={<RefreshCw size={14} />}
          disabled={!canFlush}
          onClick={() => void handleAction('flush')}
        >
          {flushMode === 'flush' ? t('sipper.flush') : t('sipper.sampleReturn')}
        </Button>
      </Stack>

      <FormCardGrid>
        <FormSectionCard step={1} title={t('sipper.generalSettings')}>
          <FormField
            label={t('sipper.sampleTime')}
            htmlFor={`${idPrefix}-sample-time`}
            required
            error={sampleCheck.error}
            hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}
          >
            <FormInput
              id={`${idPrefix}-sample-time`}
              type="number"
              unit="s"
              min={0}
              max={9999}
              step={0.1}
              error={Boolean(sampleCheck.error)}
              disabled={disabledAll}
              value={sampleTimeText}
              onChange={(e) => setSampleTimeText(e.target.value)}
            />
          </FormField>

          <FormField
            label={t('sipper.delayTime')}
            htmlFor={`${idPrefix}-delay-time`}
            required
            error={delayCheck.error}
            hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}
          >
            <FormInput
              id={`${idPrefix}-delay-time`}
              type="number"
              unit="s"
              min={0}
              max={9999}
              step={0.1}
              error={Boolean(delayCheck.error)}
              disabled={disabledAll}
              value={delayTimeText}
              onChange={(e) => setDelayTimeText(e.target.value)}
            />
          </FormField>
        </FormSectionCard>

        <FormSectionCard step={2} title={t('sipper.flushReturn')}>
          <FormRadioGroup<SipperFlushMode>
            label={t('sipper.mode')}
            value={flushMode}
            disabled={disabledAll}
            options={[
              { value: 'flush', label: t('sipper.flush') },
              { value: 'sampleReturn', label: t('sipper.sampleReturn') },
            ]}
            onChange={setFlushMode}
          />

          <FormField
            label={t('sipper.time')}
            htmlFor={`${idPrefix}-flush-time`}
            required
            error={flushCheck.error}
            hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}
          >
            <FormInput
              id={`${idPrefix}-flush-time`}
              type="number"
              unit="s"
              min={0}
              max={9999}
              step={0.1}
              error={Boolean(flushCheck.error)}
              disabled={disabledAll}
              value={flushTimeText}
              onChange={(e) => setFlushTimeText(e.target.value)}
            />
          </FormField>
        </FormSectionCard>

        <FormSectionCard step={3} title={t('sipper.peristalticPump')}>
          <FormField
            label={t('sipper.pumpSpeed')}
            htmlFor={`${idPrefix}-pump-speed`}
            required
            hint={t('common.rangeUnits', { min: 0.01, max: setting.maxPumpSpeedRpm, unit: 'rpm' })}
            error={speedCheck.error}
          >
            <FormInput
              id={`${idPrefix}-pump-speed`}
              type="number"
              unit="rpm"
              min={0.01}
              max={setting.maxPumpSpeedRpm}
              step={1}
              disabled={disabledAll}
              error={Boolean(speedCheck.error)}
              value={pumpSpeedText}
              onChange={(e) => setPumpSpeedText(e.target.value)}
            />
          </FormField>
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
