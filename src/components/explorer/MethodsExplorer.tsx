import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import {
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { WorkbenchContextMenu, type ContextMenuAnchor } from '@/components/common/WorkbenchContextMenu';
import { draggable } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { AgGridReact } from 'ag-grid-react';
import {
  type CellContextMenuEvent,
  type CellFocusedEvent,
  type CellKeyDownEvent,
  type CellStyle,
  type ColDef,
  type ICellRendererParams,
} from 'ag-grid-community';
import { Panel } from 'react-resizable-panels';
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  ExternalLink,
  FolderInput,
  FolderOpen,
  FolderPlus,
  GripVertical,
  MoreHorizontal,
  Plus,
  RotateCcw,
  Search,
  SearchX,
  Star,
  Trash2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  buildFolderTree,
  getDescendantFolderIds,
  getExpandableFolderIds,
  getFolderPath,
  getFolderPathSegments,
  isMethodReadOnly,
  METHOD_TYPES,
  MethodStatusSchema,
  type MethodFolder,
  type MethodRecord,
  type MethodStatus,
  type MethodType,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { formatDateTimeTooltip, formatDateTimeWithTz, parseTimestampMs } from '@/utils/dateTime';
import { attachCompactDragPreview, createMethodDragData } from '@/utils/workbenchDnd';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { useWorkspacePanels } from '@/components/common/useWorkspacePanels';
import { PanelToggle, ResizeGroup, ResizeHandle } from '@/components/common/ResizeHandle';
import { FormInput, FormSelect } from '@/components/form';
import {
  CreateFolderDialog,
  DeleteFolderDialog,
  MoveFolderDialog,
  MoveMethodDialog,
} from '@/components/dialogs/FolderDialogs';
import { FolderTree } from './FolderTree';
import { MethodInspectorPanel } from './MethodInspectorPanel';

interface RowMenuState extends ContextMenuAnchor {
  method: MethodRecord;
}

function renderBreakableMethodName(name: string) {
  const parts = name.split('_');
  if (parts.length <= 1) return name;
  return parts.map((part, idx) => (
    <Fragment key={idx}>
      {part}
      {idx < parts.length - 1 && (
        <>
          _<wbr />
        </>
      )}
    </Fragment>
  ));
}

function FavoriteHeader() {
  const { t } = useTranslation('methods');
  return (
    <Tooltip title={t('explorer.favorites')} placement="top" describeChild>
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '100%',
          color: 'var(--wb-muted)',
        }}
      >
        <Star size={13} aria-hidden="true" />
        <span className="sr-only">{t('explorer.favorites')}</span>
      </Box>
    </Tooltip>
  );
}

function ActionsHeader() {
  const { t } = useTranslation('methods');
  return <span className="sr-only">{t('explorer.actions')}</span>;
}

interface ExplorerNoRowsOverlayProps {
  hasActiveFilters: boolean;
  folderId: string;
  onClearFilters: () => void;
  onNewMethod: () => void;
}

function ExplorerNoRowsOverlay({
  hasActiveFilters,
  folderId,
  onClearFilters,
  onNewMethod,
}: ExplorerNoRowsOverlayProps) {
  const { t } = useTranslation('methods');
  const isFav = folderId === 'fav';
  return (
    <Stack
      spacing={1}
      sx={{
        alignItems: 'center',
        justifyContent: 'center',
        p: 3,
        textAlign: 'center',
        pointerEvents: 'auto',
      }}
    >
      <Box sx={{ color: 'var(--wb-muted)', display: 'inline-flex' }} aria-hidden="true">
        {hasActiveFilters ? (
          <SearchX size={24} />
        ) : isFav ? (
          <Star size={24} />
        ) : (
          <FolderOpen size={24} />
        )}
      </Box>
      <Typography variant="body1" sx={{ fontWeight: 600, color: 'var(--wb-text)' }}>
        {hasActiveFilters
          ? t('explorer.empty.noMatching')
          : isFav
            ? t('explorer.empty.noFavorites')
            : t('explorer.empty.emptyFolder')}
      </Typography>
      {hasActiveFilters ? (
        <Button
          size="small"
          variant="outlined"
          startIcon={<RotateCcw size={13} />}
          onClick={onClearFilters}
        >
          {t('explorer.clearFiltersButton')}
        </Button>
      ) : (
        !isFav && (
          <Button
            size="small"
            variant="outlined"
            startIcon={<Plus size={13} />}
            onClick={onNewMethod}
          >
            {t('explorer.newMethod')}
          </Button>
        )
      )}
    </Stack>
  );
}

