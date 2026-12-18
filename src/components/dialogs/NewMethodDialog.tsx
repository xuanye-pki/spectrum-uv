import { useEffect, useState } from 'react';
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
  MenuItem,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import { ChevronDown, ChevronRight, FileUp, X } from 'lucide-react';
import {
  INSTRUMENT_SUBTYPES,
  METHOD_FOLDERS,
  METHOD_TYPES,
  type InstrumentSubType,
  type MethodType,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodStatusBadge } from '@/components/common/StatusBadge';

export function NewMethodDialog() {
  const open = useWorkbenchStore((s) => s.newDialogOpen);
  const initialMode = useWorkbenchStore((s) => s.newDialogMode);
  const initialCloneId = useWorkbenchStore((s) => s.newDialogCloneId);
  const methods = useWorkbenchStore((s) => s.methods);
  const closeNewDialog = useWorkbenchStore((s) => s.closeNewDialog);
  const createBlankMethod = useWorkbenchStore((s) => s.createBlankMethod);
  const createClonedMethod = useWorkbenchStore((s) => s.createClonedMethod);
  const createImportedMethod = useWorkbenchStore((s) => s.createImportedMethod);

  const [mode, setMode] = useState<'blank' | 'clone' | 'import'>('blank');
  const [subType, setSubType] = useState<InstrumentSubType>('Lambda 365+');
  const [methodType, setMethodType] = useState<MethodType>('ScanningQuant');
  const [name, setName] = useState('');
  const [folderId, setFolderId] = useState('f_bio');
  const [showPresetMeta, setShowPresetMeta] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState<number>(101);
  const [importFile, setImportFile] = useState('');

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setCloneSourceId(initialCloneId);
      setName('');
      setImportFile('');
    }
  }, [open, initialMode, initialCloneId]);

  // Real TouchUI constraint: LP instrument does not support ThermalDenaturation
  useEffect(() => {
    if (subType === 'Lambda P (LP)' && methodType === 'ThermalDenaturation') {
      setMethodType('Scan');
    }
  }, [subType, methodType]);

  const handleConfirm = () => {
    if (mode === 'blank') {
      createBlankMethod({ instrumentSubType: subType, methodType, name, folderId });
    } else if (mode === 'clone') {
      createClonedMethod(cloneSourceId, name);
    } else {
      createImportedMethod(importFile || 'Imported_UV_SOP.wlmx');
    }
  };

  const realFolders = METHOD_FOLDERS.filter((f) => !f.virtual);
  const selectedCloneSrc = methods.find((m) => m.id === cloneSourceId);

  return (
    <Dialog open={open} onClose={closeNewDialog} maxWidth="md" fullWidth>
      <DialogTitle sx={{ py: 1.5, px: 2.5, display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline' }}>
          <Typography variant="h6">New Method</Typography>
          <Typography variant="body2" color="text.secondary">
            Start blank, clone an existing method, or import a .wlmx package
          </Typography>
        </Stack>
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
                      variant={selected ? 'contained' : 'outlined'}
                      color={selected ? 'primary' : 'inherit'}
                      onClick={() => setSubType(st)}
                      sx={{
                        height: 36,
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? 'primary.main' : '#FFFFFF',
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
                {subType === 'Lambda P (LP)' && (
                  <Typography variant="body2" color="warning.main">
                    Note: Lambda P (LP) does not support Thermal Denaturation
                  </Typography>
                )}
              </Stack>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}>
                {METHOD_TYPES.map((t) => {
                  const blocked = subType === 'Lambda P (LP)' && t.key === 'ThermalDenaturation';
                  const selected = methodType === t.key;
                  return (
                    <Box
                      key={t.key}
                      role="button"
                      tabIndex={blocked ? -1 : 0}
                      onClick={() => !blocked && setMethodType(t.key)}
                      onDoubleClick={() => {
                        if (!blocked) {
                          createBlankMethod({ instrumentSubType: subType, methodType: t.key, name, folderId });
                        }
                      }}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? '#F3EEFF' : '#FFFFFF',
                        opacity: blocked ? 0.42 : 1,
                        cursor: blocked ? 'not-allowed' : 'pointer',
                        transition: 'all 120ms ease',
                        '&:hover': blocked ? {} : { borderColor: 'primary.main' },
                      }}
                    >
                      <Typography variant="subtitle2" color={selected ? 'primary.main' : 'text.primary'}>
                        {t.label}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.25, fontWeight: 500 }}>
                        {t.subtitle}
                      </Typography>
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontSize: 12, lineHeight: 1.4 }}>
                        {t.desc}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>

            <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: 1.5, bgcolor: '#F8F9FC', p: 1.25 }}>
              <Stack
                direction="row"
                spacing={0.75}
                onClick={() => setShowPresetMeta((v) => !v)}
                sx={{ alignItems: 'center', cursor: 'pointer' }}
              >
                {showPresetMeta ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Optional: Preset Method Name & Folder (can also be named on save)
                </Typography>
              </Stack>
              <Collapse in={showPresetMeta}>
                <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, mt: 1.5 }}>
                  <TextField
                    label="Method Name"
                    placeholder="Leave blank for default draft name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    fullWidth
                  />
                  <TextField
                    select
                    label="Destination Folder"
                    value={folderId}
                    onChange={(e) => setFolderId(e.target.value)}
                    fullWidth
                  >
                    {realFolders.map((f) => (
                      <MenuItem key={f.id} value={f.id}>
                        {f.name}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
              </Collapse>
            </Box>
          </Stack>
        )}

        {mode === 'clone' && (
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Select a source method to clone its full acquisition, quantification, sample table, and processing setup:
            </Typography>
            <Stack spacing={1} sx={{ maxHeight: 240, overflowY: 'auto' }}>
              {methods.map((m) => {
                const selected = cloneSourceId === m.id;
                return (
                  <Box
                    key={m.id}
                    onClick={() => setCloneSourceId(m.id)}
                    sx={{
                      p: 1.25,
                      borderRadius: 1.5,
                      border: '1px solid',
                      borderColor: selected ? 'primary.main' : 'divider',
                      bgcolor: selected ? '#F3EEFF' : '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                    }}
                  >
                    <Box>
                      <Typography variant="subtitle2">
                        {m.name}{' '}
                        <Box component="span" sx={{ color: 'text.secondary', fontWeight: 400 }}>
                          v{m.version} · {m.instrumentSubType} · {m.methodType}
                        </Box>
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {m.description || '—'}
                      </Typography>
                    </Box>
                    <MethodStatusBadge status={m.status} />
                  </Box>
                );
              })}
            </Stack>
            <TextField
              label="New Method Name"
              placeholder={selectedCloneSrc ? `${selectedCloneSrc.name}_Copy` : 'Enter new method name'}
              value={name}
              onChange={(e) => setName(e.target.value)}
              fullWidth
            />
          </Stack>
        )}

        {mode === 'import' && (
          <Stack spacing={2}>
            <Box
              sx={{
                p: 5,
                border: '2px dashed',
                borderColor: 'divider',
                borderRadius: 2,
                bgcolor: '#F8F9FC',
                textAlign: 'center',
              }}
            >
              <FileUp size={28} color="#4600B9" style={{ margin: '0 auto 8px' }} />
              <Typography variant="subtitle1">Drop a .wlmx method package here, or select a sample file</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
                Instrument compatibility is checked automatically and the method opens as a draft
              </Typography>
              <Button
                variant="outlined"
                onClick={() => setImportFile('Imported_UV_SOP.wlmx')}
              >
                {importFile ? `Selected: ${importFile}` : 'Select Sample Package (Imported_UV_SOP.wlmx)'}
              </Button>
            </Box>
            {importFile && <Alert severity="info">Ready to import: {importFile} (Compatible with Lambda 365+ / Scan)</Alert>}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid', borderColor: 'divider', justifyContent: 'space-between', bgcolor: '#F8F9FC' }}>
        <Typography variant="body2" color="text.secondary">
          Tip: Double-click any method type card to create and open immediately
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" color="inherit" onClick={closeNewDialog}>
            Cancel
          </Button>
          <Button variant="contained" onClick={handleConfirm}>
            Create & Open
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
}
