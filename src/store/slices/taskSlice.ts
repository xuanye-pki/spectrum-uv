import { EnumMethodType, EnumTaskStatus, type PbDtoTask } from '@/contracts';
import { i18n } from '@/i18n';
import type { InstrumentSubType, MethodRecord, MethodType } from '@/schemas/methodSchema';
import type { ProcessStep } from '@/schemas/processingSchema';
import { getWorkbenchServices, LocalInstrumentTelemetryService } from '@/services';
import { syncEquationColumns } from '@/utils/processingChain';
import {
  buildTaskExecutionResult,
  type ResultTableKey,
  type TaskResultBundle,
} from '@/utils/taskResults';
import { nowIsoTimestamp } from '@/utils/dateTime';
import { deepClone, INITIAL_METHODS, nowTimeStr } from '../seeds/methodSeeds';
import type { TaskExecutionLogEntry, TaskRunRecord, TaskSlice, WorkbenchSliceCreator } from '../types';
import { getValidationIssuesWithPendingDraft } from './processingSlice';

const METHOD_TYPE_TO_ENUM: Record<MethodType, EnumMethodType> = {
  ScanningQuant: EnumMethodType.ScanningQuant,
  WavelengthQuant: EnumMethodType.WavelengthQuant,
  TimeDrive: EnumMethodType.TimeDrive,
  Scan: EnumMethodType.Scan,
  WavelengthProgram: EnumMethodType.WavelengthProgram,
  ThermalDenaturation: EnumMethodType.ThermalDenaturation,
};

const activeTimers = new Map<number, ReturnType<typeof setTimeout>[]>();
const taskRunEpochs = new Map<number, number>();

function bumpTaskEpoch(taskId: number): number {
  const next = (taskRunEpochs.get(taskId) ?? 0) + 1;
  taskRunEpochs.set(taskId, next);
  return next;
}

function clearTaskTimers(taskId: number): void {
  const timers = activeTimers.get(taskId);
  if (timers) {
    timers.forEach((t) => clearTimeout(t));
    activeTimers.delete(taskId);
  }
}

function makeEquationStep(
  id: string,
  name: string,
  variableName: string,
  content: string,
  columnName: string,
  unit: string,
  decimalPlace = 3
): ProcessStep {
  return {
    id,
    type: 'Equation',
    name,
    enabled: true,
    params: {
      favoriteId: null,
      name,
      variableName,
      content,
      spectra: [],
      columnKey: `eq_${id}`,
      targetTable: 'SampleResult',
      equationResult: {
        columnName,
        unit,
        color: '#20242D',
        decimalSetting: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace },
      },
      condition: {
        condition: '',
        operator: '<>',
        value1: '',
        value2: '',
        trueAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: 'positive' },
        falseAction: { actionType: 'None', extra: '', applyToRow: false, fillColor: 'negative' },
      },
    },
  };
}

