import { useEffect, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { Power, Sliders } from 'lucide-react';
import type {
  PeltierControlSetting,
  PeltierTelemetrySnapshot,
  TemperatureMonitorChannel,
} from '@/contracts';
import {
  FormCardGrid,
  FormField,
  FormInput,
  FormSectionCard,
  FormSelect,
} from '@/components/form';

interface PeltierControlSectionProps {
  setting: PeltierControlSetting;
  telemetry: PeltierTelemetrySnapshot | null;
  interlocked?: boolean;
  onApplySetting: (setting: PeltierControlSetting) => Promise<void>;
  onTogglePower: (on: boolean, pendingSetting?: PeltierControlSetting) => Promise<void>;
  onApplyProbeOffset: (probe: 1 | 2, offsetC: number) => Promise<void>;
  onAutoTune: () => Promise<void>;
}

const MONITOR_CHANNELS: TemperatureMonitorChannel[] = ['Block', 'Probe 1', 'Probe 2'];

export function PeltierControlSection({
  setting,
  telemetry,
  interlocked = false,
  onApplySetting,
  onTogglePower,
  onApplyProbeOffset,
  onAutoTune,
}: PeltierControlSectionProps) {
  const { t } = useTranslation('instrument');
  const idPrefix = useId();

  const validateRange = (raw: string, min: number, max: number, unit: string): { value: number | null; error?: string } => {
    const trimmed = raw.trim();
    if (!trimmed) return { value: null, error: t('common.required') };
    const num = Number(trimmed);
    if (!Number.isFinite(num)) return { value: null, error: t('common.invalidNumber') };
    if (num < min || num > max) return { value: null, error: t('common.rangeToUnits', { min, max, unit }) };
    return { value: num };
  };

  const monitorOptions = useMemo(
    () => MONITOR_CHANNELS.map((value) => ({ value, label: t(`peltier.monitorOptions.${value}`) })),
    [t]
  );
  const [draft, setDraft] = useState<PeltierControlSetting>(setting);
  const [targetTempText, setTargetTempText] = useState(String(setting.targetTempC));
  const [errorRangeText, setErrorRangeText] = useState(String(setting.errorRangeC));
  const [probe1Text, setProbe1Text] = useState(String(setting.probe1OffsetC));
  const [probe2Text, setProbe2Text] = useState(String(setting.probe2OffsetC));
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setDraft(setting);
    setTargetTempText(String(setting.targetTempC));
    setErrorRangeText(String(setting.errorRangeC));
    setProbe1Text(String(setting.probe1OffsetC));
    setProbe2Text(String(setting.probe2OffsetC));
  }, [setting]);

  const targetCheck = validateRange(targetTempText, -5, 100, '°C');
  const rangeCheck = validateRange(errorRangeText, 0, 1, '°C');
  const probe1Check = validateRange(probe1Text, -5, 5, '°C');
  const probe2Check = validateRange(probe2Text, -5, 5, '°C');
  const hasSetpointError = Boolean(targetCheck.error || rangeCheck.error);

  const locked = draft.isPeltierOn || busy || interlocked;

  const handleTogglePower = async () => {
    if (!draft.isPeltierOn && hasSetpointError) return;
    setBusy(true);
    try {
      await onTogglePower(!draft.isPeltierOn, {
        ...draft,
        targetTempC: targetCheck.value ?? draft.targetTempC,
        errorRangeC: rangeCheck.value ?? draft.errorRangeC,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleProbeToggle = async (
    field: 'isBlockOn' | 'isProbe1On' | 'isProbe2On',
    checked: boolean
  ) => {
    const next = { ...draft, [field]: checked };
    setDraft(next);
    await onApplySetting(next);
  };

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Box component="i" className={`wb-dot ${draft.isPeltierOn ? 'good' : ''}`} />
          <Typography variant="body2" sx={{ fontWeight: 600 }}>
            {telemetry?.controllerKind ?? 'PTCK'} · {draft.isPeltierOn ? t('peltier.controlling') : t('peltier.standby')}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<Sliders size={14} />}
            disabled={locked}
            onClick={() => void onAutoTune()}
          >
            {t('peltier.autoTune')}
          </Button>
          <Button
            size="small"
            variant="contained"
            color={draft.isPeltierOn ? 'error' : 'primary'}
            startIcon={<Power size={14} />}
            disabled={busy || interlocked || (!draft.isPeltierOn && hasSetpointError)}
            onClick={() => void handleTogglePower()}
          >
            {draft.isPeltierOn ? t('peltier.peltierOff') : t('peltier.peltierOn')}
          </Button>
        </Stack>
      </Stack>

      <Box sx={{ containerType: 'inline-size', width: '100%' }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1fr)',
            gap: 1.5,
            '@container (min-width: 480px)': {
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            },
          }}
        >
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'var(--wb-surface)', borderColor: 'var(--wb-rule)' }}>
            <Typography variant="caption" color="text.secondary">{t('peltier.blockTemperature')}</Typography>
            <Typography variant="h2" className="tabular-nums" sx={{ mt: 0.25 }}>
              {draft.isBlockOn && telemetry?.blockTempC !== null && telemetry?.blockTempC !== undefined
                ? `${telemetry.blockTempC.toFixed(2)} °C`
                : '—'}
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'var(--wb-surface)', borderColor: 'var(--wb-rule)' }}>
            <Typography variant="caption" color="text.secondary">{t('peltier.probe1')}</Typography>
            <Typography variant="h2" className="tabular-nums" sx={{ mt: 0.25 }}>
              {draft.isProbe1On && telemetry?.probe1TempC !== null && telemetry?.probe1TempC !== undefined
                ? `${telemetry.probe1TempC.toFixed(2)} °C`
                : '—'}
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 1.5, bgcolor: 'var(--wb-surface)', borderColor: 'var(--wb-rule)' }}>
            <Typography variant="caption" color="text.secondary">{t('peltier.probe2')}</Typography>
            <Typography variant="h2" className="tabular-nums" sx={{ mt: 0.25 }}>
              {draft.isProbe2On && telemetry?.probe2TempC !== null && telemetry?.probe2TempC !== undefined
                ? `${telemetry.probe2TempC.toFixed(2)} °C`
                : '—'}
            </Typography>
          </Paper>
        </Box>
      </Box>

      <FormCardGrid>
        <FormSectionCard
          step={1}
          title={t('peltier.temperatureSetpoint')}
          meta={draft.isPeltierOn ? t('peltier.lockedWhileControlling') : undefined}
        >
          <FormField
            label={t('peltier.targetTemperature')}
            htmlFor={`${idPrefix}-target-temp`}
            required
            error={targetCheck.error}
            hint={t('common.rangeToUnits', { min: -5, max: 100, unit: '°C' })}
          >
            <FormInput
              id={`${idPrefix}-target-temp`}
              type="number"
              unit="°C"
              min={-5}
              max={100}
              step={0.1}
              error={Boolean(targetCheck.error)}
              disabled={locked}
              value={targetTempText}
              onChange={(e) => setTargetTempText(e.target.value)}
            />
          </FormField>

          <FormField
            label={t('peltier.errorRange')}
            htmlFor={`${idPrefix}-error-range`}
            required
            error={rangeCheck.error}
            hint={t('common.rangeToUnits', { min: 0, max: 1, unit: '°C' })}
          >
            <FormInput
              id={`${idPrefix}-error-range`}
              type="number"
              unit="°C"
              min={0}
              max={1}
              step={0.05}
              error={Boolean(rangeCheck.error)}
              disabled={locked}
              value={errorRangeText}
              onChange={(e) => setErrorRangeText(e.target.value)}
            />
          </FormField>

          <FormField label={t('peltier.monitorChannel')} htmlFor={`${idPrefix}-monitor`}>
            <FormSelect<TemperatureMonitorChannel>
              id={`${idPrefix}-monitor`}
              value={draft.monitor}
              disabled={locked}
              options={monitorOptions}
              onChange={(val) => setDraft((prev) => ({ ...prev, monitor: val }))}
            />
          </FormField>
        </FormSectionCard>

        <FormSectionCard step={2} title={t('peltier.displayChannelsAndOffsets')}>
          <Stack direction="row" spacing={2} sx={{ flexWrap: 'wrap' }}>
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.isBlockOn}
                  disabled={locked}
                  onChange={(e) => void handleProbeToggle('isBlockOn', e.target.checked)}
                />
              }
              label={t('peltier.block')}
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.isProbe1On}
                  disabled={locked}
                  onChange={(e) => void handleProbeToggle('isProbe1On', e.target.checked)}
                />
              }
              label={t('peltier.probe1')}
            />
            <FormControlLabel
              control={
                <Checkbox
                  size="small"
                  checked={draft.isProbe2On}
                  disabled={locked}
                  onChange={(e) => void handleProbeToggle('isProbe2On', e.target.checked)}
                />
              }
              label={t('peltier.probe2')}
            />
          </Stack>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
            <FormField
              label={t('peltier.probe1Offset')}
              htmlFor={`${idPrefix}-probe1`}
              error={probe1Check.error}
              hint={t('common.rangeToUnits', { min: -5, max: 5, unit: '°C' })}
            >
              <FormInput
                id={`${idPrefix}-probe1`}
                type="number"
                unit="°C"
                min={-5}
                max={5}
                step={0.1}
                error={Boolean(probe1Check.error)}
                disabled={locked}
                value={probe1Text}
                onChange={(e) => setProbe1Text(e.target.value)}
              />
            </FormField>
            <Button
              size="small"
              variant="outlined"
              disabled={locked || Boolean(probe1Check.error)}
              onClick={() => probe1Check.value !== null && void onApplyProbeOffset(1, probe1Check.value)}
            >
              {t('common.apply')}
            </Button>
          </Box>

          <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
            <FormField
              label={t('peltier.probe2Offset')}
              htmlFor={`${idPrefix}-probe2`}
              error={probe2Check.error}
              hint={t('common.rangeToUnits', { min: -5, max: 5, unit: '°C' })}
            >
              <FormInput
                id={`${idPrefix}-probe2`}
                type="number"
                unit="°C"
                min={-5}
                max={5}
                step={0.1}
                error={Boolean(probe2Check.error)}
                disabled={locked}
                value={probe2Text}
                onChange={(e) => setProbe2Text(e.target.value)}
              />
            </FormField>
            <Button
              size="small"
              variant="outlined"
              disabled={locked || Boolean(probe2Check.error)}
              onClick={() => probe2Check.value !== null && void onApplyProbeOffset(2, probe2Check.value)}
            >
              {t('common.apply')}
            </Button>
          </Box>
        </FormSectionCard>
      </FormCardGrid>
    </Stack>
  );
}
