import { commitSampleCell, editableSampleCell, sampleChoices } from '../sampleEditing';
import { useEffect, useMemo, useState } from 'react';
import { Box, Button, Divider, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import {
  type CellStyle,
  type CellEditRequestEvent,
  type ColDef,
  type GridApi,
  type RowDragEndEvent,
} from 'ag-grid-community';
import { TriangleAlert, ArrowDown, ArrowUp, ClipboardPaste, Copy, PanelRight, Plus, Settings2, Trash2 } from 'lucide-react';
import { activeColumns, arrange, cellValue, computed, finished, formatValue, groups, newSample, newSamples, repeatable, requiredCell } from '@/utils/sampleTable';
import type { MethodRecord, SampleRow } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { colors } from '@/theme/designTokens';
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
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const sampleGridTheme = useWorkbenchGridTheme();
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
        const name = f.columns.find(column => column.key === focus.column)?.name;
        useWorkbenchStore.getState().notify('Show ' + name + ' in Format Table to edit this value.', 'warning');
      }
    }
    useWorkbenchStore.setState({ sampleFocus: undefined });
  }, [grid, focus, method.id, f, preview]);
  const sampleOnlyCount = blocks.filter(([r]) => r.type === 'Sample').length;
  const controls = method.samples.filter(row => row.type === 'Control').length;
  const count = (n: number, noun: string) => n + ' ' + noun + (n === 1 ? '' : 's');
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
      columns.push({
        colId: c.key,
        headerTooltip: c.override ? 'Default = ' + c.override.value + ' ' + c.unit : undefined,
        pinned: preview && c.key === 'sampleId' ? 'left' : undefined,
        headerClass: preview?.selected === c.key ? 'wb-selected-column' : undefined,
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
          return formatValue(c, p.value ?? '') || (requiredCell(c, r) ? 'Required' : '—');
        },
        cellStyle: (p): CellStyle | null => ({
          textAlign: c.numeric ? 'right' : 'left',
          backgroundColor: !p.value && requiredCell(c, p.data)
            ? palette.statusSurface.negative : 'transparent',
        }),
      });
    }
    return columns;
  }, [f, locked, readOnly, measured, method.accessories, palette, preview?.selected]);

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
  const handlePasteExcelDemo = () => changeRows(items => {
    for (const factor of [5, 5, 10]) {
      const row = append(items);
      row.factor = factor;
      row.comments = 'Pasted from Excel';
    }
  });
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
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      {preview ? (
        <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1 }}>
          <Typography variant="h2">Table preview</Typography>
          <Typography color="text.secondary" className="tabular-nums" aria-live="polite">
            {count(sampleOnlyCount, 'sample')} · {count(method.samples.filter(repeatable).length, 'measurement')} · {count(controls, 'control')} · {count(method.samples.length, 'row')}
          </Typography>
        </Stack>
      ) : <>
        <Typography variant="h2">Sample Info</Typography>

        <Paper
          variant="outlined"
          sx={{
            p: 1,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
            borderColor: 'divider',
          }}
        >
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
              <Box component="label" htmlFor="sample-count-input" className="wb-field-label">
                Samples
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
                sx={{ width: 80 }}
              />
            </Stack>
            <Divider orientation="vertical" flexItem />
            <Button variant="contained" startIcon={<Plus size={14} />} disabled={locked} onClick={handleAddSample}>
              Add Row
            </Button>
            <Button variant="outlined" color="inherit" startIcon={<Copy size={13} />} disabled={locked || selected < 0} onClick={handleDuplicate}>
              Duplicate
            </Button>
            <Tooltip title="Simulate pasting multiple rows from Excel">
              <span>
                <Button variant="outlined" color="inherit" startIcon={<ClipboardPaste size={13} />} disabled={locked || f.replicates > 1} onClick={handlePasteExcelDemo}>
                  Paste Excel
                </Button>
              </span>
            </Tooltip>
            <Divider orientation="vertical" flexItem />
            <Button variant="outlined" color="inherit" disabled={locked || selected < 0} aria-label="Move row up" onClick={() => move(selected, selected - 1)} sx={{ minWidth: 32, px: 0.75 }}>
              <ArrowUp size={14} />
            </Button>
            <Button variant="outlined" color="inherit" disabled={locked || selected < 0} aria-label="Move row down" onClick={() => move(selected, selected + 1)} sx={{ minWidth: 32, px: 0.75 }}>
              <ArrowDown size={14} />
            </Button>
            <Button variant="outlined" color="error" startIcon={<Trash2 size={13} />} disabled={locked || selected < 0} onClick={handleDelete}>
              Remove
            </Button>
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
              Inspector
            </Button>
            <Button variant="outlined" color="inherit" startIcon={<Settings2 size={14} />} onClick={() => setFormatDraft(method.id, f)}>
              Format Table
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
            {method.samples.length.toLocaleString('en-US')} rows. Tables over 2,000 rows may respond slowly.
          </Typography>
        </Stack>
      )}

      <Paper
        variant="outlined"
        className="wb-grid"
        sx={{
          flex: 1,
          minHeight: preview ? 0 : 300,
          '& .wb-selected-column': { bgcolor: 'var(--wb-selection)', color: 'var(--wb-accent)', boxShadow: 'inset 0 -2px var(--wb-accent)' },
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
          rowSelection={{ mode: 'singleRow', checkboxes: false }}
          onRowClicked={(e) => !preview && e.data && setSelectedSampleId(e.data.id)}
          onCellEditRequest={edit}
          onRowDragEnd={handleRowDragEnd}
        />
      </Paper>
    </Box>
  );
}
