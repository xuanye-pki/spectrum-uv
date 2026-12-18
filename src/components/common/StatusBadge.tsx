import { Chip } from '@mui/material';
import { CheckCircle2, FileEdit, Lock, ShieldCheck } from 'lucide-react';
import { METHOD_TYPES, type MethodStatus, type MethodType } from '@/schemas/methodSchema';

const STATUS_STYLE: Record<
  MethodStatus,
  { label: string; bg: string; color: string; border: string; icon?: React.ReactNode }
> = {
  Draft: {
    label: 'Draft',
    bg: '#FEF3C7',
    color: '#92400E',
    border: '#FCD34D',
    icon: <FileEdit size={12} />,
  },
  Unlocked: {
    label: 'Unlocked',
    bg: '#EDE9FE',
    color: '#4600B9',
    border: '#C4B5FD',
    icon: <FileEdit size={12} />,
  },
  Locked: {
    label: 'Locked',
    bg: '#F4F4F5',
    color: '#27272A',
    border: '#D4D4D8',
    icon: <Lock size={12} />,
  },
  Reviewed: {
    label: 'Reviewed',
    bg: '#E0F2FE',
    color: '#0369A1',
    border: '#7DD3FC',
    icon: <CheckCircle2 size={12} />,
  },
  Approved: {
    label: 'Approved',
    bg: '#DCFCE7',
    color: '#166534',
    border: '#86EFAC',
    icon: <ShieldCheck size={12} />,
  },
};

export function MethodStatusBadge({ status }: { status: MethodStatus }) {
  const cfg = STATUS_STYLE[status];
  return (
    <Chip
      size="small"
      icon={cfg.icon as React.ReactElement | undefined}
      label={cfg.label}
      sx={{
        bgcolor: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.border}`,
        fontWeight: 500,
        '& .MuiChip-icon': { color: cfg.color, ml: '6px' },
      }}
    />
  );
}

export function MethodTypeBadge({ type }: { type: MethodType }) {
  const found = METHOD_TYPES.find((t) => t.key === type);
  return (
    <Chip
      size="small"
      variant="outlined"
      label={found ? found.label : type}
      sx={{
        bgcolor: '#F8FAFC',
        borderColor: '#CBD5E1',
        color: '#334155',
        fontWeight: 500,
      }}
    />
  );
}
