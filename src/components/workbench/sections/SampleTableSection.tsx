import { useMemo } from 'react';
import { Box, Button, Divider, Paper, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { AgGridReact } from 'ag-grid-react';
import {
  type CellStyle,
  type CellValueChangedEvent,
  type ColDef,
  type RowDragEndEvent,
} from 'ag-grid-community';
import { ArrowDown, ArrowUp, ClipboardPaste, Copy, PanelRight, Plus, Settings2, Trash2 } from 'lucide-react';
import type { MethodRecord, SampleRow } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { colors } from '@/theme/designTokens';
import { useWorkbenchGridTheme } from '@/theme/gridTheme';

interface SampleTableSectionProps {
  method: MethodRecord;
  readOnly: boolean;
}

export function SampleTableSection({ method, readOnly }: SampleTableSectionProps) {
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const sampleGridTheme = useWorkbenchGridTheme();
  const palette = colors[themeMode];
  const selectedSampleId = useWorkbenchStore((s) => s.selectedSampleId);
  const setSelectedSampleId = useWorkbenchStore((s) => s.setSelectedSampleId);
  const setRightDockOpen = useWorkbenchStore((s) => s.setRightDockOpen);
  const setRightDockTab = useWorkbenchStore((s) => s.setRightDockTab);
  const setFormatDialogOpen = useWorkbenchStore((s) => s.setFormatDialogOpen);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const sampleOnlyCount = useMemo(
    () => method.samples.filter((s) => s.type === 'Sample').length,
    [method.samples]
  );

  const cellOptions = useMemo(
    () => Array.from({ length: method.accessories.cellCount }, (_, i) => String(i + 1)),
    [method.accessories.cellCount]
  );

  const colDefs = useMemo<ColDef<SampleRow>[]>(() => {
    const base: ColDef<SampleRow>[] = [
      {
        headerName: '#',
        valueGetter: (p) => (p.node?.rowIndex != null ? p.node.rowIndex + 1 : ''),
        width: 76,
        minWidth: 72,
        rowDrag: !readOnly,
        sortable: false,
        resizable: false,
        cellClass: 'tabular-nums',
      },
      {
        headerName: 'Sample ID *',
        field: 'sampleId',
        editable: !readOnly,
        minWidth: 150,
        flex: 1,
        cellStyle: (p): CellStyle | null =>
          !p.value || !String(p.value).trim() ? { backgroundColor: palette.statusSurface.negative } : null,
      },
      {
        headerName: 'Type',
        field: 'type',
        editable: !readOnly,
        width: 120,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: {
          values: ['Blank', 'Standard', 'Sample', 'Control'],
        },
      },
      {
        headerName: 'Concentration (ES)',
        field: 'concentration',
        editable: !readOnly,
        width: 155,
        cellClass: 'tabular-nums',
        cellStyle: (p): CellStyle | null => {
          const row = p.data;
          if (!row) return null;
          const missing =
            (row.type === 'Standard' || row.type === 'Control') &&
            (!row.concentration.trim() || Number.isNaN(Number(row.concentration)));
          return missing
            ? { backgroundColor: palette.statusSurface.negative, color: palette.status.negative, textAlign: 'right' }
            : { textAlign: 'right' };
        },
        valueFormatter: (p) =>
          p.value ? String(p.value) : p.data?.type === 'Standard' || p.data?.type === 'Control' ? 'Required' : '—',
      },
      {
        headerName: 'Factor',
        field: 'factor',
        editable: !readOnly,
        width: 95,
        cellDataType: 'number',
        cellClass: 'tabular-nums',
        cellStyle: { textAlign: 'right' },
      },
    ];

    if (method.accessories.cellChanger) {
      base.push({
        headerName: 'Cell (Acc.)',
        field: 'cell',
        editable: !readOnly,
        width: 98,
        cellEditor: 'agSelectCellEditor',
        cellEditorParams: { values: cellOptions },
        cellClass: 'tabular-nums',
      });
    }

    base.push(
      {
        headerName: 'Status',
        field: 'status',
        editable: false,
        width: 100,
      },
      {
        headerName: 'Comments',
        field: 'comments',
        editable: !readOnly,
        flex: 1.4,
        minWidth: 170,
      }
    );

    return base;
  }, [readOnly, method.accessories.cellChanger, cellOptions, palette.status.negative, palette.statusSurface.negative]);

  const handleCellValueChanged = (e: CellValueChangedEvent<SampleRow>) => {
    if (!e.data) return;
    const updatedRow = { ...e.data };
    mutateActiveMethod((m) => {
      const idx = m.samples.findIndex((s) => s.id === updatedRow.id);
      if (idx !== -1) m.samples[idx] = updatedRow;
    });
  };

  const handleRowDragEnd = (e: RowDragEndEvent<SampleRow>) => {
    const movedNode = e.node;
    const overIndex = e.overIndex;
    if (!movedNode.data || overIndex < 0) return;
    const movedId = movedNode.data.id;
    mutateActiveMethod((m) => {
      const from = m.samples.findIndex((s) => s.id === movedId);
      if (from === -1 || from === overIndex) return;
      const [item] = m.samples.splice(from, 1);
      m.samples.splice(overIndex, 0, item);
    });
  };

  const handleAddSample = () => {
    mutateActiveMethod((m) => {
      const nextNum = m.samples.filter((s) => s.type === 'Sample').length + 1;
      const row: SampleRow = {
        id: `s_${Date.now()}`,
        sampleId: `${m.tableFormat.prefix}${nextNum}`,
        type: 'Sample',
        concentration: '',
        factor: 1.0,
        cell: String((m.samples.length % m.accessories.cellCount) + 1),
        status: 'Pending',
        comments: '',
      };
      m.samples.push(row);
      setSelectedSampleId(row.id);
    });
  };

  const handleDuplicate = () => {
    if (!selectedSampleId) return;
    mutateActiveMethod((m) => {
      const idx = m.samples.findIndex((s) => s.id === selectedSampleId);
      if (idx === -1) return;
      const copy: SampleRow = {
        ...m.samples[idx],
        id: `s_${Date.now()}`,
        sampleId: `${m.samples[idx].sampleId}_2`,
      };
      m.samples.splice(idx + 1, 0, copy);
      setSelectedSampleId(copy.id);
    });
  };

  const handlePasteExcelDemo = () => {
    mutateActiveMethod((m) => {
      const ts = Date.now();
      m.samples.push(
        { id: `ex1_${ts}`, sampleId: 'Batch_A01', type: 'Sample', concentration: '', factor: 5.0, cell: '2', status: 'Pending', comments: 'Pasted from Excel' },
        { id: `ex2_${ts}`, sampleId: 'Batch_A02', type: 'Sample', concentration: '', factor: 5.0, cell: '3', status: 'Pending', comments: 'Pasted from Excel' },
        { id: `ex3_${ts}`, sampleId: 'Batch_A03', type: 'Sample', concentration: '', factor: 10.0, cell: '4', status: 'Pending', comments: 'Pasted from Excel' }
      );
    });
    notify('Pasted 3 sample rows from Excel clipboard demo', 'success');
  };

  const handleMove = (dir: -1 | 1) => {
    if (!selectedSampleId) return;
    mutateActiveMethod((m) => {
      const idx = m.samples.findIndex((s) => s.id === selectedSampleId);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= m.samples.length) return;
      [m.samples[idx], m.samples[nextIdx]] = [m.samples[nextIdx], m.samples[idx]];
    });
  };

  const handleDelete = () => {
    if (!selectedSampleId) return;
    mutateActiveMethod((m) => {
      const idx = m.samples.findIndex((s) => s.id === selectedSampleId);
      if (idx === -1) return;
      m.samples.splice(idx, 1);
      setSelectedSampleId(m.samples[Math.min(idx, m.samples.length - 1)]?.id ?? null);
    });
  };

  const handleSampleCountChange = (val: number) => {
    const target = Math.max(1, Math.min(50, val || 1));
    mutateActiveMethod((m) => {
      const cur = m.samples.filter((s) => s.type === 'Sample').length;
      if (target > cur) {
        for (let i = cur + 1; i <= target; i++) {
          m.samples.push({
            id: `sc_${Date.now()}_${i}`,
            sampleId: `${m.tableFormat.prefix}${i}`,
            type: 'Sample',
            concentration: '',
            factor: 1.0,
            cell: String(((i - 1) % m.accessories.cellCount) + 1),
            status: 'Pending',
            comments: '',
          });
        }
      } else if (target < cur) {
        let remove = cur - target;
        for (let i = m.samples.length - 1; i >= 0 && remove > 0; i--) {
          if (m.samples[i].type === 'Sample') {
            m.samples.splice(i, 1);
            remove--;
          }
        }
      }
    });
  };

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="subtitle1">Sample Info — Excel-Like Inline Editing</Typography>
        <Typography variant="body2" color="text.secondary">
          Single-click any cell to edit, navigate with Tab/Enter, drag rows to reorder, paste batches from Excel, and inspect full row details in the docked Inspector.
        </Typography>
      </Box>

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
            <Typography variant="body2" color="text.secondary">
              Samples
            </Typography>
            <TextField
              type="number"
              disabled={readOnly}
              value={sampleOnlyCount}
              onChange={(e) => handleSampleCountChange(Number(e.target.value))}
              slotProps={{ htmlInput: { min: 1, max: 50, style: { textAlign: 'right' } } }}
              sx={{ width: 68 }}
            />
          </Stack>
          <Divider orientation="vertical" flexItem />
          <Button variant="contained" startIcon={<Plus size={14} />} disabled={readOnly} onClick={handleAddSample}>
            Add Row
          </Button>
          <Button variant="outlined" color="inherit" startIcon={<Copy size={13} />} disabled={readOnly || !selectedSampleId} onClick={handleDuplicate}>
            Duplicate
          </Button>
          <Tooltip title="Simulate pasting multiple rows from Excel">
            <span>
              <Button variant="outlined" color="inherit" startIcon={<ClipboardPaste size={13} />} disabled={readOnly} onClick={handlePasteExcelDemo}>
                Paste Excel Sample
              </Button>
            </span>
          </Tooltip>
          <Divider orientation="vertical" flexItem />
          <Button variant="outlined" color="inherit" disabled={readOnly || !selectedSampleId} onClick={() => handleMove(-1)} sx={{ minWidth: 32, px: 0.75 }}>
            <ArrowUp size={14} />
          </Button>
          <Button variant="outlined" color="inherit" disabled={readOnly || !selectedSampleId} onClick={() => handleMove(1)} sx={{ minWidth: 32, px: 0.75 }}>
            <ArrowDown size={14} />
          </Button>
          <Button variant="outlined" color="error" startIcon={<Trash2 size={13} />} disabled={readOnly || !selectedSampleId} onClick={handleDelete}>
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
          <Button variant="outlined" color="inherit" startIcon={<Settings2 size={14} />} onClick={() => setFormatDialogOpen(true)}>
            Format Table
          </Button>
        </Stack>
      </Paper>

      <Paper
        variant="outlined"
        className="wb-grid"
        sx={{
          flex: 1,
          minHeight: 300,
          overflow: 'hidden',
          borderColor: 'var(--wb-rule)',
        }}
      >
        <AgGridReact<SampleRow>
          theme={sampleGridTheme}
          rowData={method.samples}
          columnDefs={colDefs}
          getRowId={(p) => p.data.id}
          singleClickEdit
          stopEditingWhenCellsLoseFocus
          rowDragManaged={!readOnly}
          animateRows
          rowSelection={{ mode: 'singleRow', checkboxes: false }}
          onRowClicked={(e) => e.data && setSelectedSampleId(e.data.id)}
          onCellValueChanged={handleCellValueChanged}
          onRowDragEnd={handleRowDragEnd}
        />
      </Paper>
    </Box>
  );
}