function DraggableMethodNameCell({ row }: { row: MethodRecord }) {
  const { t } = useTranslation('methods');
  const cellRef = useRef<HTMLDivElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const folders = useWorkbenchStore((s) => s.folders);
  const liveMethod = useWorkbenchStore((s) => s.methods.find((m) => m.id === row.id)) ?? row;
  const folderPath = useMemo(() => getFolderPath(liveMethod.folderId, folders), [liveMethod.folderId, folders]);

  const liveMethodRef = useRef(liveMethod);
  liveMethodRef.current = liveMethod;

  useEffect(() => {
    const el = cellRef.current;
    if (!el) return;
    return draggable({
      element: el,
      getInitialData: () => createMethodDragData(liveMethodRef.current),
      onGenerateDragPreview: ({ nativeSetDragImage }) => {
        attachCompactDragPreview({
          nativeSetDragImage,
          label: liveMethodRef.current.name,
          badge: t('explorer.dragBadge'),
        });
      },
      onDragStart: () => setIsDragging(true),
      onDrop: () => setIsDragging(false),
    });
  }, [row.id, t]);

  const tooltipContent = (
    <Box sx={{ maxWidth: 360 }}>
      <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere', color: 'inherit' }}>
        {liveMethod.name}
        {liveMethod.dirty ? t('explorer.unsavedSuffix') : ''}
      </Typography>
      {liveMethod.description && (
        <Typography variant="caption" sx={{ display: 'block', mt: 0.5, opacity: 0.9, color: 'inherit' }}>
          {liveMethod.description}
        </Typography>
      )}
      <Typography variant="caption" sx={{ display: 'block', mt: 0.5, opacity: 0.75, color: 'inherit' }}>
        {folderPath}
      </Typography>
    </Box>
  );

  return (
    <Box
      ref={cellRef}
      data-draggable-method-id={liveMethod.id}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 0.5,
        width: '100%',
        height: '100%',
        minWidth: 0,
        cursor: isDragging ? 'grabbing' : 'grab',
        opacity: isDragging ? 0.45 : 1,
        WebkitUserSelect: 'none',
        userSelect: 'none',
        '& .wb-drag-grip': {
          opacity: 0.28,
          transition: 'opacity 100ms ease-out',
        },
        '&:hover .wb-drag-grip': {
          opacity: 0.95,
        },
      }}
    >
      <Box
        className="wb-drag-grip"
        aria-hidden="true"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          flexShrink: 0,
          color: 'var(--wb-muted)',
          touchAction: 'none',
        }}
      >
        <GripVertical size={13} />
      </Box>
      <Tooltip title={tooltipContent} enterDelay={350} placement="top-start" disableHoverListener={isDragging}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flex: 1, minWidth: 0 }}>
          <Typography
            variant="body2"
            sx={{
              fontWeight: 600,
              lineHeight: 1.32,
              whiteSpace: 'normal',
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
              overflowWrap: 'break-word',
              minWidth: 0,
            }}
          >
            {renderBreakableMethodName(liveMethod.name)}
          </Typography>
          {liveMethod.dirty && (
            <Tooltip title={t('explorer.unsavedChanges')} placement="top">
              <Box
                component="span"
                role="img"
                aria-label={t('explorer.unsavedChanges')}
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: '50%',
                  bgcolor: 'var(--wb-warning)',
                  flexShrink: 0,
                }}
              />
            </Tooltip>
          )}
        </Box>
      </Tooltip>
    </Box>
  );
}

