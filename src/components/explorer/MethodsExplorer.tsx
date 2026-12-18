import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { draggable } from '@atlaskit/pragmatic-drag-and-drop/element/adapter';
import { AgGridReact } from 'ag-grid-react';
import { type CellStyle, type ColDef, type ICellRendererParams } from 'ag-grid-community';
import { Group, Panel } from 'react-resizable-panels';
import {
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Copy,
  FolderOpen,
  FolderPlus,
  GripVertical,
  PanelRight,
  Plus,
  Search,
  Star,
} from 'lucide-react';
import {
  buildFolderTree,
  getDescendantFolderIds,
  getExpandableFolderIds,
  getFolderPath,
  getFolderPathSegments,
  METHOD_TYPES,
  type MethodFolder,
  type MethodRecord,
  type MethodType,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { formatDateTimeTooltip, formatDateTimeWithTz, parseTimestampMs } from '@/utils/dateTime';
import { attachCompactDragPreview, createMethodDragData } from '@/utils/workbenchDnd';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { ResizeHandle } from '@/components/common/ResizeHandle';
import { FormInput, FormSelect } from '@/components/form';
import {
  CreateFolderDialog,
  DeleteFolderDialog,
  MoveFolderDialog,
  MoveMethodDialog,
} from '@/components/dialogs/FolderDialogs';
import { FolderTree } from './FolderTree';
import { MethodInspectorPanel } from './MethodInspectorPanel';

function DraggableMethodNameCell({ row }: { row: MethodRecord }) {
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
          badge: 'Method',
        });
      },
      onDragStart: () => setIsDragging(true),
      onDrop: () => setIsDragging(false),
    });
  }, [row.id]);

  const tooltipContent = (
    <Box sx={{ maxWidth: 360 }}>
      <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: 'anywhere', color: 'inherit' }}>
        {liveMethod.name}
        {liveMethod.dirty ? ' *' : ''}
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
          opacity: 0.42,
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
            overflowWrap: 'anywhere',
            flex: 1,
            minWidth: 0,
          }}
        >
          {liveMethod.name}
          {liveMethod.dirty && (
            <Box component="span" sx={{ color: 'warning.main', ml: 0.5 }}>
              *
            </Box>
          )}
        </Typography>
      </Tooltip>
    </Box>
  );
}

