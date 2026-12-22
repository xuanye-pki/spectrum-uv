import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  Box,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Tooltip,
  Typography,
} from '@mui/material';
import { WorkbenchContextMenu, type ContextMenuAnchor } from '@/components/common/WorkbenchContextMenu';
import { combine } from '@atlaskit/pragmatic-drag-and-drop/combine';
import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import {
  ArrowDownToLine,
  Check,
  ChevronDown,
  ChevronRight,
  CornerUpLeft,
  Folder,
  FolderCheck,
  FolderInput,
  FolderOpen,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  canMoveFolder,
  canMoveMethod,
  getDescendantFolderIds,
  MAX_FOLDER_NAME_LENGTH,
  type FolderTreeNode,
  type MethodFolder,
} from '@/schemas/methodSchema';
import type { FolderDropFeedback, FolderMutationResult } from '@/store/useWorkbenchStore';
import {
  attachCompactDragPreview,
  createFolderDragData,
  isFolderDragData,
  isMethodDragData,
  type WorkbenchDragData,
} from '@/utils/workbenchDnd';

interface FolderTreeProps {
  nodes: FolderTreeNode[];
  folders?: MethodFolder[];
  selectedId: string;
  expandedIds: ReadonlySet<string>;
  onSelect: (folderId: string) => void;
  onToggleExpand: (folderId: string) => void;
  counts?: ReadonlyMap<string, number>;
  compact?: boolean;
  scrollSelectedIntoView?: boolean;
  onRequestCreateSubfolder?: (parentFolder: MethodFolder) => void;
  onRenameFolder?: (folderId: string, newName: string) => FolderMutationResult;
  onRequestMoveFolder?: (folder: MethodFolder) => void;
  onRequestDeleteFolder?: (folder: MethodFolder) => void;
  onMoveFolder?: (folderId: string, targetParentId: string | null) => FolderMutationResult;
  onMoveMethod?: (methodId: number, targetFolderId: string) => FolderMutationResult;
  recentDrop?: FolderDropFeedback | null;
}

interface VisibleNodeMeta {
  node: FolderTreeNode;
  parentId: string | null;
}

interface MenuState extends ContextMenuAnchor {
  folder: MethodFolder;
}

const INDENT_STEP_PX = 12;
const BASE_PADDING_PX = 6;
const AUTO_EXPAND_DELAY_MS = 550;

interface FolderTreeRowProps {
  node: FolderTreeNode;
  folders: MethodFolder[];
  isSelected: boolean;
  isExpanded: boolean;
  isTabbable: boolean;
  isRenaming: boolean;
  isMenuTarget: boolean;
  isDropDisallowed: boolean;
  recentDropBadge?: string | null;
  recentDropToken?: number | null;
  count?: number;
  compact: boolean;
  hasActions: boolean;
  renameValue: string;
  renameError: string | null;
  renameInputRef: React.RefObject<HTMLInputElement | null>;
  onRegisterItemRef: (folderId: string, el: HTMLDivElement | null) => void;
  onSelect: (folderId: string) => void;
  onToggleExpand: (folderId: string) => void;
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>, node: FolderTreeNode) => void;
  onContextMenu: (event: MouseEvent<HTMLDivElement>, folder: MethodFolder) => void;
  onOpenButtonMenu: (event: MouseEvent<HTMLButtonElement>, folder: MethodFolder) => void;
  onRenameChange: (value: string) => void;
  onRenameKeyDown: (event: KeyboardEvent<HTMLInputElement>, folder: MethodFolder) => void;
  onRenameBlur: (folder: MethodFolder) => void;
  onConfirmRename: (folder: MethodFolder) => void;
  onCancelRename: (folderId: string) => void;
  onMoveFolder?: (folderId: string, targetParentId: string | null) => FolderMutationResult;
  onMoveMethod?: (methodId: number, targetFolderId: string) => FolderMutationResult;
}

