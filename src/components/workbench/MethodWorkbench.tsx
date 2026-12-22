import { useMemo } from 'react';
import {
  Alert,
  Box,
  Button,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import { Panel } from 'react-resizable-panels';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  Play,
  Redo2,
  Save,
  SaveAll,
  ShieldCheck,
  Undo2,
  Unlock,
} from 'lucide-react';
import {
  isMethodReadOnly,
  METHOD_TYPES,
  type MethodRecord,
  type WorkbenchSection,
} from '@/schemas/methodSchema';
import { getValidationIssuesWithPendingDraft, useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodStatusBadge } from '@/components/common/StatusBadge';
import { spacing } from '@/theme/designTokens';
import { useWorkspacePanels } from '@/components/common/useWorkspacePanels';
import { PanelToggle, ResizeGroup, ResizeHandle } from '@/components/common/ResizeHandle';
import { FormatTableWorkspace } from './FormatTableWorkspace';
import { RightContextDock } from './RightContextDock';
import { SampleTableSection } from './sections/SampleTableSection';
import { DataCollectionSection } from './sections/DataCollectionSection';
import { BeerLawQuantSection } from './sections/BeerLawQuantSection';
import { RateSection } from './sections/TimeDriveSection';
import { RampSection, CalibrationSection } from './sections/CurveSections';
import { ProcessingStudioSection } from './sections/ProcessingStudioSection';
import { AccessoriesSection, CorrectionsSection, OutputOptionsSection } from './sections/SecondarySections';
import { getProcessingTabsForMethod } from '@/utils/processingChain';

const paneMin = { sections: 175, editor: 390, dock: 260 };

interface MethodWorkbenchProps {
  method: MethodRecord;
}

