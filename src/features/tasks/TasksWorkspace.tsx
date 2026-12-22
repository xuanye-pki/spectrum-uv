import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import {
  Box,
  Button,
  Divider,
  LinearProgress,
  List,
  ListItemButton,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import { Panel } from 'react-resizable-panels';
import {
  Activity,
  CheckCircle2,
  ExternalLink,
  Play,
  Search,
  ShieldCheck,
  Square,
  Thermometer,
} from 'lucide-react';
import { EnumTaskStatus } from '@/contracts';
import { useWorkbenchStore } from '@/store/useWorkbenchStore';
import { MethodTypeBadge, TaskStatusBadge } from '@/components/common/StatusBadge';
import { useWorkspacePanels } from '@/components/common/useWorkspacePanels';
import { PanelToggle, ResizeGroup, ResizeHandle } from '@/components/common/ResizeHandle';
import { FormInput, FormSelect } from '@/components/form';
import { METHODS_PATH } from '@/workbench/navigation/systemMenu';
import { formatDateTimeWithTz } from '@/utils/dateTime';
import { spacing, typography } from '@/theme/designTokens';
import { RunTaskDialog } from './RunTaskDialog';
import { TaskResultsTables } from './TaskResultsTables';
import { TaskSpectrumAndPeaks } from './TaskSpectrumAndPeaks';

function formatEpoch(ms?: number): string {
  if (!ms) return '—';
  return formatDateTimeWithTz(new Date(ms).toISOString());
}

export default function TasksWorkspace() {
  const navigate = useNavigate();
  const themeMode = useWorkbenchStore((s) => s.themeMode);
  const tasks = useWorkbenchStore((s) => s.tasks);
  const selectedTaskId = useWorkbenchStore((s) => s.selectedTaskId);
  const activeResultTable = useWorkbenchStore((s) => s.activeResultTable);
  const selectedResultRowKey = useWorkbenchStore((s) => s.selectedResultRowKey);
  const selectedPeakKey = useWorkbenchStore((s) => s.selectedPeakKey);
  const taskSearch = useWorkbenchStore((s) => s.taskSearch);
  const taskStatusFilter = useWorkbenchStore((s) => s.taskStatusFilter);
  const instrumentTelemetry = useWorkbenchStore((s) => s.instrumentTelemetry);
  const peltierTelemetry = useWorkbenchStore((s) => s.peltierTelemetry);
  const selfCheckRunning = useWorkbenchStore((s) => s.selfCheckRunning);
  const instrumentStateUnknown = useWorkbenchStore((s) => s.instrumentStateUnknown);

  const runBlockReason = selfCheckRunning
    ? 'Blocked while System Self-Check is running'
    : instrumentStateUnknown
      ? 'Instrument state is unverified. Reconnect first.'
      : null;

  const selectTask = useWorkbenchStore((s) => s.selectTask);
  const setActiveResultTable = useWorkbenchStore((s) => s.setActiveResultTable);
  const selectResultRow = useWorkbenchStore((s) => s.selectResultRow);
  const selectPeak = useWorkbenchStore((s) => s.selectPeak);
  const setTaskSearch = useWorkbenchStore((s) => s.setTaskSearch);
  const setTaskStatusFilter = useWorkbenchStore((s) => s.setTaskStatusFilter);
  const abortTask = useWorkbenchStore((s) => s.abortTask);
  const updateTaskLifecycleStatus = useWorkbenchStore((s) => s.updateTaskLifecycleStatus);
  const openMethodTab = useWorkbenchStore((s) => s.openMethodTab);
  const notify = useWorkbenchStore((s) => s.notify);

  const [runDialogOpen, setRunDialogOpen] = useState(false);
  const [rightDockOpen, setRightDockOpen] = useState(true);
  const panels = useWorkspacePanels('tasks', rightDockOpen);
  const [rightDockTab, setRightDockTab] = useState<'logs' | 'routing'>('logs');

  const filteredTasks = useMemo(() => {
    const needle = taskSearch.trim().toLowerCase();
    return tasks.filter((task) => {
      if (taskStatusFilter !== 'ALL' && task.dto.status !== taskStatusFilter) return false;
      if (!needle) return true;
      return (
        task.dto.name.toLowerCase().includes(needle) ||
        task.methodName.toLowerCase().includes(needle) ||
        task.instrumentSubType.toLowerCase().includes(needle)
      );
    });
  }, [tasks, taskSearch, taskStatusFilter]);

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0] ?? null,
    [tasks, selectedTaskId, filteredTasks]
  );

  const isRunning = activeTask?.dto.status === EnumTaskStatus.InProgress;
  const canReview = activeTask?.dto.status === EnumTaskStatus.Complete;
  const canApprove =
    activeTask?.dto.status === EnumTaskStatus.Complete ||
    activeTask?.dto.status === EnumTaskStatus.Reviewed;

  const activeTempSnapshot = activeTask?.resultBundle.peltierSnapshot ?? peltierTelemetry;

  const handleOpenSourceMethod = () => {
    if (!activeTask) return;
    openMethodTab(activeTask.methodId);
    navigate(METHODS_PATH);
  };

  return (
    <Box
      component="main"
      sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}
    >
      {/* Workspace Command Bar */}
      <Box
        sx={{
          minHeight: 'var(--wb-toolbar)',
          px: 'var(--wb-inset)',
          py: 0.5,
          flexShrink: 0,
          bgcolor: 'var(--wb-surface)',
          borderBottom: '1px solid var(--wb-rule-header)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 1.25,
        }}
      >
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', minWidth: 0 }}>
          <PanelToggle side="left" name="task queue" open={panels.leftOpen} onToggle={panels.toggleLeft} />
          <Typography variant="h2" noWrap sx={{ fontSize: 16 }}>
            Tasks & Results
          </Typography>
          <span className="wb-pill tabular-nums">{tasks.length} tasks</span>
          <Divider orientation="vertical" flexItem sx={{ mx: 0.25 }} />
          <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
            <Box
              component="i"
              className={`wb-dot ${instrumentTelemetry.instrumentStatus === 'Acquiring' ? 'info' : 'good'}`}
              aria-hidden="true"
            />
            <Typography variant="body2" sx={{ fontWeight: 600 }}>
              {instrumentTelemetry.instrumentSubType}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {instrumentTelemetry.instrumentStatus}
            </Typography>
          </Stack>
          {activeTempSnapshot && (
            <span className="wb-pill tabular-nums">
              <Thermometer size={12} aria-hidden="true" />
              {activeTempSnapshot.controllerKind} {activeTempSnapshot.blockTempC?.toFixed(2) ?? '—'} °C
            </span>
          )}
        </Stack>

        <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto', justifyContent: 'flex-end' }}>
          {activeTask && (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<ExternalLink size={14} />}
              onClick={handleOpenSourceMethod}
            >
              Open Method
            </Button>
          )}

          {isRunning && activeTask && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<Square size={13} />}
              onClick={() => {
                void abortTask(activeTask.id).then((ok) => {
                  if (ok) notify(`Aborted "${activeTask.dto.name}"`, 'warning');
                });
              }}
            >
              Abort Task
            </Button>
          )}

          {canReview && activeTask && (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<CheckCircle2 size={13} />}
              onClick={() => {
                void updateTaskLifecycleStatus(activeTask.id, EnumTaskStatus.Reviewed).then((ok) => {
                  if (ok) notify(`Marked "${activeTask.dto.name}" as Reviewed`, 'success');
                });
              }}
            >
              Review
            </Button>
          )}

          {canApprove && activeTask && (
            <Button
              variant="outlined"
              color="success"
              startIcon={<ShieldCheck size={13} />}
              onClick={() => {
                void updateTaskLifecycleStatus(activeTask.id, EnumTaskStatus.Approved).then((ok) => {
                  if (ok) notify(`Marked "${activeTask.dto.name}" as Approved`, 'success');
                });
              }}
            >
              Approve
            </Button>
          )}

          <Tooltip title={runBlockReason ?? ''}>
            <span>
              <Button
                variant="contained"
                startIcon={<Play size={14} />}
                disabled={Boolean(runBlockReason)}
                onClick={() => setRunDialogOpen(true)}
              >
                Run Method
              </Button>
            </span>
          </Tooltip>

          <PanelToggle side="right" name="execution dock" open={rightDockOpen} onToggle={() => setRightDockOpen(!rightDockOpen)} />
        </Stack>
      </Box>

      {/* 3-Pane Resizable Tasks & Results Body */}
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex', overflowX: 'auto', overflowY: 'hidden' }}>
        <ResizeGroup
          {...panels.groupProps}
          style={{
            minWidth: 400 + (panels.leftOpen ? 230 + spacing.shell.splitterLine : 0)
              + (rightDockOpen ? 245 + spacing.shell.splitterLine : 0),
            width: '100%',
            height: '100%',
          }}
        >
          {panels.leftOpen && (
            <>
              {/* Left Pane: Task Queue & Execution History */}
              <Panel panelRef={panels.left} groupResizeBehavior="preserve-pixel-size" defaultSize={285} minSize={230} maxSize={390}>
                <Box
                  sx={{
                    height: '100%',
                    bgcolor: 'var(--wb-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      minHeight: spacing.shell.muiTabMin + spacing.border,
                      flexShrink: 0,
                      px: 'var(--wb-inset)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      borderBottom: '1px solid var(--wb-rule-header)',
                    }}
                  >
                    <Typography variant="h3">Task Queue</Typography>
                    <span className="wb-pill tabular-nums">{filteredTasks.length}</span>
                  </Box>

                  <Stack spacing={1} sx={{ p: 'var(--wb-inset)', borderBottom: '1px solid var(--wb-rule-subtle)' }}>
                    <FormInput
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      ariaLabel="Search tasks"
                      placeholder="e.g., DNA_Purity"
                      startIcon={<Search size={14} aria-hidden="true" />}
                    />
                    <FormSelect<'ALL' | EnumTaskStatus>
                      value={taskStatusFilter}
                      ariaLabel="Filter task status"
                      onChange={(val) => {
                        setTaskStatusFilter(val === 'ALL' ? 'ALL' : (Number(val) as EnumTaskStatus));
                      }}
                    >
                      <MenuItem value="ALL">All Statuses</MenuItem>
                      <MenuItem value={EnumTaskStatus.InProgress}>Running</MenuItem>
                      <MenuItem value={EnumTaskStatus.Complete}>Complete</MenuItem>
                      <MenuItem value={EnumTaskStatus.Reviewed}>Reviewed</MenuItem>
                      <MenuItem value={EnumTaskStatus.Approved}>Approved</MenuItem>
                      <MenuItem value={EnumTaskStatus.Aborted}>Aborted</MenuItem>
                    </FormSelect>
                  </Stack>

                  <Box sx={{ flex: 1, overflowY: 'auto', p: 0.75 }}>
                    {filteredTasks.length === 0 ? (
                      <Box sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                          No matching tasks
                        </Typography>
                      </Box>
                    ) : (
                      <List dense disablePadding aria-label="Tasks list">
                        {filteredTasks.map((task) => {
                          const selected = activeTask?.id === task.id;
                          return (
                            <ListItemButton
                              key={task.id}
                              selected={selected}
                              onClick={() => selectTask(task.id)}
                              sx={{
                                position: 'relative',
                                flexDirection: 'column',
                                alignItems: 'stretch',
                                gap: 0.6,
                                borderRadius: 'var(--wb-radius)',
                                mb: 0.5,
                                p: 1,
                                border: '1px solid',
                                borderColor: selected ? 'var(--wb-selection-border)' : 'var(--wb-rule-subtle)',
                                bgcolor: selected ? 'var(--wb-selection)' : 'var(--wb-surface)',
                                '&.Mui-selected': {
                                  bgcolor: 'var(--wb-selection)',
                                  '&:hover': { bgcolor: 'var(--wb-selection)' },
                                },
                                '&::before': selected
                                  ? {
                                      content: '""',
                                      position: 'absolute',
                                      left: 0,
                                      top: 6,
                                      bottom: 6,
                                      width: 2,
                                      borderRadius: 1,
                                      bgcolor: 'var(--wb-accent)',
                                    }
                                  : undefined,
                              }}
                            >
                              <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'space-between', alignItems: 'center' }}>
                                <Typography
                                  variant="body2"
                                  noWrap
                                  sx={{
                                    fontWeight: 600,
                                    color: selected ? 'var(--wb-accent)' : 'var(--wb-text)',
                                    minWidth: 0,
                                  }}
                                >
                                  {task.dto.name}
                                </Typography>
                                <TaskStatusBadge status={task.dto.status} />
                              </Stack>

                              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                                <MethodTypeBadge type={task.methodType} />
                                <Typography variant="caption" color="text.secondary" noWrap>
                                  {task.instrumentSubType}
                                </Typography>
                              </Stack>

                              {task.dto.status === EnumTaskStatus.InProgress && (
                                <LinearProgress
                                  variant="determinate"
                                  value={task.progress}
                                  sx={{ height: 4, borderRadius: 2 }}
                                />
                              )}

                              <Stack
                                direction="row"
                                sx={{ justifyContent: 'space-between', alignItems: 'center' }}
                                className="tabular-nums"
                              >
                                <Typography variant="caption" color="text.secondary">
                                  {task.completedSamples}/{task.totalSamples} samples
                                </Typography>
                                <Typography variant="caption" color="text.secondary" className="wb-mono">
                                  {formatEpoch(task.dto.updatedAt ?? task.dto.createdAt)}
                                </Typography>
                              </Stack>
                            </ListItemButton>
                          );
                        })}
                      </List>
                    )}
                  </Box>
                </Box>
              </Panel>

              <ResizeHandle />
            </>
          )}

          {/* Center Pane: Container-Query Multi-Table Results + Spectrum & Peak Table */}
          <Panel minSize={400}>
            <Box
              sx={{
                height: '100%',
                overflowY: 'auto',
                p: 'var(--wb-workspace-inset)',
                bgcolor: 'var(--wb-bg)',
                containerType: 'inline-size',
                containerName: 'tasks-canvas',
              }}
            >
              {!activeTask ? (
                <Paper
                  variant="outlined"
                  sx={{ p: 3, textAlign: 'center', borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}
                >
                  <Typography variant="body1" sx={{ fontWeight: 600, mb: 1.5 }}>
                    No task selected
                  </Typography>
                  <Button variant="contained" startIcon={<Play size={14} />} onClick={() => setRunDialogOpen(true)}>
                    Run Method
                  </Button>
                </Paper>
              ) : (
                <Stack spacing={1.5}>
                  {/* Container-Query Responsive Task Summary Strip */}
                  <Box
                    sx={{
                      display: 'grid',
                      gap: 1,
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      '@container tasks-canvas (min-width: 740px)': {
                        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      },
                    }}
                  >
                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Task & Method
                      </Typography>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, mt: 0.25 }}>
                        {activeTask.dto.name}
                      </Typography>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
                        <TaskStatusBadge status={activeTask.dto.status} />
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {activeTask.methodName} v{activeTask.methodVersion}
                        </Typography>
                      </Stack>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Instrument & Optics
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }}>
                        {activeTask.instrumentSubType}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {activeTask.resultBundle.isDiscrete
                          ? `${activeTask.resultBundle.wavelengths.join(', ')} nm`
                          : `${activeTask.methodSnapshot.dataCollection.start}–${activeTask.methodSnapshot.dataCollection.end} nm`}{' '}
                        · Slit {activeTask.methodSnapshot.dataCollection.slitWidth} nm
                      </Typography>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Temperature Probe
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }} className="tabular-nums">
                        {activeTask.resultBundle.temperatureContext.enabled
                          ? `${activeTask.resultBundle.temperatureContext.controllerKind} · ${activeTask.resultBundle.peltierSnapshot?.blockTempC?.toFixed(2) ?? '—'} °C`
                          : 'Ambient (Reserved)'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {activeTask.resultBundle.temperatureContext.enabled
                          ? `Monitor: ${activeTask.resultBundle.temperatureContext.monitor} · Calc: ${activeTask.resultBundle.peltierSnapshot?.predictedTempC?.toFixed(2) ?? '—'} °C`
                          : 'ActualTemp / CalcTemp ready'}
                      </Typography>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        Acquisition & Equations
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }} className="tabular-nums">
                        {activeTask.completedSamples}/{activeTask.totalSamples} samples · {activeTask.progress}%
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {activeTask.resultBundle.routedEquations.all.length} routed equation(s) ·{' '}
                        {activeTask.methodSnapshot.tableFormat.replicates} rep
                      </Typography>
                    </Paper>
                  </Box>

                  {/* 6-Table Results AG Grid */}
                  <TaskResultsTables
                    task={activeTask}
                    activeTable={activeResultTable}
                    selectedRowKey={selectedResultRowKey}
                    themeMode={themeMode}
                    onTableChange={setActiveResultTable}
                    onSelectRowKey={selectResultRow}
                  />

                  {/* Bidirectional Spectrum Chart + Peak Table */}
                  <TaskSpectrumAndPeaks
                    task={activeTask}
                    activeTable={activeResultTable}
                    selectedRowKey={selectedResultRowKey}
                    selectedPeakKey={selectedPeakKey}
                    themeMode={themeMode}
                    onSelectRowKey={selectResultRow}
                    onSelectPeakKey={selectPeak}
                  />
                </Stack>
              )}
            </Box>
          </Panel>

          {/* Right Context Dock: Execution Log & Equation Target Table Routing */}
          {rightDockOpen && (
            <>
              <ResizeHandle />
              <Panel panelRef={panels.right} groupResizeBehavior="preserve-pixel-size" defaultSize={300} minSize={245} maxSize={420}>
                <Box
                  sx={{
                    height: '100%',
                    bgcolor: 'var(--wb-surface)',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                  }}
                >
                  <Box sx={{ borderBottom: '1px solid var(--wb-rule-header)', bgcolor: 'var(--wb-subtle)', flexShrink: 0 }}>
                    <Tabs
                      variant="fullWidth"
                      value={rightDockTab}
                      onChange={(_, v: 'logs' | 'routing') => setRightDockTab(v)}
                      aria-label="Task inspector tabs"
                      sx={{
                        '& .MuiTab-root': {
                          minWidth: 0,
                          py: 0.5,
                          px: 1,
                          fontSize: typography.labelSm.fontSize,
                          textTransform: 'none',
                        },
                      }}
                    >
                      <Tab value="logs" label="Execution Log" />
                      <Tab
                        value="routing"
                        label={`Routing (${activeTask?.resultBundle.routedEquations.all.length ?? 0})`}
                      />
                    </Tabs>
                  </Box>

                  <Box sx={{ flex: 1, overflowY: 'auto', p: 'var(--wb-inset)' }}>
                    {!activeTask ? (
                      <Typography variant="body2" color="text.secondary">
                        Select a task to inspect execution logs.
                      </Typography>
                    ) : rightDockTab === 'logs' ? (
                      <Stack spacing={1.25}>
                        <Paper
                          variant="outlined"
                          sx={{ p: 1, bgcolor: 'var(--wb-subtle)', borderColor: 'var(--wb-rule)' }}
                        >
                          <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.5 }}>
                            <Activity size={14} style={{ color: 'var(--wb-accent)' }} aria-hidden="true" />
                            <Typography variant="caption" sx={{ fontWeight: 600 }}>
                              Instrument Snapshot
                            </Typography>
                          </Stack>
                          <Stack spacing={0.35} className="tabular-nums">
                            <Typography variant="caption" color="text.secondary">
                              Model: <strong style={{ color: 'var(--wb-text)' }}>{activeTask.instrumentSubType}</strong>
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Operator: <strong style={{ color: 'var(--wb-text)' }}>{activeTask.dto.createdBy}</strong>
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Lamps:{' '}
                              <strong style={{ color: 'var(--wb-text)' }}>
                                {activeTask.methodSnapshot.dataCollection.isUVLamp ? 'UV' : ''}
                                {activeTask.methodSnapshot.dataCollection.isUVLamp &&
                                activeTask.methodSnapshot.dataCollection.isVisibleLamp
                                  ? ' + '
                                  : ''}
                                {activeTask.methodSnapshot.dataCollection.isVisibleLamp ? 'Vis' : ''}
                              </strong>
                            </Typography>
                            {activeTask.resultBundle.peltierSnapshot && (
                              <Typography variant="caption" color="text.secondary">
                                Peltier ({activeTask.resultBundle.peltierSnapshot.controllerKind}):{' '}
                                <strong style={{ color: 'var(--wb-text)' }}>
                                  Block {activeTask.resultBundle.peltierSnapshot.blockTempC?.toFixed(2)} °C
                                  {activeTask.resultBundle.peltierSnapshot.predictedTempC !== null
                                    ? ` · Calc ${activeTask.resultBundle.peltierSnapshot.predictedTempC.toFixed(2)} °C`
                                    : ''}
                                </strong>
                              </Typography>
                            )}
                          </Stack>
                        </Paper>

                        <Stack spacing={0.75} aria-label="Execution records">
                          {activeTask.executionLogs.map((entry) => {
                            const dotClass =
                              entry.level === 'positive'
                                ? 'good'
                                : entry.level === 'negative'
                                  ? 'danger'
                                  : entry.level === 'caution'
                                    ? 'warning'
                                    : 'info';
                            return (
                              <Box
                                key={entry.id}
                                sx={{ pb: 0.75, overflowWrap: 'anywhere', '&:not(:last-child)': { borderBottom: '1px solid var(--wb-rule-subtle)' } }}
                              >
                                <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 0.25 }}>
                                  <Stack direction="row" spacing={0.6} sx={{ alignItems: 'center' }}>
                                    <Box component="i" className={`wb-dot ${dotClass}`} aria-hidden="true" />
                                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                                      {entry.stage}
                                    </Typography>
                                  </Stack>
                                  <Typography variant="caption" color="text.secondary" className="wb-mono">
                                    {entry.time}
                                  </Typography>
                                </Stack>
                                <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                                  {entry.message}
                                </Typography>
                              </Box>
                            );
                          })}
                        </Stack>
                      </Stack>
                    ) : (
                      <Stack spacing={0.75}>
                        {activeTask.resultBundle.routedEquations.all.length === 0 ? (
                          <Typography variant="body2" color="text.secondary">
                            No enabled equations routed for this task.
                          </Typography>
                        ) : (
                          activeTask.resultBundle.routedEquations.all.map((col) => (
                            <Paper
                              key={col.stepId}
                              variant="outlined"
                              onClick={() => setActiveResultTable(col.targetTable)}
                              sx={{
                                p: 1,
                                cursor: 'pointer',
                                borderColor:
                                  activeResultTable === col.targetTable
                                    ? 'var(--wb-selection-border)'
                                    : 'var(--wb-rule)',
                                bgcolor:
                                  activeResultTable === col.targetTable
                                    ? 'var(--wb-selection)'
                                    : 'var(--wb-surface)',
                              }}
                            >
                              <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 0.5 }}>
                                <Typography variant="caption" sx={{ fontWeight: 600 }} noWrap>
                                  {col.columnName}
                                </Typography>
                                <Box
                                  component="span"
                                  sx={{
                                    px: 0.6,
                                    py: 0.1,
                                    borderRadius: 'var(--wb-radius)',
                                    bgcolor: 'var(--wb-info-bg)',
                                    color: 'var(--wb-info)',
                                    fontSize: typography.badgeSm.fontSize,
                                    fontWeight: 600,
                                    flexShrink: 0,
                                  }}
                                >
                                  {col.targetTable}
                                </Box>
                              </Stack>
                              <Typography
                                variant="caption"
                                color="text.secondary"
                                className="wb-mono"
                                sx={{ display: 'block', mt: 0.4, overflowWrap: 'anywhere' }}
                              >
                                {col.formula}
                              </Typography>
                            </Paper>
                          ))
                        )}
                      </Stack>
                    )}
                  </Box>
                </Box>
              </Panel>
            </>
          )}
        </ResizeGroup>
      </Box>

      <RunTaskDialog
        open={runDialogOpen}
        onClose={() => setRunDialogOpen(false)}
        onStarted={(taskId) => selectTask(taskId)}
      />
    </Box>
  );
}
