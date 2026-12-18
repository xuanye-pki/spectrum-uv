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
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { Folder, X } from 'lucide-react';
import { METHOD_FOLDERS } from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';

export function SaveMethodDialog() {
  const open = useWorkbenchStore((s) => s.saveDialogOpen);
  const isSaveAs = useWorkbenchStore((s) => s.saveDialogIsSaveAs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const closeSaveDialog = useWorkbenchStore((s) => s.closeSaveDialog);
  const confirmSaveDialog = useWorkbenchStore((s) => s.confirmSaveDialog);
  const notify = useWorkbenchStore((s) => s.notify);

  const activeMethod = activeTab === 'explorer' ? null : methods.find((m) => m.id === activeTab);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState('f_bio');
  const [saveCorrection, setSaveCorrection] = useState(true);
  const [saveCalibration, setSaveCalibration] = useState(true);

  useEffect(() => {
    if (open && activeMethod) {
      setName(isSaveAs ? `${activeMethod.name}_Copy` : activeMethod.name);
      setDescription(activeMethod.description);
      setFolderId(activeMethod.folderId);
    }
  }, [open, isSaveAs, activeMethod]);

  const realFolders = METHOD_FOLDERS.filter((f) => !f.virtual);

  const handleSave = () => {
    if (!name.trim()) {
      notify('Method name is required', 'error');
      return;
    }
    confirmSaveDialog({ name, description, folderId, isSaveAs });
  };

  return (
    <Dialog open={open} onClose={closeSaveDialog} maxWidth="sm" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="h6">{isSaveAs ? 'Save Method As' : 'Save Method'}</Typography>
        <IconButton onClick={closeSaveDialog} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <DialogContent sx={{ p: 2.5 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '200px 1fr' }, gap: 2 }}>
          <Box>
            <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 600, mb: 0.75 }}>
              Save In
            </Typography>
            <Box sx={{ border: '1px solid var(--wb-rule)', borderRadius: 'var(--wb-radius)', overflow: 'hidden' }}>
              <List dense disablePadding>
                {realFolders.map((f) => (
                  <ListItemButton
                    key={f.id}
                    selected={folderId === f.id}
                    onClick={() => setFolderId(f.id)}
                    sx={{ py: 0.75 }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <Folder size={14} />
                    </ListItemIcon>
                    <ListItemText primary={f.name} slotProps={{ primary: { sx: { fontSize: 12.5 } } }} />
                  </ListItemButton>
                ))}
              </List>
            </Box>
          </Box>

          <Stack spacing={2}>
            <TextField
              label="Method Name"
              required
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
            />
            <TextField
              label="Description"
              multiline
              rows={3}
              placeholder="Optional notes, applicable samples, or SOP reference"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              fullWidth
            />
            <Stack direction="row" spacing={2}>
              <FormControlLabel
                control={<Checkbox checked={saveCorrection} onChange={(e) => setSaveCorrection(e.target.checked)} />}
                label={<Typography variant="body2">Save Correction</Typography>}
              />
              <FormControlLabel
                control={<Checkbox checked={saveCalibration} onChange={(e) => setSaveCalibration(e.target.checked)} />}
                label={<Typography variant="body2">Save Calibration</Typography>}
              />
            </Stack>
          </Stack>
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Button variant="outlined" color="inherit" onClick={closeSaveDialog}>
          Cancel
        </Button>
        <Button variant="contained" onClick={handleSave}>
          Save
        </Button>
      </DialogActions>
    </Dialog>
  );
}
