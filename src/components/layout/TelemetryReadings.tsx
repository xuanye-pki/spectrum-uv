import { useLayoutEffect, useRef, useState } from 'react';
import { Box, ButtonBase, Popover, Stack, Typography } from '@mui/material';
import { ChevronDown, Lightbulb, TriangleAlert } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { AccessoryTelemetrySnapshot, PeltierTelemetrySnapshot } from '@/contracts';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

function reading(value: number | null, digits = 2) {
  return value !== null && Number.isFinite(value) ? value.toFixed(digits) : '—';
}

interface Accessory {
  label: string;
  value: string;
  unit?: string;
  status?: string;
  details: [string, string][];
}

function hasWarning(item: Accessory) {
  return /error|fault|alarm|warning|failed|disconnected/i.test(item.status ?? '');
}

function accessoryReadings(
  temp: PeltierTelemetrySnapshot | null,
  devices: AccessoryTelemetrySnapshot,
  t: TFunction<'shell'>
) {
  const items: Accessory[] = [];
  if (temp) {
    const channels = {
      Block: temp.isBlockOn ? temp.blockTempC : null,
      'Probe 1': temp.isProbe1On ? temp.probe1TempC : null,
      'Probe 2': temp.isProbe2On ? temp.probe2TempC : null,
    };
    const degrees = (v: number | null) => v === null ? '—' : `${reading(v)} °C`;
    items.push({
      label: t('telemetry.tempLabel'), value: reading(channels[temp.monitor]), unit: temp.unit, status: temp.statusDesc,
      details: [
        [t('telemetry.details.controller'), temp.controllerKind],
        [t('telemetry.details.monitor'), temp.monitor],
        [t('telemetry.details.target'), degrees(temp.targetTempC)],
        [t('telemetry.details.block'), degrees(channels.Block)],
        [t('telemetry.details.probe1'), degrees(channels['Probe 1'])],
        [t('telemetry.details.probe2'), degrees(channels['Probe 2'])],
        [t('telemetry.details.status'), temp.statusDesc || '—'],
      ],
    });
  }
  const { autoSampler, cellChanger, stirrer, sipper } = devices;
  if (autoSampler) {
    const { position, state, probeDepthMm } = autoSampler;
    items.push({
      label: t('telemetry.vialLabel'), value: reading(position, 0), status: state,
      details: [
        [t('telemetry.details.autoSampler'), state || '—'],
        [t('telemetry.details.vial'), reading(position, 0)],
        [t('telemetry.details.probeDepth'), probeDepthMm === null ? '—' : `${reading(probeDepthMm)} mm`],
      ],
    });
  }
  if (cellChanger) {
    const value = reading(cellChanger.position, 0);
    items.push({
      label: t('telemetry.cellLabel'),
      value,
      details: [[t('telemetry.details.cellPosition'), value]],
    });
  }
  for (const [label, device] of [
    [t('telemetry.stirrerLabel'), stirrer],
    [t('telemetry.sipperLabel'), sipper],
  ] as const) {
    if (!device) continue;
    const value = device.state || '—';
    items.push({ label, value, status: value, details: [[label, value]] });
  }
  return items.sort((a, b) => Number(hasWarning(b)) - Number(hasWarning(a)));
}

const group = {
  display: 'inline-flex', alignItems: 'center', gap: { xs: 1.5, lg: 2.5 },
  '&::before': {
    content: '""', width: '1px', height: 14,
    bgcolor: 'var(--wb-rule-strong)', opacity: 0.55,
  },
};

function Readout({ label, value, unit, primary, warning, warningLabel }: {
  label: string; value: string; unit?: string; primary?: boolean; warning?: boolean; warningLabel?: string;
}) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75, color: warning ? 'var(--wb-warning)' : 'text.secondary' }}>
      {warning && <TriangleAlert size={13} aria-label={warningLabel} />}
      {label}
      <Box component="strong" sx={{
        color: warning ? 'inherit' : 'text.primary', fontWeight: primary ? 600 : 500,
        fontSize: primary ? 14 : 12, maxWidth: primary || unit ? 'none' : 84, overflow: 'hidden', textOverflow: 'ellipsis',
      }}>
        {value}
      </Box>
      {value !== '—' && unit}
    </Box>
  );
}

