import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Box, Button, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import { Check, Droplets, Home, MoveRight, Upload } from 'lucide-react';
import type {
  AutoSamplerModelSpec,
  AutosamplerControlSetting,
  InstrumentRecord,
  SipperFlushMode,
} from '@/contracts';
import { getWorkbenchServices } from '@/services';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  FormCardGrid,
  FormField,
  FormInput,
  FormRadioGroup,
  FormSectionCard,
  FormSelect,
  FormSlider,
} from '@/components/form';

interface AutosamplerControlSectionProps {
  instrument: InstrumentRecord;
  setting: AutosamplerControlSetting;
  interlocked?: boolean;
  onUpdateSetting: (setting: AutosamplerControlSetting) => Promise<void>;
  onGotoPosition: (position: number | 'home' | 'rinse') => Promise<void>;
  onSetDepth: (depthMm: number) => Promise<void>;
}

export function AutosamplerControlSection({
  instrument,
  setting,
  interlocked = false,
  onUpdateSetting,
  onGotoPosition,
  onSetDepth,
}: AutosamplerControlSectionProps) {
  const { t } = useTranslation('instrument');
  const idPrefix = useId();
  const notify = useWorkbenchStore((s) => s.notify);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [subTab, setSubTab] = useState<'general' | 'position' | 'depth'>('general');
  const [draft, setDraft] = useState<AutosamplerControlSetting>(setting);
  const [modelSpec, setModelSpec] = useState<AutoSamplerModelSpec | null>(null);
  const [targetPos, setTargetPos] = useState<number>(Math.max(1, setting.position));
  const [depthDraft, setDepthDraft] = useState<number>(setting.probeDepthMm);
  const [busy, setBusy] = useState(false);
  const disabledAll = busy || interlocked;

  useEffect(() => {
    setDraft(setting);
    setTargetPos(Math.max(1, setting.position));
    setDepthDraft(setting.probeDepthMm);
  }, [setting]);

  useEffect(() => {
    let active = true;
    void getWorkbenchServices()
      .trays.getModelSpec(setting.model, instrument.subType)
      .then((spec) => {
        if (active) setModelSpec(spec);
      });
    return () => {
      active = false;
    };
  }, [setting.model, instrument.subType]);

  const trayOptions = useMemo(() => {
    const trays = modelSpec?.trays ?? [];
    if (trays.length === 0) {
      return [{ value: draft.trayName, label: draft.trayName }];
    }
    return trays.map((t) => ({
      value: t.name,
      label: `${t.displayName} (${t.capacity})`,
    }));
  }, [modelSpec, draft.trayName]);

  const maxZ = modelSpec?.maxZ ?? draft.maxProbeDepthMm;
  const activeTray = modelSpec?.trays.find((t) => t.name === draft.trayName);
  const capacity = activeTray?.capacity ?? draft.capacity;

  const handleTrayChange = (trayName: string) => {
    const found = modelSpec?.trays.find((t) => t.name === trayName);
    setDraft((prev) => ({
      ...prev,
      trayName,
      capacity: found?.capacity ?? prev.capacity,
      maxProbeDepthMm: maxZ,
    }));
  };

  const handleCustomTrayUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    const res = await getWorkbenchServices().trays.importCustomTray(setting.model, file.name, text);
    if (!res.ok || !res.tray) {
      notify(res.error ?? t('autosampler.importTrayFailed'), 'error');
      return;
    }
    const updatedSpec = await getWorkbenchServices().trays.getModelSpec(
      setting.model,
      instrument.subType
    );
    setModelSpec(updatedSpec);
    const next: AutosamplerControlSetting = {
      ...draft,
      trayName: res.tray.name,
      capacity: res.tray.capacity,
      maxProbeDepthMm: updatedSpec?.maxZ ?? draft.maxProbeDepthMm,
    };
    setDraft(next);
    await onUpdateSetting(next);
  };

  const quickPositions = useMemo(
    () => Array.from({ length: Math.min(12, capacity) }, (_, i) => i + 1),
    [capacity]
  );

  return (
    <Stack spacing={2}>
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid var(--wb-rule)',
        }}
      >
        <Tabs
          value={subTab}
          onChange={(_, val: 'general' | 'position' | 'depth') => setSubTab(val)}
          sx={{ minHeight: 34 }}
        >
          <Tab value="general" label={t('autosampler.tabGeneral')} sx={{ minHeight: 34 }} />
          <Tab value="position" label={t('autosampler.tabPosition')} sx={{ minHeight: 34 }} />
          <Tab value="depth" label={t('autosampler.tabDepth')} sx={{ minHeight: 34 }} />
        </Tabs>
        <Typography variant="caption" className="tabular-nums" color="text.secondary" sx={{ pr: 1 }}>
          {t('autosampler.statusSummary', {
            model: draft.model,
            tray: draft.trayName,
            pos: setting.position === 0 ? t('autosampler.home') : setting.position,
            depth: setting.probeDepthMm,
          })}
        </Typography>
      </Stack>

      {subTab === 'general' && (
        <Stack spacing={2}>
          <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
            <Button
              size="small"
              variant="contained"
              startIcon={<Check size={14} />}
              disabled={disabledAll}
              onClick={async () => {
                setBusy(true);
                try {
                  await onUpdateSetting({ ...draft, capacity, maxProbeDepthMm: maxZ });
                } finally {
                  setBusy(false);
                }
              }}
            >
              {t('common.apply')}
            </Button>
          </Stack>

          <FormCardGrid>
            <FormSectionCard step={1} title={t('autosampler.generalAndFlush')}>
              <Box sx={{ containerType: 'inline-size', width: '100%' }}>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(0, 1fr)',
                    gap: 1.5,
                    '@container (min-width: 320px)': {
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    },
                  }}
                >
                  <FormField label={t('autosampler.fillTime')} htmlFor={`${idPrefix}-fill`} hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}>
                    <FormInput
                      id={`${idPrefix}-fill`}
                      type="number"
                      unit="s"
                      min={0}
                      max={9999}
                      step={0.1}
                      disabled={disabledAll}
                      value={draft.fillTimeSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) setDraft((prev) => ({ ...prev, fillTimeSec: val }));
                      }}
                    />
                  </FormField>
                  <FormField label={t('autosampler.delayTime')} htmlFor={`${idPrefix}-delay`} hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}>
                    <FormInput
                      id={`${idPrefix}-delay`}
                      type="number"
                      unit="s"
                      min={0}
                      max={9999}
                      step={0.1}
                      disabled={disabledAll}
                      value={draft.delayTimeSec}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!Number.isNaN(val)) setDraft((prev) => ({ ...prev, delayTimeSec: val }));
                      }}
                    />
                  </FormField>
                </Box>
              </Box>

              <FormRadioGroup<SipperFlushMode>
                label={t('autosampler.purgeMode')}
                value={draft.flushMode}
                disabled={disabledAll}
                options={[
                  { value: 'flush', label: t('autosampler.flush') },
                  { value: 'sampleReturn', label: t('autosampler.sampleReturn') },
                ]}
                onChange={(val) => setDraft((prev) => ({ ...prev, flushMode: val }))}
              />

              <FormField label={t('autosampler.purgeTime')} htmlFor={`${idPrefix}-purge`} hint={t('common.rangeUnits', { min: 0, max: 9999, unit: 's' })}>
                <FormInput
                  id={`${idPrefix}-purge`}
                  type="number"
                  unit="s"
                  min={0}
                  max={9999}
                  step={0.1}
                  disabled={disabledAll}
                  value={draft.flushTimeSec}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) setDraft((prev) => ({ ...prev, flushTimeSec: val }));
                  }}
                />
              </FormField>
            </FormSectionCard>

            <FormSectionCard step={2} title={t('autosampler.trayLayout')} meta={t('autosampler.positionsCount', { count: capacity })}>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
                <FormField label={t('autosampler.activeTray')} htmlFor={`${idPrefix}-tray`}>
                  <FormSelect<string>
                    id={`${idPrefix}-tray`}
                    value={draft.trayName}
                    disabled={disabledAll}
                    options={trayOptions}
                    onChange={handleTrayChange}
                  />
                </FormField>
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<Upload size={14} />}
                  disabled={disabledAll}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {t('autosampler.importTray')}
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".tray,.csv,.txt"
                  style={{ display: 'none' }}
                  onChange={(e) => void handleCustomTrayUpload(e)}
                />
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 1 }}>
                <Paper variant="outlined" sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                  <Typography variant="caption" color="text.secondary">{t('autosampler.model')}</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{draft.model}</Typography>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                  <Typography variant="caption" color="text.secondary">{t('autosampler.capacity')}</Typography>
                  <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                    {t('autosampler.vialsCount', { count: capacity })}
                  </Typography>
                </Paper>
                <Paper variant="outlined" sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                  <Typography variant="caption" color="text.secondary">{t('autosampler.maxZDepth')}</Typography>
                  <Typography variant="body2" className="tabular-nums" sx={{ fontWeight: 600 }}>
                    {maxZ} mm
                  </Typography>
                </Paper>
              </Box>
            </FormSectionCard>
          </FormCardGrid>
        </Stack>
      )}

      {subTab === 'position' && (
        <FormCardGrid>
          <FormSectionCard
            step={1}
            title={t('autosampler.tabPosition')}
            meta={t('autosampler.activeMeta', {
              value: setting.position === 0 ? t('autosampler.home') : t('autosampler.posValue', { pos: setting.position }),
            })}
          >
            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
              <FormField label={t('autosampler.vialPosition')} htmlFor={`${idPrefix}-vial`} hint={`1–${capacity}`}>
                <FormInput
                  id={`${idPrefix}-vial`}
                  type="number"
                  min={1}
                  max={capacity}
                  step={1}
                  disabled={disabledAll}
                  value={targetPos}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) setTargetPos(val);
                  }}
                />
              </FormField>
              <Button
                size="small"
                variant="contained"
                startIcon={<MoveRight size={14} />}
                disabled={disabledAll || targetPos < 1 || targetPos > capacity}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onGotoPosition(targetPos);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('autosampler.move')}
              </Button>
            </Box>

            <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
              {quickPositions.map((pos) => (
                <Button
                  key={pos}
                  size="small"
                  variant={setting.position === pos ? 'contained' : 'outlined'}
                  color={setting.position === pos ? 'primary' : 'inherit'}
                  disabled={busy}
                  className="tabular-nums"
                  sx={{ minWidth: 44 }}
                  onClick={async () => {
                    setTargetPos(pos);
                    setBusy(true);
                    try {
                      await onGotoPosition(pos);
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  {pos}
                </Button>
              ))}
            </Stack>

            <Stack direction="row" spacing={1}>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<Home size={14} />}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onGotoPosition('home');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('autosampler.home')}
              </Button>
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<Droplets size={14} />}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onGotoPosition('rinse');
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('autosampler.rinseStation')}
              </Button>
            </Stack>
          </FormSectionCard>
        </FormCardGrid>
      )}

      {subTab === 'depth' && (
        <FormCardGrid>
          <FormSectionCard
            step={1}
            title={t('autosampler.probeDepth')}
            meta={t('autosampler.activeDepthMeta', { depth: setting.probeDepthMm, max: maxZ })}
          >
            <FormSlider
              label={t('autosampler.zAxisProbeDepth')}
              value={depthDraft}
              valueText={`${depthDraft} mm`}
              min={0}
              max={maxZ}
              step={1}
              disabled={busy}
              onChange={setDepthDraft}
            />

            <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 1, alignItems: 'end' }}>
              <FormField label={t('autosampler.targetDepth')} htmlFor={`${idPrefix}-depth`} hint={t('common.rangeUnits', { min: 0, max: maxZ, unit: 'mm' })}>
                <FormInput
                  id={`${idPrefix}-depth`}
                  type="number"
                  unit="mm"
                  min={0}
                  max={maxZ}
                  step={1}
                  disabled={disabledAll}
                  value={depthDraft}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (!Number.isNaN(val)) setDepthDraft(Math.min(maxZ, Math.max(0, val)));
                  }}
                />
              </FormField>
              <Button
                size="small"
                variant="contained"
                startIcon={<Check size={14} />}
                disabled={disabledAll || depthDraft < 0 || depthDraft > maxZ}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onSetDepth(depthDraft);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t('autosampler.applyDepth')}
              </Button>
            </Box>
          </FormSectionCard>
        </FormCardGrid>
      )}
    </Stack>
  );
}
