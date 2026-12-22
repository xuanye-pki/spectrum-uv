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
  Tooltip,
  Typography,
} from '@mui/material';
import { FolderPlus, Save, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  buildFolderTree,
  getExpandableFolderIds,
  getFolderPath,
  getFolderPathSegments,
  getRealFolders,
  type MethodFolder,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { FormField, FormInput } from '@/components/form';
import { CreateFolderDialog, DeleteFolderDialog, MoveFolderDialog } from '@/components/dialogs/FolderDialogs';
import { FolderTree } from '@/components/explorer/FolderTree';

export function SaveMethodDialog() {
  const { t } = useTranslation(['methods', 'common']);
  const open = useWorkbenchStore((s) => s.saveDialogOpen);
  const isSaveAs = useWorkbenchStore((s) => s.saveDialogIsSaveAs);
  const activeTab = useWorkbenchStore((s) => s.activeTab);
  const folders = useWorkbenchStore((s) => s.folders);
  const methods = useWorkbenchStore((s) => s.methods);
  const closeSaveDialog = useWorkbenchStore((s) => s.closeSaveDialog);
  const confirmSaveDialog = useWorkbenchStore((s) => s.confirmSaveDialog);
  const createFolder = useWorkbenchStore((s) => s.createFolder);
  const renameFolder = useWorkbenchStore((s) => s.renameFolder);
  const deleteFolder = useWorkbenchStore((s) => s.deleteFolder);
  const moveFolder = useWorkbenchStore((s) => s.moveFolder);
  const notify = useWorkbenchStore((s) => s.notify);

  const activeMethod = activeTab === 'explorer' ? null : methods.find((m) => m.id === activeTab);

  const folderTree = useMemo(() => buildFolderTree(folders), [folders]);

  const [name, setName] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [description, setDescription] = useState('');
  const [folderId, setFolderId] = useState('f_bio_na_dna');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set(getExpandableFolderIds(folders)));
  const [saveCorrection, setSaveCorrection] = useState(true);
  const [saveCalibration, setSaveCalibration] = useState(true);
  const [createDialogState, setCreateDialogState] = useState<{ open: boolean; parentId: string | null }>({
    open: false,
    parentId: null,
  });
  const [deleteTarget, setDeleteTarget] = useState<MethodFolder | null>(null);
  const [moveFolderTarget, setMoveFolderTarget] = useState<MethodFolder | null>(null);

  useEffect(() => {
    if (!open || !activeMethod) return;
    const latestFolders = useWorkbenchStore.getState().folders;
    setName(isSaveAs ? `${activeMethod.name}_Copy` : activeMethod.name);
    setNameTouched(false);
    setSaveCorrection(true);
    setSaveCalibration(true);
    setDescription(activeMethod.description);
    const realFolders = getRealFolders(latestFolders);
    const validFolderId = realFolders.some((f) => f.id === activeMethod.folderId)
      ? activeMethod.folderId
      : (realFolders[0]?.id ?? '');
    setFolderId(validFolderId);
    const nextExpanded = new Set(getExpandableFolderIds(latestFolders));
    for (const seg of getFolderPathSegments(validFolderId, latestFolders)) {
      nextExpanded.add(seg.id);
    }
    setExpandedIds(nextExpanded);
  }, [open, isSaveAs, activeMethod]);

  useEffect(() => {
    if (!open) return;
    const realFolders = getRealFolders(folders);
    if (folderId && !realFolders.some((f) => f.id === folderId)) {
      setFolderId(realFolders[0]?.id ?? '');
    }
  }, [open, folders, folderId]);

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

  const handleFolderCreated = useCallback((created: MethodFolder) => {
    if (created.parentId) {
      setExpandedIds((prev) => {
        const next = new Set(prev);
        next.add(created.parentId!);
        return next;
      });
    }
    setFolderId(created.id);
  }, []);

  const handleMoveFolder = useCallback(
    (sourceId: string, targetParentId: string | null) => {
      const result = moveFolder(sourceId, targetParentId);
      if (result.ok && targetParentId) {
        setExpandedIds((prev) => {
          const next = new Set(prev);
          next.add(targetParentId);
          return next;
        });
      }
      return result;
    },
    [moveFolder]
  );

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    setNameTouched(true);
    if (!name.trim()) {
      notify(t('methods:dialogs.saveMethod.nameRequired'), 'error');
      return;
    }
    confirmSaveDialog({ name, description, folderId, isSaveAs, saveCorrection, saveCalibration });
  };

  return (
    <Dialog open={open} onClose={closeSaveDialog} maxWidth="md" fullWidth aria-labelledby="save-method-title">
      <DialogTitle
        id="save-method-title"
        sx={{
          py: 1.5,
          px: 2.5,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
          <Save size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {isSaveAs ? t('methods:dialogs.saveMethod.titleSaveAs') : t('methods:dialogs.saveMethod.titleSave')}
          </Typography>
        </Stack>
        <IconButton onClick={closeSaveDialog} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSave} noValidate>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '250px 1fr' }, gap: 2 }}>
            <FormField
              label={t('methods:dialogs.saveMethod.saveInLabel')}
              meta={
                <Tooltip title={t('methods:dialogs.saveMethod.newFolderTooltip')}>
                  <IconButton
                    size="small"
                    type="button"
                    aria-label={t('methods:dialogs.saveMethod.newFolderTooltip')}
                    onClick={() =>
                      setCreateDialogState({
                        open: true,
                        parentId: folderId || null,
                      })
                    }
                    sx={{ width: 20, height: 20, p: 0, color: 'var(--wb-muted)' }}
                  >
                    <FolderPlus size={13} />
                  </IconButton>
                </Tooltip>
              }
            >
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
                  folders={folders}
                  selectedId={folderId}
                  expandedIds={expandedIds}
                  onSelect={setFolderId}
                  onToggleExpand={handleToggleExpand}
                  onRequestCreateSubfolder={(parent) =>
                    setCreateDialogState({ open: true, parentId: parent.id })
                  }
                  onRenameFolder={renameFolder}
                  onRequestMoveFolder={setMoveFolderTarget}
                  onRequestDeleteFolder={setDeleteTarget}
                  onMoveFolder={handleMoveFolder}
                  compact
                  scrollSelectedIntoView
                />
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, overflowWrap: 'anywhere' }}>
                {getFolderPath(folderId, folders)}
              </Typography>
            </FormField>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
              <FormInput
                label={t('methods:dialogs.saveMethod.methodNameLabel')}
                required
                autoFocus
                value={name}
                error={nameTouched && !name.trim() ? t('methods:dialogs.saveMethod.nameRequired') : false}
                onChange={(e) => setName(e.target.value)}
              />
              <FormInput
                label={t('methods:dialogs.saveMethod.descriptionLabel')}
                multiline
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
              <Stack direction="row" spacing={2}>
                <FormControlLabel
                  control={<Checkbox checked={saveCorrection} onChange={(e) => setSaveCorrection(e.target.checked)} />}
                  label={t('methods:dialogs.saveMethod.saveCorrection')}
                />
                {activeMethod?.methodType.includes('Quant') && <FormControlLabel
                  control={<Checkbox checked={saveCalibration} onChange={(e) => setSaveCalibration(e.target.checked)} />}
                  label={t('methods:dialogs.saveMethod.saveCalibration')}
                />}
              </Stack>
            </Box>
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={closeSaveDialog}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained">
            {t('methods:dialogs.saveMethod.submit')}
          </Button>
        </DialogActions>
      </Box>

      <CreateFolderDialog
        open={createDialogState.open}
        initialParentId={createDialogState.parentId}
        folders={folders}
        onClose={() => setCreateDialogState((prev) => ({ ...prev, open: false }))}
        onCreate={createFolder}
        onCreated={handleFolderCreated}
      />

      <DeleteFolderDialog
        folder={deleteTarget}
        folders={folders}
        methods={methods}
        onClose={() => setDeleteTarget(null)}
        onDelete={deleteFolder}
      />

      <MoveFolderDialog
        folder={moveFolderTarget}
        folders={folders}
        onClose={() => setMoveFolderTarget(null)}
        onMove={handleMoveFolder}
      />
    </Dialog>
  );
}