function createSeededTasks(): TaskRunRecord[] {
  const dnaBase = deepClone(INITIAL_METHODS.find((m) => m.id === 101) ?? INITIAL_METHODS[0]);
  dnaBase.tableFormat.replicates = 2;
  dnaBase.tableFormat.mode = 'Replicates';
  dnaBase.accessories.peltier = true;
  dnaBase.accessories.tempTarget = 25.0;
  dnaBase.accessories.settings.peltier.monitor = 'Block';
  dnaBase.accessories.settings.peltier.probe1 = true;
  dnaBase.accessories.settings.peltier.predicted = true;
  dnaBase.preProcessChain = [
    ...dnaBase.preProcessChain,
    {
      id: 'p_dna_peak',
      type: 'PeakTable',
      name: 'Peak Table',
      enabled: true,
      params: {
        ordinate: 'A',
        thresholdA: 0.15,
        thresholdT: 1,
        start: 200,
        end: 400,
        peaks: true,
        bases: true,
        displayType: 'TopX',
        topXPeaks: 6,
        actualDataPoint: false,
        abscissaDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 1 },
        ordinateDS: { mode: 'DecimalPlace', significantFigure: 4, decimalPlace: 4 },
      },
    },
  ];
  dnaBase.postProcessChain = [
    ...dnaBase.postProcessChain,
    makeEquationStep('p_std_260', 'Standard A260', 'Std_A260', 'Yval([Standard], 260)', 'Std_A260', 'A', 4),
    makeEquationStep('p_rep_260', 'Replicate A260', 'Rep_A260', 'Yval([Replicates], 260)', 'Rep_A260', 'A', 4),
    makeEquationStep('p_stdrep_260', 'Std Replicate A260', 'StdRep_A260', 'Yval([Standard Replicates], 260)', 'StdRep_A260', 'A', 4),
    makeEquationStep('p_cust_mean', 'Sample Mean A260', 'Mean_Sample_A260', 'Mean(Yval([Sample], 260))', 'Mean_Sample_A260', 'A', 4),
    makeEquationStep('p_stdcust_mean', 'Standard Mean A260', 'Mean_Std_A260', 'Mean(Yval([Standard], 260))', 'Mean_Std_A260', 'A', 4),
  ];
  syncEquationColumns(dnaBase);

  const tmBase = deepClone(INITIAL_METHODS.find((m) => m.id === 105) ?? INITIAL_METHODS[0]);
  tmBase.accessories.peltier = true;
  tmBase.accessories.tempTarget = 65.0;
  tmBase.accessories.settings.peltier.monitor = 'Probe 1';
  tmBase.accessories.settings.peltier.probe1 = true;
  tmBase.accessories.settings.peltier.predicted = true;

  const scanBase = deepClone(INITIAL_METHODS.find((m) => m.id === 103) ?? INITIAL_METHODS[0]);

  const buildSeed = (
    id: number,
    name: string,
    method: MethodRecord,
    status: EnumTaskStatus,
    createdIso: string,
    operator: string,
    logs: TaskExecutionLogEntry[]
  ): TaskRunRecord => {
    const bundle = buildTaskExecutionResult(method, { capturedAt: createdIso, rowStatus: 'Complete' });
    const ts = Date.parse(createdIso);
    const dto: PbDtoTask = {
      id,
      name,
      description: method.description,
      taskType: METHOD_TYPE_TO_ENUM[method.methodType],
      methodType: METHOD_TYPE_TO_ENUM[method.methodType],
      methodId: method.id,
      status,
      instrumentSubType: method.instrumentSubType,
      instrumentName: method.instrumentSubType,
      createdAt: ts,
      createdBy: operator,
      updatedAt: ts,
      updatedBy: operator,
      ownerId: 1,
      ownerName: operator,
      revision: 1,
      isFavorited: false,
    };

    return {
      id,
      dto,
      methodId: method.id,
      methodName: method.name,
      methodVersion: method.version,
      methodType: method.methodType,
      instrumentSubType: method.instrumentSubType,
      methodSnapshot: method,
      progress: 100,
      completedSamples: method.samples.length,
      totalSamples: method.samples.length,
      executionLogs: logs,
      resultBundle: bundle,
    };
  };

  return [
    buildSeed(
      4901,
      'DNA_Purity_Batch_20261218',
      dnaBase,
      EnumTaskStatus.Complete,
      '2026-12-18T09:18:22.000Z',
      'Dr. Lin',
      [
        { id: 'l1', time: '09:16:04', level: 'info', stage: 'Validation', message: 'Validated DNA_Purity_260_280 v1 (0 issues).' },
        { id: 'l2', time: '09:16:12', level: 'info', stage: 'AutoZero', message: 'AutoZero baseline acquired (200–400 nm, 100%T).' },
        { id: 'l3', time: '09:16:28', level: 'info', stage: 'Temperature', message: 'PTCK equilibrated at 25.00 °C (Monitor: Block, Probe 1 active).' },
        { id: 'l4', time: '09:18:14', level: 'info', stage: 'Acquisition', message: 'Acquired 7 samples × 2 replicates on Lambda 365+.' },
        { id: 'l5', time: '09:18:22', level: 'positive', stage: 'Complete', message: 'Dual processing chains finished; routed 6 equations across all result tables.' },
      ]
    ),
    buildSeed(
      4902,
      'Oligo_Tm_Ramp_Run_01',
      tmBase,
      EnumTaskStatus.Reviewed,
      '2026-12-17T14:40:10.000Z',
      'Liu_RD',
      [
        { id: 'l1', time: '14:22:00', level: 'info', stage: 'Validation', message: 'Validated Oligo_Tm_Ramp_260 v1 (0 issues).' },
        { id: 'l2', time: '14:22:30', level: 'info', stage: 'Temperature', message: 'PTCK ramp 25.0 → 95.0 °C at 1.0 °C/min (Monitor: Probe 1).' },
        { id: 'l3', time: '14:40:10', level: 'positive', stage: 'Reviewed', message: 'Task completed and signed as Reviewed by Liu_RD.' },
      ]
    ),
    buildSeed(
      4903,
      'Pharma_API_QC_Scan_04',
      scanBase,
      EnumTaskStatus.Approved,
      '2026-12-16T11:05:48.000Z',
      'QA_Chen',
      [
        { id: 'l1', time: '11:03:15', level: 'info', stage: 'Validation', message: 'Validated Pharma_API_UVScan v2 (Locked).' },
        { id: 'l2', time: '11:05:12', level: 'info', stage: 'Processing', message: 'Savitzky-Golay smooth (9 pts) and Peak Table (Top 5) completed.' },
        { id: 'l3', time: '11:05:48', level: 'positive', stage: 'Approved', message: 'Task released as Approved by QA_Chen.' },
      ]
    ),
  ];
}

