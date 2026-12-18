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
  const [name, setName] = useState('');
  const [parentValue, setParentValue] = useState<string>(ROOT_PARENT_VALUE);
  const [touched, setTouched] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parentOptions = useMemo(() => {
    const flattened = flattenFolderTree(buildFolderTree(folders));
    return [
      { value: ROOT_PARENT_VALUE, label: 'Library Root (Top Level)' },
      ...flattened.map((node) => ({
        value: node.folder.id,
        label: node.path,
      })),
    ];
  }, [folders]);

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
      setSubmitError(result.error ?? 'Unable to create folder');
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
            New Folder
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleSubmit} noValidate>
        <DialogContent sx={{ p: 2.5 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 'var(--wb-field-gap)' }}>
            <FormInput
              label="Folder Name"
              required
              autoFocus
              placeholder="e.g., Assay Validation"
              value={name}
              error={displayedError ?? false}
              maxLength={MAX_FOLDER_NAME_LENGTH}
              onChange={(e) => {
                setName(e.target.value);
                if (submitError) setSubmitError(null);
              }}
            />
            <FormSelect
              label="Parent Location"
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
            Cancel
          </Button>
          <Button type="submit" variant="contained">
            Create Folder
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
    summaryBits.push(`${impact.subfolderCount} ${impact.subfolderCount === 1 ? 'subfolder' : 'subfolders'}`);
  }
  if (impact.affectedMethodCount > 0) {
    summaryBits.push(
      `${impact.affectedMethodCount} ${impact.affectedMethodCount === 1 ? 'method' : 'methods'}`
    );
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
            Delete Folder
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label="Close">
          <X size={16} />
        </IconButton>
      </DialogTitle>

      <Box component="form" onSubmit={handleConfirm}>
        <DialogContent sx={{ p: 2.5 }}>
          <Stack spacing={1.5}>
            <Box>
              <Typography variant="body1" sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>
                Delete "{folder?.name}"?
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.25, overflowWrap: 'anywhere' }}>
                {folder?.parentId ? impact.path : 'Library Root'}
              </Typography>
            </Box>

            {summaryBits.length > 0 ? (
              <Alert severity="warning" sx={{ py: 0.5, fontSize: 12.5 }}>
                Contains {summaryBits.join(' and ')}.{' '}
                {impact.subfolderCount > 0 ? 'Nested subfolders will also be removed.' : ''}
              </Alert>
            ) : (
              <Typography variant="body2" color="text.secondary">
                This empty folder will be permanently removed.
              </Typography>
            )}

            {impact.affectedMethodCount > 0 &&
              (impact.destinationOptions.length > 0 ? (
                <FormSelect
                  label="Move Contained Methods To"
                  value={destinationId}
                  options={impact.destinationOptions}
                  onChange={setDestinationId}
                />
              ) : (
                <Typography variant="caption" color="text.secondary">
                  Contained methods will remain accessible under All Methods (Unassigned).
                </Typography>
              ))}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" autoFocus onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" color="error">
            Delete Folder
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
            ? 'Library Root (Top Level) — Current'
            : 'Library Root (Top Level)',
        disabled: currentParentValue === ROOT_PARENT_VALUE,
      },
      ...flattened.map((node) => {
        const isCurrentParent = node.folder.id === currentParentValue;
        return {
          value: node.folder.id,
          label: isCurrentParent ? `${node.path} — Current` : node.path,
          disabled: isCurrentParent,
        };
      }),
    ];
  }, [folder, folders]);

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
      setSubmitError(result.error ?? 'Unable to move folder');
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
            Move Folder
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label="Close">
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
                {folder?.parentId ? getFolderPath(folder.id, folders) : 'Library Root'}
              </Typography>
            </Box>

            {hasAvailableDestination ? (
              <FormSelect
                label="Destination Location"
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
                No other valid destination locations available.
              </Alert>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={!hasAvailableDestination || !validation.ok}>
            Move Folder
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
  const [targetFolderId, setTargetFolderId] = useState<string>('');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const destinationOptions = useMemo(
    () =>
      flattenFolderTree(buildFolderTree(folders)).map((node) => {
        const isCurrent = Boolean(method && node.folder.id === method.folderId);
        return {
          value: node.folder.id,
          label: isCurrent ? `${node.path} — Current` : node.path,
          disabled: isCurrent,
        };
      }),
    [folders, method]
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
      setSubmitError(result.error ?? 'Unable to move method');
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
            Move Method
          </Typography>
        </Stack>
        <IconButton onClick={onClose} aria-label="Close">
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
                label="Destination Folder"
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
                  ? 'Create a folder first before moving this method.'
                  : 'No other destination folders available.'}
              </Alert>
            )}
          </Stack>
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.5, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button type="button" variant="outlined" color="inherit" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={!hasAvailableDestination || !validation.ok}>
            Move Method
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
