import { useLayoutEffect, useRef, useState } from 'react';
import { Box, ButtonBase, Popover, Stack, Typography } from '@mui/material';
import { ChevronDown, Lightbulb, TriangleAlert } from 'lucide-react';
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

function accessoryReadings(temp: PeltierTelemetrySnapshot | null, devices: AccessoryTelemetrySnapshot) {
  const items: Accessory[] = [];
  if (temp) {
    const channels = {
      Block: temp.isBlockOn ? temp.blockTempC : null,
      'Probe 1': temp.isProbe1On ? temp.probe1TempC : null,
      'Probe 2': temp.isProbe2On ? temp.probe2TempC : null,
    };
    const degrees = (v: number | null) => v === null ? '—' : `${reading(v)} °C`;
    items.push({
      label: 'Temp', value: reading(channels[temp.monitor]), unit: temp.unit, status: temp.statusDesc,
      details: [
        ['Controller', temp.controllerKind], ['Monitor', temp.monitor], ['Target', degrees(temp.targetTempC)],
        ['Block', degrees(channels.Block)], ['Probe 1', degrees(channels['Probe 1'])],
        ['Probe 2', degrees(channels['Probe 2'])], ['Status', temp.statusDesc || '—'],
      ],
    });
  }
  const { autoSampler, cellChanger, stirrer, sipper } = devices;
  if (autoSampler) {
    const { position, state, probeDepthMm } = autoSampler;
    items.push({
      label: 'Vial', value: reading(position, 0), status: state,
      details: [
        ['AutoSampler', state || '—'], ['Vial', reading(position, 0)],
        ['Probe depth', probeDepthMm === null ? '—' : `${reading(probeDepthMm)} mm`],
      ],
    });
  }
  if (cellChanger) {
    const value = reading(cellChanger.position, 0);
    items.push({ label: 'Cell', value, details: [['Cell position', value]] });
  }
  for (const [label, device] of [['Stirrer', stirrer], ['Sipper', sipper]] as const) {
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

function Readout({ label, value, unit, primary, warning }: {
  label: string; value: string; unit?: string; primary?: boolean; warning?: boolean;
}) {
  return (
    <Box component="span" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75, color: warning ? 'var(--wb-warning)' : 'text.secondary' }}>
      {warning && <TriangleAlert size={13} aria-label="Warning" />}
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
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const hidden = items.length - count;
  const hiddenWarning = items.slice(count).some(hasWarning);
  return (
    <>
      <ButtonBase
        aria-label="Accessory details"
        aria-expanded={!!anchor}
        aria-haspopup="dialog"
        onClick={(event) => setAnchor(event.currentTarget)}
        sx={{ ...group, font: 'inherit', py: 0.5, pr: 0.5, '&:hover': { bgcolor: 'var(--wb-selection)' } }}
      >
        {items.slice(0, count).map((item) => (
          <Readout key={item.label} {...item} warning={hasWarning(item)} />
        ))}
        {hidden > 0 && (
          <Box component="span" sx={{ color: hiddenWarning ? 'var(--wb-warning)' : 'primary.main' }}>
            {hiddenWarning && <TriangleAlert size={13} aria-label="Warning" />} +{hidden}
          </Box>
        )}
        <ChevronDown size={14} aria-hidden="true" />
      </ButtonBase>
      <Popover
        open={!!anchor}
        anchorEl={anchor}
        onClose={() => setAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
        slotProps={{ paper: { role: 'dialog', 'aria-label': 'Accessory details', sx: { width: 280, px: 2 } } }}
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
  const items = connected ? accessoryReadings(temp, devices) : [];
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
        <Readout label="λ" value={available ? reading(aligning ? 0 : live.wavelengthNm) : '—'} unit="nm" primary />
        <Readout label="Signal" value={available ? reading(live.measurementValue, 4) : '—'} unit={live.ordinateUnit} primary />
      </Box>
      <Stack ref={secondary} direction="row" sx={{
        flex: 1, minWidth: 0, alignItems: 'center', gap: { xs: 1.5, lg: 2.5 },
      }}>
        {items.length > 0 && <AccessorySummary items={items} count={count} />}
        {available && count === items.length && remaining >= 280 && (
          <Box sx={group}><Readout label="Slit" value={reading(live.slitWidthNm)} unit={live.slitUnit} /></Box>
        )}
        {available && count === items.length && remaining >= 136 && (
          <Box sx={{ ...group, color: 'text.secondary' }}>
            <Stack direction="row" sx={{ alignItems: 'center', gap: 1.5 }}>
              <Lightbulb size={14} strokeWidth={1.5} aria-hidden="true" />
              {([
                ['UV', 'UV lamp (Deuterium)', live.uvLampOn],
                ['Vis', 'Visible lamp (Tungsten)', live.visibleLampOn],
              ] as const).map(([label, name, on]) => {
                const title = `${name}: ${on ? 'On' : 'Off'}`;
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
