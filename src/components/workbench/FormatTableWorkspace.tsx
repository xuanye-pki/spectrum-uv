import { useMemo, useState, type ReactNode } from 'react';
import { Box, Button, ButtonBase, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, Tab, Tabs, Typography } from '@mui/material';
import { isMethodReadOnly, TableFormatSchema, type TableFormat, type MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormInput, FormSelect } from '@/components/form';
import { syncSampleValues } from '@/utils/accessories';
import { arrange, finished, formatError, prepOptions, preparations, nextName, volumeKeys, volumeLabels } from '@/utils/sampleTable';
import { ColumnEditor } from './ColumnEditor';
import { ChevronDown, ChevronRight, Check, Lock, TableProperties } from 'lucide-react';
import { Panel } from 'react-resizable-panels';
import { useWorkspacePanels } from '@/components/common/useWorkspacePanels';
import { PanelToggle, ResizeGroup, ResizeHandle } from '@/components/common/ResizeHandle';
import { SampleTableSection } from './sections/SampleTableSection';

function SettingsGroup({ title, children, initial = true }: { title: string; children: ReactNode; initial?: boolean }) {
  const [expanded, setExpanded] = useState(initial);
  const Icon = expanded ? ChevronDown : ChevronRight;
  return (
    <Box sx={{ borderBottom: '1px solid var(--wb-rule-subtle)' }}>
      <ButtonBase aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
        sx={{ px: 'var(--wb-inset)', py: 0.75, width: '100%', gap: 1, justifyContent: 'start', bgcolor: 'var(--wb-subtle)' }}>
        <Icon size={15} />
        <Typography variant="h3" component="span">{title}</Typography>
      </ButtonBase>
      {expanded && <Stack sx={{ p: 'var(--wb-inset)', gap: 'var(--wb-form-gap)' }}>{children}</Stack>}
    </Box>
  );
}

interface FormatProps {
  method: MethodRecord;
  draft: TableFormat;
}

