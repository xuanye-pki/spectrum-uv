import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  const { t } = useTranslation(['tasks', 'common']);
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
    ? t('tasks:workspace.blockSelfCheck')
    : instrumentStateUnknown
      ? t('tasks:workspace.blockUnverified')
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
          <PanelToggle side="left" name={t('tasks:workspace.panelLeftName')} open={panels.leftOpen} onToggle={panels.toggleLeft} />
          <Typography variant="h2" noWrap sx={{ fontSize: 16 }}>
            {t('tasks:workspace.title')}
          </Typography>
          <span className="wb-pill tabular-nums">{t('tasks:workspace.taskCount', { count: tasks.length })}</span>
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
              {t('tasks:workspace.openMethod')}
            </Button>
          )}

          {isRunning && activeTask && (
            <Button
              variant="outlined"
              color="error"
              startIcon={<Square size={13} />}
              onClick={() => {
                void abortTask(activeTask.id).then((ok) => {
                  if (ok) notify(t('tasks:workspace.abortedToast', { name: activeTask.dto.name }), 'warning');
                });
              }}
            >
              {t('tasks:workspace.abortTask')}
            </Button>
          )}

          {canReview && activeTask && (
            <Button
              variant="outlined"
              color="inherit"
              startIcon={<CheckCircle2 size={13} />}
              onClick={() => {
                void updateTaskLifecycleStatus(activeTask.id, EnumTaskStatus.Reviewed).then((ok) => {
                  if (ok) notify(t('tasks:workspace.reviewedToast', { name: activeTask.dto.name }), 'success');
                });
              }}
            >
              {t('tasks:workspace.review')}
            </Button>
          )}

          {canApprove && activeTask && (
            <Button
              variant="outlined"
              color="success"
              startIcon={<ShieldCheck size={13} />}
              onClick={() => {
                void updateTaskLifecycleStatus(activeTask.id, EnumTaskStatus.Approved).then((ok) => {
                  if (ok) notify(t('tasks:workspace.approvedToast', { name: activeTask.dto.name }), 'success');
                });
              }}
            >
              {t('tasks:workspace.approve')}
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
                {t('tasks:workspace.runMethod')}
              </Button>
            </span>
          </Tooltip>

          <PanelToggle side="right" name={t('tasks:workspace.panelRightName')} open={rightDockOpen} onToggle={() => setRightDockOpen(!rightDockOpen)} />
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
                    <Typography variant="h3">{t('tasks:workspace.queueTitle')}</Typography>
                    <span className="wb-pill tabular-nums">{filteredTasks.length}</span>
                  </Box>

                  <Stack spacing={1} sx={{ p: 'var(--wb-inset)', borderBottom: '1px solid var(--wb-rule-subtle)' }}>
                    <FormInput
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      ariaLabel={t('tasks:workspace.searchAriaLabel')}
                      placeholder={t('tasks:workspace.searchPlaceholder')}
                      startIcon={<Search size={14} aria-hidden="true" />}
                    />
                    <FormSelect<'ALL' | EnumTaskStatus>
                      value={taskStatusFilter}
                      ariaLabel={t('tasks:workspace.statusFilterAriaLabel')}
                      onChange={(val) => {
                        setTaskStatusFilter(val === 'ALL' ? 'ALL' : (Number(val) as EnumTaskStatus));
                      }}
                    >
                      <MenuItem value="ALL">{t('tasks:workspace.allStatuses')}</MenuItem>
                      <MenuItem value={EnumTaskStatus.InProgress}>{t('common:taskStatus.InProgress')}</MenuItem>
                      <MenuItem value={EnumTaskStatus.Complete}>{t('common:taskStatus.Complete')}</MenuItem>
                      <MenuItem value={EnumTaskStatus.Reviewed}>{t('common:taskStatus.Reviewed')}</MenuItem>
                      <MenuItem value={EnumTaskStatus.Approved}>{t('common:taskStatus.Approved')}</MenuItem>
                      <MenuItem value={EnumTaskStatus.Aborted}>{t('common:taskStatus.Aborted')}</MenuItem>
                    </FormSelect>
                  </Stack>

                  <Box sx={{ flex: 1, overflowY: 'auto', p: 0.75 }}>
                    {filteredTasks.length === 0 ? (
                      <Box sx={{ p: 2, textAlign: 'center' }}>
                        <Typography variant="body2" color="text.secondary">
                          {t('tasks:workspace.noMatchingTasks')}
                        </Typography>
                      </Box>
                    ) : (
                      <List dense disablePadding aria-label={t('tasks:workspace.tasksListAriaLabel')}>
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
                                  {t('tasks:workspace.samplesProgress', { completed: task.completedSamples, total: task.totalSamples })}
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
                    {t('tasks:workspace.noTaskSelected')}
                  </Typography>
                  <Button variant="contained" startIcon={<Play size={14} />} onClick={() => setRunDialogOpen(true)}>
                    {t('tasks:workspace.runMethod')}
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
                        {t('tasks:workspace.summary.taskAndMethod')}
                      </Typography>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, mt: 0.25 }}>
                        {activeTask.dto.name}
                      </Typography>
                      <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
                        <TaskStatusBadge status={activeTask.dto.status} />
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {t('tasks:workspace.summary.methodVersion', { name: activeTask.methodName, version: activeTask.methodVersion })}
                        </Typography>
                      </Stack>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {t('tasks:workspace.summary.instrumentAndOptics')}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }}>
                        {activeTask.instrumentSubType}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {t('tasks:workspace.summary.slitSummary', {
                          range: activeTask.resultBundle.isDiscrete
                            ? `${activeTask.resultBundle.wavelengths.join(', ')} nm`
                            : `${activeTask.methodSnapshot.dataCollection.start}–${activeTask.methodSnapshot.dataCollection.end} nm`,
                          slitWidth: activeTask.methodSnapshot.dataCollection.slitWidth,
                        })}
                      </Typography>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {t('tasks:workspace.summary.temperatureProbe')}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }} className="tabular-nums">
                        {activeTask.resultBundle.temperatureContext.enabled
                          ? `${activeTask.resultBundle.temperatureContext.controllerKind} · ${activeTask.resultBundle.peltierSnapshot?.blockTempC?.toFixed(2) ?? '—'} °C`
                          : t('tasks:workspace.summary.ambientReserved')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {activeTask.resultBundle.temperatureContext.enabled
                          ? t('tasks:workspace.summary.tempMonitorCalc', {
                              monitor: activeTask.resultBundle.temperatureContext.monitor,
                              calc: activeTask.resultBundle.peltierSnapshot?.predictedTempC?.toFixed(2) ?? '—',
                            })
                          : t('tasks:workspace.summary.tempColumnsReady')}
                      </Typography>
                    </Paper>

                    <Paper variant="outlined" sx={{ p: 1.25, borderColor: 'var(--wb-rule)', bgcolor: 'var(--wb-surface)' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
                        {t('tasks:workspace.summary.acquisitionAndEquations')}
                      </Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600, mt: 0.25 }} className="tabular-nums">
                        {t('tasks:workspace.summary.samplesPercent', {
                          completed: activeTask.completedSamples,
                          total: activeTask.totalSamples,
                          progress: activeTask.progress,
                        })}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" className="tabular-nums">
                        {t('tasks:workspace.summary.routedEquationsSummary', {
                          count: activeTask.resultBundle.routedEquations.all.length,
                          replicates: activeTask.methodSnapshot.tableFormat.replicates,
                        })}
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
                      aria-label={t('tasks:workspace.dock.tabsAriaLabel')}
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
                      <Tab value="logs" label={t('tasks:workspace.dock.executionLog')} />
                      <Tab
                        value="routing"
                        label={t('tasks:workspace.dock.routingTab', { count: activeTask?.resultBundle.routedEquations.all.length ?? 0 })}
                      />
                    </Tabs>
                  </Box>

                  <Box sx={{ flex: 1, overflowY: 'auto', p: 'var(--wb-inset)' }}>
                    {!activeTask ? (
                      <Typography variant="body2" color="text.secondary">
                        {t('tasks:workspace.dock.selectTaskPrompt')}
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
                              {t('tasks:workspace.dock.instrumentSnapshot')}
                            </Typography>
                          </Stack>
                          <Stack spacing={0.35} className="tabular-nums">
                            <Typography variant="caption" color="text.secondary">
                              {t('tasks:workspace.dock.modelLabel')} <strong style={{ color: 'var(--wb-text)' }}>{activeTask.instrumentSubType}</strong>
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {t('tasks:workspace.dock.operatorLabel')} <strong style={{ color: 'var(--wb-text)' }}>{activeTask.dto.createdBy}</strong>
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {t('tasks:workspace.dock.lampsLabel')}{' '}
                              <strong style={{ color: 'var(--wb-text)' }}>
                                {activeTask.methodSnapshot.dataCollection.isUVLamp ? t('tasks:workspace.dock.lampUV') : ''}
                                {activeTask.methodSnapshot.dataCollection.isUVLamp &&
                                activeTask.methodSnapshot.dataCollection.isVisibleLamp
                                  ? ' + '
                                  : ''}
                                {activeTask.methodSnapshot.dataCollection.isVisibleLamp ? t('tasks:workspace.dock.lampVis') : ''}
                              </strong>
                            </Typography>
                            {activeTask.resultBundle.peltierSnapshot && (
                              <Typography variant="caption" color="text.secondary">
                                {t('tasks:workspace.dock.peltierLabel', { kind: activeTask.resultBundle.peltierSnapshot.controllerKind })}{' '}
                                <strong style={{ color: 'var(--wb-text)' }}>
                                  {t('tasks:workspace.dock.peltierBlock', { temp: activeTask.resultBundle.peltierSnapshot.blockTempC?.toFixed(2) ?? '—' })}
                                  {activeTask.resultBundle.peltierSnapshot.predictedTempC !== null
                                    ? t('tasks:workspace.dock.peltierCalcSuffix', { temp: activeTask.resultBundle.peltierSnapshot.predictedTempC.toFixed(2) })
                                    : ''}
                                </strong>
                              </Typography>
                            )}
                          </Stack>
                        </Paper>

                        <Stack spacing={0.75} aria-label={t('tasks:workspace.dock.executionRecordsAriaLabel')}>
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
                            {t('tasks:workspace.dock.noRoutedEquations')}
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
