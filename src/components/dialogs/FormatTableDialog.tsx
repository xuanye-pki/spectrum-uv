import { useEffect, useState } from 'react';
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
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { X } from 'lucide-react';
import type { MethodRecord } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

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

  const handleApply = () => {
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
        <Typography variant="h6">Format Sample Table</Typography>
        <IconButton onClick={() => setFormatDialogOpen(false)} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2.5 }}>
        <Stack spacing={2}>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
            <TextField
              label="Auto Sample ID Prefix"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              fullWidth
            />
            <TextField
              select
              label="Preparation Columns"
              value={prep}
              onChange={(e) => setPrep(e.target.value as MethodRecord['tableFormat']['prep'])}
              fullWidth
            >
              <MenuItem value="None">None</MenuItem>
              <MenuItem value="Factor">Dilution Factor</MenuItem>
              <MenuItem value="Dilution">Dilution (Int/Fin Vol → Factor)</MenuItem>
              <MenuItem value="DissolvedSolid">Dissolved Solid (Weight/Vol → Conc)</MenuItem>
            </TextField>
            <TextField
              label="Replicates"
              type="number"
              slotProps={{ htmlInput: { min: 1, max: 10 } }}
              value={replicates}
              onChange={(e) => setReplicates(Number(e.target.value))}
              fullWidth
            />
            <TextField
              select
              label="Replicate Sequence"
              value={seq}
              onChange={(e) => setSeq(e.target.value as MethodRecord['tableFormat']['seq'])}
              fullWidth
            >
              <MenuItem value="BySample">Sequence by Sample</MenuItem>
              <MenuItem value="ByReplicate">Sequence by Replicate</MenuItem>
            </TextField>
          </Box>

          <Box sx={{ p: 'var(--wb-inset)', borderRadius: 'var(--wb-radius)', bgcolor: 'var(--wb-subtle)', border: '1px solid var(--wb-rule)' }}>
            <Stack direction="row" spacing={3}>
              <FormControlLabel
                control={<Checkbox checked={ctrlStart} onChange={(e) => setCtrlStart(e.target.checked)} />}
                label={<Typography variant="body2">Insert Control at Start</Typography>}
              />
              <FormControlLabel
                control={<Checkbox checked={ctrlEnd} onChange={(e) => setCtrlEnd(e.target.checked)} />}
                label={<Typography variant="body2">Insert Control at End</Typography>}
              />
            </Stack>
          </Box>
        </Stack>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={() => setFormatDialogOpen(false)}>
          Cancel
        </Button>
        <Button variant="contained" onClick={handleApply}>
          Apply to Table
        </Button>
      </DialogActions>
    </Dialog>
  );
}