export function FormatTableWorkspace({ method, draft: f }: FormatProps) {
  const setDraft = useWorkbenchStore(s => s.setFormatDraft);
  const close = () => {
    useWorkbenchStore.getState().setActiveSection('sampleInfo');
    setDraft(method.id);
  };
  const mutate = useWorkbenchStore(s => s.mutateActiveMethod);
  const [settingsOpen, setSettingsOpen] = useState(true);
  const panels = useWorkspacePanels('format', settingsOpen);
  const [selected, select] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<'discard' | 'apply' | null>(null);
  const original = method.tableFormat;
  const change = (patch: Partial<TableFormat>) => setDraft(method.id, { ...f, ...patch });
  const readOnly = isMethodReadOnly(method);
  const measured = method.samples.some(finished);
  const locked = readOnly || measured;
  const designLocked = locked || method.methodType === 'ThermalDenaturation';
  const dirty = JSON.stringify(f) !== JSON.stringify(original);
  const error = formatError(f) || (!TableFormatSchema.safeParse(f).success && 'Check numeric limits.');
  // An incomplete column name should not undo an unrelated sequence preview.
  const validCount = Number.isInteger(f.replicates) && f.replicates >= 1 && f.replicates <= 9;
  const { replicates, seq, ctrlStart, ctrlEnd, ctrlEvery, prep, volumes } = f;
  const preview = useMemo(() => {
    if (measured || !validCount) return method.samples;
    const samples = arrange(method.samples, { replicates, seq, ctrlStart, ctrlEnd, ctrlEvery, prep, volumes }, original);
    syncSampleValues({ ...method, samples }, method);
    return samples;
  }, [measured, validCount, method, original, replicates, seq, ctrlStart, ctrlEnd, ctrlEvery, prep, volumes]);
  const removed = original.columns.filter(column => !f.columns.some(next => next.key === column.key));
  const losesData = () => {
    const volumeColumns = volumeKeys(prep);
    const remaining = new Map(preview.map(row => [row.id, row]));
    return method.samples.some(row => {
      const next = remaining.get(row.id);
      return !next || removed.some(column => row.values?.[column.key]) ||
        volumeColumns.some(key => row.values?.[key] && row.values[key] !== next.values?.[key]);
    });
  };
  const requestClose = () => dirty ? setConfirm('discard') : close();
  const apply = () => {
    if (error || readOnly || !dirty) return;
    const columns = f.columns.map(c => c.choices ? { ...c, choices: [...new Set(c.choices.map(v => v.trim()).filter(Boolean))] } : c);
    const next = { ...f, columns };
    mutate(m => {
      if (!measured) m.samples = structuredClone(preview);
      for (const row of m.samples) {
        for (const column of removed) delete row.values?.[column.key];
      }
      m.tableFormat = next;
    });
    close();
  };
  const toggle = (label: string, checked: boolean, update: (v: boolean) => void, disabled = designLocked) =>
    <FormControlLabel disabled={disabled} label={label} control={<Checkbox checked={checked} onChange={(_, v) => update(v)} />} />;
  const mode = f.mode === 'Replicates' ? 'Replicate' : 'Measurement';
  return (
    <Stack sx={{ flex: 1, minWidth: 0, height: '100%', bgcolor: 'var(--wb-bg)' }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1, px: 'var(--wb-inset)', py: 0.5, minHeight: 'var(--wb-toolbar)', flexShrink: 0,
        bgcolor: 'var(--wb-surface)', borderBottom: '1px solid var(--wb-rule-header)' }}>
        <TableProperties size={17} />
        <Typography variant="h2" noWrap>Format Table</Typography>
        <Typography noWrap color="text.secondary" sx={{ flex: 1 }}>{method.name}</Typography>
        {readOnly && <Lock size={15} aria-label="Read-only" />}
        <Button color="inherit" variant="outlined" onClick={requestClose}>{readOnly ? 'Close' : 'Cancel'}</Button>
        {!readOnly && <Button variant="contained" startIcon={<Check size={15} />} disabled={!dirty || !!error}
          onClick={() => losesData() ? setConfirm('apply') : apply()}>Apply changes</Button>}
        <PanelToggle side="right" name="table settings" open={settingsOpen} onToggle={() => setSettingsOpen(!settingsOpen)} />
      </Stack>
      {!settingsOpen && error && <Typography role="alert" color="error" sx={{ p: 1, bgcolor: 'var(--wb-danger-bg)' }}>{error}</Typography>}
      <Box sx={{ flex: 1, minHeight: 0 }}>
        <ResizeGroup {...panels.groupProps}>
          <Panel minSize="35%">
            <SampleTableSection
              method={{ ...method, tableFormat: f, samples: preview }}
              readOnly
              preview={{ selected, select: key => { select(key); setSettingsOpen(true); } }}
            />
          </Panel>
          {settingsOpen && (
            <>
              <ResizeHandle />
              <Panel panelRef={panels.right} groupResizeBehavior="preserve-pixel-size" defaultSize={356} minSize={300} maxSize={520}>
                <Stack component="aside" aria-label="Table settings" sx={{ height: '100%', bgcolor: 'var(--wb-surface)' }}>
                  <Tabs value={selected ? 1 : 0} variant="fullWidth" onChange={(_, value) => select(value ? 'sampleId' : null)}
                    sx={{ borderBottom: '1px solid var(--wb-rule-header)', bgcolor: 'var(--wb-subtle)', flexShrink: 0,
                      '& .MuiTab-root': { py: 0.5, px: 1 } }}>
                    <Tab label="Table settings" />
                    <Tab label="Columns" />
                  </Tabs>
                  {error && <Typography role="alert" color="error" sx={{ p: 1, bgcolor: 'var(--wb-danger-bg)' }}>{error}</Typography>}
                  <Box hidden={!!selected} sx={{ flex: 1, overflowY: 'auto' }}>
                    <SettingsGroup title="Sample identification" initial={false}>
                      <FormSelect label="Sample ID" disabled={locked} value={f.auto ? 'auto' : 'manual'} onChange={v => change({ auto: v === 'auto' })}
                      options={[{ value: 'auto', label: 'Generate automatically' }, { value: 'manual', label: 'Enter manually' }]} />
                    <FormInput label="Sample ID prefix" disabled={locked || !f.auto} value={f.prefix} onChange={e => change({ prefix: e.target.value })} />
                      {f.auto && <Typography variant="body2" color="text.secondary">
                        Next ID · {nextName(preview, f.prefix)}
                      </Typography>}
                    </SettingsGroup>
                    <SettingsGroup title="Sample design">
                      <FormSelect label="Mode" disabled={designLocked} value={f.mode}
                        options={(['Replicates', 'Measurements'] as const).map(value => ({ value, label: value }))} onChange={mode => change({ mode })} />
                      <FormInput label={f.mode + ' per sample'} type="number" min={1} max={9} disabled={designLocked}
                        value={f.replicates || ''} onChange={e => change({ replicates: Number(e.target.value) })} />
                      <FormSelect label="Sequence" disabled={designLocked} value={f.seq} onChange={seq => change({ seq })}
                        options={[{ value: 'BySample', label: 'By Sample' }, { value: 'ByReplicate', label: 'By ' + mode }]} />
                    </SettingsGroup>
                    <SettingsGroup title="Control samples">
                      {toggle('At start of run', f.ctrlStart, ctrlStart => change({ ctrlStart }))}
                      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
                        {toggle('Every', f.ctrlEvery !== null, v => change({ ctrlEvery: v ? 5 : null }))}
                        <FormInput ariaLabel="Control interval" type="number" min={1} max={999} unit="rows" sx={{ width: 150 }}
                          disabled={designLocked || f.ctrlEvery === null} value={f.ctrlEvery || ''} onChange={e => change({ ctrlEvery: Number(e.target.value) })} />
                      </Stack>
                      {toggle('At end of run', f.ctrlEnd, ctrlEnd => change({ ctrlEnd }))}
                    </SettingsGroup>
                    <SettingsGroup title="Preparation">
                      <FormSelect label="Preparation columns" disabled={locked} value={f.prep}
                        options={prepOptions(method.methodType).map(value => ({ value, label: preparations[value] }))}
                        onChange={prep => change({ prep })} />
                      {volumeKeys(f.prep).map(key => {
                        const setVolume = (value?: number) => {
                          const volumes = { ...f.volumes };
                          if (value === undefined) delete volumes[key];
                          else volumes[key] = value;
                          change({ volumes });
                        };
                        return <Stack key={key} direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                          {toggle(volumeLabels[key], key in f.volumes, v => setVolume(v ? 1 : undefined), locked)}
                          <FormInput type="number" ariaLabel={volumeLabels[key]} min={0} max={999999.99} step="any" unit="mL"
                            disabled={locked || !(key in f.volumes)} sx={{ width: 130, flexShrink: 0 }} value={Number.isFinite(f.volumes[key]) ? f.volumes[key] : ''}
                            onChange={e => setVolume(e.target.value === '' ? NaN : Number(e.target.value))} />
                        </Stack>;
                      })}
                      {toggle('Require complete table before run', f.mustComplete, mustComplete => change({ mustComplete }), locked)}
                    </SettingsGroup>
                  </Box>
                  {selected && <Stack sx={{ flex: 1, minHeight: 0, overflowY: 'auto', gap: 'var(--wb-field-gap)', p: 'var(--wb-inset)' }}>
                    <ColumnEditor selected={selected} select={select} format={f} changer={method.accessories.cellChanger}
                      readOnly={readOnly} onChange={columns => change({ columns })} />
                  </Stack>}
                </Stack>
              </Panel>
            </>
          )}
        </ResizeGroup>
      </Box>
      <Dialog open={!!confirm} onClose={() => setConfirm(null)}>
        <DialogTitle>{confirm === 'discard' ? 'Discard unsaved changes?' : 'Apply table changes?'}</DialogTitle>
        {confirm === 'apply' && <DialogContent>Applying these changes will remove rows or overwrite existing data.</DialogContent>}
        <DialogActions>
          <Button color="inherit" onClick={() => setConfirm(null)}>Cancel</Button>
          <Button variant="contained" onClick={confirm === 'discard' ? () => close() : apply}>{confirm === 'discard' ? 'Discard' : 'Apply'}</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
