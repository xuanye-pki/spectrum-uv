import { useLayoutEffect, useRef, useState } from 'react';
import { usePanelRef, type GroupProps } from 'react-resizable-panels';
import { spacing } from '@/theme/designTokens';
import { readPref, writePref } from '@/store/seeds/methodSeeds';

export function useWorkspacePanels(
  workspace: 'library' | 'editor' | 'tasks' | 'format' | 'instrument',
  rightOpen: boolean,
  active = true,
) {
  const elementRef = useRef<HTMLDivElement>(null);
  const left = usePanelRef();
  const right = usePanelRef();
  const [leftOpen, setLeftOpen] = useState(() => readPref(`${workspace}-left-open`) !== 'false');
  const widths = useRef<Partial<Record<'left' | 'right', number>>>({});

  // Restore pixels separately so double-click still uses each panel's original defaultSize.
  useLayoutEffect(() => {
    if (!active) return;
    // The group registers newly opened panels after the layout effects run.
    const frame = requestAnimationFrame(() => {
      for (const [side, ref] of [['left', left], ['right', right]] as const) {
        const width = widths.current[side] ?? Number(readPref(`${workspace}-${side}-width`));
        if (Number.isFinite(width) && width > 0) ref.current?.resize(width);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [workspace, active, leftOpen, rightOpen, left, right]);

  const onLayoutChanged: GroupProps['onLayoutChanged'] = (layout, { isUserInteraction }) => {
    if (!isUserInteraction || !elementRef.current) return;
    // Keyboard and double-click callbacks run before the panel DOM widths update.
    const separators = Object.keys(layout).length - 1;
    const available = elementRef.current.clientWidth - separators * spacing.shell.splitterLine;
    for (const [side, ref] of [['left', left], ['right', right]] as const) {
      if (!ref.current) continue;
      widths.current[side] = Math.round(available * ref.current.getSize().asPercentage / 100);
      writePref(`${workspace}-${side}-width`, String(widths.current[side]));
    }
  };

  function toggleLeft() {
    writePref(`${workspace}-left-open`, String(!leftOpen));
    setLeftOpen(!leftOpen);
  }

  return { left, right, leftOpen, toggleLeft, groupProps: { elementRef, onLayoutChanged } };
}