function FolderTreeRow({
  node,
  folders,
  isSelected,
  isExpanded,
  isTabbable,
  isRenaming,
  isMenuTarget,
  isDropDisallowed,
  recentDropBadge,
  recentDropToken,
  count,
  compact,
  hasActions,
  renameValue,
  renameError,
  renameInputRef,
  onRegisterItemRef,
  onSelect,
  onToggleExpand,
  onKeyDown,
  onContextMenu,
  onOpenButtonMenu,
  onRenameChange,
  onRenameKeyDown,
  onRenameBlur,
  onConfirmRename,
  onCancelRename,
  onMoveFolder,
  onMoveMethod,
}: FolderTreeRowProps) {
  const { t } = useTranslation('methods');
  const { folder, depth, children, path } = node;
  const hasChildren = children.length > 0;
  const rowRef = useRef<HTMLDivElement | null>(null);
  const autoExpandTimerRef = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isDropOver, setIsDropOver] = useState(false);

  // Keep latest reactive values accessible inside Pragmatic DnD callbacks without re-binding listeners
  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const hasChildrenRef = useRef(hasChildren);
  hasChildrenRef.current = hasChildren;
  const isExpandedRef = useRef(isExpanded);
  isExpandedRef.current = isExpanded;
  const onToggleExpandRef = useRef(onToggleExpand);
  onToggleExpandRef.current = onToggleExpand;
  const onMoveFolderRef = useRef(onMoveFolder);
  onMoveFolderRef.current = onMoveFolder;
  const onMoveMethodRef = useRef(onMoveMethod);
  onMoveMethodRef.current = onMoveMethod;

  const canDragFolder = Boolean(onMoveFolder) && !isRenaming;
  const canDropFolder = Boolean(onMoveFolder);
  const canDropMethod = Boolean(onMoveMethod);

  useEffect(() => {
    const el = rowRef.current;
    if (!el || (!canDragFolder && !canDropFolder && !canDropMethod)) return;

    const clearAutoExpand = () => {
      if (autoExpandTimerRef.current !== null) {
        window.clearTimeout(autoExpandTimerRef.current);
        autoExpandTimerRef.current = null;
      }
    };

    const cleanups: Array<() => void> = [];

    if (canDragFolder) {
      cleanups.push(
        draggable({
          element: el,
          getInitialData: () => createFolderDragData(folder),
          onGenerateDragPreview: ({ nativeSetDragImage }) => {
            attachCompactDragPreview({
              nativeSetDragImage,
              label: folder.name,
              badge: t('folderTree.dragBadge'),
            });
          },
          onDragStart: () => setIsDragging(true),
          onDrop: () => setIsDragging(false),
        })
      );
    }

    if (canDropFolder || canDropMethod) {
      cleanups.push(
        dropTargetForElements({
          element: el,
          canDrop: ({ source }) => {
            if (canDropFolder && isFolderDragData(source.data)) {
              return canMoveFolder(source.data.folderId, folder.id, foldersRef.current).ok;
            }
            if (canDropMethod && isMethodDragData(source.data)) {
              return canMoveMethod({ folderId: source.data.folderId }, folder.id, foldersRef.current).ok;
            }
            return false;
          },
          onDragEnter: () => {
            setIsDropOver(true);
            if (hasChildrenRef.current && !isExpandedRef.current) {
              clearAutoExpand();
              autoExpandTimerRef.current = window.setTimeout(() => {
                onToggleExpandRef.current(folder.id);
              }, AUTO_EXPAND_DELAY_MS);
            }
          },
          onDragLeave: () => {
            setIsDropOver(false);
            clearAutoExpand();
          },
          onDrop: ({ source }) => {
            setIsDropOver(false);
            clearAutoExpand();
            if (canDropFolder && isFolderDragData(source.data) && onMoveFolderRef.current) {
              onMoveFolderRef.current(source.data.folderId, folder.id);
            } else if (canDropMethod && isMethodDragData(source.data) && onMoveMethodRef.current) {
              onMoveMethodRef.current(source.data.methodId, folder.id);
            }
          },
        })
      );
    }

    return () => {
      clearAutoExpand();
      combine(...cleanups)();
    };
  }, [folder, canDragFolder, canDropFolder, canDropMethod, t]);

  const errorId = `folder-rename-error-${folder.id}`;
  const isDropSuccess = Boolean(recentDropBadge) && !isDropOver && !isRenaming;
  const allowHoverActions = hasActions && !isDropOver && !isDropSuccess;

  return (
    <>
      <Box
        ref={(el: HTMLDivElement | null) => {
          rowRef.current = el;
          onRegisterItemRef(folder.id, el);
        }}
        role="treeitem"
        aria-expanded={hasChildren ? isExpanded : undefined}
        aria-selected={isSelected}
        aria-level={depth + 1}
        data-drop-over={isDropOver ? 'true' : undefined}
        data-drop-disabled={isDropDisallowed ? 'true' : undefined}
        data-drop-success={isDropSuccess ? 'true' : undefined}
        tabIndex={isTabbable ? 0 : -1}
        onClick={() => {
          if (!isRenaming) onSelect(folder.id);
        }}
        onDoubleClick={() => {
          if (!isRenaming && hasChildren) onToggleExpand(folder.id);
        }}
        onContextMenu={(e) => onContextMenu(e, folder)}
        onKeyDown={(e) => onKeyDown(e, node)}
        sx={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          minHeight: compact ? 24 : 'var(--wb-tree-row, 28px)',
          pl: `${BASE_PADDING_PX + depth * INDENT_STEP_PX}px`,
          pr: 0.75,
          py: 0.25,
          mb: '2px',
          borderRadius: 'var(--wb-radius)',
          cursor: isRenaming
            ? 'default'
            : isDragging
              ? 'grabbing'
              : isDropDisallowed
                ? 'not-allowed'
                : 'pointer',
          opacity: isDragging || isDropDisallowed ? 0.45 : 1,
          WebkitUserSelect: isRenaming ? 'auto' : 'none',
          userSelect: isRenaming ? 'auto' : 'none',
          color: isDropOver
            ? 'var(--wb-accent)'
            : isDropSuccess
              ? 'var(--wb-good)'
              : isSelected
                ? 'var(--wb-accent)'
                : 'var(--wb-text)',
          bgcolor: isDropOver
            ? 'var(--wb-selection)'
            : isDropSuccess
              ? 'var(--wb-good-bg)'
              : isSelected
                ? 'var(--wb-selection)'
                : isMenuTarget
                  ? 'action.hover'
                  : 'transparent',
          outline: isDropOver
            ? '2px solid var(--wb-accent)'
            : isDropSuccess
              ? '2px solid var(--wb-good)'
              : 'none',
          outlineOffset: isDropOver || isDropSuccess ? '-2px' : undefined,
          transition: 'background-color 150ms ease-out, color 150ms ease-out, opacity 100ms ease-out',
          '&:hover': {
            bgcolor: isDropOver
              ? 'var(--wb-selection)'
              : isDropSuccess
                ? 'var(--wb-good-bg)'
                : isSelected
                  ? 'var(--wb-selection)'
                  : 'action.hover',
          },
          '&:focus-visible': {
            outline: 'var(--wb-focus-ring, 2px) solid var(--wb-focus)',
            outlineOffset: '-2px',
          },
          '& .wb-tree-actions': {
            opacity: isMenuTarget && allowHoverActions ? 1 : 0,
            pointerEvents: isMenuTarget && allowHoverActions ? 'auto' : 'none',
            transition: 'opacity 100ms ease-out',
          },
          '& .wb-tree-count': {
            opacity:
              isMenuTarget && allowHoverActions
                ? 0
                : count === 0 && !isSelected && !isDropSuccess
                  ? 0.65
                  : 1,
            transition: 'opacity 100ms ease-out',
          },
          ...(allowHoverActions
            ? {
                '&:hover .wb-tree-actions, &:focus-within .wb-tree-actions': {
                  opacity: 1,
                  pointerEvents: 'auto',
                },
                '&:hover .wb-tree-count, &:focus-within .wb-tree-count': {
                  opacity: 0,
                },
              }
            : {}),
          '&::before':
            isSelected && !isDropOver && !isDropSuccess
              ? {
                  content: '""',
                  position: 'absolute',
                  left: 0,
                  top: 4,
                  bottom: 4,
                  width: 2,
                  borderRadius: 1,
                  bgcolor: 'var(--wb-accent)',
                }
              : undefined,
        }}
      >
        {isDropSuccess && recentDropToken !== null && recentDropToken !== undefined && (
          <Box
            key={recentDropToken}
            aria-hidden="true"
            className="wb-folder-drop-success"
            sx={{
              position: 'absolute',
              inset: 0,
              borderRadius: 'inherit',
              pointerEvents: 'none',
            }}
          />
        )}
        {/* Subtle hierarchy guide lines */}
        {depth > 0 &&
          Array.from({ length: depth }, (_, level) => (
            <Box
              key={level}
              aria-hidden="true"
              sx={{
                position: 'absolute',
                left: `${BASE_PADDING_PX + level * INDENT_STEP_PX + 8}px`,
                top: 0,
                bottom: 0,
                width: '1px',
                bgcolor: 'var(--wb-rule)',
                pointerEvents: 'none',
              }}
            />
          ))}

        {/* Expand/collapse chevron or alignment spacer */}
        {hasChildren ? (
          <IconButton
            size="small"
            tabIndex={-1}
            aria-label={
              isExpanded
                ? t('folderTree.collapseFolder', { name: folder.name })
                : t('folderTree.expandFolder', { name: folder.name })
            }
            onClick={(e) => {
              e.stopPropagation();
              onToggleExpand(folder.id);
            }}
            sx={{
              width: 18,
              height: 18,
              p: 0,
              flexShrink: 0,
              color: isDropOver
                ? 'var(--wb-accent)'
                : isDropSuccess
                  ? 'var(--wb-good)'
                  : isSelected
                    ? 'var(--wb-accent)'
                    : 'var(--wb-muted)',
              '&:hover': { bgcolor: 'action.selected' },
            }}
          >
            {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </IconButton>
        ) : (
          <Box sx={{ width: 18, height: 18, flexShrink: 0 }} aria-hidden="true" />
        )}

        {/* Folder icon */}
        <Box
          sx={{
            display: 'inline-flex',
            alignItems: 'center',
            flexShrink: 0,
            color: isDropOver
              ? 'var(--wb-accent)'
              : isDropSuccess
                ? 'var(--wb-good)'
                : isSelected
                  ? 'var(--wb-accent)'
                  : 'var(--wb-muted)',
          }}
          aria-hidden="true"
        >
          {isDropSuccess ? (
            <FolderCheck size={14} />
          ) : isExpanded || isSelected || isDropOver ? (
            <FolderOpen size={14} />
          ) : (
            <Folder size={14} />
          )}
        </Box>

        {/* Inline rename editor OR normal label + count/actions */}
        {isRenaming ? (
          <Box
            onClick={(e) => e.stopPropagation()}
            sx={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              gap: 0.25,
            }}
          >
            <Box
              component="input"
              ref={renameInputRef}
              type="text"
              aria-label={t('folderTree.renameFolderAria', { name: folder.name })}
              aria-invalid={Boolean(renameError) || undefined}
              aria-describedby={renameError ? errorId : undefined}
              maxLength={MAX_FOLDER_NAME_LENGTH}
              value={renameValue}
              onChange={(e) => onRenameChange(e.target.value)}
              onKeyDown={(e) => onRenameKeyDown(e, folder)}
              onBlur={() => onRenameBlur(folder)}
              sx={{
                flex: 1,
                minWidth: 0,
                height: 22,
                px: 0.75,
                py: 0,
                font: 'inherit',
                fontSize: compact ? 12.5 : 13,
                lineHeight: 1.3,
                color: 'var(--wb-text)',
                bgcolor: 'var(--wb-surface)',
                border: '1px solid',
                borderColor: renameError ? 'var(--wb-danger)' : 'var(--wb-accent)',
                borderRadius: 'var(--wb-radius)',
                outline: 'none',
                boxShadow: renameError
                  ? '0 0 0 2px color-mix(in srgb, var(--wb-danger) 20%, transparent)'
                  : '0 0 0 2px color-mix(in srgb, var(--wb-focus) 14%, transparent)',
              }}
            />
            <IconButton
              size="small"
              aria-label={t('folderTree.confirmRename')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onConfirmRename(folder);
              }}
              sx={{ width: 20, height: 20, p: 0, color: 'var(--wb-good)', flexShrink: 0 }}
            >
              <Check size={13} />
            </IconButton>
            <IconButton
              size="small"
              aria-label={t('folderTree.cancelRename')}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                onCancelRename(folder.id);
              }}
              sx={{ width: 20, height: 20, p: 0, color: 'var(--wb-muted)', flexShrink: 0 }}
            >
              <X size={13} />
            </IconButton>
          </Box>
        ) : (
          <>
            <Tooltip
              title={path}
              enterDelay={500}
              placement="right"
              arrow={false}
              disableFocusListener
              disableHoverListener={isMenuTarget || isDragging || isDropOver}
              slotProps={{
                popper: {
                  modifiers: [{ name: 'offset', options: { offset: [0, 28] } }],
                },
              }}
            >
              <Typography
                component="span"
                variant="body2"
                noWrap
                sx={{
                  flex: 1,
                  minWidth: 0,
                  fontSize: compact ? 12.5 : 13,
                  fontWeight: isSelected || isDropOver || isDropSuccess ? 600 : 400,
                  lineHeight: 1.35,
                }}
              >
                {folder.name}
              </Typography>
            </Tooltip>

            {isDropOver ? (
              <Box
                component="span"
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.375,
                  px: 0.625,
                  height: 18,
                  borderRadius: 'var(--wb-radius)',
                  bgcolor: 'var(--wb-surface)',
                  border: '1px solid var(--wb-selection-border)',
                  color: 'var(--wb-accent)',
                  fontSize: 11,
                  fontWeight: 600,
                  lineHeight: 1,
                  flexShrink: 0,
                  ml: 0.25,
                }}
              >
                <ArrowDownToLine size={11} aria-hidden="true" />
                {t('folderTree.dropBadge')}
              </Box>
            ) : isDropSuccess ? (
              <Box
                sx={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 0.5,
                  flexShrink: 0,
                  ml: 0.25,
                }}
              >
                <Box
                  key={recentDropToken}
                  component="span"
                  data-drop-success-badge="true"
                  className="wb-drop-badge-pop tabular-nums"
                  sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.25,
                    px: 0.625,
                    height: 18,
                    borderRadius: 'var(--wb-radius)',
                    bgcolor: 'var(--wb-good)',
                    color: 'var(--wb-surface)',
                    fontSize: 11,
                    fontWeight: 600,
                    lineHeight: 1,
                    flexShrink: 0,
                  }}
                >
                  <Check size={11} strokeWidth={2.5} aria-hidden="true" />
                  {recentDropBadge}
                </Box>
                {count !== undefined && (
                  <Typography
                    component="span"
                    variant="caption"
                    className="tabular-nums"
                    sx={{ color: 'var(--wb-good)', fontWeight: 600, minWidth: 12, textAlign: 'right' }}
                  >
                    {count}
                  </Typography>
                )}
              </Box>
            ) : (
              (count !== undefined || hasActions) && (
                <Box
                  sx={{
                    position: 'relative',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    minWidth: 22,
                    height: 20,
                    flexShrink: 0,
                    ml: 0.25,
                  }}
                >
                  {count !== undefined && (
                    <Typography
                      component="span"
                      variant="caption"
                      className="wb-tree-count tabular-nums"
                      sx={{
                        color: isSelected
                          ? 'var(--wb-accent)'
                          : count === 0
                            ? 'var(--wb-muted)'
                            : 'text.secondary',
                        fontWeight: isSelected ? 600 : 400,
                      }}
                    >
                      {count}
                    </Typography>
                  )}

                  {hasActions && (
                    <IconButton
                      size="small"
                      tabIndex={isSelected || isMenuTarget ? 0 : -1}
                      className="wb-tree-actions"
                      aria-label={t('folderTree.folderActionsAria', { name: folder.name })}
                      aria-haspopup="menu"
                      aria-expanded={isMenuTarget || undefined}
                      onClick={(e) => onOpenButtonMenu(e, folder)}
                      sx={{
                        position: 'absolute',
                        right: 0,
                        width: 20,
                        height: 20,
                        p: 0,
                        color: isSelected ? 'var(--wb-accent)' : 'var(--wb-muted)',
                        '&:hover': { bgcolor: 'action.selected', color: 'var(--wb-text)' },
                      }}
                    >
                      <MoreHorizontal size={14} />
                    </IconButton>
                  )}
                </Box>
              )
            )}
          </>
        )}
      </Box>

      {isRenaming && renameError && (
        <Typography
          id={errorId}
          role="alert"
          variant="caption"
          sx={{
            display: 'block',
            color: 'var(--wb-danger)',
            pl: `${BASE_PADDING_PX + depth * INDENT_STEP_PX + 24}px`,
            pr: 1,
            mb: 0.5,
            lineHeight: 1.3,
          }}
        >
          {renameError}
        </Typography>
      )}
    </>
  );
}

