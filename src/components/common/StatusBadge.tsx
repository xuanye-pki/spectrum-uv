import { Box } from '@mui/material';
import {
  CheckCircle2,
  CircleDashed,
  Clock,
  FileCheck2,
  FileEdit,
  Lock,
  Play,
  ShieldCheck,
  Unlock,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { EnumTaskStatus } from '@/contracts';
import type { MethodStatus, MethodType } from '@/schemas/methodSchema';

// Per flow-pilot DESIGN.md: purple is reserved for interactive accent; status uses icon + label + semantic tone.
const STATUS_STYLE: Record<
  MethodStatus,
  { bg: string; color: string; icon: React.ReactNode }
> = {
  Draft: {
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <FileEdit size={12} aria-hidden="true" />,
  },
  Unlocked: {
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <Unlock size={12} aria-hidden="true" />,
  },
  Locked: {
    bg: 'var(--wb-neutral-bg)',
    color: 'var(--wb-neutral)',
    icon: <Lock size={12} aria-hidden="true" />,
  },
  Reviewed: {
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <CheckCircle2 size={12} aria-hidden="true" />,
  },
  Approved: {
    bg: 'var(--wb-good-bg)',
    color: 'var(--wb-good)',
    icon: <ShieldCheck size={12} aria-hidden="true" />,
  },
};

export function MethodStatusBadge({ status }: { status: MethodStatus }) {
  const { t } = useTranslation('common');
  const cfg = STATUS_STYLE[status];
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
      <span>{t(`methodStatus.${status}`)}</span>
    </Box>
  );
}

export function MethodTypeBadge({ type }: { type: MethodType }) {
  const { t } = useTranslation('common');
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        px: '6px',
        height: 20,
        borderRadius: 'var(--wb-radius)',
        bgcolor: 'var(--wb-subtle)',
        color: 'var(--wb-muted)',
        border: '1px solid var(--wb-rule)',
        fontSize: 12,
        lineHeight: '16px',
        fontWeight: 500,
        whiteSpace: 'nowrap',
        verticalAlign: 'middle',
      }}
    >
      {t(`methodType.${type}`)}
    </Box>
  );
}

const TASK_STATUS_STYLE: Record<
  EnumTaskStatus,
  {
    labelKey:
      | 'taskStatus.NotSpecified'
      | 'taskStatus.Pending'
      | 'taskStatus.InProgress'
      | 'taskStatus.Complete'
      | 'taskStatus.Aborted'
      | 'taskStatus.Cancel'
      | 'taskStatus.Reviewed'
      | 'taskStatus.Approved';
    bg: string;
    color: string;
    icon: React.ReactNode;
  }
> = {
  [EnumTaskStatus.NotSpecified]: {
    labelKey: 'taskStatus.NotSpecified',
    bg: 'var(--wb-neutral-bg)',
    color: 'var(--wb-neutral)',
    icon: <CircleDashed size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Pending]: {
    labelKey: 'taskStatus.Pending',
    bg: 'var(--wb-warning-bg)',
    color: 'var(--wb-warning)',
    icon: <Clock size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.InProgress]: {
    labelKey: 'taskStatus.InProgress',
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <Play size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Complete]: {
    labelKey: 'taskStatus.Complete',
    bg: 'var(--wb-good-bg)',
    color: 'var(--wb-good)',
    icon: <CheckCircle2 size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Aborted]: {
    labelKey: 'taskStatus.Aborted',
    bg: 'var(--wb-danger-bg)',
    color: 'var(--wb-danger)',
    icon: <XCircle size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Cancel]: {
    labelKey: 'taskStatus.Cancel',
    bg: 'var(--wb-neutral-bg)',
    color: 'var(--wb-neutral)',
    icon: <XCircle size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Reviewed]: {
    labelKey: 'taskStatus.Reviewed',
    bg: 'var(--wb-info-bg)',
    color: 'var(--wb-info)',
    icon: <FileCheck2 size={12} aria-hidden="true" />,
  },
  [EnumTaskStatus.Approved]: {
    labelKey: 'taskStatus.Approved',
    bg: 'var(--wb-good-bg)',
    color: 'var(--wb-good)',
    icon: <ShieldCheck size={12} aria-hidden="true" />,
  },
};

export function TaskStatusBadge({ status }: { status: EnumTaskStatus }) {
  const { t } = useTranslation('common');
  const cfg = TASK_STATUS_STYLE[status] ?? TASK_STATUS_STYLE[EnumTaskStatus.NotSpecified];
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
      <span>{t(cfg.labelKey)}</span>
    </Box>
  );
}
