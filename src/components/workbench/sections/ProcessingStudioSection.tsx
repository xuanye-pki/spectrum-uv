import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Copy,
  CornerUpLeft,
  GripVertical,
  MoreVertical,
  Plus,
  Trash2,
} from 'lucide-react';
import { Trans, useTranslation } from 'react-i18next';
import type { MethodRecord, ValidationIssue } from '@/schemas/methodSchema';
import type { ProcessChainKey, ProcessStep, ProcessStepType } from '@/schemas/processingSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  ABSCISSA_SHORT_UNIT,
  createDefaultProcessStep,
  duplicateProcessStep,
  findDownstreamEquationDependents,
  formatProcessStepSummary,
  getAllowedProcessTypes,
  PROCESS_STEP_META,
  resolveStepContext,
} from '@/utils/processingChain';
import { ProcessingStepParams } from '@/components/workbench/processing/ProcessingStepParams';
import { EquationEditor } from '@/components/workbench/processing/EquationEditor';
import { ProcessingPreviewPane } from '@/components/workbench/processing/ProcessingPreviewPane';

interface ProcessingStudioSectionProps {
  method: MethodRecord;
  chain: ProcessChainKey;
  title: string;
  issues: ValidationIssue[];
  readOnly: boolean;
}

interface PendingDeleteConfirm {
  step: ProcessStep;
  dependents: Array<{ id: string; name: string }>;
}