interface RootDropZoneProps {
  folders: MethodFolder[];
  onMoveFolder: (folderId: string, targetParentId: string | null) => FolderMutationResult;
}

function LibraryRootDropZone({ folders, onMoveFolder }: RootDropZoneProps) {
  const { t } = useTranslation('methods');
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const [isOver, setIsOver] = useState(false);

  const foldersRef = useRef(folders);
  foldersRef.current = folders;
  const onMoveFolderRef = useRef(onMoveFolder);
  onMoveFolderRef.current = onMoveFolder;

  useEffect(() => {
    const el = zoneRef.current;
    if (!el) return;
    return dropTargetForElements({
      element: el,
      canDrop: ({ source }) => {
        if (!isFolderDragData(source.data)) return false;
        return canMoveFolder(source.data.folderId, null, foldersRef.current).ok;
      },
      onDragEnter: () => setIsOver(true),
      onDragLeave: () => setIsOver(false),
      onDrop: ({ source }) => {
        setIsOver(false);
        if (isFolderDragData(source.data)) {
          onMoveFolderRef.current(source.data.folderId, null);
        }
      },
    });
  }, []);

  return (
    <Box
      ref={zoneRef}
      data-root-drop-zone="true"
      data-drop-over={isOver ? 'true' : undefined}
      sx={{
        mt: 0.75,
        px: 1,
        py: 0.75,
        borderRadius: 'var(--wb-radius)',
        border: '1px dashed',
        borderColor: isOver ? 'var(--wb-accent)' : 'var(--wb-rule-strong)',
        bgcolor: isOver ? 'var(--wb-selection)' : 'var(--wb-subtle)',
        color: isOver ? 'var(--wb-accent)' : 'var(--wb-muted)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 0.75,
        transition: 'border-color 100ms ease-out, background-color 100ms ease-out, color 100ms ease-out',
      }}
    >
      <CornerUpLeft size={13} aria-hidden="true" />
      <Typography variant="caption" sx={{ fontWeight: isOver ? 600 : 500, color: 'inherit' }}>
        {t('folderTree.moveToLibraryRoot')}
      </Typography>
    </Box>
  );
}

