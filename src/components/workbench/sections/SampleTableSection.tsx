import { commitSampleCell, commitSamplePaste, editableSampleCell, sampleChoices } from '../sampleEditing';
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type FormEvent } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import {
  type CellEditRequestEvent,
  type CellFocusedEvent,
  type CellStyle,
  type ColDef,
  type GridApi,
  type RowDragEndEvent,
} from 'ag-grid-community';
import { TriangleAlert, ArrowDown, ArrowUp, ClipboardPaste, Copy, PanelRight, Plus, Settings2, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  activeColumns,
  arrange,
  cellValue,
  finished,
  formatValue,
  groups,
  isColumnProtected,
  newSample,
  newSamples,
  repeatable,
  requiredCell,
} from '@/utils/sampleTable';
import { planSampleTablePaste } from '@/utils/samplePaste';
import type { MethodRecord, SampleRow } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { colors, spacing } from '@/theme/designTokens';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';
import { FormInput } from '@/components/form';

const sampleCountInputMax = 999;
const performanceWarningRows = 2000;

interface SampleTableSectionProps {
  method: MethodRecord;
  readOnly: boolean;
  preview?: { selected: string | null; select: (key: string) => void };
}

export function SampleTableSection({ method, readOnly, preview }: SampleTableSectionProps) {
  const { t } = useTranslation(['methods', 'common']);
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const sampleGridTheme = useWorkbenchGridTheme({ wrapperBorder: false });
  const palette = colors[themeMode];
  const selectedSampleId = useWorkbenchStore((s) => s.selectedSampleId);
  const setSelectedSampleId = useWorkbenchStore((s) => s.setSelectedSampleId);
  const setRightDockOpen = useWorkbenchStore((s) => s.setRightDockOpen);
  const setRightDockTab = useWorkbenchStore((s) => s.setRightDockTab);
  const setFormatDraft = useWorkbenchStore((s) => s.setFormatDraft);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const focus = useWorkbenchStore(s => s.sampleFocus);
  const [grid, setGrid] = useState<GridApi<SampleRow>>();
  const [countDraft, setCountDraft] = useState<string>();
  const [pasteDialogOpen, setPasteDialogOpen] = useState(false);
  const [pasteDraft, setPasteDraft] = useState('');
  const focusedCellRef = useRef<{ rowIndex: number; colKey: string | null } | null>(null);

  useEffect(() => {
    focusedCellRef.current = null;
  }, [method.id]);

  const f = method.tableFormat;
  const blocks = useMemo(() => groups(method.samples), [method.samples]);
  useEffect(() => {
    if (preview || !grid || grid.isDestroyed() || focus?.methodId !== method.id) return;
    const row = grid.getRowNode(focus.rowId);
    if (row && row.rowIndex !== null) {
      const visible = grid.getColumn(focus.column)?.isVisible();
      const key = visible ? focus.column : 'sampleId';
      grid.ensureIndexVisible(row.rowIndex, 'middle');
      grid.ensureColumnVisible(key);
      row.setSelected(true, true);
      grid.setFocusedCell(row.rowIndex, key);
      if (!visible) {
        const name = f.columns.find(column => column.key === focus.column)?.name ?? '';
        useWorkbenchStore.getState().notify(t('methods:sampleTable.hiddenColumnNotice', { name }), 'warning');
      }
    }
    useWorkbenchStore.setState({ sampleFocus: undefined });
  }, [grid, focus, method.id, f, preview, t]);
  const sampleOnlyCount = blocks.filter(([r]) => r.type === 'Sample').length;
  const controls = method.samples.filter(row => row.type === 'Control').length;
  const selected = blocks.findIndex(block => block.some(r => r.id === selectedSampleId));
  const measured = method.samples.some(finished);
  const locked = readOnly || measured;
  const colDefs = useMemo<ColDef<SampleRow>[]>(() => {
    const columns: ColDef<SampleRow>[] = [{
      headerName: '#', width: preview ? 54 : 72, resizable: false, pinned: preview ? 'left' : undefined,
      rowDrag: locked ? false : p => !p.data?.generated,
      valueGetter: p => (p.node?.rowIndex ?? 0) + 1,
    }];
    for (const c of activeColumns(f, method.accessories.cellChanger)) {
      if (c.hidden) continue;
      const choices = sampleChoices(c, method.accessories.cellCount);
      const isProtected = isColumnProtected(c);
      const tooltipParts: string[] = [];
      if (c.override) {
        tooltipParts.push(
          t('methods:sampleTable.defaultValue', { value: c.override.value, unit: c.unit ?? '' }).trim()
        );
      }
      if (isProtected) tooltipParts.push(t('methods:sampleTable.esDataProtection'));
      const headerClass = [
        preview?.selected === c.key ? 'wb-selected-column' : '',
        isProtected ? 'wb-protected-column' : '',
      ].filter(Boolean).join(' ') || undefined;
      columns.push({
        colId: c.key,
        headerTooltip: tooltipParts.length ? tooltipParts.join(' · ') : undefined,
        pinned: preview && c.key === 'sampleId' ? 'left' : undefined,
        headerClass,
        cellClass: isProtected ? 'wb-protected-cell' : undefined,
        headerName: (c.name || c.kind) + (c.unit ? ' (' + c.unit + ')' : '') + (c.required ? ' *' : ''),
        width: c.key === 'type' && f.replicates > 1 ? 166 : c.key === 'cell' ? 70 : c.key === 'status' ? 94 :
          Math.max(98, Math.min(260, (c.name.length + (c.unit?.length ?? 0)) * 8 + 50)),
        flex: c.key === 'comments' ? 1 : undefined,
        minWidth: c.key === 'comments' ? 125 : undefined,
        cellDataType: false,
        editable: p => !!p.data && editableSampleCell(method, p.data, c, readOnly, measured),
        valueGetter: p => p.data ? cellValue(p.data, c.key, f) : '',
        cellEditor: choices ? 'agSelectCellEditor' : 'agTextCellEditor',
        cellEditorParams: choices ? { values: choices } : undefined,
        valueFormatter: p => {
          const r = p.data;
          if (r && c.key === 'type' && repeatable(r) && f.replicates > 1) {
            return (r.type === 'Standard' ? 'Std ' : '') + f.mode.slice(0, -1) + ' ' + r.repeat;
          }
          return formatValue(c, p.value ?? '') || (requiredCell(c, r) ? t('methods:sampleTable.required') : '—');
        },
        cellStyle: (p): CellStyle | null => ({
          textAlign: c.numeric ? 'right' : 'left',
          backgroundColor: !p.value && requiredCell(c, p.data)
            ? palette.statusSurface.negative : 'transparent',
        }),
      });
    }
    return columns;
  }, [f, locked, readOnly, measured, method.accessories, palette, preview?.selected, t]);

  const edit = (e: CellEditRequestEvent<SampleRow>) => {
    const key = e.colDef.colId;
    const column = f.columns.find(c => c.key === key);
    if (!column || readOnly) return;
    commitSampleCell(method, e.data, column, String(e.newValue ?? ''));
  };

  const changeRows = (change: (items: SampleRow[][]) => void) => {
    if (locked) return;
    const items = [...blocks];
    change(items);
    mutateActiveMethod(m => {
      const rows = items.flatMap((block, groupOrder) => block.map(row => ({ ...row, groupOrder })));
      m.samples = arrange([...rows, ...m.samples.filter(r => r.generated)], f);
    });
  };
  const move = (from: number, to: number) => {
    if (from < 0 || to < 0 || to >= blocks.length || from === to) return;
    changeRows(items => items.splice(to, 0, ...items.splice(from, 1)));
  };
  const handleRowDragEnd = (e: RowDragEndEvent<SampleRow>) => {
    const index = (id?: string) => blocks.findIndex(block => block.some(r => r.id === id));
    move(index(e.node.data?.id), index(e.overNode?.data?.id));
  };
  const append = (items: SampleRow[][], source?: SampleRow) => {
    const row = newSample(items.flat(), f, method.accessories.cellCount, source);
    items.splice(source ? selected + 1 : items.length, 0, [row]);
    setSelectedSampleId(row.id);
    return row;
  };
  const handleAddSample = () => changeRows(items => append(items));
  const handleDuplicate = () => changeRows(items => append(items, blocks[selected][0]));
  const handleDelete = () => changeRows(items => {
    items.splice(selected, 1);
    setSelectedSampleId(items[Math.min(selected, items.length - 1)]?.[0].id ?? null);
  });
  const executeClipboardText = (text: string) => {
    if (preview || readOnly) return;
    const liveFocused = grid && !grid.isDestroyed() ? grid.getFocusedCell() : null;
    const anchor = liveFocused
      ? { rowIndex: liveFocused.rowIndex, colKey: liveFocused.column.getColId() }
      : focusedCellRef.current;
    const startRowIndex =
      anchor && anchor.rowIndex >= 0 && anchor.rowIndex < method.samples.length
        ? anchor.rowIndex
        : null;
    const startColKey = anchor?.colKey ?? null;
    const plan = planSampleTablePaste(method, text, { startRowIndex, startColKey, readOnly });
    commitSamplePaste(method, plan);
  };

  const handleGridPaste = (event: ClipboardEvent<HTMLDivElement>) => {
    if (preview || readOnly) return;
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!text) return;

    const target = event.target as HTMLElement | null;
    const inInlineEditor = Boolean(target?.closest('.ag-cell-inline-editing'));
    const inFormControl = Boolean(
      target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
    );

    if (inFormControl || inInlineEditor) {
      // Allow single-value native paste inside cell editors, but intercept multi-cell TSV/multiline paste.
      const isMultiCell = /[\t\r\n]/.test(text);
      if (!inInlineEditor || !isMultiCell) return;
      event.preventDefault();
      grid?.stopEditing(true);
      executeClipboardText(text);
      return;
    }

    event.preventDefault();
    executeClipboardText(text);
  };

  const handlePasteClipboard = async () => {
    if (preview || readOnly) return;
    if (navigator.clipboard?.readText) {
      try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) {
          useWorkbenchStore.getState().notify(t('methods:sampleTable.clipboardEmpty'), 'info');
          return;
        }
        executeClipboardText(text);
        return;
      } catch {
        // Fallback dialog when clipboard-read permission is unavailable or denied.
      }
    }
    setPasteDraft('');
    setPasteDialogOpen(true);
  };

  const handlePasteDialogSubmit = (event: FormEvent) => {
    event.preventDefault();
    const text = pasteDraft;
    setPasteDialogOpen(false);
    setPasteDraft('');
    if (text.trim()) {
      executeClipboardText(text);
    }
  };
  const handleSampleCountChange = (target: number) => {
    if (!Number.isInteger(target) || target < 1 || target > sampleCountInputMax || target === sampleOnlyCount) return;
    changeRows(items => {
      if (target > sampleOnlyCount) {
        const added = newSamples(items.flat(), f, method.accessories.cellCount, target - sampleOnlyCount);
        for (const row of added) items.push([row]);
        setSelectedSampleId(added[added.length - 1].id);
        return;
      }
      let remove = sampleOnlyCount - target;
      for (let i = items.length - 1; i >= 0 && remove > 0; i--) {
        if (items[i][0].type === 'Sample') {
          items.splice(i, 1);
          remove--;
        }
      }
    });
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: preview ? 0 : 1.5 }}>
      {preview ? (
        <Stack direction="row" sx={{
          alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1,
          minHeight: spacing.shell.muiTabMin + spacing.border, flexShrink: 0, px: 'var(--wb-inset)',
          bgcolor: 'var(--wb-surface)', borderBottom: '1px solid var(--wb-rule-header)',
        }}>
          <Typography variant="h3">{t('methods:sampleTable.tablePreview')}</Typography>
          <Typography color="text.secondary" className="tabular-nums" aria-live="polite">
            {t('methods:sampleTable.samplesCount', { count: sampleOnlyCount })} · {t('methods:sampleTable.measurementsCount', { count: method.samples.filter(repeatable).length })} · {t('methods:sampleTable.controlsCount', { count: controls })} · {t('methods:sampleTable.rowsCount', { count: method.samples.length })}
          </Typography>
        </Stack>
      ) : <>
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Stack direction="row" sx={{ alignItems: 'baseline', gap: 1 }}>
            <Typography variant="h2">{t('methods:sampleTable.title')}</Typography>
            <Typography variant="caption" color="text.secondary" className="tabular-nums">
              {t('methods:sampleTable.rowsCount', { count: method.samples.length })}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1}>
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<PanelRight size={14} />}
              onClick={() => {
                setRightDockOpen(true);
                setRightDockTab('inspector');
              }}
            >
              {t('methods:sampleTable.inspector')}
            </Button>
            <Button variant="outlined" color="inherit" startIcon={<Settings2 size={14} />} onClick={() => setFormatDraft(method.id, f)}>
              {t('methods:sampleTable.formatTable')}
            </Button>
          </Stack>
        </Stack>

        <Paper
          variant="outlined"
          sx={{
            p: 1,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1,
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Box component="label" htmlFor="sample-count-input" className="wb-field-label">
                {t('methods:sampleTable.samplesLabel')}
              </Box>
              <FormInput
                id="sample-count-input"
                type="number"
                min={1}
                max={sampleCountInputMax}
                disabled={locked}
                value={countDraft ?? sampleOnlyCount}
                onChange={event => setCountDraft(event.target.value)}
                onKeyDown={event => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                  if (event.key === 'Escape') setCountDraft(undefined);
                }}
                onBlur={() => {
                  if (countDraft !== undefined) handleSampleCountChange(Number(countDraft));
                  setCountDraft(undefined);
                }}
                sx={{ width: 68 }}
              />
            </Stack>
            <Divider orientation="vertical" flexItem />
            <Button variant="contained" startIcon={<Plus size={14} />} disabled={locked} onClick={handleAddSample}>
              {t('methods:sampleTable.addRow')}
            </Button>
          </Stack>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Button variant="outlined" color="inherit" startIcon={<Copy size={13} />} disabled={locked || selected < 0} onClick={handleDuplicate}>
              {t('methods:sampleTable.duplicate')}
            </Button>
            <Tooltip title={t('methods:sampleTable.pasteTooltip')}>
              <span>
                <Button variant="outlined" color="inherit" startIcon={<ClipboardPaste size={13} />} disabled={readOnly} onClick={() => { void handlePasteClipboard(); }}>
                  {t('methods:sampleTable.pasteExcel')}
                </Button>
              </span>
            </Tooltip>
          </Stack>
          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
            <Button variant="outlined" color="inherit" disabled={locked || selected <= 0} aria-label={t('methods:sampleTable.moveRowUpAria')} onClick={() => move(selected, selected - 1)} sx={{ minWidth: 32, px: 0.75 }}>
              <ArrowUp size={14} />
            </Button>
            <Button variant="outlined" color="inherit" disabled={locked || selected < 0 || selected === blocks.length - 1} aria-label={t('methods:sampleTable.moveRowDownAria')} onClick={() => move(selected, selected + 1)} sx={{ minWidth: 32, px: 0.75 }}>
              <ArrowDown size={14} />
            </Button>
            <Button variant="outlined" color="error" startIcon={<Trash2 size={13} />} disabled={locked || selected < 0} onClick={handleDelete}>
              {t('methods:sampleTable.remove')}
            </Button>
          </Stack>
        </Paper>
      </>}

      {method.samples.length > performanceWarningRows && (
        <Stack role="status" direction="row" sx={{
          alignItems: 'center', gap: 1, px: 'var(--wb-inset)', py: 0.75,
          bgcolor: 'var(--wb-warning-bg)', color: 'var(--wb-warning)', borderRadius: 'var(--wb-radius)',
        }}>
          <TriangleAlert size={16} aria-hidden="true" />
          <Typography variant="body2">
            {t('methods:sampleTable.performanceWarning', { count: method.samples.length.toLocaleString('en-US') })}
          </Typography>
        </Stack>
      )}

      <Paper
        variant={preview ? 'elevation' : 'outlined'}
        className="wb-grid"
        onPaste={handleGridPaste}
        sx={{
          flex: 1,
          minHeight: preview ? 0 : 300,
          '& .wb-selected-column': { bgcolor: 'var(--wb-selection)', color: 'var(--wb-accent)', boxShadow: 'inset 0 -2px var(--wb-accent)' },
          '& .wb-protected-column': { boxShadow: 'inset 0 -2px var(--wb-info)' },
          '& .wb-protected-cell': { boxShadow: 'inset 2px 0 0 var(--wb-info)' },
          '& .ag-header-cell[col-id]': { cursor: preview ? 'pointer' : undefined },
          overflow: 'hidden',
          borderColor: 'var(--wb-rule)',
        }}
      >
        <AgGridReact<SampleRow>
          theme={sampleGridTheme}
          onFirstDataRendered={event => setGrid(event.api)}
          rowData={method.samples}
          columnDefs={colDefs}
          getRowId={(p) => p.data.id}
          singleClickEdit
          stopEditingWhenCellsLoseFocus
          readOnlyEdit
          defaultColDef={{ sortable: false, suppressMovable: true }}
          animateRows={!preview}
          onColumnHeaderClicked={e => {
            if (!('getColDef' in e.column)) return;
            const key = e.column.getColDef().colId;
            if (key) preview?.select(key);
          }}
          onDisplayedColumnsChanged={e => {
            const key = preview?.selected;
            if (key && e.api.getColumn(key)?.isVisible()) e.api.ensureColumnVisible(key);
          }}
          onCellFocused={(e: CellFocusedEvent<SampleRow>) => {
            if (preview || e.rowIndex === null || e.rowIndex === undefined) return;
            const colKey = typeof e.column === 'string' ? e.column : e.column?.getColId() ?? null;
            focusedCellRef.current = { rowIndex: e.rowIndex, colKey };
          }}
          rowSelection={{ mode: 'singleRow', checkboxes: false }}
          onRowClicked={(e) => !preview && e.data && setSelectedSampleId(e.data.id)}
          onCellEditRequest={edit}
          onRowDragEnd={handleRowDragEnd}
        />
      </Paper>

      <Dialog open={pasteDialogOpen} onClose={() => setPasteDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
            <ClipboardPaste size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
            <Typography variant="h6" component="span">{t('methods:sampleTable.pasteDialog.title')}</Typography>
          </Stack>
          <IconButton onClick={() => setPasteDialogOpen(false)} aria-label={t('common:actions.close')}>
            <X size={16} />
          </IconButton>
        </DialogTitle>
        <Box component="form" onSubmit={handlePasteDialogSubmit}>
          <DialogContent sx={{ p: 2.5 }}>
            <FormInput
              label={t('methods:sampleTable.pasteDialog.label')}
              multiline
              rows={6}
              autoFocus
              placeholder={t('methods:sampleTable.pasteDialog.placeholder')}
              value={pasteDraft}
              onChange={(event) => setPasteDraft(event.target.value)}
            />
          </DialogContent>
          <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
            <Button type="button" variant="outlined" color="inherit" onClick={() => setPasteDialogOpen(false)}>
              {t('common:actions.cancel')}
            </Button>
            <Button type="submit" variant="contained" disabled={!pasteDraft.trim()}>
              {t('methods:sampleTable.pasteDialog.submit')}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </Box>
  );
}