function defaultRowKeyForTable(bundle: TaskResultBundle, table: ResultTableKey): string | null {
  if (table === 'SampleCustom' || table === 'StandardCustom') {
    const customRow = bundle.tables[table][0];
    return customRow?.linkedRowKey ?? bundle.orderedSpectrumKeys[0] ?? null;
  }
  const rows = bundle.tables[table];
  if (rows.length > 0) return rows[0].rowKey;
  return bundle.orderedSpectrumKeys[0] ?? null;
}

const INITIAL_TASKS = createSeededTasks();
const INITIAL_SELECTED_TASK = INITIAL_TASKS[0] ?? null;
const INITIAL_ROW_KEY = INITIAL_SELECTED_TASK
  ? defaultRowKeyForTable(INITIAL_SELECTED_TASK.resultBundle, 'SampleResult')
  : null;

function pushInstrumentTelemetryStatus(
  instrumentSubType: InstrumentSubType,
  status: string,
  peltierSnapshot: TaskResultBundle['peltierSnapshot']
): void {
  const telemetry = getWorkbenchServices().telemetry;
  const current = telemetry.getLatestRealTime();
  const next = {
    ...current,
    instrumentSubType,
    instrumentStatus: status,
    timestamp: nowIsoTimestamp(),
  };
  if (telemetry instanceof LocalInstrumentTelemetryService) {
    telemetry.emitRealTime(next);
    if (peltierSnapshot) {
      telemetry.emitPeltier(peltierSnapshot);
    }
  }
}