export function FolderTree({
  nodes,
  folders = [],
  selectedId,
  expandedIds,
  onSelect,
  onToggleExpand,
  counts,
  compact = false,
  scrollSelectedIntoView = false,
  onRequestCreateSubfolder,
  onRenameFolder,
  onRequestMoveFolder,
  onRequestDeleteFolder,
  onMoveFolder,
  onMoveMethod,
  recentDrop = null,
}: FolderTreeProps) {
  const { t } = useTranslation('methods');
  const itemRefs = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const skipBlurCommitRef = useRef(false);

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [menuState, setMenuState] = useState<MenuState | null>(null);
  const [activeDrag, setActiveDrag] = useState<WorkbenchDragData | null>(null);

  const hasActions = Boolean(
    onRequestCreateSubfolder || onRenameFolder || onRequestMoveFolder || onRequestDeleteFolder
  );

  // Monitor active drags to show the Library Root drop zone and dim disallowed drop targets
  useEffect(() => {
    if (!onMoveFolder && !onMoveMethod) return;
    return monitorForElements({
      canMonitor: ({ source }) =>
        (Boolean(onMoveFolder) && isFolderDragData(source.data)) ||
        (Boolean(onMoveMethod) && isMethodDragData(source.data)),
      onDragStart: ({ source }) => {
        if (isFolderDragData(source.data) || isMethodDragData(source.data)) {
          setActiveDrag(source.data);
        }
      },
      onDrop: () => {
        setActiveDrag(null);
      },
    });
  }, [onMoveFolder, onMoveMethod]);

  const disallowedDropIds = useMemo(() => {
    const blocked = new Set<string>();
    if (!activeDrag) return blocked;
    if (activeDrag.kind === 'wb-folder') {
      for (const id of getDescendantFolderIds(activeDrag.folderId, folders)) {
        blocked.add(id);
      }
      if (activeDrag.parentId) {
        blocked.add(activeDrag.parentId);
      }
    } else if (activeDrag.kind === 'wb-method') {
      if (activeDrag.folderId) {
        blocked.add(activeDrag.folderId);
      }
    }
    return blocked;
  }, [activeDrag, folders]);

  const draggingNestedFolder =
    Boolean(onMoveFolder) && activeDrag?.kind === 'wb-folder' && activeDrag.parentId !== null;

  // Flat list of currently visible nodes in visual order for roving keyboard navigation
  const visibleNodes = useMemo<VisibleNodeMeta[]>(() => {
    const out: VisibleNodeMeta[] = [];
    const visit = (items: FolderTreeNode[], parentId: string | null) => {
      for (const node of items) {
        out.push({ node, parentId });
        if (node.children.length > 0 && expandedIds.has(node.folder.id)) {
          visit(node.children, node.folder.id);
        }
      }
    };
    visit(nodes, null);
    return out;
  }, [nodes, expandedIds]);

  const tabbableId = useMemo(() => {
    if (visibleNodes.some((item) => item.node.folder.id === selectedId)) {
      return selectedId;
    }
    return visibleNodes[0]?.node.folder.id ?? '';
  }, [visibleNodes, selectedId]);

  // Ensure a recently dropped destination folder is visible in the scroll viewport
  useEffect(() => {
    if (!recentDrop) return;
    const frame = window.requestAnimationFrame(() => {
      itemRefs.current.get(recentDrop.folderId)?.scrollIntoView({ block: 'nearest' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [recentDrop]);

  // Optionally scroll the selected folder into view (e.g., inside SaveMethodDialog)
  useEffect(() => {
    if (!scrollSelectedIntoView || !selectedId) return;
    const frame = window.requestAnimationFrame(() => {
      itemRefs.current.get(selectedId)?.scrollIntoView({ block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [scrollSelectedIntoView, selectedId]);

  // Focus & select text when entering inline rename mode
  useEffect(() => {
    if (!renamingId) return;
    const frame = window.requestAnimationFrame(() => {
      const input = renameInputRef.current;
      if (input) {
        input.focus();
        input.select();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [renamingId]);

  const focusNode = (id: string) => {
    itemRefs.current.get(id)?.focus();
  };

  const handleRegisterItemRef = (folderId: string, el: HTMLDivElement | null) => {
    if (el) {
      itemRefs.current.set(folderId, el);
    } else {
      itemRefs.current.delete(folderId);
    }
  };

  const startRename = (folder: MethodFolder) => {
    if (!onRenameFolder) return;
    skipBlurCommitRef.current = false;
    setRenamingId(folder.id);
    setRenameValue(folder.name);
    setRenameError(null);
  };

  const cancelRename = (restoreFocusId?: string) => {
    skipBlurCommitRef.current = true;
    setRenamingId(null);
    setRenameValue('');
    setRenameError(null);
    if (restoreFocusId) {
      window.requestAnimationFrame(() => focusNode(restoreFocusId));
    }
  };

  const commitRename = (
    folder: MethodFolder,
    options?: { restoreFocus?: boolean; cancelOnError?: boolean }
  ) => {
    if (!onRenameFolder) {
      cancelRename(options?.restoreFocus ? folder.id : undefined);
      return;
    }

    const trimmed = renameValue.trim();
    if (!trimmed || trimmed === folder.name) {
      if (!trimmed && !options?.cancelOnError) {
        setRenameError(t('folderTree.folderNameRequired'));
        renameInputRef.current?.focus();
        return;
      }
      cancelRename(options?.restoreFocus ? folder.id : undefined);
      return;
    }

    const result = onRenameFolder(folder.id, trimmed);
    if (!result.ok) {
      if (options?.cancelOnError) {
        cancelRename();
        return;
      }
      setRenameError(result.error ?? t('folderTree.renameFailed'));
      renameInputRef.current?.focus();
      return;
    }

    skipBlurCommitRef.current = true;
    setRenamingId(null);
    setRenameValue('');
    setRenameError(null);
    if (options?.restoreFocus) {
      window.requestAnimationFrame(() => focusNode(folder.id));
    }
  };

  const handleRenameInputKeyDown = (event: KeyboardEvent<HTMLInputElement>, folder: MethodFolder) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      event.stopPropagation();
      // IME-safe submit guard (standard isComposing + Safari keyCode 229 fallback)
      if (event.nativeEvent.isComposing || event.keyCode === 229) {
        return;
      }
      commitRename(folder, { restoreFocus: true });
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      cancelRename(folder.id);
      return;
    }
    event.stopPropagation();
  };

  const handleRenameBlur = (folder: MethodFolder) => {
    if (skipBlurCommitRef.current) {
      skipBlurCommitRef.current = false;
      return;
    }
    commitRename(folder, { cancelOnError: true });
  };

  const closeMenu = () => setMenuState(null);

  const handleOpenButtonMenu = (event: MouseEvent<HTMLButtonElement>, folder: MethodFolder) => {
    event.stopPropagation();
    setMenuState({ folder, anchorEl: event.currentTarget });
  };

  const handleContextMenu = (event: MouseEvent<HTMLDivElement>, folder: MethodFolder) => {
    if (!hasActions || renamingId === folder.id) return;
    event.preventDefault();
    event.stopPropagation();
    setMenuState({
      folder,
      anchorEl: event.currentTarget,
      mousePosition: { left: event.clientX, top: event.clientY },
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, node: FolderTreeNode) => {
    if (renamingId === node.folder.id) return;

    const index = visibleNodes.findIndex((item) => item.node.folder.id === node.folder.id);
    if (index === -1) return;

    const hasChildren = node.children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(node.folder.id);

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const next = visibleNodes[index + 1];
        if (next) focusNode(next.node.folder.id);
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prev = visibleNodes[index - 1];
        if (prev) focusNode(prev.node.folder.id);
        break;
      }
      case 'ArrowRight': {
        event.preventDefault();
        if (hasChildren) {
          if (!isExpanded) {
            onToggleExpand(node.folder.id);
          } else if (node.children[0]) {
            focusNode(node.children[0].folder.id);
          }
        }
        break;
      }
      case 'ArrowLeft': {
        event.preventDefault();
        if (hasChildren && isExpanded) {
          onToggleExpand(node.folder.id);
        } else {
          const parentId = visibleNodes[index].parentId;
          if (parentId) focusNode(parentId);
        }
        break;
      }
      case 'Home': {
        event.preventDefault();
        const first = visibleNodes[0];
        if (first) focusNode(first.node.folder.id);
        break;
      }
      case 'End': {
        event.preventDefault();
        const last = visibleNodes[visibleNodes.length - 1];
        if (last) focusNode(last.node.folder.id);
        break;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        onSelect(node.folder.id);
        break;
      }
      case 'F2': {
        if (onRenameFolder) {
          event.preventDefault();
          startRename(node.folder);
        }
        break;
      }
      case 'Delete': {
        if (onRequestDeleteFolder) {
          event.preventDefault();
          onRequestDeleteFolder(node.folder);
        }
        break;
      }
      case 'ContextMenu':
      case 'F10': {
        if (hasActions && (event.key === 'ContextMenu' || event.shiftKey)) {
          event.preventDefault();
          const rowEl = itemRefs.current.get(node.folder.id);
          if (rowEl) {
            setMenuState({ folder: node.folder, anchorEl: rowEl });
          }
        }
        break;
      }
      default:
        break;
    }
  };

  const renderNode = (node: FolderTreeNode) => {
    const { folder, children } = node;
    const hasChildren = children.length > 0;
    const isExpanded = hasChildren && expandedIds.has(folder.id);

    return (
      <Box key={folder.id} role="none">
        <FolderTreeRow
          node={node}
          folders={folders}
          isSelected={selectedId === folder.id}
          isExpanded={isExpanded}
          isTabbable={folder.id === tabbableId}
          isRenaming={renamingId === folder.id}
          isMenuTarget={menuState?.folder.id === folder.id}
          isDropDisallowed={disallowedDropIds.has(folder.id)}
          recentDropBadge={recentDrop?.folderId === folder.id ? recentDrop.badge : null}
          recentDropToken={recentDrop?.folderId === folder.id ? recentDrop.id : null}
          count={counts?.get(folder.id)}
          compact={compact}
          hasActions={hasActions}
          renameValue={renameValue}
          renameError={renameError}
          renameInputRef={renameInputRef}
          onRegisterItemRef={handleRegisterItemRef}
          onSelect={onSelect}
          onToggleExpand={onToggleExpand}
          onKeyDown={handleKeyDown}
          onContextMenu={handleContextMenu}
          onOpenButtonMenu={handleOpenButtonMenu}
          onRenameChange={(val) => {
            setRenameValue(val);
            if (renameError) setRenameError(null);
          }}
          onRenameKeyDown={handleRenameInputKeyDown}
          onRenameBlur={handleRenameBlur}
          onConfirmRename={(f) => commitRename(f, { restoreFocus: true })}
          onCancelRename={(id) => cancelRename(id)}
          onMoveFolder={onMoveFolder}
          onMoveMethod={onMoveMethod}
        />

        {hasChildren && isExpanded && (
          <Box role="group">{children.map((child) => renderNode(child))}</Box>
        )}
      </Box>
    );
  };

  const activeMenuFolder = menuState?.folder ?? null;

  return (
    <>
      <Box role="tree" aria-label={t('folderTree.treeAriaLabel')} sx={{ display: 'flex', flexDirection: 'column' }}>
        {nodes.map((node) => renderNode(node))}
      </Box>

      {draggingNestedFolder && onMoveFolder && (
        <LibraryRootDropZone folders={folders} onMoveFolder={onMoveFolder} />
      )}

      {hasActions && (
        <WorkbenchContextMenu anchor={menuState} onClose={closeMenu}>
          {onRequestCreateSubfolder && (
            <MenuItem
              onClick={() => {
                const target = activeMenuFolder;
                closeMenu();
                if (target) onRequestCreateSubfolder(target);
              }}
            >
              <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
                <FolderPlus size={14} />
              </ListItemIcon>
              <ListItemText
                primary={t('folderTree.menu.newSubfolder')}
                slotProps={{ primary: { sx: { fontSize: 12.5 } } }}
              />
            </MenuItem>
          )}

          {onRenameFolder && (
            <MenuItem
              onClick={() => {
                const target = activeMenuFolder;
                if (target) startRename(target);
                closeMenu();
              }}
            >
              <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
                <Pencil size={14} />
              </ListItemIcon>
              <ListItemText
                primary={t('folderTree.menu.rename')}
                slotProps={{ primary: { sx: { fontSize: 12.5 } } }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ ml: 2, fontSize: 11 }}>
                F2
              </Typography>
            </MenuItem>
          )}

          {onRequestMoveFolder && (
            <MenuItem
              onClick={() => {
                const target = activeMenuFolder;
                closeMenu();
                if (target) onRequestMoveFolder(target);
              }}
            >
              <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
                <FolderInput size={14} />
              </ListItemIcon>
              <ListItemText
                primary={t('folderTree.menu.moveTo')}
                slotProps={{ primary: { sx: { fontSize: 12.5 } } }}
              />
            </MenuItem>
          )}

          {(onRequestCreateSubfolder || onRenameFolder || onRequestMoveFolder) &&
            onRequestDeleteFolder && <Divider sx={{ my: 0.5 }} />}

          {onRequestDeleteFolder && (
            <MenuItem
              onClick={() => {
                const target = activeMenuFolder;
                closeMenu();
                if (target) onRequestDeleteFolder(target);
              }}
              sx={{ color: 'var(--wb-danger)' }}
            >
              <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-danger)' }}>
                <Trash2 size={14} />
              </ListItemIcon>
              <ListItemText
                primary={t('folderTree.menu.delete')}
                slotProps={{ primary: { sx: { fontSize: 12.5, color: 'inherit' } } }}
              />
              <Typography
                variant="caption"
                sx={{ ml: 2, fontSize: 11, color: 'var(--wb-danger)', opacity: 0.8 }}
              >
                Del
              </Typography>
            </MenuItem>
          )}
        </WorkbenchContextMenu>
      )}
    </>
  );
}