export function ProcessingStudioSection({
  method,
  chain,
  title,
  issues,
  readOnly,
}: ProcessingStudioSectionProps) {
  const { t } = useTranslation(['methods', 'common']);
  const selectedProcessId = useWorkbenchStore((s) => s.selectedProcessId);
  const rightDockOpen = useWorkbenchStore((s) => s.rightDockOpen);
  const setSelectedProcessId = useWorkbenchStore((s) => s.setSelectedProcessId);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const [addAnchor, setAddAnchor] = useState<HTMLElement | null>(null);
  const [addInsertIndex, setAddInsertIndex] = useState<number | null>(null);
  const [rowMenuState, setRowMenuState] = useState<{ anchor: HTMLElement; stepId: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<PendingDeleteConfirm | null>(null);
  const [autoFocusStepId, setAutoFocusStepId] = useState<string | null>(null);
  const [pristineStepIds, setPristineStepIds] = useState<Set<string>>(() => new Set());
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);

  const stepItemRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const paramsBodyRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);

  const steps = method[chain];
  const allowedTypes = useMemo(
    () => getAllowedProcessTypes(method.methodType, chain),
    [method.methodType, chain]
  );
  const hasPeakTable = steps.some((s) => s.type === 'PeakTable');

  const activeIndex = useMemo(() => {
    const idx = steps.findIndex((s) => s.id === selectedProcessId);
    return idx >= 0 ? idx : steps.length > 0 ? 0 : -1;
  }, [steps, selectedProcessId]);

  const activeStep = activeIndex >= 0 ? steps[activeIndex] : null;
  const activeContext = useMemo(
    () => resolveStepContext(method, chain, Math.max(0, activeIndex)),
    [method, chain, activeIndex]
  );

  // Clear pristine neutrality once a newly added equation gains content or is deselected
  useEffect(() => {
    if (pristineStepIds.size === 0) return;
    let changed = false;
    const next = new Set(pristineStepIds);
    for (const id of pristineStepIds) {
      const s = steps.find((item) => item.id === id);
      if (!s || s.id !== activeStep?.id || (s.type === 'Equation' && s.params.content.trim().length > 0)) {
        next.delete(id);
        changed = true;
      }
    }
    if (changed) setPristineStepIds(next);
  }, [steps, activeStep?.id, pristineStepIds]);

  const clearPristineForStep = (stepId: string) => {
    setPristineStepIds((prev) => {
      if (!prev.has(stepId)) return prev;
      const next = new Set(prev);
      next.delete(stepId);
      return next;
    });
  };

  const stepIssueCountById = useMemo(() => {
    const map = new Map<string, number>();
    for (const iss of issues) {
      if (!iss.fieldId.startsWith('proc-')) continue;
      for (const step of steps) {
        if (iss.fieldId.startsWith(`proc-${step.id}-`)) {
          map.set(step.id, (map.get(step.id) ?? 0) + 1);
          break;
        }
      }
    }
    return map;
  }, [issues, steps]);

  const activeStepIssues = useMemo(() => {
    if (!activeStep) return [];
    const prefix = `proc-${activeStep.id}-`;
    return issues.filter((iss) => iss.fieldId.startsWith(prefix));
  }, [issues, activeStep]);

  const scrollStepIntoView = (stepId: string) => {
    requestAnimationFrame(() => {
      const el = stepItemRefs.current.get(stepId);
      el?.scrollIntoView({ block: 'nearest' });
    });
  };

  const focusFirstEditableParam = () => {
    requestAnimationFrame(() => {
      const root = paramsBodyRef.current;
      if (!root) return;
      const selector = [
        'textarea:not([disabled]):not([readonly])',
        'input:not([type="hidden"]):not([disabled]):not([readonly])',
        'select:not([disabled])',
        '[role="combobox"]:not([aria-disabled="true"])',
        'button:not([disabled]):not([role="tab"])',
      ].join(', ');
      const target = root.querySelector<HTMLElement>(selector);
      target?.focus();
    });
  };

  const handleAddStep = (type: ProcessStepType, explicitIndex?: number) => {
    setAddAnchor(null);
    setAddInsertIndex(null);
    if (type === 'PeakTable' && hasPeakTable) {
      notify(t('methods:processing.studio.onlyOnePeakTable'), 'warning');
      return;
    }
    const insertAt =
      explicitIndex !== undefined
        ? Math.max(0, Math.min(steps.length, explicitIndex))
        : activeIndex >= 0
          ? activeIndex + 1
          : steps.length;
    const nextStep = createDefaultProcessStep(type, method, chain, insertAt);
    mutateActiveMethod((m) => {
      m[chain].splice(insertAt, 0, nextStep);
    });
    setSelectedProcessId(nextStep.id);
    if (type === 'Equation') {
      setAutoFocusStepId(nextStep.id);
      setPristineStepIds((prev) => new Set(prev).add(nextStep.id));
    }
    scrollStepIntoView(nextStep.id);
  };

  const handleDuplicateStep = (step: ProcessStep, idx: number) => {
    if (readOnly) return;
    if (step.type === 'PeakTable') {
      notify(t('methods:processing.studio.onlyOnePeakTable'), 'warning');
      return;
    }
    const cloned = duplicateProcessStep(step, method);
    if (!cloned) return;
    mutateActiveMethod((m) => {
      m[chain].splice(idx + 1, 0, cloned);
    });
    setSelectedProcessId(cloned.id);
    scrollStepIntoView(cloned.id);
  };

  const reorderStep = (from: number, to: number) => {
    if (readOnly || from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return;
    const movedId = steps[from].id;
    mutateActiveMethod((m) => {
      const [moved] = m[chain].splice(from, 1);
      m[chain].splice(to, 0, moved);
    });
    setSelectedProcessId(movedId);
    scrollStepIntoView(movedId);
  };

  const handleToggleStep = (step: ProcessStep, enabled: boolean) => {
    if (!enabled && step.type === 'Equation') {
      const deps = findDownstreamEquationDependents(method, chain, step.id);
      if (deps.length > 0) {
        notify(
          t('methods:processing.studio.disabledDependents', {
            name: step.name,
            dependents: deps.map((d) => d.name).join(', '),
          }),
          'warning'
        );
      }
    }
    mutateActiveMethod((m) => {
      const target = m[chain].find((x) => x.id === step.id);
      if (target) target.enabled = enabled;
    });
  };

  const executeDeleteStep = (step: ProcessStep) => {
    const idx = steps.findIndex((x) => x.id === step.id);
    const remaining = steps.filter((x) => x.id !== step.id);
    const nextSelected =
      remaining.length === 0 ? null : remaining[Math.min(Math.max(0, idx), remaining.length - 1)];

    mutateActiveMethod((m) => {
      m[chain] = m[chain].filter((x) => x.id !== step.id);
    });
    clearPristineForStep(step.id);

    if (nextSelected) {
      setSelectedProcessId(nextSelected.id);
      requestAnimationFrame(() => {
        const el = stepItemRefs.current.get(nextSelected.id);
        if (el) {
          el.focus();
          el.scrollIntoView({ block: 'nearest' });
        }
      });
    } else {
      setSelectedProcessId(null);
      requestAnimationFrame(() => {
        addButtonRef.current?.focus();
      });
    }
  };

  const handleRequestDeleteStep = (step: ProcessStep) => {
    if (readOnly) return;
    if (step.type === 'Equation') {
      const deps = findDownstreamEquationDependents(method, chain, step.id);
      if (deps.length > 0) {
        setPendingDelete({ step, dependents: deps });
        return;
      }
    }
    executeDeleteStep(step);
  };

  const selectAndFocusStep = (stepId: string) => {
    setSelectedProcessId(stepId);
    requestAnimationFrame(() => {
      const el = stepItemRefs.current.get(stepId);
      if (el) {
        el.focus();
        el.scrollIntoView({ block: 'nearest' });
      }
    });
  };

  const handlePipelineKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (steps.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      const next = Math.min(steps.length - 1, activeIndex + 1);
      selectAndFocusStep(steps[next].id);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      const prev = Math.max(0, activeIndex - 1);
      selectAndFocusStep(steps[prev].id);
    } else if (event.key === 'Home') {
      event.preventDefault();
      selectAndFocusStep(steps[0].id);
    } else if (event.key === 'End') {
      event.preventDefault();
      selectAndFocusStep(steps[steps.length - 1].id);
    }
  };

  const updateActiveStep = (mutator: (step: ProcessStep) => void, recordUndo = true) => {
    if (!activeStep) return;
    mutateActiveMethod(
      (m) => {
        const target = m[chain].find((s) => s.id === activeStep.id);
        if (target) mutator(target);
      },
      { recordUndo }
    );
  };

  const spectralTypes = allowedTypes.filter((t) => PROCESS_STEP_META[t].group === 'Spectral Transforms');
  const calcTypes = allowedTypes.filter((t) => PROCESS_STEP_META[t].group === 'Extraction & Calculation');
  const singleAddType = allowedTypes.length === 1 ? allowedTypes[0] : null;
  // When RightContextDock is open, the Dock Preview tab displays ProcessingPreviewPane directly,
  // avoiding duplicate charts and giving Pipeline + Step Parameters comfortable side-by-side space at 1440px.
  const showInlinePreview = !rightDockOpen;

  const menuStepIndex = rowMenuState ? steps.findIndex((s) => s.id === rowMenuState.stepId) : -1;
  const menuStep = menuStepIndex >= 0 ? steps[menuStepIndex] : null;

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="h2">{title}</Typography>
        <Typography variant="caption" color="text.secondary" className="tabular-nums">
          {t('methods:processing.studio.activeCount', {
            active: steps.filter((s) => s.enabled).length,
            total: steps.length,
          })}
        </Typography>
      </Stack>

      <Box sx={{ flex: 1, minHeight: 0, containerType: 'inline-size' }}>
        <Box
          sx={
            showInlinePreview
              ? {
                  minHeight: 400,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr)',
                  gap: 1.5,
                  '@container (min-width: 640px) and (max-width: 959px)': {
                    gridTemplateColumns: 'minmax(230px, 270px) minmax(0, 1fr)',
                    '& > :nth-of-type(3)': { gridColumn: '1 / -1' },
                  },
                  '@container (min-width: 960px)': {
                    height: '100%',
                    gridTemplateColumns: '256px minmax(300px, 1.05fr) minmax(300px, 1.1fr)',
                  },
                }
              : {
                  minHeight: 400,
                  display: 'grid',
                  gridTemplateColumns: 'minmax(0, 1fr)',
                  gap: 1.5,
                  '@container (min-width: 600px)': {
                    height: '100%',
                    gridTemplateColumns: 'minmax(225px, 260px) minmax(0, 1fr)',
                  },
                }
          }
        >
          {/* Col 1: Keyboard-Accessible Ordered Pipeline Rail */}
          <Paper
            variant="outlined"
            sx={{
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              borderColor: 'var(--wb-rule)',
            }}
          >
            <Box
              sx={{
                minHeight: 'var(--wb-panel-header)',
                px: 'var(--wb-inset)',
                py: 0.75,
                borderBottom: '1px solid var(--wb-rule)',
                bgcolor: 'var(--wb-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 0.75,
              }}
            >
              <Typography variant="h3">{t('methods:processing.studio.pipelineHeading')}</Typography>
              {singleAddType ? (
                <Button
                  ref={addButtonRef}
                  size="small"
                  variant="contained"
                  disabled={readOnly}
                  startIcon={<Plus size={14} />}
                  onClick={() => handleAddStep(singleAddType)}
                >
                  {t('methods:processing.studio.addTyped', { label: PROCESS_STEP_META[singleAddType].label })}
                </Button>
              ) : (
                <>
                  <Button
                    ref={addButtonRef}
                    size="small"
                    variant="contained"
                    disabled={readOnly}
                    startIcon={<Plus size={14} />}
                    endIcon={<ChevronDown size={13} />}
                    onClick={(e) => {
                      setAddInsertIndex(null);
                      setAddAnchor(e.currentTarget);
                    }}
                  >
                    {t('methods:processing.studio.addStep')}
                  </Button>
                  <Menu
                    anchorEl={addAnchor}
                    open={Boolean(addAnchor)}
                    onClose={() => {
                      setAddAnchor(null);
                      setAddInsertIndex(null);
                    }}
                    slotProps={{ paper: { sx: { minWidth: 210 } } }}
                  >
                    {addInsertIndex !== null && (
                      <ListSubheader sx={{ lineHeight: '24px', fontSize: 11, color: 'var(--wb-accent)', bgcolor: 'var(--wb-subtle)' }}>
                        {t('methods:processing.studio.insertBeforeHeader', { index: addInsertIndex + 1 })}
                      </ListSubheader>
                    )}
                    {spectralTypes.length > 0 && [
                      <ListSubheader key="hdr-spec" sx={{ lineHeight: '26px', fontSize: 11, bgcolor: 'var(--wb-subtle)' }}>
                        {t('methods:processing.studio.groupSpectral')}
                      </ListSubheader>,
                      ...spectralTypes.map((type) => (
                        <MenuItem key={type} onClick={() => handleAddStep(type, addInsertIndex ?? undefined)}>
                          {PROCESS_STEP_META[type].label}
                        </MenuItem>
                      )),
                    ]}
                    {spectralTypes.length > 0 && calcTypes.length > 0 && <Divider sx={{ my: 0.5 }} />}
                    {calcTypes.length > 0 && [
                      <ListSubheader key="hdr-calc" sx={{ lineHeight: '26px', fontSize: 11, bgcolor: 'var(--wb-subtle)' }}>
                        {t('methods:processing.studio.groupExtraction')}
                      </ListSubheader>,
                      ...calcTypes.map((type) => {
                        const disabled = type === 'PeakTable' && hasPeakTable;
                        return (
                          <MenuItem
                            key={type}
                            disabled={disabled}
                            onClick={() => handleAddStep(type, addInsertIndex ?? undefined)}
                          >
                            <Stack direction="row" sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>{PROCESS_STEP_META[type].label}</span>
                              {disabled && (
                                <Typography variant="caption" color="text.secondary">
                                  {t('methods:processing.studio.maxOne')}
                                </Typography>
                              )}
                            </Stack>
                          </MenuItem>
                        );
                      }),
                    ]}
                  </Menu>
                </>
              )}
            </Box>

            <Stack
              role="listbox"
              aria-label={t('methods:processing.studio.pipelineAria', { title })}
              tabIndex={steps.length === 0 ? 0 : -1}
              onKeyDown={handlePipelineKeyDown}
              spacing={0.75}
              sx={{
                p: 'var(--wb-inset)',
                flex: 1,
                overflowY: 'auto',
                '&:focus-visible': { outline: '2px solid var(--wb-focus)', outlineOffset: '-2px' },
              }}
            >
              {steps.length === 0 ? (
                <Stack spacing={1} sx={{ p: 1, alignItems: 'flex-start' }}>
                  <Typography variant="body2" color="text.secondary">
                    {t('methods:processing.studio.emptySteps')}
                  </Typography>
                  {!readOnly && (
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      startIcon={<Plus size={13} />}
                      onClick={(e) => {
                        if (singleAddType) {
                          handleAddStep(singleAddType);
                        } else {
                          setAddInsertIndex(0);
                          setAddAnchor(e.currentTarget);
                        }
                      }}
                    >
                      {singleAddType
                        ? t('methods:processing.studio.addTyped', { label: PROCESS_STEP_META[singleAddType].label })
                        : t('methods:processing.studio.addFirstStep')}
                    </Button>
                  )}
                </Stack>
              ) : (
                steps.map((step, idx) => {
                  const selected = activeStep?.id === step.id;
                  const stepCtx = resolveStepContext(method, chain, idx);
                  const summary = formatProcessStepSummary(step, stepCtx);
                  const isPristine = pristineStepIds.has(step.id);
                  const stepIssueCount = isPristine ? 0 : (stepIssueCountById.get(step.id) ?? 0);

                  const unitBadge =
                    step.type === 'ConvertX'
                      ? `${ABSCISSA_SHORT_UNIT[stepCtx.xUnit]} → ${ABSCISSA_SHORT_UNIT[step.params.abscissa]}`
                      : step.type === 'ConvertY'
                        ? `${stepCtx.yUnit} → ${step.params.ordinate}`
                        : null;

                  const fullStepLabel = `${idx + 1}. ${step.name}`;

                  return (
                    <Paper
                      key={step.id}
                      ref={(node: HTMLDivElement | null) => {
                        if (node) stepItemRefs.current.set(step.id, node);
                        else stepItemRefs.current.delete(step.id);
                      }}
                      role="option"
                      aria-selected={selected}
                      aria-label={`${fullStepLabel}${summary ? `, ${summary}` : ''}`}
                      tabIndex={selected ? 0 : -1}
                      variant="outlined"
                      draggable={!readOnly}
                      onDragStart={() => setDragIndex(idx)}
                      onDragOver={(e) => {
                        if (readOnly || dragIndex === null) return;
                        e.preventDefault();
                        setDropTarget(idx);
                      }}
                      onDragLeave={() => setDropTarget((cur) => (cur === idx ? null : cur))}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragIndex !== null) reorderStep(dragIndex, idx);
                        setDragIndex(null);
                        setDropTarget(null);
                      }}
                      onDragEnd={() => {
                        setDragIndex(null);
                        setDropTarget(null);
                      }}
                      onClick={() => setSelectedProcessId(step.id)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setSelectedProcessId(step.id);
                          if (!readOnly) {
                            focusFirstEditableParam();
                          }
                        } else if (e.key === ' ') {
                          e.preventDefault();
                          setSelectedProcessId(step.id);
                        }
                      }}
                      sx={{
                        px: 0.75,
                        py: 0.65,
                        cursor: 'pointer',
                        borderRadius: 'var(--wb-radius)',
                        borderColor: selected ? 'var(--wb-selection-border)' : 'var(--wb-rule)',
                        bgcolor: selected ? 'var(--wb-selection)' : 'var(--wb-surface)',
                        boxShadow:
                          dropTarget === idx
                            ? 'inset 0 -2px var(--wb-accent)'
                            : selected
                              ? 'inset 2px 0 var(--wb-accent)'
                              : undefined,
                        '&:focus-visible': {
                          outline: '2px solid var(--wb-focus)',
                          outlineOffset: '1px',
                        },
                      }}
                    >
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
                        <Stack direction="row" spacing={0.35} sx={{ alignItems: 'center', minWidth: 0, flex: 1 }}>
                          {!readOnly && (
                            <GripVertical
                              size={13}
                              style={{ color: 'var(--wb-muted)', cursor: 'grab', flexShrink: 0 }}
                              aria-hidden="true"
                            />
                          )}
                          <Checkbox
                            size="small"
                            disabled={readOnly}
                            checked={step.enabled}
                            slotProps={{ input: { 'aria-label': t('methods:processing.studio.enableStepAria', { name: step.name }) } }}
                            onClick={(e) => e.stopPropagation()}
                            onKeyDown={(e) => {
                              if (e.key === ' ' || e.key === 'Enter') e.stopPropagation();
                            }}
                            onChange={(e) => handleToggleStep(step, e.target.checked)}
                            sx={{ p: 0.25 }}
                          />
                          <Tooltip title={fullStepLabel} enterDelay={450} placement="top-start">
                            <Typography
                              variant="body2"
                              noWrap
                              sx={{
                                fontWeight: selected ? 600 : 500,
                                textDecoration: step.enabled ? 'none' : 'line-through',
                                opacity: step.enabled ? 1 : 0.55,
                                minWidth: 0,
                                flex: 1,
                              }}
                            >
                              {fullStepLabel}
                            </Typography>
                          </Tooltip>
                          {stepIssueCount > 0 && (
                            <Tooltip title={t('methods:processing.studio.stepIssuesTooltip', { count: stepIssueCount })}>
                              <Box
                                sx={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  bgcolor: 'var(--wb-danger)',
                                  flexShrink: 0,
                                }}
                              />
                            </Tooltip>
                          )}
                        </Stack>

                        <IconButton
                          size="small"
                          aria-label={t('methods:processing.studio.moreActionsAria', { name: step.name })}
                          disabled={readOnly}
                          onClick={(e) => {
                            e.stopPropagation();
                            setRowMenuState({ anchor: e.currentTarget, stepId: step.id });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === ' ' || e.key === 'Enter') e.stopPropagation();
                          }}
                          sx={{ p: 0.25, flexShrink: 0, color: 'var(--wb-muted)' }}
                        >
                          <MoreVertical size={13} />
                        </IconButton>
                      </Stack>

                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ mt: 0.35, pl: 3.25, alignItems: 'center', justifyContent: 'space-between' }}
                      >
                        <Tooltip title={summary} enterDelay={450} placement="bottom-start">
                          <Typography
                            variant="caption"
                            color="text.secondary"
                            noWrap
                            className="tabular-nums"
                            sx={{ fontSize: 11, opacity: step.enabled ? 1 : 0.6, minWidth: 0 }}
                          >
                            {summary}
                          </Typography>
                        </Tooltip>
                        {unitBadge && (
                          <Box
                            component="span"
                            sx={{
                              px: 0.5,
                              borderRadius: '2px',
                              border: '1px solid var(--wb-info)',
                              color: 'var(--wb-info)',
                              fontSize: 10,
                              fontWeight: 600,
                              flexShrink: 0,
                            }}
                          >
                            {unitBadge}
                          </Box>
                        )}
                      </Stack>
                    </Paper>
                  );
                })
              )}
            </Stack>

            {/* Row More Actions Menu */}
            <Menu
              anchorEl={rowMenuState?.anchor ?? null}
              open={Boolean(rowMenuState && menuStep)}
              onClose={() => setRowMenuState(null)}
              slotProps={{ paper: { sx: { minWidth: 175 } } }}
            >
              {menuStep && (
                <>
                  <MenuItem
                    disabled={readOnly || menuStep.type === 'PeakTable'}
                    onClick={() => {
                      const target = menuStep;
                      const idx = menuStepIndex;
                      setRowMenuState(null);
                      handleDuplicateStep(target, idx);
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <Copy size={13} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t('methods:processing.studio.menu.duplicate')}
                      slotProps={{ primary: { sx: { fontSize: 12 } } }}
                    />
                  </MenuItem>
                  <MenuItem
                    disabled={readOnly}
                    onClick={() => {
                      const idx = menuStepIndex;
                      const anchor = rowMenuState?.anchor ?? addButtonRef.current;
                      setRowMenuState(null);
                      if (singleAddType) {
                        handleAddStep(singleAddType, idx);
                      } else if (anchor) {
                        setAddInsertIndex(idx);
                        setAddAnchor(anchor);
                      }
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <CornerUpLeft size={13} />
                    </ListItemIcon>
                    <ListItemText
                      primary={
                        singleAddType
                          ? t('methods:processing.studio.menu.insertTypedBefore', { label: PROCESS_STEP_META[singleAddType].label })
                          : t('methods:processing.studio.menu.insertStepBefore')
                      }
                      slotProps={{ primary: { sx: { fontSize: 12 } } }}
                    />
                  </MenuItem>
                  <Divider sx={{ my: 0.5 }} />
                  <MenuItem
                    disabled={readOnly || menuStepIndex <= 0}
                    onClick={() => {
                      const idx = menuStepIndex;
                      setRowMenuState(null);
                      reorderStep(idx, idx - 1);
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <ArrowUp size={13} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t('methods:processing.studio.menu.moveUp')}
                      slotProps={{ primary: { sx: { fontSize: 12 } } }}
                    />
                  </MenuItem>
                  <MenuItem
                    disabled={readOnly || menuStepIndex >= steps.length - 1}
                    onClick={() => {
                      const idx = menuStepIndex;
                      setRowMenuState(null);
                      reorderStep(idx, idx + 1);
                    }}
                  >
                    <ListItemIcon sx={{ minWidth: 26 }}>
                      <ArrowDown size={13} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t('methods:processing.studio.menu.moveDown')}
                      slotProps={{ primary: { sx: { fontSize: 12 } } }}
                    />
                  </MenuItem>
                  <Divider sx={{ my: 0.5 }} />
                  <MenuItem
                    disabled={readOnly}
                    onClick={() => {
                      const target = menuStep;
                      setRowMenuState(null);
                      handleRequestDeleteStep(target);
                    }}
                    sx={{ color: 'var(--wb-danger)' }}
                  >
                    <ListItemIcon sx={{ minWidth: 26, color: 'var(--wb-danger)' }}>
                      <Trash2 size={13} />
                    </ListItemIcon>
                    <ListItemText
                      primary={t('methods:processing.studio.menu.delete')}
                      slotProps={{ primary: { sx: { fontSize: 12, color: 'var(--wb-danger)' } } }}
                    />
                  </MenuItem>
                </>
              )}
            </Menu>
          </Paper>

          {/* Col 2: Zero-Modal Inline Step Inspector */}
          <Paper
            variant="outlined"
            sx={{
              minWidth: 0,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              borderColor: 'var(--wb-rule)',
            }}
          >
            <Box
              sx={{
                minHeight: 'var(--wb-panel-header)',
                px: 'var(--wb-inset)',
                py: 0.75,
                borderBottom: '1px solid var(--wb-rule)',
                bgcolor: 'var(--wb-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1,
              }}
            >
              <Typography variant="h3" noWrap>
                {t('methods:processing.studio.stepParametersHeading')} {activeStep ? `· ${PROCESS_STEP_META[activeStep.type].label}` : ''}
              </Typography>
              {activeStep && (
                <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ flexShrink: 0 }}>
                  {ABSCISSA_SHORT_UNIT[activeContext.xUnit]} · {activeContext.yUnit}
                </Typography>
              )}
            </Box>

            <Box ref={paramsBodyRef} sx={{ p: 'var(--wb-card-pad)', flex: 1, overflowY: 'auto' }}>
              {!activeStep ? (
                <Typography variant="body2" color="text.secondary">
                  {t('methods:processing.studio.selectOrAddPrompt')}
                </Typography>
              ) : activeStep.type === 'Equation' ? (
                <EquationEditor
                  key={activeStep.id}
                  method={method}
                  chain={chain}
                  step={activeStep}
                  stepIndex={activeIndex}
                  ctx={activeContext}
                  readOnly={readOnly}
                  autoFocusFormula={autoFocusStepId === activeStep.id}
                  pristineEmpty={pristineStepIds.has(activeStep.id)}
                  onConsumedAutoFocus={() => setAutoFocusStepId(null)}
                  onMarkInteracted={() => clearPristineForStep(activeStep.id)}
                />
              ) : (
                <ProcessingStepParams
                  key={activeStep.id}
                  step={activeStep}
                  ctx={activeContext}
                  readOnly={readOnly}
                  issues={activeStepIssues}
                  onUpdate={updateActiveStep}
                />
              )}
            </Box>
          </Paper>

          {/* Col 3: Inline Preview only when RightContextDock is collapsed */}
          {showInlinePreview && (
            <ProcessingPreviewPane
              method={method}
              chain={chain}
              selectedStepId={activeStep?.id ?? null}
            />
          )}
        </Box>
      </Box>

      {/* Downstream Dependency Confirmation Dialog before deleting an Equation referenced by other steps */}
      <Dialog
        open={Boolean(pendingDelete)}
        onClose={() => setPendingDelete(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle sx={{ py: 1.25, px: 2, borderBottom: '1px solid var(--wb-rule)' }}>
          <Typography variant="h3" component="span">
            {t('methods:processing.studio.deleteDialog.title')}
          </Typography>
        </DialogTitle>
        <DialogContent sx={{ p: 2, display: 'flex', flexDirection: 'column', gap: 1 }}>
          {pendingDelete && (
            <>
              <Typography variant="body2">
                <Trans
                  ns="methods"
                  i18nKey="processing.studio.deleteDialog.body"
                  values={{ name: pendingDelete.step.name }}
                  components={{ name: <strong /> }}
                />
              </Typography>
              <Paper variant="outlined" sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}>
                <Stack spacing={0.35}>
                  {pendingDelete.dependents.map((dep) => (
                    <Typography key={dep.id} variant="body2" sx={{ fontWeight: 500 }}>
                      · {dep.name}
                    </Typography>
                  ))}
                </Stack>
              </Paper>
            </>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 2, py: 1.25, borderTop: '1px solid var(--wb-rule)', bgcolor: 'var(--wb-subtle)' }}>
          <Button variant="outlined" color="inherit" onClick={() => setPendingDelete(null)}>
            {t('common:actions.cancel')}
          </Button>
          <Button
            variant="contained"
            color="error"
            onClick={() => {
              if (!pendingDelete) return;
              const target = pendingDelete.step;
              setPendingDelete(null);
              executeDeleteStep(target);
            }}
          >
            {t('methods:processing.studio.deleteDialog.confirm')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
