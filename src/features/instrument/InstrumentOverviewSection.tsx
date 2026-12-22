import { Box, Button, Paper, Stack, Typography } from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  ArrowLeftRight,
  ClipboardCheck,
  Lightbulb,
  Plug,
  PlugZap,
  Settings,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import type {
  AccessoryTelemetrySnapshot,
  InstrumentAccessoryDescriptor,
  InstrumentRecord,
  PeltierTelemetrySnapshot,
  RealTimeInstrumentTelemetry,
} from '@/contracts';
import { getInstrumentCapabilities } from '@/contracts';
import type { InstrumentControlSection } from '@/store/types';
import { FormSectionCard } from '@/components/form';
import {
  AccessoryIcon,
  InstrumentIpvBadge,
  InstrumentStatusBadge,
  PendingIpvBadge,
  type PendingIpvBadgeState,
} from './InstrumentBadges';

interface InstrumentOverviewSectionProps {
  instrument: InstrumentRecord;
  isConnected: boolean;
  hasOtherConnected: boolean;
  isDefault: boolean;
  pendingIpvState?: PendingIpvBadgeState | null;
  interlocked?: boolean;
  telemetry: RealTimeInstrumentTelemetry;
  peltierTelemetry: PeltierTelemetrySnapshot | null;
  accessoryTelemetry: AccessoryTelemetrySnapshot;
  busy: boolean;
  onConnect: () => void;
  onDisconnect: () => void;
  onSetDefault: () => void;
  onLampAfterSelfCheck: () => void;
  onConfigureIpv: () => void;
  onOpenSection: (section: InstrumentControlSection) => void;
  onEdit: () => void;
}

function getAccessorySectionTarget(
  acc: InstrumentAccessoryDescriptor
): InstrumentControlSection | null {
  switch (acc.type) {
    case 'Peltier':
      return 'peltier';
    case 'CellChanger':
      return 'cellChanger';
    case 'AutoSampler':
      return 'autoSampler';
    case 'Sipper':
      return 'sipper';
    case 'Stirrer':
      return 'stirrer';
    default:
      return null;
  }
}