function AccessorySummary({ items, count }: { items: Accessory[]; count: number }) {
  const { t } = useTranslation('shell');
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const hidden = items.length - count;
  const hiddenWarning = items.slice(count).some(hasWarning);
  const detailsLabel = t('telemetry.accessoryDetailsAriaLabel');
  const warningLabel = t('telemetry.warningAriaLabel');
  return (
    <>
      <ButtonBase
        aria-label={detailsLabel}
        aria-expanded={!!anchor}
        aria-haspopup="dialog"
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ ...group, font: 'inherit', py: 0.5, pr: 0.5, '&:hover': { bgcolor: 'var(--wb-selection)' } }}
      >
        {items.slice(0, count).map((item) => (
          <Readout key={item.label} {...item} warning={hasWarning(item)} warningLabel={warningLabel} />
        ))}
        {hidden > 0 && (
          <Box component="span" sx={{ color: hiddenWarning ? 'var(--wb-warning)' : 'primary.main' }}>
            {hiddenWarning && <TriangleAlert size={13} aria-label={warningLabel} />} +{hidden}
          </Box>
        )}
        <ChevronDown size={14} aria-hidden="true" />
      </ButtonBase>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': detailsLabel, sx: { width: 280, px: 2 } } }}
      >
        {items.map((item) => (
          <Stack key={item.label} spacing={0.5} sx={{
            py: 1.5, '& + &': { borderTop: '1px solid var(--wb-rule)' },
          }}>
            {item.details.map(([label, value]) => (
              <Stack key={label} direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="body2" className="tabular-nums" sx={{
                  color: hasWarning(item) && value === item.status ? 'var(--wb-warning)' : 'text.primary',
                  overflowWrap: 'anywhere',
                }}>{value}</Typography>
              </Stack>
            ))}
          </Stack>
        ))}
      </Popover>
    </>
  );
}

export function TelemetryReadings() {
  const { t } = useTranslation('shell');
  const live = useWorkbenchStore((s) => s.instrumentTelemetry);
  const connected = useWorkbenchStore((s) => s.telemetryConnectionState === 'connected');
  const aligning = useWorkbenchStore((s) => s.alignEnabled);
  const temp = useWorkbenchStore((s) => s.peltierTelemetry);
  const devices = useWorkbenchStore((s) => s.accessoryTelemetry);
  const secondary = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(secondary.current!);
    return () => observer.disconnect();
  }, []);

  const available = connected && live.isInitialized && !live.showStatusOnly;
  const items = connected ? accessoryReadings(temp, devices, t) : [];
  // Reserve space for the disclosure button and keep readings stable as digits change.
  let remaining = width - (items.length ? 96 : 0);
  let count = 0;
  for (const item of items) {
    const valueWidth = item.unit ? 84 : Math.min(84, Math.max(32, item.value.length * 9));
    const slot = 64 + valueWidth + (hasWarning(item) ? 18 : 0);
    if (remaining < slot) break;
    remaining -= slot;
    count++;
  }

  return (
    <Stack direction="row" className="tabular-nums" sx={{
      flex: 1, minWidth: 0, alignItems: 'center', gap: { xs: 1.5, lg: 2.5 }, whiteSpace: 'nowrap', fontSize: 12,
    }}>
      <Box sx={{ ...group, ml: '-1px' }}>
        <Readout label={t('telemetry.wavelengthLabel')} value={available ? reading(aligning ? 0 : live.wavelengthNm) : '—'} unit="nm" primary />
        <Readout label={t('telemetry.signalLabel')} value={available ? reading(live.measurementValue, 4) : '—'} unit={live.ordinateUnit} primary />
      </Box>
      <Stack ref={secondary} direction="row" sx={{
        flex: 1, minWidth: 0, alignItems: 'center', gap: { xs: 1.5, lg: 2.5 },
      }}>
        {items.length > 0 && <AccessorySummary items={items} count={count} />}
        {available && count === items.length && remaining >= 280 && (
          <Box sx={group}><Readout label={t('telemetry.slitLabel')} value={reading(live.slitWidthNm)} unit={live.slitUnit} /></Box>
        )}
        {available && count === items.length && remaining >= 136 && (
          <Box sx={{ ...group, color: 'text.secondary' }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
              <Lightbulb size={14} strokeWidth={1.5} aria-hidden="true" />
              {([
                [t('telemetry.lamps.uvShort'), t('telemetry.lamps.uvName'), live.uvLampOn],
                [t('telemetry.lamps.visShort'), t('telemetry.lamps.visName'), live.visibleLampOn],
              ] as const).map(([label, name, on]) => {
                const title = t('telemetry.lamps.statusTitle', {
                  name,
                  state: on ? t('telemetry.lamps.on') : t('telemetry.lamps.off'),
                });
                return (
                  <Box key={label} component="span" role="img" aria-label={title} title={title}
                    sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                    <Box component="span" aria-hidden="true" sx={{
                      width: 5, height: 5, borderRadius: '50%',
                      bgcolor: on ? 'var(--wb-good)' : 'transparent',
                      border: on ? 'none' : '1px solid var(--wb-neutral)',
                    }} />
                    {label}
                  </Box>
                );
              })}
            </Stack>
          </Box>
        )}
      </Stack>
    </Stack>
  );
}