export const createTaskSlice: WorkbenchSliceCreator<TaskSlice> = (set, get) => ({
  tasks: INITIAL_TASKS,
  selectedTaskId: INITIAL_SELECTED_TASK?.id ?? null,
  activeResultTable: 'SampleResult',
  selectedResultRowKey: INITIAL_ROW_KEY,
  selectedPeakKey: null,
  taskSearch: '',
  taskStatusFilter: 'ALL',

  selectTask: (taskId) =>
    set((state) => {
      const target = state.tasks.find((t) => t.id === taskId) ?? null;
      if (!target) {
        return { selectedTaskId: null, selectedResultRowKey: null, selectedPeakKey: null };
      }
      const nextTable: ResultTableKey =
        target.resultBundle.tables[state.activeResultTable].length > 0
          ? state.activeResultTable
          : 'SampleResult';
      return {
        selectedTaskId: target.id,
        activeResultTable: nextTable,
        selectedResultRowKey: defaultRowKeyForTable(target.resultBundle, nextTable),
        selectedPeakKey: null,
      };
    }),

  setActiveResultTable: (table) =>
    set((state) => {
      const activeTask = state.tasks.find((t) => t.id === state.selectedTaskId) ?? null;
      if (!activeTask) return { activeResultTable: table, selectedPeakKey: null };
      const bundle = activeTask.resultBundle;
      let nextRowKey = state.selectedResultRowKey;
      if (table !== 'SampleCustom' && table !== 'StandardCustom') {
        const rows = bundle.tables[table];
        if (rows.length > 0 && !rows.some((r) => r.rowKey === nextRowKey)) {
          nextRowKey = rows[0].rowKey;
        }
      }
      return {
        activeResultTable: table,
        selectedResultRowKey: nextRowKey,
        selectedPeakKey: null,
      };
    }),

  selectResultRow: (rowKey) => set({ selectedResultRowKey: rowKey, selectedPeakKey: null }),

  selectPeak: (peakKey) => set({ selectedPeakKey: peakKey }),

  setTaskSearch: (taskSearch) => set({ taskSearch }),

  setTaskStatusFilter: (taskStatusFilter) => set({ taskStatusFilter }),

  runMethodAsTask: async (methodId, options = {}) => {
    const state = get();
    if (state.selfCheckRunning) {
      return { ok: false, error: i18n.t('tasks:store.errors.selfCheckRunning') };
    }
    if (state.instrumentStateUnknown) {
      return {
        ok: false,
        error: i18n.t('tasks:store.errors.instrumentUnverified'),
      };
    }
    const initialConnectedId = state.connectedInstrumentId;
    const initialSessionId = state.connectionSessionId;
    const sourceMethod = state.methods.find((m) => m.id === methodId);
    if (!sourceMethod) {
      return { ok: false, error: i18n.t('tasks:store.errors.methodNotFound') };
    }

    const pendingIssues = getValidationIssuesWithPendingDraft(
      sourceMethod,
      state.referenceSpectra,
      state.equationVarDrafts
    );
    const taskService = getWorkbenchServices().tasks;
    const serviceValidation = await taskService.validateMethodForTask(sourceMethod);
    const totalIssues = Math.max(pendingIssues.length, serviceValidation.issues.length);

    if (!serviceValidation.valid || pendingIssues.length > 0) {
      return {
        ok: false,
        error: i18n.t('tasks:store.errors.validationFailed', { count: totalIssues }),
      };
    }

    const checkInterlock = (stage: string): string | null => {
      const latest = get();
      if (latest.selfCheckRunning) {
        return i18n.t('tasks:store.errors.selfCheckRunning');
      }
      if (latest.instrumentStateUnknown) {
        return i18n.t('tasks:store.errors.instrumentUnverified');
      }
      if (
        initialConnectedId &&
        (latest.connectedInstrumentId !== initialConnectedId ||
          latest.connectionSessionId !== initialSessionId)
      ) {
        return i18n.t('tasks:store.errors.connectionChanged', { stage });
      }
      return null;
    };

    const postValidationError = checkInterlock(i18n.t('tasks:store.stages.methodValidation'));
    if (postValidationError) {
      return { ok: false, error: postValidationError };
    }

    const snapshot = deepClone(sourceMethod);
    syncEquationColumns(snapshot);
    const timestampTag = nowTimeStr().replace(/:/g, '');
    const desiredName = options.taskName?.trim() || `${snapshot.name}_Run_${timestampTag}`;
    const saved = await taskService.saveTask({
      name: desiredName,
      description: snapshot.description,
      method: snapshot,
    });
    if (!saved.ok || !saved.data) {
      return { ok: false, error: saved.error ?? i18n.t('tasks:store.errors.createFailed') };
    }

    // Re-verify interlocks after async saveTask() before transitioning from Pending -> InProgress/Complete.
    const postSaveError = checkInterlock(i18n.t('tasks:store.stages.taskCreation'));
    if (postSaveError) {
      try {
        await taskService.updateTaskStatus(saved.data.id, EnumTaskStatus.Aborted);
      } catch {
        // Best-effort abort of pending task
      }
      return { ok: false, error: postSaveError };
    }

    const dto = saved.data;
    const resultBundle = buildTaskExecutionResult(snapshot, {
      referenceSpectra: state.referenceSpectra,
      capturedAt: nowIsoTimestamp(),
      rowStatus: 'Complete',
    });

    const initialLogs: TaskExecutionLogEntry[] = [
      {
        id: `log_${dto.id}_1`,
        time: nowTimeStr(),
        level: 'info',
        stage: i18n.t('tasks:store.stages.validation'),
        message: i18n.t('tasks:store.logs.validated', { name: snapshot.name, version: snapshot.version }),
      },
      {
        id: `log_${dto.id}_2`,
        time: nowTimeStr(),
        level: 'info',
        stage: i18n.t('tasks:store.stages.autoZero'),
        message: i18n.t('tasks:store.logs.baselineInitialized', { instrument: snapshot.instrumentSubType }),
      },
    ];
    if (resultBundle.temperatureContext.enabled) {
      initialLogs.push({
        id: `log_${dto.id}_temp`,
        time: nowTimeStr(),
        level: 'info',
        stage: i18n.t('tasks:store.stages.temperature'),
        message: i18n.t('tasks:store.logs.peltierTargeting', {
          kind: resultBundle.temperatureContext.controllerKind,
          temp: resultBundle.temperatureContext.targetTempC ?? 25,
          monitor: resultBundle.temperatureContext.monitor,
        }),
      });
    }

    const isImmediate = options.immediate === true;
    const targetStatus = isImmediate ? EnumTaskStatus.Complete : EnumTaskStatus.InProgress;
    let transitioned: { ok: boolean; data?: PbDtoTask; error?: string };
    try {
      transitioned = await taskService.updateTaskStatus(dto.id, targetStatus);
    } catch (err) {
      try {
        await taskService.updateTaskStatus(dto.id, EnumTaskStatus.Aborted);
      } catch {
        // Best-effort abort of pending task
      }
      return {
        ok: false,
        error: err instanceof Error ? err.message : i18n.t('tasks:store.errors.startFailed'),
      };
    }

    if (
      !transitioned.ok ||
      !transitioned.data ||
      transitioned.data.id !== dto.id ||
      transitioned.data.status !== targetStatus
    ) {
      try {
        await taskService.updateTaskStatus(dto.id, EnumTaskStatus.Aborted);
      } catch {
        // Best-effort abort of pending task
      }
      return {
        ok: false,
        error: transitioned.error ?? i18n.t('tasks:store.errors.startRejected'),
      };
    }

    const postStartError = checkInterlock(i18n.t('tasks:store.stages.taskStartup'));
    if (postStartError) {
      try {
        await taskService.updateTaskStatus(dto.id, EnumTaskStatus.Aborted);
      } catch {
        // Best-effort abort
      }
      return { ok: false, error: postStartError };
    }
    const finalDto: PbDtoTask = transitioned.data;

    if (isImmediate) {
      initialLogs.push({
        id: `log_${dto.id}_done`,
        time: nowTimeStr(),
        level: 'positive',
        stage: i18n.t('tasks:store.stages.complete'),
        message: i18n.t('tasks:store.logs.acquiredImmediate', {
          samples: snapshot.samples.length,
          equations: resultBundle.routedEquations.all.length,
        }),
      });
    }

    const record: TaskRunRecord = {
      id: finalDto.id,
      dto: finalDto,
      methodId: snapshot.id,
      methodName: snapshot.name,
      methodVersion: snapshot.version,
      methodType: snapshot.methodType,
      instrumentSubType: snapshot.instrumentSubType,
      methodSnapshot: snapshot,
      progress: isImmediate ? 100 : 28,
      completedSamples: isImmediate ? snapshot.samples.length : Math.min(1, snapshot.samples.length),
      totalSamples: snapshot.samples.length,
      executionLogs: initialLogs,
      resultBundle,
    };

    const nextRowKey = defaultRowKeyForTable(resultBundle, 'SampleResult');
    set((prev) => ({
      tasks: [record, ...prev.tasks],
      selectedTaskId: record.id,
      activeResultTable: 'SampleResult',
      selectedResultRowKey: nextRowKey,
      selectedPeakKey: null,
      instrumentTelemetry: {
        ...prev.instrumentTelemetry,
        instrumentSubType: snapshot.instrumentSubType,
        instrumentStatus: isImmediate ? 'Ready' : 'Acquiring',
        timestamp: nowIsoTimestamp(),
      },
      peltierTelemetry: resultBundle.peltierSnapshot ?? prev.peltierTelemetry,
    }));

    pushInstrumentTelemetryStatus(
      snapshot.instrumentSubType,
      isImmediate ? 'Ready' : 'Acquiring',
      resultBundle.peltierSnapshot
    );

    get().addAuditLog(
      'RUN_TASK',
      record.dto.name,
      `Started from ${snapshot.name} v${snapshot.version} on ${snapshot.instrumentSubType} (${snapshot.samples.length} samples)`
    );

    if (!isImmediate) {
      const runEpoch = bumpTaskEpoch(record.id);
      const midSamples = Math.max(1, Math.ceil(snapshot.samples.length / 2));
      const t1 = setTimeout(() => {
        if (taskRunEpochs.get(record.id) !== runEpoch) return;
        set((prev) => ({
          tasks: prev.tasks.map((task) =>
            task.id === record.id && task.dto.status === EnumTaskStatus.InProgress
              ? {
                  ...task,
                  progress: 68,
                  completedSamples: midSamples,
                  executionLogs: [
                    ...task.executionLogs,
                    {
                      id: `log_${record.id}_mid`,
                      time: nowTimeStr(),
                      level: 'info',
                      stage: i18n.t('tasks:store.stages.acquisition'),
                      message: i18n.t('tasks:store.logs.acquiringProgress', {
                        completed: midSamples,
                        total: snapshot.samples.length,
                      }),
                    },
                  ],
                }
              : task
          ),
        }));
      }, 150);

      const t2 = setTimeout(() => {
        void (async () => {
          const current = get().tasks.find((t) => t.id === record.id);
          if (
            !current ||
            current.dto.status !== EnumTaskStatus.InProgress ||
            taskRunEpochs.get(record.id) !== runEpoch
          ) {
            clearTaskTimers(record.id);
            return;
          }
          let updated: { ok: boolean; data?: PbDtoTask; error?: string };
          try {
            updated = await getWorkbenchServices().tasks.updateTaskStatus(
              record.id,
              EnumTaskStatus.Complete
            );
          } catch (err) {
            updated = {
              ok: false,
              error: err instanceof Error ? err.message : i18n.t('tasks:store.errors.finalizeFailed'),
            };
          }
          // Re-verify epoch and current status after async Complete returns so an aborted
          // task can never be resurrected as Complete by a late response (R10 P1-01).
          const latestTask = get().tasks.find((t) => t.id === record.id);
          if (
            !latestTask ||
            latestTask.dto.status !== EnumTaskStatus.InProgress ||
            taskRunEpochs.get(record.id) !== runEpoch
          ) {
            clearTaskTimers(record.id);
            return;
          }
          if (
            !updated.ok ||
            !updated.data ||
            updated.data.id !== record.id ||
            updated.data.status !== EnumTaskStatus.Complete
          ) {
            const errMsg = updated.error ?? i18n.t('tasks:store.errors.finalizeFailed');
            set((prev) => ({
              tasks: prev.tasks.map((task) =>
                task.id === record.id
                  ? {
                      ...task,
                      executionLogs: [
                        ...task.executionLogs,
                        {
                          id: `log_${record.id}_err`,
                          time: nowTimeStr(),
                          level: 'negative',
                          stage: i18n.t('tasks:store.stages.completionError'),
                          message: errMsg,
                        },
                      ],
                    }
                  : task
              ),
            }));
            get().notify(errMsg, 'error');
            clearTaskTimers(record.id);
            return;
          }
          const completedDto = updated.data;
          set((prev) => ({
            tasks: prev.tasks.map((task) =>
              task.id === record.id
                ? {
                    ...task,
                    dto: completedDto,
                    progress: 100,
                    completedSamples: task.totalSamples,
                    executionLogs: [
                      ...task.executionLogs,
                      {
                        id: `log_${record.id}_done`,
                        time: nowTimeStr(),
                        level: 'positive',
                        stage: i18n.t('tasks:store.stages.complete'),
                        message: i18n.t('tasks:store.logs.acquisitionComplete', {
                          completed: task.totalSamples,
                          total: task.totalSamples,
                          equations: task.resultBundle.routedEquations.all.length,
                        }),
                      },
                    ],
                  }
                : task
            ),
            instrumentTelemetry: {
              ...prev.instrumentTelemetry,
              instrumentStatus: 'Ready',
              timestamp: nowIsoTimestamp(),
            },
          }));
          pushInstrumentTelemetryStatus(snapshot.instrumentSubType, 'Ready', resultBundle.peltierSnapshot);
          clearTaskTimers(record.id);
        })();
      }, 340);

      activeTimers.set(record.id, [t1, t2]);
    }

    return { ok: true, taskId: record.id };
  },

  abortTask: async (taskId) => {
    const target = get().tasks.find((t) => t.id === taskId);
    if (!target || target.dto.status !== EnumTaskStatus.InProgress) return false;
    let res: { ok: boolean; data?: PbDtoTask; error?: string };
    try {
      res = await getWorkbenchServices().tasks.updateTaskStatus(taskId, EnumTaskStatus.Aborted);
    } catch (err) {
      const msg = err instanceof Error ? err.message : i18n.t('tasks:store.errors.abortFailed');
      get().notify(msg, 'error');
      return false;
    }
    if (!res.ok || !res.data || res.data.id !== taskId || res.data.status !== EnumTaskStatus.Aborted) {
      get().notify(res.error ?? i18n.t('tasks:store.errors.abortRejected'), 'error');
      return false;
    }
    clearTaskTimers(taskId);
    bumpTaskEpoch(taskId);
    const nextDto = res.data;
    set((prev) => ({
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              dto: nextDto,
              executionLogs: [
                ...task.executionLogs,
                {
                  id: `log_${taskId}_abort`,
                  time: nowTimeStr(),
                  level: 'negative',
                  stage: i18n.t('tasks:store.stages.aborted'),
                  message: i18n.t('tasks:store.logs.abortedByOperator'),
                },
              ],
            }
          : task
      ),
      instrumentTelemetry: prev.instrumentStateUnknown
        ? prev.instrumentTelemetry
        : {
            ...prev.instrumentTelemetry,
            instrumentStatus: 'Ready',
            timestamp: nowIsoTimestamp(),
          },
    }));
    if (!get().instrumentStateUnknown) {
      pushInstrumentTelemetryStatus(target.instrumentSubType, 'Ready', target.resultBundle.peltierSnapshot);
    }
    get().addAuditLog('ABORT_TASK', target.dto.name, 'Task aborted by operator');
    return true;
  },

  updateTaskLifecycleStatus: async (taskId, status) => {
    const target = get().tasks.find((t) => t.id === taskId);
    if (!target) return false;
    let res: { ok: boolean; data?: PbDtoTask; error?: string };
    try {
      res = await getWorkbenchServices().tasks.updateTaskStatus(taskId, status);
    } catch (err) {
      const msg = err instanceof Error ? err.message : i18n.t('tasks:store.errors.statusUpdateFailed');
      get().notify(msg, 'error');
      return false;
    }
    if (!res.ok || !res.data || res.data.id !== taskId || res.data.status !== status) {
      get().notify(res.error ?? i18n.t('tasks:store.errors.statusUpdateRejected'), 'error');
      return false;
    }
    const nextDto = res.data;
    const statusLabel =
      status === EnumTaskStatus.Approved
        ? i18n.t('tasks:store.stages.approved')
        : i18n.t('tasks:store.stages.reviewed');
    set((prev) => ({
      tasks: prev.tasks.map((task) =>
        task.id === taskId
          ? {
              ...task,
              dto: nextDto,
              executionLogs: [
                ...task.executionLogs,
                {
                  id: `log_${taskId}_${statusLabel.toLowerCase()}`,
                  time: nowTimeStr(),
                  level: 'positive',
                  stage: statusLabel,
                  message: i18n.t('tasks:store.logs.markedAsStatus', { status: statusLabel }),
                },
              ],
            }
          : task
      ),
    }));
    get().addAuditLog(
      status === EnumTaskStatus.Approved ? 'APPROVE_TASK' : 'REVIEW_TASK',
      target.dto.name,
      `Updated task status to ${statusLabel}`
    );
    return true;
  },
});
