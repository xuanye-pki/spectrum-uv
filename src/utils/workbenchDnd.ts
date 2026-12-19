import { pointerOutsideOfPreview } from '@atlaskit/pragmatic-drag-and-drop/element/pointer-outside-of-preview';
import { setCustomNativeDragPreview } from '@atlaskit/pragmatic-drag-and-drop/element/set-custom-native-drag-preview';
import type { MethodFolder, MethodRecord } from '@/schemas/methodSchema';
import { typography } from '@/theme/designTokens';

export interface FolderDragData extends Record<string, unknown> {
  kind: 'wb-folder';
  folderId: string;
  name: string;
  parentId: string | null;
}

export interface MethodDragData extends Record<string, unknown> {
  kind: 'wb-method';
  methodId: number;
  name: string;
  folderId: string;
}

export type WorkbenchDragData = FolderDragData | MethodDragData;

export function createFolderDragData(folder: MethodFolder): FolderDragData {
  return {
    kind: 'wb-folder',
    folderId: folder.id,
    name: folder.name,
    parentId: folder.parentId ?? null,
  };
}

export function createMethodDragData(method: Pick<MethodRecord, 'id' | 'name' | 'folderId'>): MethodDragData {
  return {
    kind: 'wb-method',
    methodId: method.id,
    name: method.name,
    folderId: method.folderId,
  };
}

export function isFolderDragData(data: Record<string, unknown>): data is FolderDragData {
  return data.kind === 'wb-folder' && typeof data.folderId === 'string' && typeof data.name === 'string';
}

export function isMethodDragData(data: Record<string, unknown>): data is MethodDragData {
  return data.kind === 'wb-method' && typeof data.methodId === 'number' && typeof data.name === 'string';
}

/**
 * Renders a compact, theme-token-aware native drag preview badge instead of
 * capturing a large DOM row screenshot.
 */
export function attachCompactDragPreview(options: {
  nativeSetDragImage: ((image: Element, x: number, y: number) => void) | null;
  label: string;
  badge: 'Folder' | 'Method';
}) {
  setCustomNativeDragPreview({
    nativeSetDragImage: options.nativeSetDragImage,
    getOffset: pointerOutsideOfPreview({ x: '14px', y: '10px' }),
    render({ container }) {
      const pill = document.createElement('div');
      pill.style.display = 'inline-flex';
      pill.style.alignItems = 'center';
      pill.style.gap = '6px';
      pill.style.maxWidth = '260px';
      pill.style.padding = '5px 10px';
      pill.style.borderRadius = 'var(--wb-radius, 4px)';
      pill.style.border = '1px solid var(--wb-selection-border)';
      pill.style.background = 'var(--wb-surface)';
      pill.style.color = 'var(--wb-text)';
      pill.style.fontFamily = typography.fontFamily;
      pill.style.fontSize = '12.5px';
      pill.style.fontWeight = '600';
      pill.style.lineHeight = '1.3';
      pill.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.14)';

      const tag = document.createElement('span');
      tag.textContent = options.badge;
      tag.style.padding = '1px 5px';
      tag.style.borderRadius = '3px';
      tag.style.background = 'var(--wb-selection)';
      tag.style.color = 'var(--wb-accent)';
      tag.style.fontSize = '11px';
      tag.style.fontWeight = '600';
      tag.style.flexShrink = '0';

      const title = document.createElement('span');
      title.textContent = options.label;
      title.style.overflow = 'hidden';
      title.style.textOverflow = 'ellipsis';
      title.style.whiteSpace = 'nowrap';

      pill.append(tag, title);
      container.appendChild(pill);
    },
  });
}
