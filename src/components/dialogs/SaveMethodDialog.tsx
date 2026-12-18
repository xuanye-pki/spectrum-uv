import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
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
import {
  buildFolderTree,
  getExpandableFolderIds,
  getFolderPath,
  getFolderPathSegments,
  METHOD_FOLDERS,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormField, FormInput } from '@/components/form';
import { FolderTree } from '@/components/explorer/FolderTree';

export function SaveMethodDialog() {
  const open = useWorkbenchStore((s) => s.saveDialogOpen);
  const isSaveAs = useWorkbenchStore((s) => s.saveDialogIsSaveAs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const methods = useWorkbenchStore((s) => s.methods);
  const closeSaveDialog = useWorkbenchStore((s) => s.closeSaveDialog);
  const confirmSaveDialog = useWorkbenchStore((s) => s.confirmSaveDialog);
  const notify = useWorkbenchStore((s) => s.notify);

  const activeMethod = activeTab === 'explorer' ? null : methods.find((m) => m.id === activeTab);

  const folderTree = useMemo(() => buildFolderTree(METHOD_FOLDERS), []);
  const allExpandableIds = useMemo(() => getExpandableFolderIds(METHOD_FOLDERS), []);

  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState('f_bio_na_dna');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(allExpandableIds));
  const [saveCorrection, setSaveCorrection] = useState(true);
  const [saveCalibration, setSaveCalibration] = useState(true);

  useEffect(() => {
    if (open && activeMethod) {
      setName(isSaveAs ? `${activeMethod.name}_Copy` : activeMethod.name);
      setNameTouched(false);
      setDescription(activeMethod.description);
      setFolderId(activeMethod.folderId);
      const nextExpanded = new Set(allExpandableIds);
      for (const seg of getFolderPathSegments(activeMethod.folderId, METHOD_FOLDERS)) {
        nextExpanded.add(seg.id);
      }
      setExpandedIds(nextExpanded);
    }
  }, [open, isSaveAs, activeMethod, allExpandableIds]);

  const handleToggleExpand = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  }, []);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    if (!name.trim()) {
      notify('Method name is required', 'error');
      return;
    }
    confirmSaveDialog({ name, description, folderId, isSaveAs });
  };

  return (
    <Dialog open={open} onClose={closeSaveDialog} maxWidth="md" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="h6" component="span">{isSaveAs ? 'Save Method As' : 'Save Method'}</Typography>
        <IconButton onClick={closeSaveDialog} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSave} noValidate>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '250px 1fr' }, gap: 2 }}>
            <FormField label="Save In">
              <Box
                sx={{
                  border: '1px solid var(--wb-rule-strong)',
                  borderRadius: 'var(--wb-radius)',
                  bgcolor: 'var(--wb-surface)',
                  p: 0.75,
                  maxHeight: 230,
                  overflowY: 'auto',
                }}
              >
                <FolderTree
                  nodes={folderTree}
                  selectedId={folderId}
                  expandedIds={expandedIds}
                  onSelect={setFolderId}
                  onToggleExpand={handleToggleExpand}
                  compact
                />
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
                {getFolderPath(folderId, METHOD_FOLDERS)}
              </Typography>
            </FormField>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
              <FormInput
                label="Method Name"
                required
                autoFocus
                value={name}
                error={nameTouched && !name.trim() ? 'Method name is required' : false}
                onChange={(e) => setName(e.target.value)}
              />
              <FormInput
                label="Description"
                multiline
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <Stack direction="row" spacing={2}>
                <FormControlLabel
                  control={<Checkbox checked={saveCorrection} onChange={(e) => setSaveCorrection(e.target.checked)} />}
                  label="Save Correction"
                />
                <FormControlLabel
                  control={<Checkbox checked={saveCalibration} onChange={(e) => setSaveCalibration(e.target.checked)} />}
                  label="Save Calibration"
                />
              </Stack>
            </Box>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={closeSaveDialog}>
            Cancel
          </Button>
          <Button type="submit" variant="contained">
            Save
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
