import { useEffect, useRef, type ReactNode } from 'react';
import { MenuList, Paper, Popper } from '@mui/material';
import { radii, spacing } from '@/theme/designTokens';

export interface ContextMenuAnchor {
  anchorEl: HTMLElement;
  mousePosition?: { left: number; top: number };
}

interface WorkbenchContextMenuProps {
  anchor: ContextMenuAnchor | null;
  onClose: () => void;
  children: ReactNode;
}

export function WorkbenchContextMenu({ anchor, onClose, children }: WorkbenchContextMenuProps) {
  const paper = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!anchor) return;
    // Capture before grid/tree handlers stop propagation, including secondary clicks.
    const dismissOutside = (event: PointerEvent) => {
      if (!paper.current?.contains(event.target as Node)) onClose();
    };
    document.addEventListener('pointerdown', dismissOutside, true);
    return () => document.removeEventListener('pointerdown', dismissOutside, true);
  }, [anchor, onClose]);

  if (!anchor) return null;
  const { anchorEl, mousePosition } = anchor;
  const reference = mousePosition
    ? { getBoundingClientRect: () => new DOMRect(mousePosition.left + spacing.xxs, mousePosition.top, 0, 0) }
    : anchorEl;

  return (
    <Popper
      open
      anchorEl={reference}
      placement="bottom-start"
      sx={{ zIndex: (theme) => theme.zIndex.modal }}
    >
      <Paper
        ref={paper}
        elevation={8}
        sx={{
          minWidth: 176,
          maxHeight: '100dvh',
          overflowY: 'auto',
          border: '1px solid var(--wb-rule)',
          borderRadius: `${radii.menu}px`,
        }}
      >
        <MenuList
          autoFocus
          autoFocusItem
          variant="menu"
          sx={{ p: `${spacing.xs}px` }}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' && event.key !== 'Tab') return;
            event.preventDefault();
            event.stopPropagation();
            onClose();
            anchorEl.focus({ preventScroll: true });
          }}
        >
          {children}
        </MenuList>
      </Paper>
    </Popper>
  );
}
