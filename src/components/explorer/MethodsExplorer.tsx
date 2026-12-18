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
import { themeQuartz, type ColDef, type ICellRendererParams } from 'ag-grid-community';
import { Group, Panel } from 'react-resizable-panels';
import { Copy, Folder, FolderOpen, Plus, Search, Star } from 'lucide-react';
import { METHOD_FOLDERS, METHOD_TYPES, type MethodRecord, type MethodType } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { ResizeHandle } from '@/components/common/ResizeHandle';

const explorerGridTheme = themeQuartz.withParams({
  fontFamily: `'Noto Sans SC', sans-serif`,
  fontSize: 12.5,
  headerFontSize: 12,
  rowHeight: 38,
  headerHeight: 34,
  accentColor: '#4600B9',
  borderColor: '#E2E5EE',
  headerBackgroundColor: '#F6F7FB',
  selectedRowBackgroundColor: '#F3EEFF',
});

export function MethodsExplorer() {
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
        width: 48,
        sortable: false,
        resizable: false,
        cellRenderer: (params: ICellRendererParams<MethodRecord>) => {
          const row = params.data;
          if (!row) return null;
          return (
            <IconButton
              size="small"
              onClick={(e) => {
                e.stopPropagation();
                toggleFavorite(row.id);
              }}
              sx={{ color: row.isFavorited ? '#D97706' : '#A1A1AA' }}
            >
              <Star size={14} fill={row.isFavorited ? '#D97706' : 'none'} />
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
        width: 68,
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
        width: 90,
        sortable: false,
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
              sx={{ height: 24, minHeight: 24, px: 1.25, fontSize: 12 }}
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
          <Box sx={{ height: '100%', bgcolor: '#F8F9FC', p: 1.5, overflowY: 'auto' }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, px: 1, display: 'block', mb: 0.75 }}>
              Quick Views
            </Typography>
            <List dense disablePadding sx={{ mb: 2 }}>
              {METHOD_FOLDERS.filter((f) => f.virtual).map((f) => {
                const count = f.id === 'all' ? methods.length : methods.filter((m) => m.isFavorited).length;
                const selected = folderId === f.id;
                return (
                  <ListItemButton
                    key={f.id}
                    selected={selected}
                    onClick={() => setExplorerFolder(f.id)}
                    sx={{ borderRadius: 1, mb: 0.25, py: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 26, color: selected ? 'primary.main' : 'text.secondary' }}>
                      {f.id === 'fav' ? <Star size={14} /> : <FolderOpen size={14} />}
                    </ListItemIcon>
                    <ListItemText primary={f.name} slotProps={{ primary: { sx: { fontSize: 12.5, fontWeight: selected ? 600 : 400 } } }} />
                    <Typography variant="caption" color="text.secondary" className="tabular-nums">
                      {count}
                    </Typography>
                  </ListItemButton>
                );
              })}
            </List>

            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, px: 1, display: 'block', mb: 0.75 }}>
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
                    sx={{ borderRadius: 1, mb: 0.25, py: 0.5 }}
                  >
                    <ListItemIcon sx={{ minWidth: 26, color: selected ? 'primary.main' : 'text.secondary' }}>
                      <Folder size={14} />
                    </ListItemIcon>
                    <ListItemText primary={f.name} slotProps={{ primary: { sx: { fontSize: 12.5, fontWeight: selected ? 600 : 400 } } }} />
                    <Typography variant="caption" color="text.secondary" className="tabular-nums">
                      {count}
                    </Typography>
                  </ListItemButton>
                );
              })}
            </List>
          </Box>
        </Panel>

        <ResizeHandle />

        {/* Center High-Density AG Grid List */}
        <Panel minSize={360}>
          <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: '#FFFFFF' }}>
            <Box
              sx={{
                p: 1.5,
                borderBottom: '1px solid',
                borderColor: 'divider',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', flex: 1, minWidth: 240 }}>
                <TextField
                  placeholder="Search by name, description, or instrument..."
                  value={search}
                  onChange={(e) => setExplorerSearch(e.target.value)}
                  sx={{ width: 270 }}
                  slotProps={{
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
                  sx={{ width: 170 }}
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
                  Clone Template
                </Button>
                <Button variant="contained" startIcon={<Plus size={14} />} onClick={() => openNewDialog('blank')}>
                  New Method
                </Button>
              </Stack>
            </Box>

            <Box sx={{ flex: 1, minHeight: 0, width: '100%' }}>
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
          <Box sx={{ height: '100%', bgcolor: '#FFFFFF', p: 2, display: 'flex', flexDirection: 'column', gap: 1.5, overflowY: 'auto' }}>
            {previewMethod ? (
              <>
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography variant="subtitle1" noWrap>
                      {previewMethod.name}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" className="tabular-nums">
                      ID #{previewMethod.id} · v{previewMethod.version}
                    </Typography>
                  </Box>
                  <MethodStatusBadge status={previewMethod.status} />
                </Stack>

                <Divider />

                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.5 }}>
                  {previewMethod.description || 'No description provided'}
                </Typography>

                <Box
                  className="tabular-nums"
                  sx={{
                    p: 1.5,
                    borderRadius: 1.5,
                    bgcolor: '#F8F9FC',
                    border: '1px solid',
                    borderColor: 'divider',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: 1.25,
                  }}
                >
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Method Type</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{previewMethod.methodType}</Typography>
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
                      {previewMethod.dataCollection.slitWidth}nm / {previewMethod.dataCollection.scanSpeed}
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

                <Stack spacing={1} sx={{ mt: 'auto', pt: 2 }}>
                  <Button variant="contained" fullWidth onClick={() => openMethodTab(previewMethod.id)}>
                    Open in Workbench
                  </Button>
                  <Button variant="outlined" fullWidth onClick={() => openNewDialog('clone', previewMethod.id)}>
                    Clone as New Method
                  </Button>
                </Stack>
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Select a method row to preview its parameters
              </Typography>
            )}
          </Box>
        </Panel>
      </Group>
    </Box>
  );
}
