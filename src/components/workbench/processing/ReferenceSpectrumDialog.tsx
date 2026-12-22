import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import type {
  ColDef,
  GridApi,
  GridReadyEvent,
  RowClickedEvent,
  SelectionChangedEvent,
} from 'ag-grid-community';
import { Upload, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { ReferenceSpectrumRecord } from '@/schemas/processingSchema';
import {
  formatSpectrumRangeLabel,
  makeUniqueSpectrumName,
  parseTwoColumnSpectrumText,
} from '@/utils/processingChain';
import { buildReferenceSpectrumChartOption } from '@/utils/spectrumEngine';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { typography } from '@/theme/designTokens';
import { SpectrumChart } from '@/components/common/SpectrumChart';
import { FormInput } from '@/components/form';

type SourceTab = 'All' | 'CurrentMethod' | 'SavedTask' | 'ImportedFile';

interface ReferenceSpectrumDialogProps {
  open: boolean;
  multiple?: boolean;
  /**
   * 'replace' (default for Arithmetic / Difference): pre-selects `selectedIds`.
   * 'insert' (for Equation formula insertion): starts with an empty pending insert list
   * while clearly marking already-bound `boundIds` as "In use" so re-opening never duplicates prior bindings.
   */
  mode?: 'replace' | 'insert';
  selectedIds?: string[];
  boundIds?: string[];
  onClose: () => void;
  onSelect: (records: ReferenceSpectrumRecord[]) => void;
}

export function ReferenceSpectrumDialog({
  open,
  multiple = false,
  mode = 'replace',
  selectedIds = [],
  boundIds = [],
  onClose,
  onSelect,
}: ReferenceSpectrumDialogProps) {
  const { t } = useTranslation(['methods', 'common']);
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const density = useWorkbenchStore((s) => s.density);
  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const addReferenceSpectrum = useWorkbenchStore((s) => s.addReferenceSpectrum);
  const notify = useWorkbenchStore((s) => s.notify);
  const gridTheme = useWorkbenchGridTheme();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const gridApiRef = useRef<GridApi<ReferenceSpectrumRecord> | null>(null);
  const syncingGridRef = useRef(false);
  const wasOpenRef = useRef(false);

  // Three decoupled states: ordered pending selection IDs, visible filtered subset, and focused preview record
  const [sourceTab, setSourceTab] = useState<SourceTab>('All');
  const [search, setSearch] = useState('');
  const [selectedIdList, setSelectedIdList] = useState<string[]>(() =>
    mode === 'insert'
      ? []
      : selectedIds.filter((id) => referenceSpectra.some((r) => r.id === id))
  );
  const [previewId, setPreviewId] = useState<string | null>(() =>
    mode === 'insert' ? (boundIds[0] ?? referenceSpectra[0]?.id ?? null) : (selectedIds[0] ?? null)
  );
  const [importing, setImporting] = useState(false);

  const boundIdSet = useMemo(() => new Set(boundIds), [boundIds]);

  // Preserve exact user selection order when resolving records
  const selectedRecords = useMemo(() => {
    const byId = new Map(referenceSpectra.map((r) => [r.id, r]));
    const ordered: ReferenceSpectrumRecord[] = [];
    for (const id of selectedIdList) {
      const rec = byId.get(id);
      if (rec) ordered.push(rec);
    }
    return ordered;
  }, [referenceSpectra, selectedIdList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return referenceSpectra.filter((rec) => {
      if (sourceTab !== 'All' && rec.source !== sourceTab) return false;
      if (!q) return true;
      return (
        rec.name.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.rangeLabel.toLowerCase().includes(q)
      );
    });
  }, [referenceSpectra, sourceTab, search]);

  const syncGridSelection = useCallback((idsToSelect: string[]) => {
    const api = gridApiRef.current;
    if (!api || api.isDestroyed()) return;
    const idSet = new Set(idsToSelect);
    syncingGridRef.current = true;
    try {
      api.forEachNode((node) => {
        const shouldSelect = Boolean(node.data && idSet.has(node.data.id));
        if (node.isSelected() !== shouldSelect) {
          node.setSelected(shouldSelect, false);
        }
      });
    } finally {
      syncingGridRef.current = false;
    }
  }, []);

  // Reset uncommitted selection & filters strictly on closed -> open transition; clear destroyed Grid API on close
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setSourceTab('All');
      setSearch('');
      if (mode === 'insert') {
        setSelectedIdList([]);
        setPreviewId(boundIds[0] ?? referenceSpectra[0]?.id ?? null);
      } else {
        const validIds = selectedIds.filter((id) => referenceSpectra.some((r) => r.id === id));
        setSelectedIdList(validIds);
        setPreviewId(validIds[0] ?? null);
      }
    } else if (!open && wasOpenRef.current) {
      gridApiRef.current = null;
    }
    wasOpenRef.current = open;
  }, [open, mode, selectedIds, boundIds, referenceSpectra]);

  useEffect(() => {
    if (!open) return;
    syncGridSelection(selectedIdList);
  }, [open, filtered, selectedIdList, syncGridSelection]);

  const previewRecord = useMemo(() => {
    if (previewId) {
      const found = referenceSpectra.find((r) => r.id === previewId);
      if (found) return found;
    }
    return selectedRecords[0] ?? null;
  }, [previewId, referenceSpectra, selectedRecords]);

  const previewOption = useMemo(
    () => buildReferenceSpectrumChartOption(previewRecord, themeMode, density),
    [previewRecord, themeMode, density]
  );

  const colDefs = useMemo<ColDef<ReferenceSpectrumRecord>[]>(
    () => [
      { field: 'name', headerName: t('methods:processing.referenceDialog.columns.spectrumName'), flex: 1.5, minWidth: 165 },
      {
        headerName: t('methods:processing.referenceDialog.columns.data'),
        width: 118,
        valueGetter: (p) => {
          const base = p.data?.simulated
            ? t('methods:processing.referenceDialog.dataSimulated')
            : t('methods:processing.referenceDialog.dataFile');
          return p.data && boundIdSet.has(p.data.id)
            ? t('methods:processing.referenceDialog.dataInUse', { base })
            : base;
        },
      },
      { field: 'rangeLabel', headerName: t('methods:processing.referenceDialog.columns.range'), width: 112 },
      { field: 'ordinate', headerName: t('methods:processing.referenceDialog.columns.unit'), width: 62 },
      { field: 'capturedAt', headerName: t('methods:processing.referenceDialog.columns.timestamp'), width: 132 },
    ],
    [boundIdSet, t]
  );

  const handleGridReady = (event: GridReadyEvent<ReferenceSpectrumRecord>) => {
    gridApiRef.current = event.api;
    syncGridSelection(selectedIdList);
  };

  const handleRowClicked = (event: RowClickedEvent<ReferenceSpectrumRecord>) => {
    if (event.data) {
      setPreviewId(event.data.id);
    }
  };

  const handleSelectionChanged = (event: SelectionChangedEvent<ReferenceSpectrumRecord>) => {
    if (syncingGridRef.current || event.api.isDestroyed()) return;
    const visibleSelectedRows = event.api.getSelectedRows();
    const visibleSelectedIds = new Set(visibleSelectedRows.map((r) => r.id));

    if (!multiple) {
      const next = visibleSelectedRows[0];
      if (next) {
        setSelectedIdList([next.id]);
        setPreviewId(next.id);
      } else if (selectedIdList.length > 0 && filtered.some((r) => r.id === selectedIdList[0])) {
        // Single-row mode forbids deselecting the active visible row; re-assert grid selection
        syncGridSelection(selectedIdList);
      }
      return;
    }

    // Preserve hidden cross-source selections AND preserve exact user click order
    const visibleIds = new Set(filtered.map((r) => r.id));
    setSelectedIdList((prev) => {
      const kept = prev.filter((id) => !visibleIds.has(id) || visibleSelectedIds.has(id));
      const keptSet = new Set(kept);
      const newlyChecked = filtered
        .filter((r) => visibleSelectedIds.has(r.id) && !keptSet.has(r.id))
        .map((r) => r.id);
      return [...kept, ...newlyChecked];
    });
    if (visibleSelectedRows.length > 0 && (!previewId || !visibleSelectedIds.has(previewId))) {
      setPreviewId(visibleSelectedRows[visibleSelectedRows.length - 1].id);
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || importing) return;

    setImporting(true);
    try {
      const text = await file.text();
      const result = parseTwoColumnSpectrumText(text);
      if (!result.ok) {
        notify(result.error, 'error');
        return;
      }

      const parsed = result.points;
      const minX = parsed[0].x;
      const maxX = parsed[parsed.length - 1].x;
      const id = `ref_file_${Date.now()}`;
      const timestamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const uniqueName = makeUniqueSpectrumName(file.name, referenceSpectra);
      const record: ReferenceSpectrumRecord = {
        id,
        name: uniqueName,
        source: 'ImportedFile',
        category: 'SampleResultData',
        methodType: 'Scan',
        abscissaUnit: 'nm',
        minX,
        maxX,
        rangeLabel: formatSpectrumRangeLabel(minX, maxX, 'nm'),
        ordinate: 'A',
        capturedAt: timestamp,
        simulated: false,
        profile: 'solvent',
        points: parsed,
      };
      addReferenceSpectrum(record);
      setSourceTab('ImportedFile');
      setSelectedIdList((prev) => (multiple ? [...prev.filter((x) => x !== id), id] : [id]));
      setPreviewId(id);
      notify(t('methods:processing.referenceDialog.importedToast', { count: parsed.length, name: uniqueName }), 'success');
    } catch {
      notify(t('methods:processing.referenceDialog.importFailedToast', { name: file.name }), 'error');
    } finally {
      setImporting(false);
    }
  };

  const confirmLabel =
    mode === 'insert'
      ? selectedRecords.length > 1
        ? t('methods:processing.referenceDialog.confirmInsertMany', { count: selectedRecords.length })
        : t('methods:processing.referenceDialog.confirmInsertOne')
      : multiple && selectedRecords.length > 1
        ? t('methods:processing.referenceDialog.confirmUseMany', { count: selectedRecords.length })
        : t('methods:processing.referenceDialog.confirmUseOne');

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          py: 1.25,
          px: 2,
          borderBottom: '1px solid var(--wb-rule)',
        }}
      >
        <Typography variant="h3" component="span">
          {mode === 'insert'
            ? t('methods:processing.referenceDialog.titleInsert')
            : multiple
              ? t('methods:processing.referenceDialog.titleSelectMultiple')
              : t('methods:processing.referenceDialog.titleSelectSingle')}
        </Typography>
        <IconButton size="small" aria-label={t('methods:processing.referenceDialog.closeAria')} onClick={onClose}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.tsv,.txt"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <Tabs
            value={sourceTab}
            onChange={(_, v: SourceTab) => setSourceTab(v)}
            sx={{
              minHeight: 32,
              '& .MuiTab-root': {
                minHeight: 32,
                py: 0.5,
                px: 1.25,
                fontSize: typography.bodyMd.fontSize,
              },
            }}
          >
            <Tab value="All" label={t('methods:processing.referenceDialog.tabs.all')} />
            <Tab value="CurrentMethod" label={t('methods:processing.referenceDialog.tabs.currentMethod')} />
            <Tab value="SavedTask" label={t('methods:processing.referenceDialog.tabs.savedTasks')} />
            <Tab value="ImportedFile" label={t('methods:processing.referenceDialog.tabs.imported')} />
          </Tabs>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <Box sx={{ width: 185 }}>
              <FormInput
                ariaLabel={t('methods:processing.referenceDialog.filterAria')}
                placeholder={t('methods:processing.referenceDialog.filterPlaceholder')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Box>
            <Button
              variant="outlined"
              color="inherit"
              disabled={importing}
              startIcon={<Upload size={14} />}
              onClick={() => fileInputRef.current?.click()}
            >
              {importing
                ? t('methods:processing.referenceDialog.importing')
                : t('methods:processing.referenceDialog.importFile')}
            </Button>
          </Stack>
        </Stack>

        <Box sx={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.5fr) minmax(240px, 1fr)', gap: 1.5, minHeight: 280 }}>
          <Box className="wb-grid" sx={{ height: 280, width: '100%' }}>
            <AgGridReact<ReferenceSpectrumRecord>
              theme={gridTheme}
              rowData={filtered}
              columnDefs={colDefs}
              rowSelection={
                multiple
                  ? {
                      mode: 'multiRow',
                      checkboxes: true,
                      headerCheckbox: false,
                      enableClickSelection: false,
                    }
                  : {
                      mode: 'singleRow',
                      checkboxes: false,
                      enableClickSelection: 'enableSelection',
                    }
              }
              getRowId={(p) => p.data.id}
              onGridReady={handleGridReady}
              onGridPreDestroyed={() => {
                gridApiRef.current = null;
              }}
              onRowDataUpdated={() => syncGridSelection(selectedIdList)}
              onRowClicked={handleRowClicked}
              onSelectionChanged={handleSelectionChanged}
              onRowDoubleClicked={(ev) => {
                if (!ev.data) return;
                if (!multiple) {
                  onSelect([ev.data]);
                  onClose();
                } else {
                  setPreviewId(ev.data.id);
                }
              }}
            />
          </Box>

          <Paper
            variant="outlined"
            sx={{
              p: 1.25,
              borderColor: 'var(--wb-rule)',
              bgcolor: 'var(--wb-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 0.75,
            }}
          >
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
                {t('methods:processing.referenceDialog.previewHeading')}
              </Typography>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                {previewRecord && boundIdSet.has(previewRecord.id) && (
                  <span className="wb-pill">{t('methods:processing.referenceDialog.pillInUse')}</span>
                )}
                {previewRecord?.simulated && <span className="wb-pill">{t('methods:processing.referenceDialog.pillSimulated')}</span>}
              </Stack>
            </Stack>
            {previewRecord ? (
              <>
                <Typography variant="body2" noWrap sx={{ fontWeight: 600 }} title={previewRecord.name}>
                  {previewRecord.name}
                </Typography>
                <SpectrumChart option={previewOption} height={185} />
                <Typography variant="caption" color="text.secondary" className="tabular-nums">
                  {previewRecord.rangeLabel} · {previewRecord.ordinate}
                  {previewRecord.points ? t('methods:processing.referenceDialog.pointsCount', { count: previewRecord.points.length }) : ''}
                </Typography>
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {t('methods:processing.referenceDialog.noSpectrumSelected')}
              </Typography>
            )}
          </Paper>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2, py: 1.25, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Typography variant="caption" color="text.secondary" sx={{ mr: 'auto' }}>
          {selectedRecords.length > 0
            ? t('methods:processing.referenceDialog.selectedCount', { count: selectedRecords.length })
            : mode === 'insert' && boundIdSet.size > 0
              ? t('methods:processing.referenceDialog.boundHint', { count: boundIdSet.size })
              : t('methods:processing.referenceDialog.formatHint')}
        </Typography>
        <Button variant="outlined" color="inherit" onClick={onClose}>
          {t('common:actions.cancel')}
        </Button>
        <Button
          variant="contained"
          disabled={selectedRecords.length === 0}
          onClick={() => {
            onSelect(selectedRecords);
            onClose();
          }}
        >
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
