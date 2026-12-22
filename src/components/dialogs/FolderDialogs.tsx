import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Typography,
} from '@mui/material';
import { FolderInput, FolderPlus, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  buildFolderTree,
  canMoveFolder,
  canMoveMethod,
  flattenFolderTree,
  getDescendantFolderIds,
  getFolderPath,
  MAX_FOLDER_NAME_LENGTH,
  validateFolderName,
  type MethodFolder,
  type MethodRecord,
} from '@/schemas/methodSchema';
import type { FolderMutationResult } from '@/store/useWorkbenchStore';
import { FormInput, FormSelect } from '@/components/form';

const ROOT_PARENT_VALUE = '__root__';

interface CreateFolderDialogProps {
  open: boolean;
  initialParentId: string | null;
  folders: MethodFolder[];
  onClose: () => void;
  onCreate: (params: { name: string; parentId: string | null }) => FolderMutationResult;
  onCreated?: (folder: MethodFolder) => void;
}

export function CreateFolderDialog({
  open,
  initialParentId,
  folders,
  onClose,
  onCreate,
  onCreated,
}: CreateFolderDialogProps) {
  const { t } = useTranslation(['methods', 'common']);
  const [name, setName] = useState('');
  const [parentValue, setParentValue] = useState<string>(ROOT_PARENT_VALUE);
  const [touched, setTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parentOptions = useMemo(() => {
    const flattened = flattenFolderTree(buildFolderTree(folders));
    return [
      { value: ROOT_PARENT_VALUE, label: t('methods:dialogs.createFolder.libraryRootOption') },
      ...flattened.map((node) => ({
        value: node.folder.id,
        label: node.path,
      })),
    ];
  }, [folders, t]);

  useEffect(() => {
    if (!open) return;
    setName('');
    setTouched(false);
    setSubmitError(null);
    const validParent =
      initialParentId && folders.some((f) => f.id === initialParentId && !f.virtual)
        ? initialParentId
        : ROOT_PARENT_VALUE;
    setParentValue(validParent);
  }, [open, initialParentId, folders]);

  const resolvedParentId = parentValue === ROOT_PARENT_VALUE ? null : parentValue;
  const validationError = useMemo(
    () => (touched ? validateFolderName(name, resolvedParentId, folders) : null),
    [touched, name, resolvedParentId, folders]
  );
  const displayedError = submitError ?? validationError;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setSubmitError(null);
    const result = onCreate({ name, parentId: resolvedParentId });
    if (!result.ok) {
      setSubmitError(result.error ?? t('methods:dialogs.createFolder.errorFallback'));
      return;
    }
    if (result.folder) {
      onCreated?.(result.folder);
    }
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="create-folder-title">
      <DialogTitle
        id="create-folder-title"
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
          <FolderPlus size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {t('methods:dialogs.createFolder.title')}
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <FormInput
              label={t('methods:dialogs.createFolder.folderNameLabel')}
              required
              autoFocus
              placeholder={t('methods:dialogs.createFolder.folderNamePlaceholder')}
              value={name}
              error={displayedError ?? false}
              maxLength={MAX_FOLDER_NAME_LENGTH}
              onChange={(e) => {
                setName(e.target.value);
                if (submitError) setSubmitError(null);
              }}
            />
            <FormSelect
              label={t('methods:dialogs.createFolder.parentLocationLabel')}
              value={parentValue}
              options={parentOptions}
              onChange={(value) => {
                setParentValue(value);
                if (submitError) setSubmitError(null);
              }}
            />
          </Box>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained">
            {t('methods:dialogs.createFolder.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

interface DeleteFolderDialogProps {
  folder: MethodFolder | null;
  folders: MethodFolder[];
  methods: MethodRecord[];
  onClose: () => void;
  onDelete: (folderId: string, reassignFolderId?: string | null) => FolderMutationResult;
}

export function DeleteFolderDialog({
  folder,
  folders,
  methods,
  onClose,
  onDelete,
}: DeleteFolderDialogProps) {
  const { t } = useTranslation(['methods', 'common']);
  const [destinationId, setDestinationId] = useState<string>('');

  const impact = useMemo(() => {
    if (!folder) {
      return {
        path: '',
        subfolderCount: 0,
        affectedMethodCount: 0,
        destinationOptions: [] as Array<{ value: string; label: string }>,
        defaultDestination: '',
      };
    }

    const descendantIds = getDescendantFolderIds(folder.id, folders);
    const subfolderCount = Math.max(0, descendantIds.size - 1);
    const affectedMethodCount = methods.filter((m) => descendantIds.has(m.folderId)).length;
    const remainingFolders = folders.filter((f) => !descendantIds.has(f.id));
    const destinationOptions = flattenFolderTree(buildFolderTree(remainingFolders)).map((node) => ({
      value: node.folder.id,
      label: node.path,
    }));

    const hasParentDestination =
      Boolean(folder.parentId) && destinationOptions.some((opt) => opt.value === folder.parentId);
    const defaultDestination = hasParentDestination
      ? (folder.parentId ?? '')
      : (destinationOptions[0]?.value ?? '');

    return {
      path: getFolderPath(folder.id, folders),
      subfolderCount,
      affectedMethodCount,
      destinationOptions,
      defaultDestination,
    };
  }, [folder, folders, methods]);

  useEffect(() => {
    if (folder) {
      setDestinationId(impact.defaultDestination);
    }
  }, [folder, impact.defaultDestination]);

  const handleConfirm = (e: FormEvent) => {
    e.preventDefault();
    if (!folder) return;
    const result = onDelete(
      folder.id,
      impact.affectedMethodCount > 0 ? (destinationId || null) : undefined
    );
    if (result.ok) {
      onClose();
    }
  };

  const summaryBits: string[] = [];
  if (impact.subfolderCount > 0) {
    summaryBits.push(t('methods:dialogs.deleteFolder.subfolders', { count: impact.subfolderCount }));
  }
  if (impact.affectedMethodCount > 0) {
    summaryBits.push(t('methods:dialogs.deleteFolder.methods', { count: impact.affectedMethodCount }));
  }

  return (
    <Dialog open={Boolean(folder)} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="delete-folder-title">
      <DialogTitle
        id="delete-folder-title"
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
          <Trash2 size={16} style={{ color: 'var(--wb-danger)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {t('methods:dialogs.deleteFolder.title')}
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleConfirm}>
        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                {t('methods:dialogs.deleteFolder.confirmPrompt', { name: folder?.name ?? '' })}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}>
                {folder?.parentId ? impact.path : t('methods:dialogs.deleteFolder.libraryRoot')}
              </Typography>
            </Box>

            {summaryBits.length > 0 ? (
              <Alert severity="warning" sx={{ py: 0.5, fontSize: 12.5 }}>
                {t('methods:dialogs.deleteFolder.containsSummary', { summary: summaryBits.join(' and ') })}{' '}
                {impact.subfolderCount > 0 ? t('methods:dialogs.deleteFolder.nestedSubfoldersNote') : ''}
              </Alert>
            ) : (
              <Typography variant="body2" color="text.secondary">
                {t('methods:dialogs.deleteFolder.emptyFolderNotice')}
              </Typography>
            )}

            {impact.affectedMethodCount > 0 &&
              (impact.destinationOptions.length > 0 ? (
                <FormSelect
                  label={t('methods:dialogs.deleteFolder.moveMethodsLabel')}
                  value={destinationId}
                  options={impact.destinationOptions}
                  onChange={setDestinationId}
                />
              ) : (
                <Typography variant="caption" color="text.secondary">
                  {t('methods:dialogs.deleteFolder.unassignedNote')}
                </Typography>
              ))}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" autoFocus onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained" color="error">
            {t('methods:dialogs.deleteFolder.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

interface MoveFolderDialogProps {
  folder: MethodFolder | null;
  folders: MethodFolder[];
  onClose: () => void;
  onMove: (folderId: string, targetParentId: string | null) => FolderMutationResult;
}

export function MoveFolderDialog({
  folder,
  folders,
  onClose,
  onMove,
}: MoveFolderDialogProps) {
  const { t } = useTranslation(['methods', 'common']);
  const [targetValue, setTargetValue] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const destinationOptions = useMemo(() => {
    if (!folder) return [];
    const excluded = getDescendantFolderIds(folder.id, folders);
    const remaining = folders.filter((f) => !excluded.has(f.id));
    const flattened = flattenFolderTree(buildFolderTree(remaining));
    const currentParentValue = folder.parentId ?? ROOT_PARENT_VALUE;

    return [
      {
        value: ROOT_PARENT_VALUE,
        label:
          currentParentValue === ROOT_PARENT_VALUE
            ? t('methods:dialogs.moveFolder.libraryRootCurrent')
            : t('methods:dialogs.moveFolder.libraryRootOption'),
        disabled: currentParentValue === ROOT_PARENT_VALUE,
      },
      ...flattened.map((node) => {
        const isCurrentParent = node.folder.id === currentParentValue;
        return {
          value: node.folder.id,
          label: isCurrentParent
            ? t('methods:dialogs.moveFolder.pathCurrent', { path: node.path })
            : node.path,
          disabled: isCurrentParent,
        };
      }),
    ];
  }, [folder, folders, t]);

  const hasAvailableDestination = useMemo(
    () => destinationOptions.some((opt) => !opt.disabled),
    [destinationOptions]
  );

  useEffect(() => {
    if (!folder) return;
    const firstSelectable =
      destinationOptions.find(
        (opt) =>
          !opt.disabled &&
          canMoveFolder(folder.id, opt.value === ROOT_PARENT_VALUE ? null : opt.value, folders).ok
      ) ?? destinationOptions.find((opt) => !opt.disabled);
    setTargetValue(firstSelectable?.value ?? '');
    setSubmitError(null);
  }, [folder, destinationOptions, folders]);

  const resolvedParentId = targetValue === ROOT_PARENT_VALUE ? null : targetValue;
  const validation = useMemo(() => {
    if (!folder || !targetValue) return { ok: false };
    return canMoveFolder(folder.id, resolvedParentId, folders);
  }, [folder, targetValue, resolvedParentId, folders]);

  const displayedError = submitError ?? (targetValue && !validation.ok ? validation.error : null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!folder || !targetValue) return;
    setSubmitError(null);
    const result = onMove(folder.id, resolvedParentId);
    if (!result.ok) {
      setSubmitError(result.error ?? t('methods:dialogs.moveFolder.errorFallback'));
      return;
    }
    onClose();
  };

  return (
    <Dialog open={Boolean(folder)} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="move-folder-title">
      <DialogTitle
        id="move-folder-title"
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
          <FolderInput size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {t('methods:dialogs.moveFolder.title')}
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                {folder?.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}>
                {folder?.parentId ? getFolderPath(folder.id, folders) : t('methods:dialogs.moveFolder.libraryRoot')}
              </Typography>
            </Box>

            {hasAvailableDestination ? (
              <FormSelect
                label={t('methods:dialogs.moveFolder.destinationLabel')}
                value={targetValue}
                options={destinationOptions}
                error={displayedError ?? false}
                onChange={(val) => {
                  setTargetValue(val);
                  if (submitError) setSubmitError(null);
                }}
              />
            ) : (
              <Alert severity="info" sx={{ py: 0.5, fontSize: 12.5 }}>
                {t('methods:dialogs.moveFolder.noDestination')}
              </Alert>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={!hasAvailableDestination || !validation.ok}>
            {t('methods:dialogs.moveFolder.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

interface MoveMethodDialogProps {
  method: MethodRecord | null;
  folders: MethodFolder[];
  onClose: () => void;
  onMove: (methodId: number, targetFolderId: string) => FolderMutationResult;
}

export function MoveMethodDialog({
  method,
  folders,
  onClose,
  onMove,
}: MoveMethodDialogProps) {
  const { t } = useTranslation(['methods', 'common']);
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const destinationOptions = useMemo(
    () =>
      flattenFolderTree(buildFolderTree(folders)).map((node) => {
        const isCurrent = Boolean(method && node.folder.id === method.folderId);
        return {
          value: node.folder.id,
          label: isCurrent
            ? t('methods:dialogs.moveMethod.pathCurrent', { path: node.path })
            : node.path,
          disabled: isCurrent,
        };
      }),
    [folders, method, t]
  );

  const hasAvailableDestination = useMemo(
    () => destinationOptions.some((opt) => !opt.disabled),
    [destinationOptions]
  );

  useEffect(() => {
    if (!method) return;
    const firstSelectable = destinationOptions.find((opt) => !opt.disabled);
    setTargetFolderId(firstSelectable?.value ?? '');
    setSubmitError(null);
  }, [method, destinationOptions]);

  const validation = useMemo(() => {
    if (!method || !targetFolderId) return { ok: false };
    return canMoveMethod(method, targetFolderId, folders);
  }, [method, targetFolderId, folders]);

  const displayedError = submitError ?? (targetFolderId && !validation.ok ? validation.error : null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!method || !targetFolderId) return;
    setSubmitError(null);
    const result = onMove(method.id, targetFolderId);
    if (!result.ok) {
      setSubmitError(result.error ?? t('methods:dialogs.moveMethod.errorFallback'));
      return;
    }
    onClose();
  };

  return (
    <Dialog open={Boolean(method)} onClose={onClose} maxWidth="xs" fullWidth aria-labelledby="move-method-title">
      <DialogTitle
        id="move-method-title"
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
          <FolderInput size={16} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
          <Typography variant="h6" component="span">
            {t('methods:dialogs.moveMethod.title')}
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label={t('common:actions.close')}>
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit}>
        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                {method?.name}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}>
                {method ? getFolderPath(method.folderId, folders) : ''}
              </Typography>
            </Box>

            {hasAvailableDestination ? (
              <FormSelect
                label={t('methods:dialogs.moveMethod.destinationLabel')}
                value={targetFolderId}
                options={destinationOptions}
                error={displayedError ?? false}
                onChange={(val) => {
                  setTargetFolderId(val);
                  if (submitError) setSubmitError(null);
                }}
              />
            ) : (
              <Alert severity="info" sx={{ py: 0.5, fontSize: 12.5 }}>
                {destinationOptions.length === 0
                  ? t('methods:dialogs.moveMethod.createFolderFirst')
                  : t('methods:dialogs.moveMethod.noDestination')}
              </Alert>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={onClose}>
            {t('common:actions.cancel')}
          </Button>
          <Button type="submit" variant="contained" disabled={!hasAvailableDestination || !validation.ok}>
            {t('methods:dialogs.moveMethod.submit')}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
