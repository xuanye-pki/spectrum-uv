import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { ChevronDown, ChevronRight, FileUp, HelpCircle, X } from 'lucide-react';
import {
  buildFolderTree,
  flattenFolderTree,
  getRealFolders,
  INSTRUMENT_SUBTYPES,
  METHOD_TYPES,
  type InstrumentSubType,
  type MethodType,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodStatusBadge } from '@/components/common/StatusBadge';
import { FormInput, FormSelect } from '@/components/form';

export function NewMethodDialog() {
  const open = useWorkbenchStore((s) => s.newDialogOpen);
  const initialMode = useWorkbenchStore((s) => s.newDialogMode);
  const initialCloneId = useWorkbenchStore((s) => s.newDialogCloneId);
  const folders = useWorkbenchStore((s) => s.folders);
  const methods = useWorkbenchStore((s) => s.methods);
  const explorerFolderId = useWorkbenchStore((s) => s.explorerFolderId);
  const closeNewDialog = useWorkbenchStore((s) => s.closeNewDialog);
  const createBlankMethod = useWorkbenchStore((s) => s.createBlankMethod);
  const createClonedMethod = useWorkbenchStore((s) => s.createClonedMethod);
  const createImportedMethod = useWorkbenchStore((s) => s.createImportedMethod);

  const [mode, setMode] = useState<'blank' | 'clone' | 'import'>('blank');
  const [subType, setSubType] = useState<InstrumentSubType>('Lambda 365+');
  const [methodType, setMethodType] = useState<MethodType>('ScanningQuant');
  const [name, setName] = useState('');
  const [folderId, setFolderId] = useState('f_bio_na_dna');
  const [showPresetMeta, setShowPresetMeta] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState<number>(101);
  const [importFile, setImportFile] = useState('');

  useEffect(() => {
    if (!open) return;
    const latestFolders = useWorkbenchStore.getState().folders;
    setMode(initialMode);
    setCloneSourceId(initialCloneId);
    setName('');
    setImportFile('');
    const realFolders = getRealFolders(latestFolders);
    if (
      explorerFolderId !== 'all' &&
      explorerFolderId !== 'fav' &&
      realFolders.some((f) => f.id === explorerFolderId)
    ) {
      setFolderId(explorerFolderId);
    } else {
      setFolderId((prev) =>
        realFolders.some((f) => f.id === prev) ? prev : (realFolders[0]?.id ?? '')
      );
    }
  }, [open, initialMode, initialCloneId, explorerFolderId]);

  // Real TouchUI constraint: Lambda 35 Peak does not support ThermalDenaturation
  useEffect(() => {
    if (subType === 'Lambda 35 Peak' && methodType === 'ThermalDenaturation') {
      setMethodType('Scan');
    }
  }, [subType, methodType]);

  const handleConfirm = (e?: FormEvent) => {
    e?.preventDefault();
    if (mode === 'blank') {
      createBlankMethod({ instrumentSubType: subType, methodType, name, folderId });
    } else if (mode === 'clone') {
      createClonedMethod(cloneSourceId, name);
    } else {
      createImportedMethod(importFile || 'Imported_UV_SOP.wlmx');
    }
  };

  const folderOptions = useMemo(
    () =>
      flattenFolderTree(buildFolderTree(folders)).map((node) => ({
        value: node.folder.id,
        label: node.path,
      })),
    [folders]
  );
  const selectedCloneSrc = methods.find((m) => m.id === cloneSourceId);

  return (
    <Dialog open={open} onClose={closeNewDialog} maxWidth="md" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Typography variant="h6" component="span">New Method</Typography>
        <IconButton onClick={closeNewDialog} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box sx={{ px: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tabs value={mode} onChange={(_, v) => setMode(v)} sx={{ minHeight: 38 }}>
          <Tab value="blank" label="Blank Method" sx={{ minHeight: 38, py: 0.75 }} />
          <Tab value="clone" label="Clone Existing" sx={{ minHeight: 38, py: 0.75 }} />
          <Tab value="import" label="Import .wlmx" sx={{ minHeight: 38, py: 0.75 }} />
        </Tabs>
      </Box>

      <Box component="form" onSubmit={handleConfirm}>
      <DialogContent sx={{ p: 2.5 }}>
        {mode === 'blank' && (
          <Stack spacing={2.5}>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                1. Instrument SubType
              </Typography>
              <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1 }}>
                {INSTRUMENT_SUBTYPES.map((st) => {
                  const selected = subType === st;
                  return (
                    <Button
                      key={st}
                      type="button"
                      variant={selected ? 'contained' : 'outlined'}
                      color={selected ? 'primary' : 'inherit'}
                      onClick={() => setSubType(st)}
                      sx={{
                        height: 34,
                        borderColor: selected ? 'primary.main' : 'var(--wb-rule-strong)',
                        bgcolor: selected ? 'primary.main' : 'var(--wb-surface)',
                      }}
                    >
                      {st}
                    </Button>
                  );
                })}
              </Box>
            </Box>

            <Box>
              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                <Typography variant="subtitle2">2. Method Type</Typography>
                {subType === 'Lambda 35 Peak' && (
                  <Typography variant="body2" color="warning.main">
                    Lambda 35 Peak does not support Thermal Denaturation
                  </Typography>
                )}
              </Stack>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
                {METHOD_TYPES.map((t) => {
                  const blocked = subType === 'Lambda 35 Peak' && t.key === 'ThermalDenaturation';
                  const selected = methodType === t.key;
                  return (
                    <Box
                      key={t.key}
                      aria-label={t.label}
                      role="button"
                      tabIndex={blocked ? -1 : 0}
                      aria-pressed={selected}
                      aria-disabled={blocked || undefined}
                      onClick={() => !blocked && setMethodType(t.key)}
                      onKeyDown={(e) => {
                        if (!blocked && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setMethodType(t.key);
                        }
                      }}
                      onDoubleClick={() => {
                        if (!blocked) {
                          createBlankMethod({ instrumentSubType: subType, methodType: t.key, name, folderId });
                        }
                      }}
                      sx={{
                        p: 'var(--wb-inset)',
                        pb: 1.5,
                        borderRadius: 'var(--wb-radius)',
                        border: selected ? '1.5px solid var(--wb-accent)' : '1px solid var(--wb-rule)',
                        bgcolor: selected ? 'var(--wb-selection)' : 'var(--wb-surface)',
                        opacity: blocked ? 0.42 : 1,
                        cursor: blocked ? 'not-allowed' : 'pointer',
                        transition: 'border-color 100ms ease-out, background-color 100ms ease-out',
                        '&:hover': blocked ? {} : { borderColor: 'var(--wb-accent)' },
                      }}
                    >
                      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
                        <Typography variant="subtitle2" color={selected ? 'primary.main' : 'text.primary'}>
                          {t.label}
                        </Typography>
                        <Tooltip title={t.desc} placement="top">
                          <IconButton
                            size="small"
                            aria-label={`About ${t.label}`}
                            onClick={(e) => e.stopPropagation()}
                            sx={{ p: 0.25, color: 'var(--wb-muted)' }}
                          >
                            <HelpCircle size={13} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontSize: 12 }}>
                        {t.subtitle}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>

            <Box sx={{ border: '1px solid var(--wb-rule)', borderRadius: 'var(--wb-radius)', bgcolor: 'var(--wb-subtle)', p: 'var(--wb-inset)' }}>
              <Stack
                direction="row"
                spacing={0.75}
                onClick={() => setShowPresetMeta((v) => !v)}
                sx={{ alignItems: 'center', cursor: 'pointer' }}
              >
                {showPresetMeta ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Preset Name & Folder
                </Typography>
              </Stack>
              <Collapse in={showPresetMeta}>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, mt: 1.5 }}>
                  <FormInput
                    label="Method Name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <FormSelect
                    label="Destination Folder"
                    value={folderId}
                    options={folderOptions}
                    onChange={setFolderId}
                  />
                </Box>
              </Collapse>
            </Box>
          </Stack>
        )}

        {mode === 'clone' && (
          <Stack spacing={2}>
            <Typography variant="subtitle2">Source Method</Typography>
            <Stack spacing={1} sx={{ maxHeight: 240, overflowY: 'auto' }}>
              {methods.map((m) => {
                const selected = cloneSourceId === m.id;
                return (
                  <Box
                    key={m.id}
                    onClick={() => setCloneSourceId(m.id)}
                    sx={{
                      p: 'var(--wb-inset)',
                      borderRadius: 'var(--wb-radius)',
                      border: '1px solid',
                      borderColor: selected ? 'var(--wb-selection-border)' : 'var(--wb-rule)',
                      bgcolor: selected ? 'var(--wb-selection)' : 'var(--wb-surface)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.5,
                      cursor: 'pointer',
                    }}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Tooltip title={m.name} enterDelay={350} placement="top-start">
                        <Typography variant="subtitle2" noWrap>
                          {m.name}
                        </Typography>
                      </Tooltip>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} className="tabular-nums">
                        v{m.version} · {m.instrumentSubType} · {m.methodType}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>
                        {m.description || '—'}
                      </Typography>
                    </Box>
                    <Box sx={{ flexShrink: 0 }}>
                      <MethodStatusBadge status={m.status} />
                    </Box>
                  </Box>
                );
              })}
            </Stack>
            <FormInput
              label="New Method Name"
              placeholder={selectedCloneSrc ? `e.g., ${selectedCloneSrc.name}_Copy` : undefined}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Stack>
        )}

        {mode === 'import' && (
          <Stack spacing={2}>
            <Box
              sx={{
                p: 5,
                border: '1px dashed var(--wb-rule-strong)',
                borderRadius: 'var(--wb-radius)',
                bgcolor: 'var(--wb-subtle)',
                textAlign: 'center',
              }}
            >
              <FileUp size={28} style={{ color: 'var(--wb-accent)', margin: '0 auto 8px' }} aria-hidden="true" />
              <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center', alignItems: 'center', mb: 2 }}>
                <Typography variant="subtitle1">Drop .wlmx file</Typography>
                <Tooltip title="Checks instrument compatibility automatically and opens the imported method as a draft.">
                  <IconButton size="small" aria-label="About .wlmx import" sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
                    <HelpCircle size={14} />
                  </IconButton>
                </Tooltip>
              </Stack>
              <Button
                type="button"
                variant="outlined"
                onClick={() => setImportFile('Imported_UV_SOP.wlmx')}
              >
                {importFile ? 'Change File' : 'Select .wlmx File'}
              </Button>
            </Box>
            {importFile && <Alert severity="info">Ready to import: {importFile} (Compatible with Lambda 365+ / Scan)</Alert>}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
        <Button type="button" variant="outlined" color="inherit" onClick={closeNewDialog}>
          Cancel
        </Button>
        <Button type="submit" variant="contained">
          {mode === 'import' ? 'Import' : mode === 'clone' ? 'Clone Method' : 'Create Method'}
        </Button>
      </DialogActions>
      </Box>
    </Dialog>
  );
}
