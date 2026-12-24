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
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['methods', 'common']);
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
        t(`common:methodType.${m.methodType}`).toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
    );
  }, [methods, cloneSearch, t]);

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
            {t('methods:dialogs.newMethod.title')}
          </Typography>
        </Stack>
        <IconButton onClick={closeNewDialog} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box sx={{ px: 2.5, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Tabs value={mode} onChange={(_, v) => setMode(v)} sx={{ minHeight: 38 }}>
          <Tab value="blank" label={t('methods:dialogs.newMethod.tabs.blank')} sx={{ minHeight: 38, py: 0.75 }} />
          <Tab value="clone" label={t('methods:dialogs.newMethod.tabs.clone')} sx={{ minHeight: 38, py: 0.75 }} />
          <Tab value="import" label={t('methods:dialogs.newMethod.tabs.import')} sx={{ minHeight: 38, py: 0.75 }} />
        </Tabs>
      </Box>

      <Box component="form" onSubmit={handleConfirm}>
        <DialogContent sx={{ p: 2.5 }}>
          {mode === 'blank' && (
            <Stack spacing={2.5}>
              <Box>
                <Typography variant="subtitle2" gutterBottom>
                  {t('methods:dialogs.newMethod.stepInstrument')}
                </Typography>
                <Box
                  role="group"
                  aria-label={t('methods:dialogs.newMethod.instrumentGroupAria')}
                  sx={{ display: 'grid', gridTemplateColumns: `repeat(${INSTRUMENT_SUBTYPES.length}, minmax(0, 1fr))`, gap: 1 }}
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
                  <Typography variant="subtitle2">{t('methods:dialogs.newMethod.stepMethodType')}</Typography>
                  {subType === 'Lambda 35 Peak' && (
                    <Typography variant="body2" color="warning.main">
                      {t('methods:dialogs.newMethod.thermalUnsupported')}
                    </Typography>
                  )}
                </Stack>

                <Box
                  role="group"
                  aria-label={t('methods:dialogs.newMethod.methodTypeGroupAria')}
                  sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, minmax(0, 1fr))' }, gap: 1.25 }}
                >
                  {METHOD_TYPES.map((mt) => {
                    const blocked = subType === 'Lambda 35 Peak' && mt.key === 'ThermalDenaturation';
                    const selected = methodType === mt.key;
                    const typeLabel = t(`common:methodType.${mt.key}`);
                    return (
                      <Box key={mt.key} sx={{ position: 'relative' }}>
                        <Box
                          component="button"
                          type="button"
                          disabled={blocked}
                          aria-pressed={selected}
                          onClick={() => !blocked && setMethodType(mt.key)}
                          onDoubleClick={() => {
                            if (!blocked) {
                              createBlankMethod({ instrumentSubType: subType, methodType: mt.key, name, folderId });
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
                            {typeLabel}
                          </Typography>
                          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25, fontSize: 12 }}>
                            {t(`methods:methodTypes.${mt.key}.subtitle`)}
                          </Typography>
                        </Box>
                        <Tooltip title={t(`methods:methodTypes.${mt.key}.desc`)} placement="top">
                          <IconButton
                            size="small"
                            type="button"
                            aria-label={t('methods:dialogs.newMethod.aboutMethodType', { label: typeLabel })}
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
                    {t('methods:dialogs.newMethod.presetMetaToggle')}
                  </Typography>
                </Box>
                <Collapse in={showPresetMeta}>
                  <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5, mt: 1.5 }}>
                    <FormInput
                      label={t('methods:dialogs.newMethod.methodNameLabel')}
                      placeholder={t('methods:dialogs.newMethod.methodNamePlaceholder')}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                    <FormSelect
                      label={t('methods:dialogs.newMethod.destinationFolderLabel')}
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
                <Typography variant="subtitle2">{t('methods:dialogs.newMethod.sourceMethodHeading')}</Typography>
                <FormInput
                  type="search"
                  ariaLabel={t('methods:dialogs.newMethod.filterSourceAria')}
                  placeholder={t('methods:dialogs.newMethod.filterSourcePlaceholder')}
                  startIcon={<Search size={13} />}
                  value={cloneSearch}
                  onChange={(e) => setCloneSearch(e.target.value)}
                  sx={{ width: 220 }}
                />
              </Stack>

              <Box
                role="listbox"
                aria-label={t('methods:dialogs.newMethod.sourceMethodsListAria')}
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
                            v{m.version} · {m.instrumentSubType} · {t(`common:methodType.${m.methodType}`)}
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
                    {t('methods:dialogs.newMethod.noMatchingSources')}
                  </Typography>
                )}
              </Box>

              <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.5 }}>
                <FormInput
                  label={t('methods:dialogs.newMethod.newMethodNameLabel')}
                  placeholder={
                    selectedCloneSrc
                      ? t('methods:dialogs.newMethod.copyNamePlaceholder', { name: selectedCloneSrc.name })
                      : undefined
                  }
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
                <FormSelect
                  label={t('methods:dialogs.newMethod.destinationFolderLabel')}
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
                  <Typography variant="subtitle1">{t('methods:dialogs.newMethod.dropWlmxHeading')}</Typography>
                  <Tooltip title={t('methods:dialogs.newMethod.aboutWlmxTooltip')}>
                    <IconButton
                      size="small"
                      type="button"
                      aria-label={t('methods:dialogs.newMethod.aboutWlmxAria')}
                      sx={{ p: 0.25, color: 'var(--wb-muted)' }}
                    >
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
                    {importFile
                      ? t('methods:dialogs.newMethod.changeFile')
                      : t('methods:dialogs.newMethod.selectWlmxFile')}
                  </Button>
                  <Button
                    type="button"
                    variant="text"
                    size="small"
                    onClick={() => setImportFile('Imported_UV_SOP.wlmx')}
                  >
                    {t('methods:dialogs.newMethod.loadSampleWlmx')}
                  </Button>
                </Stack>
              </Box>
              {importFile && (
                <Alert severity="info">
                  {t('methods:dialogs.newMethod.readyToImport', { file: importFile })}
                </Alert>
              )}
              <FormSelect
                label={t('methods:dialogs.newMethod.destinationFolderLabel')}
                value={folderId}
                options={folderOptions}
                onChange={setFolderId}
              />
            </Stack>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={closeNewDialog}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={!canSubmit}>
            {mode === 'import'
              ? t('methods:dialogs.newMethod.submitImport')
              : mode === 'clone'
                ? t('methods:dialogs.newMethod.submitClone')
                : t('methods:dialogs.newMethod.submitCreate')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