export function MethodsExplorer() {
  const { t } = useTranslation('methods');
  const { t: tCommon } = useTranslation('common');
  const libraryRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Keep both side headers aligned when the search controls wrap.
  useEffect(() => {
    const toolbar = toolbarRef.current;
    if (!toolbar) return;
    const observer = new ResizeObserver(([entry]) => {
      libraryRef.current?.style.setProperty('--wb-library-header', `${entry.borderBoxSize[0].blockSize}px`);
    });
    observer.observe(toolbar, { box: 'border-box' });
    return () => observer.disconnect();
  }, []);

  const gridRef = useRef<AgGridReact<MethodRecord> | null>(null);
  const density = useWorkbenchStore((s) => s.density);
  const explorerGridTheme = useWorkbenchGridTheme({ rowHeight: density === 'compact' ? 42 : 48, wrapperBorder: false });
  const folders = useWorkbenchStore((s) => s.folders);
  const methods = useWorkbenchStore((s) => s.methods);
  const folderId = useWorkbenchStore((s) => s.explorerFolderId);
  const search = useWorkbenchStore((s) => s.explorerSearch);
  const typeFilter = useWorkbenchStore((s) => s.explorerTypeFilter);
  const statusFilter = useWorkbenchStore((s) => s.explorerStatusFilter);
  const selectedId = useWorkbenchStore((s) => s.explorerSelectedId);
  const inspectorOpen = useWorkbenchStore((s) => s.explorerInspectorOpen);
  const panels = useWorkspacePanels('library', inspectorOpen);

  const setExplorerFolder = useWorkbenchStore((s) => s.setExplorerFolder);
  const setExplorerSearch = useWorkbenchStore((s) => s.setExplorerSearch);
  const setExplorerTypeFilter = useWorkbenchStore((s) => s.setExplorerTypeFilter);
  const setExplorerStatusFilter = useWorkbenchStore((s) => s.setExplorerStatusFilter);
  const resetExplorerFilters = useWorkbenchStore((s) => s.resetExplorerFilters);
  const setExplorerSelectedId = useWorkbenchStore((s) => s.setExplorerSelectedId);
  const toggleExplorerInspector = useWorkbenchStore((s) => s.toggleExplorerInspector);
  const toggleFavorite = useWorkbenchStore((s) => s.toggleFavorite);
  const deleteMethod = useWorkbenchStore((s) => s.deleteMethod);
  const openMethodTab = useWorkbenchStore((s) => s.openMethodTab);
  const openNewDialog = useWorkbenchStore((s) => s.openNewDialog);
  const createFolder = useWorkbenchStore((s) => s.createFolder);
  const renameFolder = useWorkbenchStore((s) => s.renameFolder);
  const deleteFolder = useWorkbenchStore((s) => s.deleteFolder);
  const moveFolder = useWorkbenchStore((s) => s.moveFolder);
  const moveMethodToFolder = useWorkbenchStore((s) => s.moveMethodToFolder);
  const lastMoveFeedback = useWorkbenchStore((s) => s.lastMoveFeedback);
  const clearMoveFeedback = useWorkbenchStore((s) => s.clearMoveFeedback);

  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);
  const expandableFolderIds = useMemo(() => getExpandableFolderIds(folders), [folders]);
  const [expandedFolderIds, setExpandedFolderIds] = useState<Set<string>>(
    () => new Set(expandableFolderIds)
  );
  const [createDialogState, setCreateDialogState] = useState<{ open: boolean; parentId: string | null }>({
    open: false,
    parentId: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<MethodFolder | null>(null);
  const [moveFolderTarget, setMoveFolderTarget] = useState<MethodFolder | null>(null);
  const [moveMethodTarget, setMoveMethodTarget] = useState<MethodRecord | null>(null);
  const [rowMenuState, setRowMenuState] = useState<RowMenuState | null>(null);

  // Ensure ancestor folders remain expanded when a nested folder is selected
  useEffect(() => {
    if (folderId === 'all' || folderId === 'fav') return;
    const segments = getFolderPathSegments(folderId, folders);
    if (segments.length <= 1) return;
    setExpandedFolderIds((prev) => {
      let changed = false;
      const next = new Set(prev);
      for (let i = 0; i < segments.length - 1; i += 1) {
        if (!next.has(segments[i].id)) {
          next.add(segments[i].id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [folderId, folders]);

  // Expand ancestors and auto-clear in-place drop confirmation after a brief window
  useEffect(() => {
    if (!lastMoveFeedback) return;
    const segments = getFolderPathSegments(lastMoveFeedback.folderId, folders);
    if (segments.length > 1) {
      setExpandedFolderIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        for (let i = 0; i < segments.length - 1; i += 1) {
          if (!next.has(segments[i].id)) {
            next.add(segments[i].id);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }
    const timer = window.setTimeout(() => {
      clearMoveFeedback(lastMoveFeedback.id);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [lastMoveFeedback, folders, clearMoveFeedback]);

  const allExpanded = expandableFolderIds.length > 0 && expandableFolderIds.every((id) => expandedFolderIds.has(id));

  const handleToggleFolderExpand = useCallback((id: string) => {
    setExpandedFolderIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleToggleExpandAll = useCallback(() => {
    setExpandedFolderIds(allExpanded ? new Set() : new Set(expandableFolderIds));
  }, [allExpanded, expandableFolderIds]);

  const handleFolderCreated = useCallback(
    (created: MethodFolder) => {
      if (created.parentId) {
        setExpandedFolderIds((prev) => {
          const next = new Set(prev);
          next.add(created.parentId!);
          return next;
        });
      }
      setExplorerFolder(created.id);
    },
    [setExplorerFolder]
  );

  const handleMoveFolder = useCallback(
    (sourceId: string, targetParentId: string | null) => {
      const result = moveFolder(sourceId, targetParentId);
      if (result.ok && targetParentId) {
        setExpandedFolderIds((prev) => {
          const next = new Set(prev);
          next.add(targetParentId);
          return next;
        });
      }
      return result;
    },
    [moveFolder]
  );

  // Recursive method count per real folder
  const folderCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const folder of folders) {
      if (folder.virtual) continue;
      const descendantIds = getDescendantFolderIds(folder.id, folders);
      let count = 0;
      for (const m of methods) {
        if (descendantIds.has(m.folderId)) count += 1;
      }
      map.set(folder.id, count);
    }
    return map;
  }, [folders, methods]);

  const activeFolderScopeIds = useMemo(() => {
    if (folderId === 'all' || folderId === 'fav') return null;
    return getDescendantFolderIds(folderId, folders);
  }, [folderId, folders]);

  const breadcrumbSegments = useMemo(() => {
    if (folderId === 'all' || folderId === 'fav') return [];
    return getFolderPathSegments(folderId, folders);
  }, [folderId, folders]);

  const filteredMethods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return methods.filter((m) => {
      if (folderId === 'fav' && !m.isFavorited) return false;
      if (activeFolderScopeIds && !activeFolderScopeIds.has(m.folderId)) return false;
      if (typeFilter !== 'ALL' && m.methodType !== typeFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (q) {
        const folderPath = getFolderPath(m.folderId, folders).toLowerCase();
        return (
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.instrumentSubType.toLowerCase().includes(q) ||
          m.updatedBy.toLowerCase().includes(q) ||
          folderPath.includes(q)
        );
      }
      return true;
    });
  }, [methods, folders, folderId, activeFolderScopeIds, search, typeFilter, statusFilter]);

  // Keep inspector strictly scoped to visible rows so empty/filtered views never show stale methods
  const previewMethod = useMemo(() => {
    return filteredMethods.find((m) => m.id === selectedId) ?? filteredMethods[0] ?? null;
  }, [filteredMethods, selectedId]);

  const syncGridSelection = useCallback((targetId: number | null) => {
    const api = gridRef.current?.api;
    if (!api || api.isDestroyed()) return;
    if (targetId === null) {
      api.deselectAll();
      return;
    }
    const targetNode = api.getRowNode(String(targetId));
    if (targetNode && !targetNode.isSelected()) {
      targetNode.setSelected(true, true);
    }
  }, []);

  useEffect(() => {
    syncGridSelection(previewMethod?.id ?? null);
  }, [previewMethod?.id, filteredMethods, syncGridSelection]);

  const openRowButtonMenu = useCallback((event: MouseEvent<HTMLButtonElement>, row: MethodRecord) => {
    event.stopPropagation();
    setExplorerSelectedId(row.id);
    setRowMenuState({ method: row, anchorEl: event.currentTarget });
  }, [setExplorerSelectedId]);

  const handleCellContextMenu = useCallback(
    (event: CellContextMenuEvent<MethodRecord>) => {
      if (!event.data) return;
      const mouseEvent = event.event as globalThis.MouseEvent | null;
      const cell = mouseEvent?.target instanceof Element ? mouseEvent.target.closest<HTMLElement>('.ag-cell') : null;
      if (!mouseEvent || !cell) return;
      mouseEvent.preventDefault();
      setExplorerSelectedId(event.data.id);
      setRowMenuState({
        method: event.data,
        anchorEl: cell,
        mousePosition: { left: mouseEvent.clientX, top: mouseEvent.clientY },
      });
    },
    [setExplorerSelectedId]
  );

  const handleCellFocused = useCallback(
    (event: CellFocusedEvent<MethodRecord>) => {
      if (event.rowIndex === null || event.rowIndex === undefined) return;
      const rowNode = event.api.getDisplayedRowAtIndex(event.rowIndex);
      if (rowNode?.data) {
        setExplorerSelectedId(rowNode.data.id);
        if (!rowNode.isSelected()) {
          rowNode.setSelected(true, true);
        }
      }
    },
    [setExplorerSelectedId]
  );

  const handleCellKeyDown = useCallback(
    (event: CellKeyDownEvent<MethodRecord>) => {
      const keyboardEvent = event.event as globalThis.KeyboardEvent | null;
      if (!keyboardEvent || !event.data) return;
      const targetEl = keyboardEvent.target as HTMLElement | null;
      if (targetEl?.closest('button, a, input')) return;
      if (keyboardEvent.key === 'Enter') {
        keyboardEvent.preventDefault();
        openMethodTab(event.data.id);
      } else if (keyboardEvent.key === 'ContextMenu' || (keyboardEvent.shiftKey && keyboardEvent.key === 'F10')) {
        keyboardEvent.preventDefault();
        const cellEl = targetEl?.closest('.ag-cell') as HTMLElement | null;
        if (cellEl) {
          setRowMenuState({ method: event.data, anchorEl: cellEl });
        }
      }
    },
    [openMethodTab]
  );

  const colDefs = useMemo<ColDef<MethodRecord>[]>(
    () => [
      {
        headerName: t('explorer.columns.favorites'),
        headerComponent: FavoriteHeader,
        field: 'isFavorited',
        width: 38,
        minWidth: 38,
        maxWidth: 38,
        sortable: false,
        resizable: false,
        cellStyle: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingInline: 0,
          textOverflow: 'clip',
        } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return (
            <IconButton
              size="small"
              aria-label={
                row.isFavorited
                  ? t('explorer.row.removeFavoriteAria', { name: row.name })
                  : t('explorer.row.addFavoriteAria', { name: row.name })
              }
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(row.id);
              }}
              sx={{ color: row.isFavorited ? 'var(--wb-warning)' : 'var(--wb-muted)' }}
            >
              <Star size={14} fill={row.isFavorited ? 'currentColor' : 'none'} />
            </IconButton>
          );
        },
      },
      {
        headerName: t('explorer.columns.methodName'),
        field: 'name',
        flex: 2.2,
        minWidth: 210,
        cellStyle: {
          display: 'flex',
          alignItems: 'center',
          overflow: 'hidden',
        } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return <DraggableMethodNameCell row={row} />;
        },
      },
      {
        headerName: t('explorer.columns.methodType'),
        field: 'methodType',
        width: 158,
        minWidth: 152,
        cellStyle: { display: 'flex', alignItems: 'center', textOverflow: 'clip' } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodTypeBadge type={params.data.methodType} /> : null,
      },
      {
        headerName: t('explorer.columns.status'),
        field: 'status',
        width: 108,
        minWidth: 104,
        cellStyle: { display: 'flex', alignItems: 'center', textOverflow: 'clip' } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodStatusBadge status={params.data.status} /> : null,
      },
      {
        headerName: t('explorer.columns.rev'),
        field: 'version',
        width: 52,
        minWidth: 48,
        cellStyle: { textAlign: 'right' } as CellStyle,
        valueFormatter: (p) => `v${p.value}`,
      },
      {
        headerName: t('explorer.columns.instrument'),
        field: 'instrumentSubType',
        width: 106,
        minWidth: 96,
      },
      {
        headerName: t('explorer.columns.modified'),
        field: 'updatedAt',
        width: 196,
        minWidth: 180,
        comparator: (a: string, b: string) => parseTimestampMs(a) - parseTimestampMs(b),
        cellStyle: {
          display: 'flex',
          alignItems: 'center',
          overflow: 'hidden',
        } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          const formatted = formatDateTimeWithTz(row.updatedAt);
          const detailed = formatDateTimeTooltip(row.updatedAt);
          return (
            <Tooltip
              title={t('explorer.row.modifiedTooltip', { detailed, user: row.updatedBy })}
              enterDelay={350}
              placement="top-start"
            >
              <Stack sx={{ justifyContent: 'center', minWidth: 0, width: '100%', lineHeight: 1.25 }}>
                <Typography
                  variant="body2"
                  noWrap
                  className="tabular-nums"
                  sx={{ fontSize: 12, color: 'var(--wb-text)', lineHeight: 1.3 }}
                >
                  {formatted}
                </Typography>
                <Typography variant="caption" color="text.secondary" noWrap sx={{ fontSize: 11.5, lineHeight: 1.25 }}>
                  {t('explorer.row.byUser', { user: row.updatedBy })}
                </Typography>
              </Stack>
            </Tooltip>
          );
        },
      },
      {
        headerName: t('explorer.columns.actions'),
        headerComponent: ActionsHeader,
        colId: 'actions',
        width: 40,
        minWidth: 40,
        maxWidth: 40,
        pinned: 'right',
        sortable: false,
        resizable: false,
        cellStyle: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingInline: 0,
          borderLeft: '1px solid var(--wb-rule)',
          textOverflow: 'clip',
        } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return (
            <Tooltip title={t('explorer.row.methodActionsTooltip')} enterDelay={400}>
              <IconButton
                size="small"
                aria-label={t('explorer.row.actionsForAria', { name: row.name })}
                aria-haspopup="menu"
                onClick={(e) => openRowButtonMenu(e, row)}
                sx={{ width: 26, height: 26, color: 'var(--wb-muted)', '&:hover': { color: 'var(--wb-text)' } }}
              >
                <MoreHorizontal size={15} />
              </IconButton>
            </Tooltip>
          );
        },
      },
    ],
    [openRowButtonMenu, toggleFavorite, t]
  );

  const hasActiveFilters = search.trim().length > 0 || typeFilter !== 'ALL' || statusFilter !== 'ALL';
  const isScopedOrFiltered = hasActiveFilters || folderId !== 'all';

  const noRowsOverlayParams = useMemo<ExplorerNoRowsOverlayProps>(
    () => ({
      hasActiveFilters,
      folderId,
      onClearFilters: resetExplorerFilters,
      onNewMethod: () => openNewDialog('blank'),
    }),
    [hasActiveFilters, folderId, resetExplorerFilters, openNewDialog]
  );

  const activeMenuMethod = rowMenuState
    ? (methods.find((m) => m.id === rowMenuState.method.id) ?? rowMenuState.method)
    : null;
  const activeMenuReadOnly = isMethodReadOnly(activeMenuMethod);

  return (
    <Box ref={libraryRef} sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
      <Typography component="h1" className="sr-only">
        {t('explorer.pageHeading')}
      </Typography>
      <ResizeGroup {...panels.groupProps} style={{ width: '100%', height: '100%' }}>
        {panels.leftOpen && (
          <>
            {/* Left Nested Folder Tree */}
            <Panel panelRef={panels.left} groupResizeBehavior="preserve-pixel-size" defaultSize={244} minSize={200} maxSize={340}>
              <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                <Box
                  sx={{
                    minHeight: 'var(--wb-library-header, var(--wb-toolbar))',
                    px: 'var(--wb-inset)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 0.5,
                    borderBottom: '1px solid var(--wb-rule-header)',
                    flexShrink: 0,
                  }}
                >
                  <Typography variant="h3" component="h2" noWrap>
                    {t('explorer.libraryFolders')}
                  </Typography>
                  <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                    <Tooltip title={t('explorer.newFolder')}>
                      <IconButton
                        size="small"
                        aria-label={t('explorer.newFolder')}
                        onClick={() =>
                          setCreateDialogState({
                            open: true,
                            parentId: folderId !== 'all' && folderId !== 'fav' ? folderId : null,
                          })
                        }
                        sx={{ width: 24, height: 24, color: 'var(--wb-muted)' }}
                      >
                        <FolderPlus size={14} />
                      </IconButton>
                    </Tooltip>
                    {expandableFolderIds.length > 0 && (
                      <Tooltip title={allExpanded ? t('explorer.collapseAllFolders') : t('explorer.expandAllFolders')}>
                        <IconButton
                          size="small"
                          aria-label={allExpanded ? t('explorer.collapseAllFolders') : t('explorer.expandAllFolders')}
                          onClick={handleToggleExpandAll}
                          sx={{ width: 24, height: 24, color: 'var(--wb-muted)' }}
                        >
                          {allExpanded ? <ChevronsDownUp size={14} /> : <ChevronsUpDown size={14} />}
                        </IconButton>
                      </Tooltip>
                    )}
                  </Stack>
                </Box>
                <Box sx={{ flex: 1, p: 'var(--wb-inset)', overflowY: 'auto' }}>
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, px: 1, display: 'block', mb: 0.5 }}>
                    {t('explorer.quickViews')}
                  </Typography>
                  <List component="div" dense disablePadding>
                    {folders.filter((f) => f.virtual).map((f) => {
                      const count = f.id === 'all' ? methods.length : methods.filter((m) => m.isFavorited).length;
                      const selected = folderId === f.id;
                      return (
                        <ListItemButton
                          key={f.id}
                          selected={selected}
                          onClick={() => setExplorerFolder(f.id)}
                          sx={{
                            position: 'relative',
                            minHeight: 'var(--wb-tree-row, 28px)',
                            borderRadius: 'var(--wb-radius)',
                            mb: '2px',
                            py: 0.25,
                            px: 1,
                            color: selected ? 'var(--wb-accent)' : 'text.primary',
                            '&.Mui-selected': { bgcolor: 'var(--wb-selection)' },
                            '&::before': selected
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
                          <ListItemIcon sx={{ minWidth: 24, color: selected ? 'var(--wb-accent)' : 'var(--wb-muted)' }}>
                            {f.id === 'fav' ? <Star size={14} /> : <FolderOpen size={14} />}
                          </ListItemIcon>
                          <ListItemText
                            primary={
                              f.id === 'all'
                                ? t('explorer.allMethods')
                                : f.id === 'fav'
                                  ? t('explorer.favorites')
                                  : f.name
                            }
                            slotProps={{ primary: { noWrap: true, sx: { fontSize: 13, fontWeight: selected ? 600 : 400 } } }}
                          />
                          <Typography
                            variant="caption"
                            className="tabular-nums"
                            sx={{
                              color: selected ? 'var(--wb-accent)' : 'text.secondary',
                              fontWeight: selected ? 600 : 400,
                            }}
                          >
                            {count}
                          </Typography>
                        </ListItemButton>
                      );
                    })}
                  </List>

                  <Divider sx={{ my: 1.25 }} />

                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, px: 1, display: 'block', mb: 0.5 }}>
                    {t('explorer.methodFolders')}
                  </Typography>
                  {folderTree.length > 0 ? (
                    <FolderTree
                      nodes={folderTree}
                      folders={folders}
                      selectedId={folderId}
                      expandedIds={expandedFolderIds}
                      onSelect={setExplorerFolder}
                      onToggleExpand={handleToggleFolderExpand}
                      counts={folderCounts}
                      onRequestCreateSubfolder={(parent) =>
                        setCreateDialogState({ open: true, parentId: parent.id })
                      }
                      onRenameFolder={renameFolder}
                      onRequestMoveFolder={setMoveFolderTarget}
                      onRequestDeleteFolder={setDeleteTarget}
                      onMoveFolder={handleMoveFolder}
                      onMoveMethod={moveMethodToFolder}
                      recentDrop={lastMoveFeedback}
                    />
                  ) : (
                    <Box
                      sx={{
                        p: 1.5,
                        border: '1px dashed var(--wb-rule)',
                        borderRadius: 'var(--wb-radius)',
                        textAlign: 'center',
                      }}
                    >
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                        {t('explorer.noFolders')}
                      </Typography>
                      <Button
                        size="small"
                        variant="outlined"
                        startIcon={<FolderPlus size={13} />}
                        onClick={() => setCreateDialogState({ open: true, parentId: null })}
                      >
                        {t('explorer.newFolderButton')}
                      </Button>
                    </Box>
                  )}
                </Box>
              </Box>
            </Panel>

            <ResizeHandle />
          </>
        )}

        {/* Center High-Density AG Grid List */}
        <Panel minSize={380}>
          <Box
            sx={{
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              bgcolor: 'var(--wb-surface)',
              minWidth: 0,
              containerType: 'inline-size',
            }}
          >
            {/* Search & Action Toolbar */}
            <Box
              ref={toolbarRef}
              sx={{
                minHeight: 'var(--wb-toolbar)',
                flexShrink: 0,
                px: 'var(--wb-inset)',
                py: 0.5,
                borderBottom: '1px solid var(--wb-rule-header)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 0.75,
              }}
            >
              <PanelToggle side="left" name={t('explorer.panelLeftName')} open={panels.leftOpen} onToggle={panels.toggleLeft} />
              <Box
                component="search"
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  flex: '1 1 400px',
                  '@container (max-width: 640px)': { flexBasis: 364 },
                  '@container (max-width: 430px)': { flexBasis: 300 },
                  minWidth: 0,
                }}
              >
                <FormInput
                  type="search"
                  ariaLabel={t('explorer.searchAria')}
                  placeholder={t('explorer.searchPlaceholder')}
                  spellCheck={false}
                  startIcon={<Search size={14} />}
                  value={search}
                  onChange={(e) => setExplorerSearch(e.target.value)}
                  sx={{ flex: '1 1 130px', minWidth: 0, maxWidth: 230 }}
                />
                <FormSelect<'ALL' | MethodType>
                  ariaLabel={t('explorer.filterTypeAria')}
                  value={typeFilter}
                  options={[
                    { value: 'ALL', label: t('explorer.allTypes') },
                    ...METHOD_TYPES.map((mt) => ({ value: mt.key, label: tCommon(`methodType.${mt.key}`) })),
                  ]}
                  onChange={setExplorerTypeFilter}
                  sx={{
                    width: 146,
                    flexShrink: 0,
                    '@container (max-width: 640px)': { width: 124 },
                  }}
                />
                <FormSelect<'ALL' | MethodStatus>
                  ariaLabel={t('explorer.filterStatusAria')}
                  value={statusFilter}
                  options={[
                    { value: 'ALL', label: t('explorer.allStatuses') },
                    ...MethodStatusSchema.options.map((st) => ({ value: st, label: tCommon(`methodStatus.${st}`) })),
                  ]}
                  onChange={setExplorerStatusFilter}
                  sx={{
                    width: 122,
                    flexShrink: 0,
                    '@container (max-width: 640px)': { width: 108 },
                  }}
                />
              </Box>

              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', ml: 'auto', flexShrink: 0 }}>
                <Button variant="contained" startIcon={<Plus size={14} />} onClick={() => openNewDialog('blank')}>
                  {t('explorer.newMethod')}
                </Button>

                <Divider orientation="vertical" flexItem sx={{ mx: 0.125 }} />

                <PanelToggle side="right" name={t('explorer.panelRightName')} open={inspectorOpen} onToggle={toggleExplorerInspector} />
              </Stack>
            </Box>

            {/* Folder Scope Breadcrumb Strip */}
            <Box
              component="nav"
              aria-label={t('explorer.breadcrumbAria')}
              sx={{
                minHeight: 28,
                px: 'var(--wb-inset)',
                py: 0.25,
                bgcolor: 'var(--wb-subtle)',
                borderBottom: '1px solid var(--wb-rule-header)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
                overflow: 'hidden',
              }}
            >
              <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0, overflow: 'hidden' }}>
                {folderId === 'fav' ? (
                  <Typography variant="caption" sx={{ fontWeight: 600, color: 'var(--wb-text)' }}>
                    {t('explorer.favorites')}
                  </Typography>
                ) : (
                  <>
                    <Box
                      component="button"
                      type="button"
                      onClick={() => setExplorerFolder('all')}
                      sx={{
                        border: 0,
                        p: 0,
                        bgcolor: 'transparent',
                        font: 'inherit',
                        fontSize: 12,
                        fontWeight: folderId === 'all' ? 600 : 400,
                        color: folderId === 'all' ? 'var(--wb-text)' : 'var(--wb-muted)',
                        cursor: folderId === 'all' ? 'default' : 'pointer',
                        whiteSpace: 'nowrap',
                        '&:hover': folderId === 'all' ? {} : { color: 'var(--wb-accent)' },
                      }}
                    >
                      {t('explorer.allMethods')}
                    </Box>
                    {breadcrumbSegments.map((seg, idx) => {
                      const isLast = idx === breadcrumbSegments.length - 1;
                      return (
                        <Stack key={seg.id} direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0 }}>
                          <ChevronRight size={12} style={{ color: 'var(--wb-muted)', flexShrink: 0 }} aria-hidden="true" />
                          <Box
                            component="button"
                            type="button"
                            onClick={() => setExplorerFolder(seg.id)}
                            sx={{
                              border: 0,
                              p: 0,
                              bgcolor: 'transparent',
                              font: 'inherit',
                              fontSize: 12,
                              fontWeight: isLast ? 600 : 400,
                              color: isLast ? 'var(--wb-text)' : 'var(--wb-muted)',
                              cursor: isLast ? 'default' : 'pointer',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              maxWidth: 200,
                              '&:hover': isLast ? {} : { color: 'var(--wb-accent)' },
                            }}
                            title={seg.name}
                          >
                            {seg.name}
                          </Box>
                        </Stack>
                      );
                    })}
                  </>
                )}
              </Stack>

              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexShrink: 0 }}>
                {hasActiveFilters && (
                  <Box
                    component="button"
                    type="button"
                    onClick={resetExplorerFilters}
                    sx={{
                      border: 0,
                      p: 0,
                      bgcolor: 'transparent',
                      font: 'inherit',
                      fontSize: 12,
                      fontWeight: 500,
                      color: 'var(--wb-accent)',
                      cursor: 'pointer',
                      '&:hover': { textDecoration: 'underline' },
                    }}
                  >
                    {t('explorer.clearFilters')}
                  </Box>
                )}
                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                  {isScopedOrFiltered
                    ? t('explorer.countFiltered', { filtered: filteredMethods.length, total: methods.length })
                    : t('explorer.countAll', { count: methods.length })}
                </Typography>
              </Stack>
            </Box>

            <Box className="wb-grid" sx={{ flex: 1, minHeight: 0, width: '100%' }}>
              <AgGridReact<MethodRecord>
                ref={gridRef}
                theme={explorerGridTheme}
                rowData={filteredMethods}
                columnDefs={colDefs}
                getRowId={(p) => String(p.data.id)}
                rowSelection={{ mode: 'singleRow', checkboxes: false }}
                preventDefaultOnContextMenu
                noRowsOverlayComponent={ExplorerNoRowsOverlay}
                noRowsOverlayComponentParams={noRowsOverlayParams}
                onGridReady={() => syncGridSelection(previewMethod?.id ?? null)}
                onModelUpdated={() => syncGridSelection(previewMethod?.id ?? null)}
                onRowClicked={(e) => e.data && setExplorerSelectedId(e.data.id)}
                onRowDoubleClicked={(e) => e.data && openMethodTab(e.data.id)}
                onCellFocused={handleCellFocused}
                onCellKeyDown={handleCellKeyDown}
                onCellContextMenu={handleCellContextMenu}
              />
            </Box>
          </Box>
        </Panel>

        {/* Collapsible Right Method Inspector */}
        {inspectorOpen && (
          <>
            <ResizeHandle />
            <Panel panelRef={panels.right} groupResizeBehavior="preserve-pixel-size" defaultSize={310} minSize={260} maxSize={440}>
              <MethodInspectorPanel
                method={previewMethod}
                folders={folders}
                recentlyMovedLabel={
                  previewMethod && lastMoveFeedback?.methodId === previewMethod.id
                    ? lastMoveFeedback.badge === 'Restored'
                      ? t('explorer.restoredBadge')
                      : t('explorer.movedBadge')
                    : null
                }
                onOpenMethod={openMethodTab}
                onCloneMethod={(id) => openNewDialog('clone', id)}
                onToggleFavorite={toggleFavorite}
                onMoveMethod={setMoveMethodTarget}
              />
            </Panel>
          </>
        )}
      </ResizeGroup>

      {/* Method Row Context / Actions Menu */}
      <WorkbenchContextMenu anchor={rowMenuState} onClose={() => setRowMenuState(null)}>
        <MenuItem
          onClick={() => {
            const target = activeMenuMethod;
            setRowMenuState(null);
            if (target) openMethodTab(target.id);
          }}
        >
          <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
            <ExternalLink size={14} />
          </ListItemIcon>
          <ListItemText primary={t('explorer.contextMenu.openMethod')} slotProps={{ primary: { sx: { fontSize: 12.5 } } }} />
        </MenuItem>

        <MenuItem
          onClick={() => {
            const target = activeMenuMethod;
            setRowMenuState(null);
            if (target) openNewDialog('clone', target.id);
          }}
        >
          <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
            <Copy size={14} />
          </ListItemIcon>
          <ListItemText primary={t('explorer.contextMenu.cloneMethod')} slotProps={{ primary: { sx: { fontSize: 12.5 } } }} />
        </MenuItem>

        <MenuItem
          onClick={() => {
            const target = activeMenuMethod;
            setRowMenuState(null);
            if (target) setMoveMethodTarget(target);
          }}
        >
          <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-muted)' }}>
            <FolderInput size={14} />
          </ListItemIcon>
          <ListItemText primary={t('explorer.contextMenu.moveToFolder')} slotProps={{ primary: { sx: { fontSize: 12.5 } } }} />
        </MenuItem>

        <MenuItem
          onClick={() => {
            const target = activeMenuMethod;
            setRowMenuState(null);
            if (target) toggleFavorite(target.id);
          }}
        >
          <ListItemIcon
            sx={{
              minWidth: 26,
              color: activeMenuMethod?.isFavorited ? 'var(--wb-warning)' : 'var(--wb-muted)',
            }}
          >
            <Star size={14} fill={activeMenuMethod?.isFavorited ? 'currentColor' : 'none'} />
          </ListItemIcon>
          <ListItemText
            primary={
              activeMenuMethod?.isFavorited
                ? t('explorer.contextMenu.removeFavorite')
                : t('explorer.contextMenu.addFavorite')
            }
            slotProps={{ primary: { sx: { fontSize: 12.5 } } }}
          />
        </MenuItem>

        <Divider sx={{ my: 0.5 }} />

        <MenuItem
          disabled={activeMenuReadOnly}
          onClick={() => {
            const target = activeMenuMethod;
            setRowMenuState(null);
            if (target) deleteMethod(target.id);
          }}
          sx={{ color: 'var(--wb-danger)' }}
        >
          <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-danger)' }}>
            <Trash2 size={14} />
          </ListItemIcon>
          <ListItemText
            primary={
              activeMenuReadOnly
                ? t('explorer.contextMenu.deleteControlled')
                : t('explorer.contextMenu.deleteMethod')
            }
            slotProps={{ primary: { sx: { fontSize: 12.5, color: 'inherit' } } }}
          />
        </MenuItem>
      </WorkbenchContextMenu>

      <CreateFolderDialog
        open={createDialogState.open}
        initialParentId={createDialogState.parentId}
        folders={folders}
        onClose={() => setCreateDialogState((prev) => ({ ...prev, open: false }))}
        onCreate={createFolder}
        onCreated={handleFolderCreated}
      />

      <DeleteFolderDialog
        folder={deleteTarget}
        folders={folders}
        methods={methods}
        onClose={() => setDeleteTarget(null)}
        onDelete={deleteFolder}
      />

      <MoveFolderDialog
        folder={moveFolderTarget}
        folders={folders}
        onClose={() => setMoveFolderTarget(null)}
        onMove={handleMoveFolder}
      />

      <MoveMethodDialog
        method={moveMethodTarget}
        folders={folders}
        onClose={() => setMoveMethodTarget(null)}
        onMove={moveMethodToFolder}
      />
    </Box>
  );
}
