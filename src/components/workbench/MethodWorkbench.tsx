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
import { Trans, useTranslation } from 'react-i18next';
import {
  isMethodReadOnly,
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
  const { t } = useTranslation('methods');
  const { t: tCommon } = useTranslation('common');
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
    ? t('workbench.blocks.selfCheckRunning')
    : instrumentStateUnknown
      ? t('workbench.blocks.stateUnknown')
      : null;

  const autoZeroBlockReason = !connectedInstrumentId
    ? t('workbench.blocks.connectForAutoZero')
    : selfCheckRunning
      ? t('workbench.blocks.selfCheckRunning')
      : instrumentStateUnknown
        ? t('workbench.blocks.stateUnknown')
        : instrumentStatus === 'Acquiring'
          ? t('workbench.blocks.acquiring')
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
    id: string;
    title: string;
    items: Array<{ id: WorkbenchSection; label: string; badge?: number }>;
  }> = [
    {
      id: 'samples',
      title: t('workbench.navGroups.samplesAndSequence'),
      items: [{ id: 'sampleInfo', label: t('workbench.sections.sampleInfo'), badge: method.samples.length }],
    },
    {
      id: 'acquisition',
      title: t('workbench.navGroups.instrumentAndAcquisition'),
      items: [
        { id: 'dataCollection', label: t('workbench.sections.dataCollection') },
        ...(method.methodType === 'ThermalDenaturation'
          ? [{ id: 'ramp' as const, label: t('workbench.sections.ramp') }]
          : []),
        { id: 'accessories', label: t('workbench.sections.accessories'), badge: enabledAccessories },
        { id: 'corrections', label: t('workbench.sections.corrections') },
      ],
    },
    {
      id: 'analysis',
      title: t('workbench.navGroups.analysisAndProcessing'),
      items: [
        ...(preTab ? [{ id: preTab.section, label: preTab.label, badge: enabledPreSteps }] : []),
        ...(method.methodType === 'TimeDrive' ? [{ id: 'rate' as const, label: t('workbench.sections.rate') }] : []),
        ...(isQuant
          ? [
              { id: 'beerLawQuant' as const, label: t('workbench.sections.beerLawQuant') },
              { id: 'calibration' as const, label: t('workbench.sections.calibration') },
            ]
          : []),
        ...(postTab ? [{ id: postTab.section, label: postTab.label, badge: enabledPostSteps }] : []),
      ],
    },
    {
      id: 'reporting',
      title: t('workbench.navGroups.reporting'),
      items: [{ id: 'output', label: t('workbench.sections.output') }],
    },
  ];

  const activeSection = navGroups.some(group => group.items.some(item => item.id === requestedSection))
    ? requestedSection : 'dataCollection';

  const handleLock = () => {
    if (method.dirty) {
      notify(t('workbench.es.saveBeforeLock'), 'warning');
      return;
    }
    requestESign({
      actionLabel: t('workbench.es.lockAction'),
      description: t('workbench.es.lockDesc', { name: method.name }),
      onConfirm: (reason) => {
        updateActiveMethodStatus('Locked');
        addAuditLog('LOCK_METHOD', method.name, reason || t('workbench.es.lockAuditFallback'));
        notify(t('workbench.es.lockSuccess', { name: method.name }), 'success');
      },
    });
  };

  const handleUnlock = () => {
    const nextVersion = method.version + 1;
    requestESign({
      actionLabel: t('workbench.es.unlockAction'),
      description: t('workbench.es.unlockDesc', { name: method.name, version: nextVersion }),
      onConfirm: (reason) => {
        updateActiveMethodStatus('Unlocked', true);
        addAuditLog('UNLOCK_METHOD', `${method.name} v${nextVersion}`, reason || t('workbench.es.unlockAuditFallback'));
        notify(t('workbench.es.unlockSuccess', { name: method.name, version: nextVersion }), 'success');
      },
    });
  };

  const handleReview = () => {
    requestESign({
      actionLabel: t('workbench.es.reviewAction'),
      description: t('workbench.es.reviewDesc', { name: method.name, version: method.version }),
      onConfirm: (reason) => {
        updateActiveMethodStatus('Reviewed');
        addAuditLog('REVIEW_METHOD', method.name, reason || t('workbench.es.reviewAuditFallback'));
        notify(t('workbench.es.reviewSuccess'), 'success');
      },
    });
  };

  const handleApprove = () => {
    requestESign({
      actionLabel: t('workbench.es.approveAction'),
      description: t('workbench.es.approveDesc', { name: method.name, version: method.version }),
      onConfirm: (reason) => {
        updateActiveMethodStatus('Approved');
        addAuditLog('APPROVE_METHOD', method.name, reason || t('workbench.es.approveAuditFallback'));
        notify(t('workbench.es.approveSuccess'), 'success');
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
      notify(t('workspace.validationBlocked', { count: latestIssues.length }), 'error');
      return;
    }
    void state.runMethodAsTask(latestMethod.id).then((res) => {
      if (!res.ok) {
        notify(res.error ?? t('workspace.startFailed'), 'error');
        return;
      }
      notify(
        t('workbench.run.runningWithSamples', {
          name: latestMethod.name,
          instrument: latestMethod.instrumentSubType,
          count: latestMethod.samples.length,
        }),
        'success',
        {
          actions: [
            {
              label: t('workspace.openTasks'),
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
          <PanelToggle side="left" name={t('workbench.panelSectionsName')} open={panels.leftOpen} onToggle={panels.toggleLeft} />
          <Tooltip title={t('workbench.backToMethods')}>
            <IconButton aria-label={t('workbench.backToMethods')} onClick={() => setActiveTab('explorer')}>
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
            {tCommon(`methodType.${method.methodType}`)}
          </Typography>
          <MethodStatusBadge status={method.status} />
        </Stack>

        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto', justifyContent: 'flex-end' }}>
          <Tooltip title={t('workbench.undoTooltip')}>
            <span>
              <Button
                variant="text"
                aria-label={t('workbench.undo')}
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
          <Tooltip title={t('workbench.redoTooltip')}>
            <span>
              <Button
                variant="text"
                aria-label={t('workbench.redo')}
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
            {t('workbench.saveDraft')}
          </Button>
          <Button
            variant="text"
            color="inherit"
            startIcon={<SaveAll size={14} />}
            onClick={() => openSaveDialog(true)}
          >
            {t('workbench.saveAs')}
          </Button>

          {!readOnly ? (
            <Button
              variant="text"
              color="inherit"
              startIcon={<Lock size={13} />}
              onClick={handleLock}
            >
              {t('workbench.lockEs')}
            </Button>
          ) : (
            <>
              <Button
                variant="text"
                color="inherit"
                startIcon={<Unlock size={13} />}
                onClick={handleUnlock}
              >
                {t('workbench.unlock')}
              </Button>
              {method.status === 'Locked' && (
                <Button variant="text" color="inherit" startIcon={<CheckCircle2 size={13} />} onClick={handleReview}>
                  {t('workbench.review')}
                </Button>
              )}
              {(method.status === 'Locked' || method.status === 'Reviewed') && (
                <Button variant="text" color="success" startIcon={<ShieldCheck size={13} />} onClick={handleApprove}>
                  {t('workbench.approve')}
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
                {t('workbench.autoZero')}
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
                {t('workbench.startAcquisition')}
              </Button>
            </span>
          </Tooltip>

          <PanelToggle side="right" name={t('workbench.panelDockName')} open={rightDockOpen} onToggle={() => setRightDockOpen(!rightDockOpen)} />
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
          <Trans
            ns="methods"
            i18nKey="workbench.readOnlyBanner"
            values={{ status: tCommon(`methodStatus.${method.status}`) }}
            components={{ status: <strong /> }}
          />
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
                    <Typography variant="h3">{t('workbench.methodSectionsHeading')}</Typography>
                  </Box>
                  <Box sx={{ flex: 1, p: 'var(--wb-inset)', overflowY: 'auto' }}>
                    <Stack spacing={1.5}>
                      {navGroups.map((group) => (
                        <Box key={group.id}>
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
                                        title={t('workbench.sectionIssuesTooltip', { count: secIssues })}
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