export function MethodsExplorer() {
  const density = useWorkbenchStore((s) => s.density);
  const explorerGridTheme = useWorkbenchGridTheme({ rowHeight: density === 'compact' ? 44 : 50 });
  const folders = useWorkbenchStore((s) => s.folders);
  const methods = useWorkbenchStore((s) => s.methods);
  const folderId = useWorkbenchStore((s) => s.explorerFolderId);
  const search = useWorkbenchStore((s) => s.explorerSearch);
  const typeFilter = useWorkbenchStore((s) => s.explorerTypeFilter);
  const selectedId = useWorkbenchStore((s) => s.explorerSelectedId);
  const inspectorOpen = useWorkbenchStore((s) => s.explorerInspectorOpen);

  const setExplorerFolder = useWorkbenchStore((s) => s.setExplorerFolder);
  const setExplorerSearch = useWorkbenchStore((s) => s.setExplorerSearch);
  const setExplorerTypeFilter = useWorkbenchStore((s) => s.setExplorerTypeFilter);
  const setExplorerSelectedId = useWorkbenchStore((s) => s.setExplorerSelectedId);
  const setExplorerInspectorOpen = useWorkbenchStore((s) => s.setExplorerInspectorOpen);
  const toggleExplorerInspector = useWorkbenchStore((s) => s.toggleExplorerInspector);
  const toggleFavorite = useWorkbenchStore((s) => s.toggleFavorite);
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
  }, [methods, folders, folderId, activeFolderScopeIds, search, typeFilter]);

  const previewMethod = useMemo(() => {
    return methods.find((m) => m.id === selectedId) ?? filteredMethods[0] ?? null;
  }, [methods, selectedId, filteredMethods]);

  const colDefs = useMemo<ColDef<MethodRecord>[]>(
    () => [
      {
        headerName: '★',
        field: 'isFavorited',
        width: 48,
        minWidth: 48,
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
              aria-label={row.isFavorited ? `Remove ${row.name} from favorites` : `Add ${row.name} to favorites`}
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
        headerName: 'Method Name',
        field: 'name',
        flex: 2.2,
        minWidth: 250,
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
        headerName: 'Method Type',
        field: 'methodType',
        width: 168,
        minWidth: 162,
        cellStyle: { display: 'flex', alignItems: 'center', textOverflow: 'clip' } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodTypeBadge type={params.data.methodType} /> : null,
      },
      {
        headerName: 'Status',
        field: 'status',
        width: 122,
        minWidth: 118,
        cellStyle: { display: 'flex', alignItems: 'center', textOverflow: 'clip' } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodStatusBadge status={params.data.status} /> : null,
      },
      {
        headerName: 'Rev',
        field: 'version',
        width: 64,
        minWidth: 60,
        valueFormatter: (p) => `v${p.value}`,
      },
      {
        headerName: 'Instrument',
        field: 'instrumentSubType',
        width: 118,
        minWidth: 105,
      },
      {
        headerName: 'Modified',
        field: 'updatedAt',
        width: 215,
        minWidth: 195,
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
              title={`${detailed} · Modified by ${row.updatedBy}`}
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
                  by {row.updatedBy}
                </Typography>
              </Stack>
            </Tooltip>
          );
        },
      },
      {
        headerName: 'Action',
        width: 84,
        minWidth: 84,
        pinned: 'right',
        sortable: false,
        resizable: false,
        cellStyle: { display: 'flex', alignItems: 'center', justifyContent: 'center', textOverflow: 'clip' } as CellStyle,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return (
            <Button
              size="small"
              variant="outlined"
              onClick={(e) => {
                e.stopPropagation();
                openMethodTab(row.id);
              }}
              sx={{ height: 24, minHeight: 24, minWidth: 56, px: 1.25, fontSize: 12 }}
            >
              Open
            </Button>
          );
        },
      },
    ],
    [openMethodTab, toggleFavorite]
  );

  const isFiltered = search.trim().length > 0 || typeFilter !== 'ALL' || folderId !== 'all';

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
      <Group orientation="horizontal" style={{ width: '100%', height: '100%' }}>
        {/* Left Nested Folder Tree */}
        <Panel defaultSize={230} minSize={180} maxSize={340}>
          <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box
              sx={{
                minHeight: 'var(--wb-panel-header)',
                px: 'var(--wb-inset)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 0.5,
                borderBottom: '1px solid var(--wb-rule)',
                flexShrink: 0,
              }}
            >
              <Typography variant="h3" noWrap>
                Library Folders
              </Typography>
              <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', flexShrink: 0 }}>
                <Tooltip title="New folder">
                  <IconButton
                    size="small"
                    aria-label="New folder"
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
                  <Tooltip title={allExpanded ? 'Collapse all folders' : 'Expand all folders'}>
                    <IconButton
                      size="small"
                      aria-label={allExpanded ? 'Collapse all folders' : 'Expand all folders'}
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
                Quick Views
              </Typography>
              <List dense disablePadding sx={{ mb: 1.5 }}>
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
                        borderRadius: 'var(--wb-radius)',
                        mb: '2px',
                        py: 0.5,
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
                        primary={f.name}
                        slotProps={{ primary: { noWrap: true, sx: { fontSize: 13, fontWeight: selected ? 600 : 400 } } }}
                      />
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {count}
                      </Typography>
                    </ListItemButton>
                  );
                })}
              </List>

              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, px: 1, display: 'block', mb: 0.5 }}>
                Method Folders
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
                    No folders
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={<FolderPlus size={13} />}
                    onClick={() => setCreateDialogState({ open: true, parentId: null })}
                  >
                    New Folder
                  </Button>
                </Box>
              )}
            </Box>
          </Box>
        </Panel>

        <ResizeHandle />

        {/* Center High-Density AG Grid List */}
        <Panel minSize={360}>
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: 'var(--wb-surface)', minWidth: 0 }}>
            {/* Search & Action Toolbar */}
            <Box
              sx={{
                minHeight: 'var(--wb-toolbar)',
                px: 'var(--wb-inset)',
                py: 0.75,
                borderBottom: '1px solid var(--wb-rule)',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Box
                component="search"
                sx={{ display: 'flex', alignItems: 'center', gap: 1, flex: '1 1 320px', minWidth: 0 }}
              >
                <FormInput
                  type="search"
                  ariaLabel="Search methods"
                  placeholder="e.g., DNA, USP, Lambda 365+"
                  spellCheck={false}
                  startIcon={<Search size={14} />}
                  value={search}
                  onChange={(e) => setExplorerSearch(e.target.value)}
                  sx={{ flex: '1 1 180px', minWidth: 150, maxWidth: 270 }}
                />
                <FormSelect<'ALL' | MethodType>
                  ariaLabel="Filter by method type"
                  value={typeFilter}
                  options={[
                    { value: 'ALL', label: 'All Method Types' },
                    ...METHOD_TYPES.map((t) => ({ value: t.key, label: t.label })),
                  ]}
                  onChange={setExplorerTypeFilter}
                  sx={{ width: 176, flexShrink: 0 }}
                />
              </Box>

              <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                <Button variant="outlined" startIcon={<Copy size={14} />} onClick={() => openNewDialog('clone', previewMethod?.id)}>
                  Clone Method
                </Button>
                <Button variant="contained" startIcon={<Plus size={14} />} onClick={() => openNewDialog('blank')}>
                  New Method
                </Button>

                <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

                <Tooltip title={inspectorOpen ? 'Hide method inspector' : 'Show method inspector'}>
                  <IconButton
                    aria-label={inspectorOpen ? 'Hide method inspector' : 'Show method inspector'}
                    aria-pressed={inspectorOpen}
                    onClick={toggleExplorerInspector}
                    sx={{
                      border: '1px solid',
                      borderColor: inspectorOpen ? 'var(--wb-selection-border)' : 'var(--wb-rule-strong)',
                      bgcolor: inspectorOpen ? 'var(--wb-selection)' : 'var(--wb-surface)',
                      color: inspectorOpen ? 'var(--wb-accent)' : 'var(--wb-muted)',
                    }}
                  >
                    <PanelRight size={16} />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>

            {/* Folder Scope Breadcrumb Strip */}
            <Box
              component="nav"
              aria-label="Current folder path"
              sx={{
                minHeight: 28,
                px: 'var(--wb-inset)',
                py: 0.25,
                bgcolor: 'var(--wb-subtle)',
                borderBottom: '1px solid var(--wb-rule)',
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
                    Favorites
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
                      All Methods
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

              <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ flexShrink: 0 }}>
                {isFiltered
                  ? `${filteredMethods.length} of ${methods.length} methods`
                  : `${methods.length} ${methods.length === 1 ? 'method' : 'methods'}`}
              </Typography>
            </Box>

            <Box className="wb-grid" sx={{ flex: 1, minHeight: 0, width: '100%' }}>
              <AgGridReact<MethodRecord>
                theme={explorerGridTheme}
                rowData={filteredMethods}
                columnDefs={colDefs}
                getRowId={(p) => String(p.data.id)}
                rowSelection={{ mode: 'singleRow', checkboxes: false }}
                onRowClicked={(e) => e.data && setExplorerSelectedId(e.data.id)}
                onRowDoubleClicked={(e) => e.data && openMethodTab(e.data.id)}
                suppressCellFocus
              />
            </Box>
          </Box>
        </Panel>

        {/* Collapsible Right Method Inspector */}
        {inspectorOpen && (
          <>
            <ResizeHandle />
            <Panel defaultSize={315} minSize={255} maxSize={440}>
              <MethodInspectorPanel
                method={previewMethod}
                folders={folders}
                recentlyMovedLabel={
                  previewMethod && lastMoveFeedback?.methodId === previewMethod.id
                    ? lastMoveFeedback.badge === 'Restored'
                      ? 'Restored'
                      : 'Moved'
                    : null
                }
                onCollapse={() => setExplorerInspectorOpen(false)}
                onOpenMethod={openMethodTab}
                onCloneMethod={(id) => openNewDialog('clone', id)}
                onToggleFavorite={toggleFavorite}
                onMoveMethod={setMoveMethodTarget}
              />
            </Panel>
          </>
        )}
      </Group>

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
