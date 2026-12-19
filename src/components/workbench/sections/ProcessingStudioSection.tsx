import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import {
  Box,
  Button,
  Checkbox,
  Divider,
  IconButton,
  ListSubheader,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { ArrowDown, ArrowUp, ChevronDown, GripVertical, Plus, Trash2 } from 'lucide-react';
import type { MethodRecord, ValidationIssue } from '@/schemas/methodSchema';
import type { ProcessChainKey, ProcessStep, ProcessStepType } from '@/schemas/processingSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import {
  ABSCISSA_SHORT_UNIT,
  createDefaultProcessStep,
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

export function ProcessingStudioSection({
  method,
  chain,
  title,
  issues,
  readOnly,
}: ProcessingStudioSectionProps) {
  const selectedProcessId = useWorkbenchStore((s) => s.selectedProcessId);
  const rightDockOpen = useWorkbenchStore((s) => s.rightDockOpen);
  const setSelectedProcessId = useWorkbenchStore((s) => s.setSelectedProcessId);
  const mutateActiveMethod = useWorkbenchStore((s) => s.mutateActiveMethod);
  const notify = useWorkbenchStore((s) => s.notify);

  const [addAnchor, setAddAnchor] = useState<HTMLElement | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);
  const stepItemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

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

  const handleAddStep = (type: ProcessStepType) => {
    setAddAnchor(null);
    if (type === 'PeakTable' && hasPeakTable) {
      notify('Only one Peak Table step is allowed per processing chain', 'warning');
      return;
    }
    const insertAt = activeIndex >= 0 ? activeIndex + 1 : steps.length;
    const nextStep = createDefaultProcessStep(type, method, chain, insertAt);
    mutateActiveMethod((m) => {
      m[chain].splice(insertAt, 0, nextStep);
    });
    setSelectedProcessId(nextStep.id);
  };

  const reorderStep = (from: number, to: number) => {
    if (readOnly || from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return;
    mutateActiveMethod((m) => {
      const [moved] = m[chain].splice(from, 1);
      m[chain].splice(to, 0, moved);
    });
  };

  const handleToggleStep = (step: ProcessStep, enabled: boolean) => {
    if (!enabled && step.type === 'Equation') {
      const deps = findDownstreamEquationDependents(method, chain, step.id);
      if (deps.length > 0) {
        notify(
          `Disabled "${step.name}" — downstream equation(s) need updating: ${deps.map((d) => d.name).join(', ')}`,
          'warning'
        );
      }
    }
    mutateActiveMethod((m) => {
      const target = m[chain].find((x) => x.id === step.id);
      if (target) target.enabled = enabled;
    });
  };

  const handleDeleteStep = (step: ProcessStep) => {
    if (step.type === 'Equation') {
      const deps = findDownstreamEquationDependents(method, chain, step.id);
      if (deps.length > 0) {
        notify(
          `Removed "${step.name}" — downstream equation(s) reference [${step.params.variableName}]: ${deps.map((d) => d.name).join(', ')}`,
          'warning'
        );
      }
    }
    mutateActiveMethod((m) => {
      m[chain] = m[chain].filter((x) => x.id !== step.id);
    });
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

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="h2">{title}</Typography>
        <Typography variant="caption" color="text.secondary" className="tabular-nums">
          {steps.filter((s) => s.enabled).length} / {steps.length} active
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
              <Typography variant="h3">Pipeline</Typography>
              {singleAddType ? (
                <Button
                  size="small"
                  variant="contained"
                  disabled={readOnly}
                  startIcon={<Plus size={14} />}
                  onClick={() => handleAddStep(singleAddType)}
                >
                  Add {PROCESS_STEP_META[singleAddType].label}
                </Button>
              ) : (
                <>
                  <Button
                    size="small"
                    variant="contained"
                    disabled={readOnly}
                    startIcon={<Plus size={14} />}
                    endIcon={<ChevronDown size={13} />}
                    onClick={(e) => setAddAnchor(e.currentTarget)}
                  >
                    Add Step
                  </Button>
                  <Menu
                    anchorEl={addAnchor}
                    open={Boolean(addAnchor)}
                    onClose={() => setAddAnchor(null)}
                    slotProps={{ paper: { sx: { minWidth: 210 } } }}
                  >
                    {spectralTypes.length > 0 && [
                      <ListSubheader key="hdr-spec" sx={{ lineHeight: '26px', fontSize: 11, bgcolor: 'var(--wb-subtle)' }}>
                        Spectral Transforms
                      </ListSubheader>,
                      ...spectralTypes.map((type) => (
                        <MenuItem key={type} onClick={() => handleAddStep(type)}>
                          {PROCESS_STEP_META[type].label}
                        </MenuItem>
                      )),
                    ]}
                    {spectralTypes.length > 0 && calcTypes.length > 0 && <Divider sx={{ my: 0.5 }} />}
                    {calcTypes.length > 0 && [
                      <ListSubheader key="hdr-calc" sx={{ lineHeight: '26px', fontSize: 11, bgcolor: 'var(--wb-subtle)' }}>
                        Extraction &amp; Calculation
                      </ListSubheader>,
                      ...calcTypes.map((type) => {
                        const disabled = type === 'PeakTable' && hasPeakTable;
                        return (
                          <MenuItem key={type} disabled={disabled} onClick={() => handleAddStep(type)}>
                            <Stack direction="row" sx={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span>{PROCESS_STEP_META[type].label}</span>
                              {disabled && (
                                <Typography variant="caption" color="text.secondary">
                                  Max 1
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
              aria-label={`${title} pipeline steps`}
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
                <Typography variant="body2" color="text.secondary" sx={{ p: 1 }}>
                  No processing steps configured.
                </Typography>
              ) : (
                steps.map((step, idx) => {
                  const selected = activeStep?.id === step.id;
                  const stepCtx = resolveStepContext(method, chain, idx);
                  const summary = formatProcessStepSummary(step, stepCtx);
                  const stepIssueCount = stepIssueCountById.get(step.id) ?? 0;

                  const unitBadge =
                    step.type === 'ConvertX'
                      ? `${ABSCISSA_SHORT_UNIT[stepCtx.xUnit]} → ${ABSCISSA_SHORT_UNIT[step.params.abscissa]}`
                      : step.type === 'ConvertY'
                        ? `${stepCtx.yUnit} → ${step.params.ordinate}`
                        : null;

                  return (
                    <Paper
                      key={step.id}
                      ref={(node: HTMLDivElement | null) => {
                        if (node) stepItemRefs.current.set(step.id, node);
                        else stepItemRefs.current.delete(step.id);
                      }}
                      role="option"
                      aria-selected={selected}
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
                        if (e.key === 'Enter' || e.key === ' ') {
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
                        <Stack direction="row" spacing={0.35} sx={{ alignItems: 'center', minWidth: 0 }}>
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
                            slotProps={{ input: { 'aria-label': `Enable ${step.name}` } }}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => handleToggleStep(step, e.target.checked)}
                            sx={{ p: 0.25 }}
                          />
                          <Typography
                            variant="body2"
                            noWrap
                            sx={{
                              fontWeight: selected ? 600 : 500,
                              textDecoration: step.enabled ? 'none' : 'line-through',
                              opacity: step.enabled ? 1 : 0.55,
                            }}
                          >
                            {idx + 1}. {step.name}
                          </Typography>
                          {stepIssueCount > 0 && (
                            <Tooltip title={`${stepIssueCount} validation issue(s)`}>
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

                        <Stack direction="row" spacing={0.15} sx={{ flexShrink: 0 }}>
                          <IconButton
                            size="small"
                            aria-label={`Move ${step.name} up`}
                            disabled={readOnly || idx === 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderStep(idx, idx - 1);
                            }}
                            sx={{ p: 0.25 }}
                          >
                            <ArrowUp size={12} />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={`Move ${step.name} down`}
                            disabled={readOnly || idx === steps.length - 1}
                            onClick={(e) => {
                              e.stopPropagation();
                              reorderStep(idx, idx + 1);
                            }}
                            sx={{ p: 0.25 }}
                          >
                            <ArrowDown size={12} />
                          </IconButton>
                          <IconButton
                            size="small"
                            aria-label={`Remove ${step.name}`}
                            color="error"
                            disabled={readOnly}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteStep(step);
                            }}
                            sx={{ p: 0.25 }}
                          >
                            <Trash2 size={12} />
                          </IconButton>
                        </Stack>
                      </Stack>

                      <Stack
                        direction="row"
                        spacing={0.5}
                        sx={{ mt: 0.35, pl: 3.25, alignItems: 'center', justifyContent: 'space-between' }}
                      >
                        <Typography
                          variant="caption"
                          color="text.secondary"
                          noWrap
                          className="tabular-nums"
                          sx={{ fontSize: 11, opacity: step.enabled ? 1 : 0.6 }}
                          title={summary}
                        >
                          {summary}
                        </Typography>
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
                Step Parameters {activeStep ? `· ${PROCESS_STEP_META[activeStep.type].label}` : ''}
              </Typography>
              {activeStep && (
                <Typography variant="caption" color="text.secondary" className="tabular-nums" sx={{ flexShrink: 0 }}>
                  {ABSCISSA_SHORT_UNIT[activeContext.xUnit]} · {activeContext.yUnit}
                </Typography>
              )}
            </Box>

            <Box sx={{ p: 'var(--wb-card-pad)', flex: 1, overflowY: 'auto' }}>
              {!activeStep ? (
                <Typography variant="body2" color="text.secondary">
                  Select or add a processing step.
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
                />
              ) : (
                <ProcessingStepParams
                  key={activeStep.id}
                  step={activeStep}
                  ctx={activeContext}
                  readOnly={readOnly}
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
    </Box>
  );
}
