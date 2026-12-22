import { Box } from '@mui/material';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle,
  CheckCircle2,
  CircleDashed,
  Clock,
  Droplets,
  Fan,
  Grid2X2,
  Layers,
  Loader2,
  Lock,
  RotateCcw,
  Thermometer,
  WifiOff,
  XCircle,
} from 'lucide-react';
import type {
  InstrumentAccessoryType,
  InstrumentConnectionStatus,
  InstrumentIpvStatus,
} from '@/contracts';

const INSTRUMENT_STATUS_STYLE: Record<
  InstrumentConnectionStatus | 'unverified',
  { label: string; bg: string; color: string; icon: React.ReactNode }
> = {
  connected: {
    label: 'Connected',
    bg: 'var(--wb-good-bg)',
    color: 'var(--wb-good)',
    icon: <CheckCircle2 size={12} aria-hidden="true" />,
  },
  idle: {
    label: 'Idle',
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <CircleDashed size={12} aria-hidden="true" />,
  },
  busy: {
    label: 'Busy',
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <Lock size={12} aria-hidden="true" />,
  },
  offline: {
    label: 'Offline',
    bg: 'var(--wb-neutral-bg)',
    color: 'var(--wb-neutral)',
    icon: <WifiOff size={12} aria-hidden="true" />,
  },
  lost: {
    label: 'Lost',
    bg: 'var(--wb-danger-bg)',
    color: 'var(--wb-danger)',
    icon: <AlertTriangle size={12} aria-hidden="true" />,
  },
  unverified: {
    label: 'Unverified',
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <Clock size={12} aria-hidden="true" />,
  },
};

export function InstrumentStatusBadge({
  status,
  verified = true,
}: {
  status: InstrumentConnectionStatus;
  verified?: boolean;
}) {
  const { t } = useTranslation('instrument');
  const key = status === 'idle' && !verified ? 'unverified' : status;
  const cfg = INSTRUMENT_STATUS_STYLE[key];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        px: '6px',
        height: 20,
        borderRadius: 'var(--wb-radius)',
        bgcolor: cfg.bg,
        color: cfg.color,
        border: '1px solid',
        borderColor: 'color-mix(in srgb, currentColor 28%, transparent)',
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
      }}
    >
      {cfg.icon}
      <span>{t(`badges.status.${key}`)}</span>
    </Box>
  );
}

const IPV_STATUS_STYLE: Record<
  InstrumentIpvStatus,
  { label: string; bg: string; color: string; icon: React.ReactNode }
> = {
  Pass: {
    label: 'IPV Pass',
    bg: 'var(--wb-good-bg)',
    color: 'var(--wb-good)',
    icon: <CheckCircle2 size={12} aria-hidden="true" />,
  },
  Fail: {
    label: 'IPV Fail',
    bg: 'var(--wb-danger-bg)',
    color: 'var(--wb-danger)',
    icon: <XCircle size={12} aria-hidden="true" />,
  },
  Overdue: {
    label: 'IPV Overdue',
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <AlertTriangle size={12} aria-hidden="true" />,
  },
  None: {
    label: 'No IPV',
    bg: 'var(--wb-neutral-bg)',
    color: 'var(--wb-neutral)',
    icon: <CircleDashed size={12} aria-hidden="true" />,
  },
};

export function InstrumentIpvBadge({ status }: { status: InstrumentIpvStatus }) {
  const { t } = useTranslation('instrument');
  const cfg = IPV_STATUS_STYLE[status];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        px: '6px',
        height: 20,
        borderRadius: 'var(--wb-radius)',
        bgcolor: cfg.bg,
        color: cfg.color,
        border: '1px solid',
        borderColor: 'color-mix(in srgb, currentColor 28%, transparent)',
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.icon}
      <span>{t(`badges.ipv.${status}`)}</span>
    </Box>
  );
}

export type PendingIpvBadgeState = 'pending' | 'saving' | 'expired';

const PENDING_IPV_STYLE: Record<
  PendingIpvBadgeState,
  { label: string; bg: string; color: string; icon: React.ReactNode }
> = {
  pending: {
    label: 'Pending Signature',
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <Clock size={12} aria-hidden="true" />,
  },
  saving: {
    label: 'Saving',
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <Loader2 size={12} aria-hidden="true" />,
  },
  expired: {
    label: 'Re-run Required',
    bg: 'var(--wb-danger-bg)',
    color: 'var(--wb-danger)',
    icon: <RotateCcw size={12} aria-hidden="true" />,
  },
};

export function PendingIpvBadge({ state }: { state: PendingIpvBadgeState }) {
  const { t } = useTranslation('instrument');
  const cfg = PENDING_IPV_STYLE[state];
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        px: '6px',
        height: 20,
        borderRadius: 'var(--wb-radius)',
        bgcolor: cfg.bg,
        color: cfg.color,
        border: '1px solid',
        borderColor: 'color-mix(in srgb, currentColor 28%, transparent)',
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
      }}
    >
      {cfg.icon}
      <span>{t(`badges.pendingIpv.${state}`)}</span>
    </Box>
  );
}

export function AccessoryIcon({ type, size = 14 }: { type: InstrumentAccessoryType; size?: number }) {
  switch (type) {
    case 'Peltier':
      return <Thermometer size={size} aria-hidden="true" />;
    case 'CellChanger':
      return <Layers size={size} aria-hidden="true" />;
    case 'AutoSampler':
      return <Grid2X2 size={size} aria-hidden="true" />;
    case 'Sipper':
      return <Droplets size={size} aria-hidden="true" />;
    case 'Stirrer':
      return <Fan size={size} aria-hidden="true" />;
  }
}

export function AccessoryTag({
  type,
  label,
}: {
  type: InstrumentAccessoryType;
  label: string;
}) {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '4px',
        px: '6px',
        height: 20,
        borderRadius: 'var(--wb-radius)',
        bgcolor: 'var(--wb-subtle)',
        color: 'var(--wb-text)',
        border: '1px solid var(--wb-rule)',
        fontSize: 11,
        lineHeight: '16px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
      }}
    >
      <AccessoryIcon type={type} size={12} />
      <span>{label}</span>
    </Box>
  );
}
