import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent } from 'react';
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
import { ChevronDown, ChevronRight, FileUp, FlaskConical, HelpCircle, Search, X } from 'lucide-react';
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

const METHOD_TYPE_LABELS: Record<MethodType, string> = Object.fromEntries(
  METHOD_TYPES.map((t) => [t.key, t.label])
) as Record<MethodType, string>;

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

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cloneOptionRefs = useRef<Map<number, HTMLDivElement | null>>(new Map());

  const [mode, setMode] = useState<'blank' | 'clone' | 'import'>('blank');
  const [subType, setSubType] = useState<InstrumentSubType>('Lambda 365+');
  const [methodType, setMethodType] = useState<MethodType>('ScanningQuant');
  const [name, setName] = useState('');
  const [folderId, setFolderId] = useState('f_bio_na_dna');
  const [showPresetMeta, setShowPresetMeta] = useState(false);
  const [cloneSourceId, setCloneSourceId] = useState<number>(101);
  const [cloneSearch, setCloneSearch] = useState('');
  const [importFile, setImportFile] = useState('');
  const [isDragOverFile, setIsDragOverFile] = useState(false);

  useEffect(() => {
    if (!open) return;
    const latestFolders = useWorkbenchStore.getState().folders;
    const latestMethods = useWorkbenchStore.getState().methods;
    setMode(initialMode);
    const resolvedCloneId = latestMethods.some((m) => m.id === initialCloneId)
      ? initialCloneId
      : (latestMethods[0]?.id ?? initialCloneId);
    setCloneSourceId(resolvedCloneId);
    setCloneSearch('');
    setName('');
    setImportFile('');
    setIsDragOverFile(false);
    const realFolders = getRealFolders(latestFolders);
    const cloneSrc = latestMethods.find((m) => m.id === resolvedCloneId);
    if (initialMode === 'clone' && cloneSrc && realFolders.some((f) => f.id === cloneSrc.folderId)) {
      setFolderId(cloneSrc.folderId);
    } else if (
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

  const folderOptions = useMemo(
    () =>
      flattenFolderTree(buildFolderTree(folders)).map((node) => ({
        value: node.folder.id,
        label: node.path,
      })),
    [folders]
  );

  const filteredCloneMethods = useMemo(() => {
    const q = cloneSearch.trim().toLowerCase();
    if (!q) return methods;
    return methods.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.instrumentSubType.toLowerCase().includes(q) ||
        METHOD_TYPE_LABELS[m.methodType].toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
    );
  }, [methods, cloneSearch]);

  const selectedCloneSrc =
    filteredCloneMethods.find((m) => m.id === cloneSourceId) ??
    filteredCloneMethods[0] ??
    methods.find((m) => m.id === cloneSourceId);

  const canSubmit =
    mode === 'blank'
      ? true
      : mode === 'clone'
        ? Boolean(selectedCloneSrc)
        : Boolean(importFile.trim());

  const handleConfirm = (e?: FormEvent) => {
    e?.preventDefault();
    if (!canSubmit) return;
    if (mode === 'blank') {
      createBlankMethod({ instrumentSubType: subType, methodType, name, folderId });
    } else if (mode === 'clone' && selectedCloneSrc) {
      createClonedMethod(selectedCloneSrc.id, name, folderId);
    } else if (mode === 'import' && importFile.trim()) {
      createImportedMethod(importFile.trim(), folderId);
    }
  };

  const handleCloneOptionKeyDown = (event: KeyboardEvent<HTMLDivElement>, index: number) => {
    if (filteredCloneMethods.length === 0) return;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowDown') {
      nextIndex = Math.min(index + 1, filteredCloneMethods.length - 1);
    } else if (event.key === 'ArrowUp') {
      nextIndex = Math.max(index - 1, 0);
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = filteredCloneMethods.length - 1;
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      const target = filteredCloneMethods[index];
      if (target) {
        setCloneSourceId(target.id);
      }
      return;
    }
    if (nextIndex !== null) {
      event.preventDefault();
      const nextMethod = filteredCloneMethods[nextIndex];
      if (nextMethod) {
        setCloneSourceId(nextMethod.id);
        cloneOptionRefs.current.get(nextMethod.id)?.focus();
      }
    }
  };

  const handleDropWlmx = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOverFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setImportFile(file.name);
    }
  };

  return (
    <Dialog open={open} onClose={closeNewDialog} maxWidth="md" fullWidth aria-labelledby="new-method-title">
      <DialogTitle
        id="new-method-title"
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
          <FlaskConical size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            New Method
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

      <Box component="form" onSubmit={handleConfirm}>
        <DialogContent sx={{ p: 2.5 }}>
          {mode === 'blank' && (
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  1. Instrument SubType
                </Typography>
                <Box
                  role="group"
                  aria-label="Instrument SubType"
                  sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 1 }}
                >
                  {INSTRUMENT_SUBTYPES.map((st) => {
                    const selected = subType === st;
                    return (
                      <Button
                        key={st}
                        type="button"
                        aria-pressed={selected}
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

                <Box
                  role="group"
                  aria-label="Method Type"
                  sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}
                >
                  {METHOD_TYPES.map((t) => {
                    const blocked = subType === 'Lambda 35 Peak' && t.key === 'ThermalDenaturation';
                    const selected = methodType === t.key;
                    return (
                      <Box key={t.key} sx={{ position: 'relative' }}>
                        <Box
                          component="button"
                          type="button"
                          disabled={blocked}
                          aria-pressed={selected}
                          onClick={() => !blocked && setMethodType(t.key)}
                          onDoubleClick={() => {
                            if (!blocked) {
                              createBlankMethod({ instrumentSubType: subType, methodType: t.key, name, folderId });
                            }
                          }}
                          sx={{
                            width: '100%',
                            height: '100%',
                            textAlign: 'left',
                            font: 'inherit',
                            p: 'var(--wb-inset)',
                            pr: 4,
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
                          <Typography variant="subtitle2" color={selected ? 'primary.main' : 'text.primary'}>
                            {t.label}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontSize: 12 }}>
                            {t.subtitle}
                          </Typography>
                        </Box>
                        <Tooltip title={t.desc} placement="top">
                          <IconButton
                            size="small"
                            type="button"
                            aria-label={`About ${t.label}`}
                            sx={{
                              position: 'absolute',
                              top: 8,
                              right: 8,
                              p: 0.25,
                              color: 'var(--wb-muted)',
                            }}
                          >
                            <HelpCircle size={13} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    );
                  })}
                </Box>
              </Box>

              <Box sx={{ border: '1px solid var(--wb-rule)', borderRadius: 'var(--wb-radius)', bgcolor: 'var(--wb-subtle)', p: 'var(--wb-inset)' }}>
                <Box
                  component="button"
                  type="button"
                  aria-expanded={showPresetMeta}
                  onClick={() => setShowPresetMeta((v) => !v)}
                  sx={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.75,
                    p: 0,
                    border: 0,
                    bgcolor: 'transparent',
                    color: 'var(--wb-text)',
                    font: 'inherit',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  {showPresetMeta ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    Preset Name & Folder
                  </Typography>
                </Box>
                <Collapse in={showPresetMeta}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
                    <FormInput
                      label="Method Name"
                      placeholder="e.g., Assay_UV_260"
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
            <Stack spacing={1.75}>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                <Typography variant="subtitle2">Source Method</Typography>
                <FormInput
                  type="search"
                  ariaLabel="Filter source methods"
                  placeholder="e.g., DNA, Lambda 365+"
                  startIcon={<Search size={13} />}
                  value={cloneSearch}
                  onChange={(e) => setCloneSearch(e.target.value)}
                  sx={{ width: 220 }}
                />
              </Stack>

              <Box
                role="listbox"
                aria-label="Source methods"
                sx={{ display: 'flex', flexDirection: 'column', gap: 1, maxHeight: 220, overflowY: 'auto', p: 0.25 }}
              >
                {filteredCloneMethods.length > 0 ? (
                  filteredCloneMethods.map((m, idx) => {
                    const selected = selectedCloneSrc?.id === m.id;
                    return (
                      <Box
                        key={m.id}
                        ref={(el: HTMLDivElement | null) => {
                          if (el) cloneOptionRefs.current.set(m.id, el);
                          else cloneOptionRefs.current.delete(m.id);
                        }}
                        role="option"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => setCloneSourceId(m.id)}
                        onKeyDown={(e) => handleCloneOptionKeyDown(e, idx)}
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
                          '&:hover': { borderColor: 'var(--wb-selection-border)' },
                        }}
                      >
                        <Box sx={{ minWidth: 0, flex: 1 }}>
                          <Tooltip title={m.name} enterDelay={350} placement="top-start">
                            <Typography variant="subtitle2" noWrap>
                              {m.name}
                            </Typography>
                          </Tooltip>
                          <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }} className="tabular-nums">
                            v{m.version} · {m.instrumentSubType} · {METHOD_TYPE_LABELS[m.methodType]}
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
                  })
                ) : (
                  <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                    No matching source methods
                  </Typography>
                )}
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                <FormInput
                  label="New Method Name"
                  placeholder={selectedCloneSrc ? `e.g., ${selectedCloneSrc.name}_Copy` : undefined}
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
            </Stack>
          )}

          {mode === 'import' && (
            <Stack spacing={2}>
              <input
                ref={fileInputRef}
                type="file"
                accept=".wlmx"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const chosen = e.target.files?.[0];
                  if (chosen) {
                    setImportFile(chosen.name);
                  }
                  e.target.value = '';
                }}
              />
              <Box
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverFile(true);
                }}
                onDragLeave={() => setIsDragOverFile(false)}
                onDrop={handleDropWlmx}
                sx={{
                  p: 4,
                  border: '1px dashed',
                  borderColor: isDragOverFile ? 'var(--wb-accent)' : 'var(--wb-rule-strong)',
                  borderRadius: 'var(--wb-radius)',
                  bgcolor: isDragOverFile ? 'var(--wb-selection)' : 'var(--wb-subtle)',
                  textAlign: 'center',
                  transition: 'border-color 100ms ease-out, background-color 100ms ease-out',
                }}
              >
                <FileUp size={28} style={{ color: 'var(--wb-accent)', margin: '0 auto 8px' }} aria-hidden="true" />
                <Stack direction="row" spacing={0.5} sx={{ justifyContent: 'center', alignItems: 'center', mb: 2 }}>
                  <Typography variant="subtitle1">Drop .wlmx file</Typography>
                  <Tooltip title="Checks instrument compatibility automatically and opens the imported method as a draft.">
                    <IconButton size="small" type="button" aria-label="About .wlmx import" sx={{ p: 0.25, color: 'var(--wb-muted)' }}>
                      <HelpCircle size={14} />
                    </IconButton>
                  </Tooltip>
                </Stack>
                <Stack direction="row" spacing={1} sx={{ justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Button
                    type="button"
                    variant="outlined"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {importFile ? 'Change File' : 'Select .wlmx File'}
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    size="small"
                    onClick={() => setImportFile('Imported_UV_SOP.wlmx')}
                  >
                    Load Sample .wlmx
                  </Button>
                </Stack>
              </Box>
              {importFile && (
                <Alert severity="info">
                  Ready to import: {importFile} (Compatible with Lambda 365+ / Scan)
                </Alert>
              )}
              <FormSelect
                label="Destination Folder"
                value={folderId}
                options={folderOptions}
                onChange={setFolderId}
              />
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={closeNewDialog}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={!canSubmit}>
            {mode === 'import' ? 'Import' : mode === 'clone' ? 'Clone Method' : 'Create Method'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
