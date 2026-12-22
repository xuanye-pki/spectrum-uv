import { IconButton, Tooltip } from '@mui/material';
import { PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Group, Separator, type GroupProps } from 'react-resizable-panels';
import { spacing } from '@/theme/designTokens';

const resizeTargetMinimumSize = { fine: spacing.shell.splitterHitArea, coarse: 20 };

export function ResizeGroup(props: GroupProps) {
  return <Group orientation="horizontal" resizeTargetMinimumSize={resizeTargetMinimumSize} {...props} />;
}

export function ResizeHandle() {
  return <Separator className="uv-resize-handle" />;
}

interface PanelToggleProps {
  side: 'left' | 'right';
  name: string;
  open: boolean;
  onToggle: () => void;
}

export function PanelToggle({ side, name, open, onToggle }: PanelToggleProps) {
  const { t } = useTranslation('common');
  const label = open ? t('panelToggle.hide', { name }) : t('panelToggle.show', { name });
  const Close = side === 'left' ? PanelLeftClose : PanelRightClose;
  const Open = side === 'left' ? PanelLeftOpen : PanelRightOpen;
  const Icon = open ? Close : Open;
  return (
    <Tooltip title={label}>
      <IconButton
        aria-label={label}
        aria-expanded={open}
        onClick={onToggle}
        sx={{
          flexShrink: 0,
          color: 'var(--wb-muted)',
          '&:hover, &.Mui-focusVisible': {
            color: 'var(--wb-accent)',
            bgcolor: 'var(--wb-selection)',
          },
        }}
      >
        <Icon size={16} />
      </IconButton>
    </Tooltip>
  );
}
