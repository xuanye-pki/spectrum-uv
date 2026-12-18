import { useEffect, useState, type FormEvent } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { X } from 'lucide-react';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormInput, FormSelect } from '@/components/form';

export function FormatTableDialog() {
  const open = useWorkbenchStore((s) => s.formatDialogOpen);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const setFormatDialogOpen = useWorkbenchStore((s) => s.setFormatDialogOpen);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const activeMethod = activeTab === 'explorer' ? null : methods.find((m) => m.id === activeTab);

  const [prefix, setPrefix] = useState('Sample_');
  const [prep, setPrep] = useState<MethodRecord['tableFormat']['prep']>('Factor');
  const [replicates, setReplicates] = useState(1);
  const [seq, setSeq] = useState<MethodRecord['tableFormat']['seq']>('BySample');
  const [ctrlStart, setCtrlStart] = useState(false);
  const [ctrlEnd, setCtrlEnd] = useState(false);

  useEffect(() => {
    if (open && activeMethod) {
      const f = activeMethod.tableFormat;
      setPrefix(f.prefix);
      setPrep(f.prep);
      setReplicates(f.replicates);
      setSeq(f.seq);
      setCtrlStart(f.ctrlStart);
      setCtrlEnd(f.ctrlEnd);
    }
  }, [open, activeMethod]);

  const handleApply = (e: FormEvent) => {
    e.preventDefault();
    mutateActiveMethod((m) => {
      m.tableFormat = {
        prefix: prefix.trim() || 'Sample_',
        prep,
        replicates: Math.max(1, Math.min(10, Number(replicates) || 1)),
        seq,
        ctrlStart,
        ctrlEnd,
      };
    });
    setFormatDialogOpen(false);
    notify('Sample table format updated', 'success');
  };

  return (
    <Dialog open={open} onClose={() => setFormatDialogOpen(false)} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="h6" component="span">Format Sample Table</Typography>
        <IconButton onClick={() => setFormatDialogOpen(false)} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleApply}>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <FormInput
                label="Auto Sample ID Prefix"
                value={prefix}
                onChange={(e) => setPrefix(e.target.value)}
              />
              <FormSelect<MethodRecord['tableFormat']['prep']>
                label="Preparation Columns"
                value={prep}
                options={[
                  { value: 'None', label: 'None' },
                  { value: 'Factor', label: 'Dilution Factor' },
                  { value: 'Dilution', label: 'Dilution (Int/Fin Vol → Factor)' },
                  { value: 'DissolvedSolid', label: 'Dissolved Solid (Weight/Vol → Conc)' },
                ]}
                onChange={setPrep}
              />
              <FormInput
                label="Replicates"
                type="number"
                min={1}
                max={10}
                value={replicates}
                onChange={(e) => setReplicates(Number(e.target.value))}
              />
              <FormSelect<MethodRecord['tableFormat']['seq']>
                label="Replicate Sequence"
                value={seq}
                options={[
                  { value: 'BySample', label: 'Sequence by Sample' },
                  { value: 'ByReplicate', label: 'Sequence by Replicate' },
                ]}
                onChange={setSeq}
              />
            </Box>

            <Box sx={{ p: 'var(--wb-inset)', borderRadius: 'var(--wb-radius)', bgcolor: 'var(--wb-subtle)', border: '1px solid var(--wb-rule)' }}>
              <Stack direction="row" spacing={3}>
                <FormControlLabel
                  control={<Checkbox checked={ctrlStart} onChange={(e) => setCtrlStart(e.target.checked)} />}
                  label="Insert Control at Start"
                />
                <FormControlLabel
                  control={<Checkbox checked={ctrlEnd} onChange={(e) => setCtrlEnd(e.target.checked)} />}
                  label="Insert Control at End"
                />
              </Stack>
            </Box>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={() => setFormatDialogOpen(false)}>
            Cancel
          </Button>
          <Button type="submit" variant="contained">
            Apply to Table
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
