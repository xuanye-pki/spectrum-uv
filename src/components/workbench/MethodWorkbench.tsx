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
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import { Group, Panel } from 'react-resizable-panels';
import {
  ArrowLeft,
  CheckCircle2,
  Lock,
  PanelRight,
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
  validateMethodRecord,
  type MethodRecord,
  type WorkbenchSection,
} from '@/schemas/methodSchema';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodStatusBadge, MethodTypeBadge } from '@/components/common/StatusBadge';
import { ResizeHandle } from '@/components/common/ResizeHandle';
import { RightContextDock } from './RightContextDock';
import { SampleTableSection } from './sections/SampleTableSection';
import { DataCollectionSection } from './sections/DataCollectionSection';
import { BeerLawQuantSection } from './sections/BeerLawQuantSection';
import { ProcessingStudioSection } from './sections/ProcessingStudioSection';
import { AccessoriesSection, CorrectionsSection, OutputOptionsSection } from './sections/SecondarySections';

interface MethodWorkbenchProps {
  method: MethodRecord;
}

export function MethodWorkbench({ method }: MethodWorkbenchProps) {
  const activeSection = useWorkbenchStore((s) => s.activeSection);
  const advancedMode = useWorkbenchStore((s) => s.advancedMode);
  const rightDockOpen = useWorkbenchStore((s) => s.rightDockOpen);
  const history = useWorkbenchStore((s) => s.history[method.id]);

  const setActiveTab = useWorkbenchStore((s) => s.setActiveTab);
  const setActiveSection = useWorkbenchStore((s) => s.setActiveSection);
  const setAdvancedMode = useWorkbenchStore((s) => s.setAdvancedMode);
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

  const readOnly = isMethodReadOnly(method);
  const issues = useMemo(() => validateMethodRecord(method), [method]);
  const isQuant = method.methodType === 'ScanningQuant' || method.methodType === 'WavelengthQuant';
  const enabledAccessories = (['cellChanger', 'peltier', 'autoSampler', 'sipper', 'stirrer'] as const).filter(
    (k) => method.accessories[k]
  ).length;
  const enabledSteps = method.processSteps.filter((s) => s.enabled).length;

  const navGroups: Array<{
    title: string;
    items: Array<{ id: WorkbenchSection; label: string; badge?: number; basic: boolean }>;
  }> = [
    {
      title: 'Samples & Sequence',
      items: [{ id: 'sampleInfo', label: 'Sample Info', badge: method.samples.length, basic: true }],
    },
    {
      title: 'Instrument & Acquisition',
      items: [
        { id: 'dataCollection', label: 'Data Collection', basic: true },
        { id: 'accessories', label: 'Accessories', badge: enabledAccessories, basic: false },
        { id: 'corrections', label: 'Corrections', basic: false },
      ],
    },
    {
      title: 'Analysis & Processing',
      items: [
        ...(isQuant ? [{ id: 'beerLawQuant' as const, label: "Beer's Law Quant", basic: false }] : []),
        { id: 'processing', label: 'Processing Pipeline', badge: enabledSteps, basic: false },
      ],
    },
    {
      title: 'Output & Options',
      items: [{ id: 'output', label: 'Output & Options', basic: true }],
    },
  ];

  const handleSave = () => {
    if (issues.length > 0) {
      setRightDockOpen(true);
      setRightDockTab('validation');
      notify(`Fix ${issues.length} validation issue(s) before saving`, 'error');
      return;
    }
    saveCurrentMethodDirect();
  };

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
    if (issues.length > 0) {
      setRightDockOpen(true);
      setRightDockTab('validation');
      notify(`Cannot start run: ${issues.length} validation error(s) found`, 'error');
      return;
    }
    notify(`Running "${method.name}" on Lambda 365+ (${method.samples.length} samples)`, 'success');
  };

  const undoCount = history?.undo.length ?? 0;
  const redoCount = history?.redo.length ?? 0;

  return (
    <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Compact Command Bar */}
      <Box
        sx={{
          px: 1.5,
          py: 1,
          bgcolor: '#FFFFFF',
          borderBottom: '1px solid',
          borderColor: 'divider',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: 'center', minWidth: 0 }}>
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<ArrowLeft size={14} />}
            onClick={() => setActiveTab('explorer')}
            sx={{ borderColor: 'divider' }}
          >
            Methods
          </Button>
          <Typography variant="subtitle1" noWrap sx={{ maxWidth: 220 }}>
            {method.name}
          </Typography>
          <Typography variant="body2" color="text.secondary" className="tabular-nums">
            v{method.version}
          </Typography>
          <MethodTypeBadge type={method.methodType} />
          <MethodStatusBadge status={method.status} />
        </Stack>

        <Stack direction="row" spacing={0.75} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <ToggleButtonGroup
            exclusive
            size="small"
            value={advancedMode ? 'adv' : 'simple'}
            onChange={(_, v) => v && setAdvancedMode(v === 'adv')}
            sx={{ '& .MuiToggleButton-root': { height: 28, px: 1.25, fontSize: 12 } }}
          >
            <ToggleButton value="simple">Simple</ToggleButton>
            <ToggleButton value="adv">Advanced</ToggleButton>
          </ToggleButtonGroup>

          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

          <Tooltip title="Undo (Ctrl+Z)">
            <span>
              <Button
                variant="outlined"
                color="inherit"
                disabled={readOnly || undoCount === 0}
                onClick={undo}
                sx={{ minWidth: 36, px: 0.75, borderColor: 'divider' }}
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
                variant="outlined"
                color="inherit"
                disabled={readOnly || redoCount === 0}
                onClick={redo}
                sx={{ minWidth: 32, px: 0.75, borderColor: 'divider' }}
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
            onClick={handleSave}
          >
            Save
          </Button>
          <Button
            variant="outlined"
            color="inherit"
            startIcon={<SaveAll size={14} />}
            onClick={() => openSaveDialog(true)}
            sx={{ borderColor: 'divider' }}
          >
            Save As
          </Button>

          {!readOnly ? (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<Lock size={13} />}
              onClick={handleLock}
              sx={{ borderColor: 'divider' }}
            >
              Lock (ES)
            </Button>
          ) : (
            <>
              <Button
                variant="outlined"
                color="inherit"
                startIcon={<Unlock size={13} />}
                onClick={handleUnlock}
                sx={{ borderColor: 'divider' }}
              >
                Unlock
              </Button>
              {method.status === 'Locked' && (
                <Button variant="outlined" color="inherit" startIcon={<CheckCircle2 size={13} />} onClick={handleReview} sx={{ borderColor: 'divider' }}>
                  Review
                </Button>
              )}
              {(method.status === 'Locked' || method.status === 'Reviewed') && (
                <Button variant="outlined" color="success" startIcon={<ShieldCheck size={13} />} onClick={handleApprove}>
                  Approve
                </Button>
              )}
            </>
          )}

          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />

          <Button
            variant="outlined"
            color="inherit"
            onClick={() => notify('AutoZero command sent to Lambda 365+', 'info')}
            sx={{ borderColor: 'divider' }}
          >
            AutoZero
          </Button>
          <Button variant="contained" startIcon={<Play size={14} />} onClick={handleRun}>
            Start (F5)
          </Button>

          <Tooltip title={rightDockOpen ? 'Collapse Context Dock' : 'Expand Context Dock'}>
            <IconButton
              onClick={() => setRightDockOpen(!rightDockOpen)}
              sx={{
                border: '1px solid',
                borderColor: rightDockOpen ? 'primary.main' : 'divider',
                bgcolor: rightDockOpen ? '#F3EEFF' : '#FFFFFF',
                color: rightDockOpen ? 'primary.main' : 'text.secondary',
              }}
            >
              <PanelRight size={15} />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {readOnly && (
        <Alert
          severity="info"
          icon={<Lock size={15} />}
          sx={{ borderRadius: 0, py: 0.25, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          This method is in <strong>{method.status}</strong> controlled read-only status. Use "Save As" to create an editable draft copy, or "Unlock" with an ES signature to increment the revision.
        </Alert>
      )}

      {/* Resizable 3-Pane Workbench Body */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
        <Group orientation="horizontal" style={{ width: '100%', height: '100%' }}>
          {/* Left Navigation Tree */}
          <Panel defaultSize={220} minSize={175} maxSize={300}>
            <Box sx={{ height: '100%', bgcolor: '#F8F9FC', p: 1.25, overflowY: 'auto' }}>
              <Stack spacing={1.75}>
                {navGroups.map((group) => {
                  const visibleItems = group.items.filter((it) => advancedMode || it.basic);
                  if (visibleItems.length === 0) return null;
                  return (
                    <Box key={group.title}>
                      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700, px: 1, display: 'block', mb: 0.5 }}>
                        {group.title}
                      </Typography>
                      <List dense disablePadding>
                        {visibleItems.map((it) => {
                          const selected = activeSection === it.id;
                          const secIssues = issues.filter((iss) => iss.section === it.id).length;
                          return (
                            <ListItemButton
                              key={it.id}
                              selected={selected}
                              onClick={() => setActiveSection(it.id)}
                              sx={{
                                borderRadius: 1,
                                mb: 0.35,
                                py: 0.6,
                                px: 1.25,
                                '&.Mui-selected': {
                                  bgcolor: 'primary.main',
                                  color: '#FFFFFF',
                                  '&:hover': { bgcolor: 'primary.dark' },
                                },
                              }}
                            >
                              <ListItemText
                                primary={it.label}
                                slotProps={{ primary: { noWrap: true, sx: { fontSize: 12.5, fontWeight: selected ? 600 : 400 } } }}
                              />
                              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
                                {secIssues > 0 && (
                                  <Box
                                    title={`${secIssues} validation issue(s)`}
                                    sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: selected ? '#FCA5A5' : 'error.main' }}
                                  />
                                )}
                                {it.badge !== undefined && (
                                  <Box
                                    className="tabular-nums"
                                    sx={{
                                      px: 0.75,
                                      borderRadius: 99,
                                      fontSize: 11,
                                      bgcolor: selected ? 'rgba(255,255,255,0.22)' : '#E5E7EB',
                                      color: selected ? '#FFFFFF' : '#3F3F46',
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
                  );
                })}
              </Stack>
            </Box>
          </Panel>

          <ResizeHandle />

          {/* Central Main Editor Canvas */}
          <Panel minSize={400}>
            <Box sx={{ height: '100%', overflowY: 'auto', p: 2.5, bgcolor: '#F6F7FB' }}>
              {activeSection === 'sampleInfo' && <SampleTableSection method={method} readOnly={readOnly} />}
              {activeSection === 'dataCollection' && <DataCollectionSection method={method} readOnly={readOnly} />}
              {activeSection === 'beerLawQuant' && <BeerLawQuantSection method={method} readOnly={readOnly} />}
              {activeSection === 'processing' && <ProcessingStudioSection method={method} readOnly={readOnly} />}
              {activeSection === 'accessories' && <AccessoriesSection method={method} readOnly={readOnly} />}
              {activeSection === 'corrections' && <CorrectionsSection method={method} readOnly={readOnly} />}
              {activeSection === 'output' && <OutputOptionsSection method={method} readOnly={readOnly} />}
            </Box>
          </Panel>

          {/* Right Collapsible Context Dock */}
          {rightDockOpen && (
            <>
              <ResizeHandle />
              <Panel defaultSize={320} minSize={260} maxSize={460}>
                <RightContextDock
                  method={method}
                  activeSection={activeSection}
                  issues={issues}
                  readOnly={readOnly}
                />
              </Panel>
            </>
          )}
        </Group>
      </Box>
    </Box>
  );
}
