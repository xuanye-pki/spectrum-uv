import { useMemo } from 'react';
import {
  Box,
  Button,
  Divider,
  IconButton,
  InputAdornment,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import { type CellStyle, type ColDef, type ICellRendererParams } from 'ag-grid-community';
import { Group, Panel } from 'react-resizable-panels';
import { Copy, Folder, FolderOpen, Plus, Search, Star } from 'lucide-react';
import { METHOD_FOLDERS, METHOD_TYPES, type MethodRecord, type MethodType } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { ResizeHandle } from '@/components/common/ResizeHandle';

export function MethodsExplorer() {
  const density = useWorkbenchStore((s) => s.density);
  const explorerGridTheme = useWorkbenchGridTheme({ rowHeight: density === 'compact' ? 34 : 40 });
  const methods = useWorkbenchStore((s) => s.methods);
  const folderId = useWorkbenchStore((s) => s.explorerFolderId);
  const search = useWorkbenchStore((s) => s.explorerSearch);
  const typeFilter = useWorkbenchStore((s) => s.explorerTypeFilter);
  const selectedId = useWorkbenchStore((s) => s.explorerSelectedId);

  const setExplorerFolder = useWorkbenchStore((s) => s.setExplorerFolder);
  const setExplorerSearch = useWorkbenchStore((s) => s.setExplorerSearch);
  const setExplorerTypeFilter = useWorkbenchStore((s) => s.setExplorerTypeFilter);
  const setExplorerSelectedId = useWorkbenchStore((s) => s.setExplorerSelectedId);
  const toggleFavorite = useWorkbenchStore((s) => s.toggleFavorite);
  const openMethodTab = useWorkbenchStore((s) => s.openMethodTab);
  const openNewDialog = useWorkbenchStore((s) => s.openNewDialog);

  const filteredMethods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return methods.filter((m) => {
      if (folderId === 'fav' && !m.isFavorited) return false;
      if (folderId !== 'all' && folderId !== 'fav' && m.folderId !== folderId) return false;
      if (typeFilter !== 'ALL' && m.methodType !== typeFilter) return false;
      if (q) {
        return (
          m.name.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.instrumentSubType.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [methods, folderId, search, typeFilter]);

  const previewMethod = useMemo(() => {
    return methods.find((m) => m.id === selectedId) ?? filteredMethods[0] ?? null;
  }, [methods, selectedId, filteredMethods]);

  const colDefs = useMemo<ColDef<MethodRecord>[]>(
    () => [
      {
        headerName: '★',
        field: 'isFavorited',
        width: 54,
        minWidth: 54,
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
        flex: 1.5,
        minWidth: 190,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return (
            <Stack sx={{ justifyContent: 'center', height: '100%', lineHeight: 1.25 }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
                {row.name}
                {row.dirty && (
                  <Box component="span" sx={{ color: 'warning.main', ml: 0.5 }}>
                    *
                  </Box>
                )}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap>
                {row.description || '—'}
              </Typography>
            </Stack>
          );
        },
      },
      {
        headerName: 'Method Type',
        field: 'methodType',
        width: 155,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodTypeBadge type={params.data.methodType} /> : null,
      },
      {
        headerName: 'Status',
        field: 'status',
        width: 120,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) =>
          params.data ? <MethodStatusBadge status={params.data.status} /> : null,
      },
      {
        headerName: 'Rev',
        field: 'version',
        width: 76,
        minWidth: 72,
        valueFormatter: (p) => `v${p.value}`,
      },
      {
        headerName: 'Instrument',
        field: 'instrumentSubType',
        width: 120,
      },
      {
        headerName: 'Modified',
        field: 'updatedAt',
        width: 175,
        valueGetter: (p) => (p.data ? `${p.data.updatedAt} · ${p.data.updatedBy}` : ''),
      },
      {
        headerName: 'Action',
        width: 92,
        minWidth: 92,
        sortable: false,
        resizable: false,
        cellStyle: { display: 'flex', alignItems: 'center', textOverflow: 'clip' } as CellStyle,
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

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
      <Group orientation="horizontal" style={{ width: '100%', height: '100%' }}>
        {/* Left Folder Tree */}
        <Panel defaultSize={220} minSize={170} maxSize={320}>
          <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box
              sx={{
                minHeight: 'var(--wb-panel-header)',
                px: 'var(--wb-inset)',
                display: 'flex',
                alignItems: 'center',
                borderBottom: '1px solid var(--wb-rule)',
              }}
            >
              <Typography variant="h3">Library Folders</Typography>
            </Box>
            <Box sx={{ flex: 1, p: 'var(--wb-inset)', overflowY: 'auto' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, px: 1, display: 'block', mb: 0.5 }}>
                Quick Views
              </Typography>
              <List dense disablePadding sx={{ mb: 1.5 }}>
                {METHOD_FOLDERS.filter((f) => f.virtual).map((f) => {
                  const count = f.id === 'all' ? methods.length : methods.filter((m) => m.isFavorited).length;
                  const selected = folderId === f.id;
                  return (
                    <ListItemButton
                      key={f.id}
                      selected={selected}
                      onClick={() => setExplorerFolder(f.id)}
                      sx={{
                        borderRadius: 'var(--wb-radius)',
                        mb: 0.25,
                        py: 0.5,
                        color: selected ? 'var(--wb-accent)' : 'text.primary',
                        '&.Mui-selected': { bgcolor: 'var(--wb-selection)' },
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 26, color: selected ? 'var(--wb-accent)' : 'var(--wb-muted)' }}>
                        {f.id === 'fav' ? <Star size={14} /> : <FolderOpen size={14} />}
                      </ListItemIcon>
                      <ListItemText primary={f.name} slotProps={{ primary: { sx: { fontSize: 13, fontWeight: selected ? 600 : 400 } } }} />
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
              <List dense disablePadding>
                {METHOD_FOLDERS.filter((f) => !f.virtual).map((f) => {
                  const count = methods.filter((m) => m.folderId === f.id).length;
                  const selected = folderId === f.id;
                  return (
                    <ListItemButton
                      key={f.id}
                      selected={selected}
                      onClick={() => setExplorerFolder(f.id)}
                      sx={{
                        borderRadius: 'var(--wb-radius)',
                        mb: 0.25,
                        py: 0.5,
                        color: selected ? 'var(--wb-accent)' : 'text.primary',
                        '&.Mui-selected': { bgcolor: 'var(--wb-selection)' },
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 26, color: selected ? 'var(--wb-accent)' : 'var(--wb-muted)' }}>
                        <Folder size={14} />
                      </ListItemIcon>
                      <ListItemText primary={f.name} slotProps={{ primary: { sx: { fontSize: 13, fontWeight: selected ? 600 : 400 } } }} />
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {count}
                      </Typography>
                    </ListItemButton>
                  );
                })}
              </List>
            </Box>
          </Box>
        </Panel>

        <ResizeHandle />

        {/* Center High-Density AG Grid List */}
        <Panel minSize={360}>
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: 'var(--wb-surface)' }}>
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
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flex: '1 1 340px', minWidth: 0 }}>
                <TextField
                  placeholder="e.g., DNA, Lambda 365+"
                  value={search}
                  onChange={(e) => setExplorerSearch(e.target.value)}
                  sx={{ flex: '1 1 180px', minWidth: 160, maxWidth: 270 }}
                  slotProps={{
                    htmlInput: { 'aria-label': 'Search methods' },
                    input: {
                      startAdornment: (
                        <InputAdornment position="start">
                          <Search size={14} />
                        </InputAdornment>
                      ),
                    },
                  }}
                />
                <TextField
                  select
                  value={typeFilter}
                  onChange={(e) => setExplorerTypeFilter(e.target.value as 'ALL' | MethodType)}
                  sx={{ width: 176, flexShrink: 0 }}
                >
                  <MenuItem value="ALL">All Method Types</MenuItem>
                  {METHOD_TYPES.map((t) => (
                    <MenuItem key={t.key} value={t.key}>
                      {t.label}
                    </MenuItem>
                  ))}
                </TextField>
              </Stack>

              <Stack direction="row" spacing={1}>
                <Button variant="outlined" startIcon={<Copy size={14} />} onClick={() => openNewDialog('clone', previewMethod?.id)}>
                  Clone Method
                </Button>
                <Button variant="contained" startIcon={<Plus size={14} />} onClick={() => openNewDialog('blank')}>
                  New Method
                </Button>
              </Stack>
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

        <ResizeHandle />

        {/* Right Quick Preview Panel */}
        <Panel defaultSize={290} minSize={230} maxSize={420}>
          <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box
              sx={{
                minHeight: 'var(--wb-panel-header)',
                px: 'var(--wb-inset)',
                display: 'flex',
                alignItems: 'center',
                borderBottom: '1px solid var(--wb-rule)',
              }}
            >
              <Typography variant="h3">Method Inspector</Typography>
            </Box>
            <Box sx={{ flex: 1, p: 'var(--wb-inset)', display: 'flex', flexDirection: 'column', gap: 1.5, overflowY: 'auto' }}>
              {previewMethod ? (
                <>
                  <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="h3" noWrap>
                        {previewMethod.name}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" className="tabular-nums">
                        ID #{previewMethod.id} · v{previewMethod.version}
                      </Typography>
                    </Box>
                    <MethodStatusBadge status={previewMethod.status} />
                  </Stack>

                  <Divider />

                  <Typography variant="body2" color="text.secondary">
                    {previewMethod.description || 'No description provided.'}
                  </Typography>

                  <Box
                    className="tabular-nums"
                    sx={{
                      p: 'var(--wb-inset)',
                      borderRadius: 'var(--wb-radius-panel)',
                      bgcolor: 'var(--wb-subtle)',
                      border: '1px solid var(--wb-rule)',
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      gap: 1.25,
                    }}
                  >
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Method Type</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {METHOD_TYPES.find((t) => t.key === previewMethod.methodType)?.label ?? previewMethod.methodType}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Instrument</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{previewMethod.instrumentSubType}</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Scan Range</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {previewMethod.dataCollection.start}–{previewMethod.dataCollection.end} nm
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Slit / Speed</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {previewMethod.dataCollection.slitWidth} nm / {previewMethod.dataCollection.scanSpeed}
                      </Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Samples</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{previewMethod.samples.length} rows</Typography>
                    </Box>
                    <Box>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Processing</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {previewMethod.processSteps.filter((p) => p.enabled).length} active
                      </Typography>
                    </Box>
                  </Box>

                  <Stack spacing={1} sx={{ mt: 'auto', pt: 1.5 }}>
                    <Button variant="contained" fullWidth onClick={() => openMethodTab(previewMethod.id)}>
                      Open Method
                    </Button>
                    <Button variant="outlined" fullWidth onClick={() => openNewDialog('clone', previewMethod.id)}>
                      Clone Method
                    </Button>
                  </Stack>
                </>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  No method selected
                </Typography>
              )}
            </Box>
          </Box>
        </Panel>
      </Group>
    </Box>
  );
}