export function InstrumentOverviewSection({
  instrument,
  isConnected,
  hasOtherConnected,
  isDefault,
  pendingIpvState = null,
  interlocked = false,
  telemetry,
  peltierTelemetry,
  accessoryTelemetry,
  busy,
  onConnect,
  onDisconnect,
  onSetDefault,
  onLampAfterSelfCheck,
  onConfigureIpv,
  onOpenSection,
  onEdit,
}: InstrumentOverviewSectionProps) {
  const { t } = useTranslation('instrument');
  const caps = getInstrumentCapabilities(instrument.subType);
  const disabledActions = busy || interlocked;

  const getAccessoryLiveSummary = (acc: InstrumentAccessoryDescriptor): string => {
    if (!isConnected) {
      return acc.connected ? t('overview.accConfiguredDisconnected') : t('overview.accNotDetected');
    }
    switch (acc.type) {
      case 'Peltier': {
        if (!peltierTelemetry) return t('overview.accStandby');
        const block =
          peltierTelemetry.blockTempC !== null ? `${peltierTelemetry.blockTempC.toFixed(1)} °C` : '—';
        return t('overview.accPeltierSummary', { status: peltierTelemetry.statusDesc, block });
      }
      case 'CellChanger':
        return t('overview.accCellChangerSummary', { position: accessoryTelemetry.cellChanger?.position ?? 1 });
      case 'AutoSampler':
        return t('overview.accAutosamplerSummary', {
          state: accessoryTelemetry.autoSampler?.state ?? 'Ready',
          position: accessoryTelemetry.autoSampler?.position ?? 1,
          depth: accessoryTelemetry.autoSampler?.probeDepthMm ?? 45,
        });
      case 'Sipper':
        return t('overview.accSipperSummary', { state: accessoryTelemetry.sipper?.state ?? 'Ready' });
      case 'Stirrer':
        return t('overview.accStirrerSummary', { state: accessoryTelemetry.stirrer?.state ?? 'Stopped' });
    }
  };

  return (
    <Stack spacing={2}>
      <FormSectionCard
        title={instrument.displayName}
        meta={`${instrument.subType} · ${instrument.serialNumber || t('common.unverified')}`}
      >
        <Stack
          direction="row"
          spacing={1}
          sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', rowGap: 1 }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.75 }}>
            <InstrumentStatusBadge status={instrument.status} verified={Boolean(instrument.verifiedAt)} />
            <InstrumentIpvBadge status={instrument.ipvStatus} />
            {pendingIpvState && <PendingIpvBadge state={pendingIpvState} />}
            {isDefault && <span className="wb-pill">{t('common.default')}</span>}
            {instrument.deviceSource === 'simulator' && <span className="wb-pill">{t('common.simulator')}</span>}
          </Stack>

          <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
            {isConnected ? (
              <>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={<SlidersHorizontal size={14} />}
                  disabled={interlocked}
                  onClick={() => onOpenSection('manual')}
                >
                  {t('actions.manualControl')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<ClipboardCheck size={14} />}
                  disabled={disabledActions}
                  onClick={onConfigureIpv}
                >
                  {t('actions.ipvSettings')}
                </Button>
                {caps.supportsLampAfterSelfCheck && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    startIcon={<Lightbulb size={14} />}
                    disabled={disabledActions}
                    onClick={onLampAfterSelfCheck}
                  >
                    {t('actions.lampAfterSelfCheck')}
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Settings size={14} />}
                  disabled={busy}
                  onClick={onEdit}
                >
                  {t('actions.editConfiguration')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Plug size={14} />}
                  disabled={disabledActions}
                  onClick={onDisconnect}
                >
                  {t('actions.disconnect')}
                </Button>
              </>
            ) : (
              <>
                <Button
                  size="small"
                  variant="contained"
                  startIcon={hasOtherConnected ? <ArrowLeftRight size={14} /> : <PlugZap size={14} />}
                  disabled={disabledActions || instrument.status === 'offline' || instrument.status === 'lost'}
                  onClick={onConnect}
                >
                  {hasOtherConnected ? t('actions.switchInstrument') : t('actions.connect')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Star size={14} />}
                  disabled={busy}
                  onClick={onSetDefault}
                >
                  {isDefault ? t('actions.clearDefault') : t('actions.setAsDefault')}
                </Button>
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<ClipboardCheck size={14} />}
                  disabled={disabledActions}
                  onClick={onConfigureIpv}
                >
                  {t('actions.ipvSettings')}
                </Button>
                {caps.supportsLampAfterSelfCheck && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    startIcon={<Lightbulb size={14} />}
                    onClick={onLampAfterSelfCheck}
                  >
                    {t('actions.lampAfterSelfCheck')}
                  </Button>
                )}
                <Button
                  size="small"
                  variant="outlined"
                  color="inherit"
                  startIcon={<Settings size={14} />}
                  disabled={busy}
                  onClick={onEdit}
                >
                  {t('actions.editConfiguration')}
                </Button>
              </>
            )}
          </Stack>
        </Stack>

        {isConnected ? (
          <Box sx={{ containerType: 'inline-size', width: '100%' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr)',
                gap: 1,
                '@container (min-width: 440px)': {
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                },
              }}
            >
              <Paper variant="outlined" sx={{ p: 1.25, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                <Typography variant="caption" color="text.secondary">{t('overview.wavelength')}</Typography>
                <Typography variant="h3" className="tabular-nums" sx={{ mt: 0.25 }}>
                  {telemetry.wavelengthNm.toFixed(1)} nm
                </Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 1.25, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                <Typography variant="caption" color="text.secondary">{t('overview.signal')}</Typography>
                <Typography variant="h3" className="tabular-nums" sx={{ mt: 0.25 }}>
                  {telemetry.measurementValue !== null ? telemetry.measurementValue.toFixed(4) : '—'} {telemetry.ordinateUnit}
                </Typography>
              </Paper>
              <Paper variant="outlined" sx={{ p: 1.25, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                <Typography variant="caption" color="text.secondary">{t('overview.lamps')}</Typography>
                <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', mt: 0.5 }}>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Box component="i" className={`wb-dot ${telemetry.uvLampOn ? 'good' : ''}`} />
                    <Typography variant="body2">{t('overview.lampUV')}</Typography>
                  </Stack>
                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                    <Box component="i" className={`wb-dot ${telemetry.visibleLampOn ? 'good' : ''}`} />
                    <Typography variant="body2">{t('overview.lampVis')}</Typography>
                  </Stack>
                </Stack>
              </Paper>
            </Box>
          </Box>
        ) : (
          <Paper variant="outlined" sx={{ p: 1.25, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
            <Typography variant="body2" color="text.secondary">
              {hasOtherConnected ? t('overview.switchHint') : t('overview.connectHint')}
            </Typography>
          </Paper>
        )}
      </FormSectionCard>

      <FormSectionCard
        title={t('overview.attachedAccessories')}
        meta={t('overview.configuredCount', { count: instrument.accessories.length })}
      >
        {instrument.accessories.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            {t('overview.noAccessories')}
          </Typography>
        ) : (
          <Box sx={{ containerType: 'inline-size', width: '100%' }}>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr)',
                gap: 1.5,
                '@container (min-width: 520px)': {
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                },
                '@container (min-width: 860px)': {
                  gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                },
              }}
            >
              {instrument.accessories.map((acc) => {
                const targetSection = getAccessorySectionTarget(acc);
                return (
                  <Paper
                    key={acc.type}
                    variant="outlined"
                    sx={{
                      p: 1.5,
                      bgcolor: 'var(--wb-subtle)',
                      borderColor: 'var(--wb-rule)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 1,
                    }}
                  >
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
                      <Box component="i" className={`wb-dot ${isConnected && acc.connected ? 'good' : ''}`} />
                      <AccessoryIcon type={acc.type} size={15} />
                      <Typography variant="subtitle2" noWrap sx={{ fontSize: 13, fontWeight: 600 }}>
                        {acc.name}
                      </Typography>
                    </Stack>

                    <Typography variant="body2" className="tabular-nums" color="text.secondary">
                      {getAccessoryLiveSummary(acc)}
                    </Typography>

                    <Box sx={{ mt: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
                      {targetSection ? (
                        <Button
                          size="small"
                          variant="outlined"
                          disabled={!isConnected || interlocked}
                          endIcon={<ArrowRight size={13} />}
                          onClick={() => onOpenSection(targetSection)}
                        >
                          {t('actions.control')}
                        </Button>
                      ) : (
                        <Typography variant="caption" color="text.secondary">
                          {t('overview.configuredInMethod')}
                        </Typography>
                      )}
                    </Box>
                  </Paper>
                );
              })}
            </Box>
          </Box>
        )}
      </FormSectionCard>
    </Stack>
  );
}