export function MethodWorkbench({ method }: MethodWorkbenchProps) {
  const requestedSection = useWorkbenchStore((s) => s.activeSection);
  const rightDockOpen = useWorkbenchStore((s) => s.rightDockOpen);
  const history = useWorkbenchStore((s) => s.history[method.id]);

  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const setActiveSection = useWorkbenchStore((s) => s.setActiveSection);
  const setRightDockOpen = useWorkbenchStore((s) => s.setRightDockOpen);
  const setRightDockTab = useWorkbenchStore((s) => s.setRightDockTab);
  const undo = useWorkbenchStore((s) => s.undo);
  const redo = useWorkbenchStore((s) => s.redo);
  const saveCurrentMethodDirect = useWorkbenchStore((s) => s.saveCurrentMethodDirect);
  const openSaveDialog = useWorkbenchStore((s) => s.openSaveDialog);
  const requestESign = useWorkbenchStore((s) => s.requestESign);
  const updateActiveMethodStatus = useWorkbenchStore((s) => s.updateActiveMethodStatus);
  const addAuditLog = useWorkbenchStore((s) => s.addAuditLog);
  const notify = useWorkbenchStore((s) => s.notify);
  const runAutoZero = useWorkbenchStore((s) => s.runAutoZero);
  const connectedInstrumentId = useWorkbenchStore((s) => s.connectedInstrumentId);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);
  const instrumentStatus = useWorkbenchStore((s) => s.instrumentTelemetry.instrumentStatus);

  const acquisitionBlockReason = selfCheckRunning
    ? 'Blocked while System Self-Check is running'
    : instrumentStateUnknown
      ? 'Instrument state is unverified. Reconnect first.'
      : null;

  const autoZeroBlockReason = !connectedInstrumentId
    ? 'Connect an instrument to run AutoZero'
    : selfCheckRunning
      ? 'Blocked while System Self-Check is running'
      : instrumentStateUnknown
        ? 'Instrument state is unverified. Reconnect first.'
        : instrumentStatus === 'Acquiring'
          ? 'Blocked while acquisition is in progress'
          : null;

  const referenceSpectra = useWorkbenchStore((s) => s.referenceSpectra);
  const equationVarDrafts = useWorkbenchStore((s) => s.equationVarDrafts);
  const flushEquationVarDraft = useWorkbenchStore((s) => s.flushEquationVarDraft);
  const readOnly = isMethodReadOnly(method);
  const issues = useMemo(
    () => getValidationIssuesWithPendingDraft(method, referenceSpectra, equationVarDrafts),
    [method, referenceSpectra, equationVarDrafts]
  );
  const draft = useWorkbenchStore(s => s.formatDrafts[method.id]);
  const panels = useWorkspacePanels('editor', rightDockOpen, !draft);
  if (draft) return <FormatTableWorkspace key={method.id} method={method} draft={draft} />;

  const isQuant = method.methodType === 'ScanningQuant' || method.methodType === 'WavelengthQuant';
  const enabledAccessories = (['cellChanger', 'peltier', 'autoSampler', 'sipper', 'stirrer'] as const).filter(
    (k) => method.accessories[k]
  ).length;
  const processingTabs = getProcessingTabsForMethod(method.methodType);
  const preTab = processingTabs.find((t) => t.chain === 'preProcessChain');
  const postTab = processingTabs.find((t) => t.chain === 'postProcessChain');
  const enabledPreSteps = method.preProcessChain.filter((s) => s.enabled).length;
  const enabledPostSteps = method.postProcessChain.filter((s) => s.enabled).length;

  const navGroups: Array<{
    title: string;
    items: Array<{ id: WorkbenchSection; label: string; badge?: number }>;
  }> = [
    {
      title: 'Samples & Sequence',
      items: [{ id: 'sampleInfo', label: 'Sample Info', badge: method.samples.length }],
    },
    {
      title: 'Instrument & Acquisition',
      items: [
        { id: 'dataCollection', label: 'Data Collection' },
        ...(method.methodType === 'ThermalDenaturation' ? [{ id: 'ramp' as const, label: 'Ramp' }] : []),
        { id: 'accessories', label: 'Accessories', badge: enabledAccessories },
        { id: 'corrections', label: 'Corrections' },
      ],
    },
    {
      title: 'Analysis & Processing',
      items: [
        ...(preTab ? [{ id: preTab.section, label: preTab.label, badge: enabledPreSteps }] : []),
        ...(method.methodType === 'TimeDrive' ? [{ id: 'rate' as const, label: 'Rate' }] : []),
        ...(isQuant
          ? [
              { id: 'beerLawQuant' as const, label: "Beer's Law Quant" },
              { id: 'calibration' as const, label: 'Calibration' },
            ]
          : []),
        ...(postTab ? [{ id: postTab.section, label: postTab.label, badge: enabledPostSteps }] : []),
      ],
    },
    {
      title: 'Reporting',
      items: [{ id: 'output', label: 'Output & Options' }],
    },
  ];

  const activeSection = navGroups.some(group => group.items.some(item => item.id === requestedSection))
    ? requestedSection : 'dataCollection';

  const handleLock = () => {
    if (method.dirty) {
      notify('Save unsaved changes before locking the method', 'warning');
      return;
    }
    requestESign({
      actionLabel: 'Lock Method',
      description: `Locking "${method.name}" sets it to read-only controlled status for routine runs and QA review.`,
      onConfirm: (reason) => {
        updateActiveMethodStatus('Locked');
        addAuditLog('LOCK_METHOD', method.name, reason || 'Locked with electronic signature');
        notify(`"${method.name}" is now Locked (read-only)`, 'success');
      },
    });
  };

  const handleUnlock = () => {
    requestESign({
      actionLabel: 'Unlock Method',
      description: `Unlocking "${method.name}" increments the revision to v${method.version + 1} and re-enables editing.`,
      onConfirm: (reason) => {
        updateActiveMethodStatus('Unlocked', true);
        addAuditLog('UNLOCK_METHOD', `${method.name} v${method.version + 1}`, reason || 'Unlocked with electronic signature');
        notify(`"${method.name}" unlocked as v${method.version + 1}`, 'success');
      },
    });
  };

  const handleReview = () => {
    requestESign({
      actionLabel: 'Review Method',
      description: `Confirm QA review electronic signature for "${method.name} v${method.version}".`,
      onConfirm: (reason) => {
        updateActiveMethodStatus('Reviewed');
        addAuditLog('REVIEW_METHOD', method.name, reason || 'Reviewed via ES signature');
        notify('Status updated to Reviewed', 'success');
      },
    });
  };

  const handleApprove = () => {
    requestESign({
      actionLabel: 'Approve Method',
      description: `Confirm final release approval for "${method.name} v${method.version}".`,
      onConfirm: (reason) => {
        updateActiveMethodStatus('Approved');
        addAuditLog('APPROVE_METHOD', method.name, reason || 'Approved via ES signature');
        notify('Status updated to Approved', 'success');
      },
    });
  };

  const handleRun = () => {
    const flush = flushEquationVarDraft();
    const state = useWorkbenchStore.getState();
    const latestMethod = state.methods.find((m) => m.id === method.id) ?? method;
    const latestIssues = getValidationIssuesWithPendingDraft(
      latestMethod,
      state.referenceSpectra,
      state.equationVarDrafts
    );
    if (!flush.ok || latestIssues.length > 0) {
      setRightDockOpen(true);
      setRightDockTab('validation');
      notify(`Cannot start run: ${latestIssues.length} validation error(s) found`, 'error');
      return;
    }
    void state.runMethodAsTask(latestMethod.id).then((res) => {
      if (!res.ok) {
        notify(res.error ?? 'Failed to start acquisition', 'error');
        return;
      }
      notify(
        `Running "${latestMethod.name}" on ${latestMethod.instrumentSubType} (${latestMethod.samples.length} samples)`,
        'success',
        {
          actions: [
            {
              label: 'Open Tasks',
              to: '/tasks',
              onClick: () => {
                if (res.taskId !== undefined) {
                  useWorkbenchStore.getState().selectTask(res.taskId);
                }
              },
            },
          ],
          durationMs: 5000,
        }
      );
    });
  };

  const undoCount = history?.undo.length ?? 0;
  const redoCount = history?.redo.length ?? 0;

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Compact Workspace Command Bar */}
      <Box
        sx={{
          minHeight: 'var(--wb-toolbar)',
          px: 'var(--wb-inset)',
          py: 0.75,
          bgcolor: 'var(--wb-surface)',
          borderBottom: '1px solid var(--wb-rule-header)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0, flex: '1 1 330px' }}>
          <PanelToggle side="left" name="method sections" open={panels.leftOpen} onToggle={panels.toggleLeft} />
          <Tooltip title="Back to Methods">
            <IconButton aria-label="Back to Methods" onClick={() => setActiveTab('explorer')}>
              <ArrowLeft size={16} />
            </IconButton>
          </Tooltip>
          <Typography variant="h2" noWrap title={method.name} sx={{ maxWidth: 240, fontSize: 16 }}>
            {method.name}
          </Typography>
          <Typography variant="body2" sx={{ color: 'var(--wb-muted)' }} className="tabular-nums wb-mono">
            v{method.version}
          </Typography>
          <Typography variant="body2" noWrap sx={{ color: 'var(--wb-muted)', flexShrink: 0 }}>
            {METHOD_TYPES.find(({ key }) => key === method.methodType)?.label ?? method.methodType}
          </Typography>
          <MethodStatusBadge status={method.status} />
        </Stack>

        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto', justifyContent: 'flex-end' }}>
          <Tooltip title="Undo (Ctrl+Z)">
            <span>
              <Button
                variant="text"
                aria-label="Undo"
                color="inherit"
                disabled={readOnly || undoCount === 0}
                onClick={undo}
                sx={{ minWidth: 36, px: 0.75 }}
              >
                <Undo2 size={14} />
                {undoCount > 0 && (
                  <Box component="span" sx={{ ml: 0.5, fontSize: 11 }} className="tabular-nums">
                    {undoCount}
                  </Box>
                )}
              </Button>
            </span>
          </Tooltip>
          <Tooltip title="Redo (Ctrl+Y)">
            <span>
              <Button
                variant="text"
                aria-label="Redo"
                color="inherit"
                disabled={readOnly || redoCount === 0}
                onClick={redo}
                sx={{ minWidth: 32, px: 0.75 }}
              >
                <Redo2 size={14} />
              </Button>
            </span>
          </Tooltip>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

          <Button
            variant="outlined"
            color="primary"
            startIcon={<Save size={14} />}
            disabled={readOnly}
            onClick={saveCurrentMethodDirect}
          >
            Save draft
          </Button>
          <Button
            variant="text"
            color="inherit"
            startIcon={<SaveAll size={14} />}
            onClick={() => openSaveDialog(true)}
          >
            Save As
          </Button>

          {!readOnly ? (
            <Button
              variant="text"
              color="inherit"
              startIcon={<Lock size={13} />}
              onClick={handleLock}
            >
              Lock (ES)
            </Button>
          ) : (
            <>
              <Button
                variant="text"
                color="inherit"
                startIcon={<Unlock size={13} />}
                onClick={handleUnlock}
              >
                Unlock
              </Button>
              {method.status === 'Locked' && (
                <Button variant="text" color="inherit" startIcon={<CheckCircle2 size={13} />} onClick={handleReview}>
                  Review
                </Button>
              )}
              {(method.status === 'Locked' || method.status === 'Reviewed') && (
                <Button variant="text" color="success" startIcon={<ShieldCheck size={13} />} onClick={handleApprove}>
                  Approve
                </Button>
              )}
            </>
          )}

          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

          <Tooltip title={autoZeroBlockReason ?? ''}>
            <span>
              <Button
                variant="outlined"
                color="inherit"
                disabled={Boolean(autoZeroBlockReason)}
                onClick={() => void runAutoZero()}
              >
                AutoZero
              </Button>
            </span>
          </Tooltip>
          <Tooltip title={acquisitionBlockReason ?? ''}>
            <span>
              <Button
                variant="contained"
                startIcon={<Play size={14} />}
                disabled={Boolean(acquisitionBlockReason)}
                onClick={handleRun}
              >
                Start acquisition (F5)
              </Button>
            </span>
          </Tooltip>

          <PanelToggle side="right" name="inspector dock" open={rightDockOpen} onToggle={() => setRightDockOpen(!rightDockOpen)} />
        </Stack>
      </Box>

      {readOnly && (
        <Alert
          severity="info"
          icon={<Lock size={15} />}
          sx={{
            borderRadius: 0,
            py: 0.25,
            borderBottom: '1px solid var(--wb-rule-header)',
            bgcolor: 'var(--wb-info-bg)',
            color: 'var(--wb-text)',
            '& .MuiAlert-icon': { color: 'var(--wb-info)' },
          }}
        >
          Read-only (<strong>{method.status}</strong>). Use Save As to copy or Unlock (ES) to revise.
        </Alert>
      )}

      {/* Resizable 3-Pane Workbench Body */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflowX: 'auto', overflowY: 'hidden' }}>
        <ResizeGroup
          {...panels.groupProps}
          style={{
            minWidth: paneMin.editor
              + (panels.leftOpen ? paneMin.sections + spacing.shell.splitterLine : 0)
              + (rightDockOpen ? paneMin.dock + spacing.shell.splitterLine : 0),
            width: '100%',
            height: '100%',
          }}
        >
          {panels.leftOpen && (
            <>
              {/* Left Navigation Tree */}
              <Panel panelRef={panels.left} groupResizeBehavior="preserve-pixel-size" defaultSize={spacing.shell.navigationWidth} minSize={paneMin.sections} maxSize={300}>
                <Box sx={{ height: '100%', bgcolor: 'var(--wb-surface)', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                  <Box
                    sx={{
                      minHeight: spacing.shell.muiTabMin + spacing.border,
                      px: 'var(--wb-inset)',
                      display: 'flex',
                      alignItems: 'center',
                      borderBottom: '1px solid var(--wb-rule-header)',
                    }}
                  >
                    <Typography variant="h3">Method Sections</Typography>
                  </Box>
                  <Box sx={{ flex: 1, p: 'var(--wb-inset)', overflowY: 'auto' }}>
                    <Stack spacing={1.5}>
                      {navGroups.map((group) => (
                        <Box key={group.title}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, px: 1, display: 'block', mb: 0.5 }}>
                            {group.title}
                          </Typography>
                          <List dense disablePadding>
                            {group.items.map((it) => {
                              const selected = activeSection === it.id;
                              const secIssues = issues.filter((iss) => iss.section === it.id).length;
                              return (
                                <ListItemButton
                                  key={it.id}
                                  selected={selected}
                                  aria-current={selected ? 'page' : undefined}
                                  onClick={() => setActiveSection(it.id)}
                                  sx={{
                                    position: 'relative',
                                    borderRadius: 'var(--wb-radius)',
                                    mb: 0.25,
                                    py: 0.5,
                                    px: 1,
                                    color: selected ? 'var(--wb-accent)' : 'var(--wb-text)',
                                    '&.Mui-selected': {
                                      bgcolor: 'var(--wb-selection)',
                                      color: 'var(--wb-accent)',
                                      '&:hover': { bgcolor: 'var(--wb-selection)' },
                                    },
                                    '&::before': selected
                                      ? {
                                          content: '""',
                                          position: 'absolute',
                                          left: 0,
                                          top: 5,
                                          bottom: 5,
                                          width: 2,
                                          borderRadius: 1,
                                          bgcolor: 'var(--wb-accent)',
                                        }
                                      : undefined,
                                  }}
                                >
                                  <ListItemText
                                    primary={it.label}
                                    slotProps={{ primary: { sx: { overflowWrap: 'anywhere', fontSize: 13, fontWeight: selected ? 600 : 400 } } }}
                                  />
                                  <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                                    {secIssues > 0 && (
                                      <Box
                                        title={`${secIssues} validation issue(s)`}
                                        sx={{ width: 7, height: 7, borderRadius: '50%', bgcolor: 'var(--wb-danger)' }}
                                      />
                                    )}
                                    {it.badge !== undefined && (
                                      <Box
                                        className="tabular-nums"
                                        sx={{
                                          px: 0.75,
                                          borderRadius: 'var(--wb-radius)',
                                          fontSize: 11,
                                          fontWeight: 500,
                                          border: '1px solid',
                                          borderColor: selected ? 'var(--wb-selection-border)' : 'var(--wb-rule)',
                                          bgcolor: selected ? 'var(--wb-surface)' : 'var(--wb-subtle)',
                                          color: selected ? 'var(--wb-accent)' : 'var(--wb-muted)',
                                        }}
                                      >
                                        {it.badge}
                                      </Box>
                                    )}
                                  </Stack>
                                </ListItemButton>
                              );
                            })}
                          </List>
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                </Box>
              </Panel>

              <ResizeHandle />
            </>
          )}

          {/* Central Main Editor Canvas */}
          <Panel minSize={paneMin.editor}>
            <Box sx={{ height: '100%', overflowY: 'auto', p: 'var(--wb-workspace-inset)', bgcolor: 'var(--wb-bg)' }}>
              {activeSection === 'sampleInfo' && <SampleTableSection method={method} readOnly={readOnly} />}
              {activeSection === 'dataCollection' && <DataCollectionSection key={method.id} issues={issues} method={method} readOnly={readOnly} />}
              {activeSection === 'beerLawQuant' && <BeerLawQuantSection method={method} readOnly={readOnly} />}
              {activeSection === 'rate' && <RateSection issues={issues} method={method} readOnly={readOnly} />}
              {activeSection === 'ramp' && <RampSection issues={issues} method={method} readOnly={readOnly} />}
              {activeSection === 'calibration' && <CalibrationSection issues={issues} method={method} readOnly={readOnly} />}
              {activeSection === 'processing' && preTab && (
                <ProcessingStudioSection
                  key={`${method.id}-pre`}
                  method={method}
                  chain="preProcessChain"
                  title={preTab.label}
                  issues={issues}
                  readOnly={readOnly}
                />
              )}
              {activeSection === 'postProcessing' && postTab && (
                <ProcessingStudioSection
                  key={`${method.id}-post`}
                  method={method}
                  chain="postProcessChain"
                  title={postTab.label}
                  issues={issues}
                  readOnly={readOnly}
                />
              )}
              {activeSection === 'accessories' && <AccessoriesSection key={method.id} method={method} readOnly={readOnly} />}
              {activeSection === 'corrections' && <CorrectionsSection method={method} readOnly={readOnly} />}
              {activeSection === 'output' && <OutputOptionsSection method={method} readOnly={readOnly} />}
            </Box>
          </Panel>

          {/* Right Collapsible Context Dock */}
          {rightDockOpen && (
            <>
              <ResizeHandle />
              <Panel panelRef={panels.right} groupResizeBehavior="preserve-pixel-size" defaultSize={320} minSize={paneMin.dock} maxSize={460}>
                <RightContextDock
                  method={method}
                  activeSection={activeSection}
                  issues={issues}
                  readOnly={readOnly}
                />
              </Panel>
            </>
          )}
        </ResizeGroup>
      </Box>
    </Box>
  );
}
