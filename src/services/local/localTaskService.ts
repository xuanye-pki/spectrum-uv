import { methodRecordToDto } from '@/adapters';
import { EnumMethodType, EnumTaskStatus, type PbDtoCalibration, type PbDtoTask } from '@/contracts';
import { validateMethodRecord, type MethodType, type ValidationIssue } from '@/schemas/methodSchema';
import { deepClone } from '@/store/seeds/methodSeeds';
import type {
  ITaskService,
  SaveTaskRequest,
  ServiceMutationResult,
  TaskListQuery,
} from '../contracts';

const METHOD_TYPE_TO_ENUM: Record<MethodType, EnumMethodType> = {
  ScanningQuant: EnumMethodType.ScanningQuant,
  WavelengthQuant: EnumMethodType.WavelengthQuant,
  TimeDrive: EnumMethodType.TimeDrive,
  Scan: EnumMethodType.Scan,
  WavelengthProgram: EnumMethodType.WavelengthProgram,
  ThermalDenaturation: EnumMethodType.ThermalDenaturation,
};

export class LocalTaskService implements ITaskService {
  private tasks: PbDtoTask[] = [];
  private calibrations = new Map<number, PbDtoCalibration>();
  private nextId = 5001;

  async listTasks(query?: TaskListQuery): Promise<PbDtoTask[]> {
    let list = this.tasks;
    if (query?.methodType && query.methodType !== 'ALL') {
      const targetEnum = METHOD_TYPE_TO_ENUM[query.methodType];
      list = list.filter((t) => t.methodType === targetEnum);
    }
    if (query?.search?.trim()) {
      const needle = query.search.trim().toLowerCase();
      list = list.filter(
        (t) =>
          t.name.toLowerCase().includes(needle) ||
          (t.description ?? '').toLowerCase().includes(needle)
      );
    }
    return deepClone(list);
  }

  async getTask(id: number): Promise<PbDtoTask | null> {
    const found = this.tasks.find((t) => t.id === id);
    return found ? deepClone(found) : null;
  }

  async validateMethodForTask(
    method: SaveTaskRequest['method']
  ): Promise<{ valid: boolean; issues: ValidationIssue[] }> {
    const issues = validateMethodRecord(method);
    return { valid: issues.length === 0, issues };
  }

  async saveTask(req: SaveTaskRequest): Promise<ServiceMutationResult<PbDtoTask>> {
    const dto = methodRecordToDto(req.method);
    const now = Date.now();
    const created: PbDtoTask = {
      id: this.nextId++,
      name: req.name.trim() || `${req.method.name}_Task`,
      description: req.description ?? req.method.description,
      taskType: dto.methodInfo.methodType,
      methodType: dto.methodInfo.methodType,
      methodId: req.method.id,
      status: EnumTaskStatus.InProgress,
      instrumentSubType: req.method.instrumentSubType,
      instrumentName: req.method.instrumentSubType,
      createdAt: now,
      createdBy: req.method.updatedBy,
      updatedAt: now,
      updatedBy: req.method.updatedBy,
      ownerId: 1,
      ownerName: req.method.updatedBy,
      revision: 1,
      isFavorited: false,
    };
    this.tasks = [created, ...this.tasks];
    return { ok: true, data: deepClone(created) };
  }

  async updateTaskStatus(
    id: number,
    status: PbDtoTask['status']
  ): Promise<ServiceMutationResult<PbDtoTask>> {
    const idx = this.tasks.findIndex((t) => t.id === id);
    if (idx === -1) return { ok: false, error: 'Task not found' };
    this.tasks[idx] = { ...this.tasks[idx], status, updatedAt: Date.now() };
    return { ok: true, data: deepClone(this.tasks[idx]) };
  }

  async getCalibration(taskId: number): Promise<PbDtoCalibration | null> {
    const cal = this.calibrations.get(taskId);
    return cal ? deepClone(cal) : null;
  }

  async saveCalibration(
    calibration: PbDtoCalibration
  ): Promise<ServiceMutationResult<PbDtoCalibration>> {
    const copy = deepClone(calibration);
    this.calibrations.set(copy.taskId, copy);
    return { ok: true, data: deepClone(copy) };
  }
}
