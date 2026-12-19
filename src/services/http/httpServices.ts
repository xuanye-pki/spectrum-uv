import { dtoToMethodRecord, methodRecordToDto } from '@/adapters';
import {
  EnumMethodType,
  type DtoReport,
  type DtoReportTemplate,
  type MethodDetailDto,
  type PbDtoCalibration,
  type PbDtoMethodSettings,
  type PbDtoTask,
} from '@/contracts';
import {
  type InstrumentSubType,
  type MethodFolder,
  type MethodRecord,
  type MethodType,
  type ValidationIssue,
} from '@/schemas/methodSchema';
import {
  TOUCH_UI_ENDPOINTS,
  type IMethodService,
  type IReportService,
  type ITaskService,
  type LockMethodRequest,
  type MethodAuditDiffSummary,
  type MethodLibrarySnapshot,
  type MethodListQuery,
  type ReportQuery,
  type SaveReportTemplateRequest,
  type SaveTaskRequest,
  type ServiceMutationResult,
  type SignedTicket,
  type TaskListQuery,
} from '../contracts';
import { HttpClient } from './httpClient';

const METHOD_TYPE_TO_ENUM: Record<MethodType, EnumMethodType> = {
  ScanningQuant: EnumMethodType.ScanningQuant,
  WavelengthQuant: EnumMethodType.WavelengthQuant,
  TimeDrive: EnumMethodType.TimeDrive,
  Scan: EnumMethodType.Scan,
  WavelengthProgram: EnumMethodType.WavelengthProgram,
  ThermalDenaturation: EnumMethodType.ThermalDenaturation,
};

export class HttpMethodService implements IMethodService {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async listFoldersAndMethods(query?: MethodListQuery): Promise<MethodLibrarySnapshot> {
    const res = await this.http.get<Array<{ isFolder: boolean; folder?: { id: number; name: string }; method?: MethodDetailDto['methodInfo'] }>>(
      TOUCH_UI_ENDPOINTS.method.getFoldersAndMethods,
      {
        params: {
          name: query?.search ?? '',
          filterByFavorited: query?.onlyFavorited ? 1 : 0,
        },
      }
    );
    const folders: MethodFolder[] = [];
    const methods: MethodRecord[] = [];
    for (const item of res ?? []) {
      if (item.isFolder && item.folder) {
        folders.push({ id: `f_${item.folder.id}`, name: item.folder.name, parentId: null });
      } else if (item.method) {
        methods.push(
          dtoToMethodRecord({
            methodInfo: item.method,
            methodSettings: {},
            samples: [],
          })
        );
      }
    }
    return { folders, methods };
  }

  async getMethodDetail(id: number): Promise<MethodRecord | null> {
    const dto = await this.getMethodDetailDto(id);
    return dto ? dtoToMethodRecord(dto) : null;
  }

  async getMethodDetailDto(id: number): Promise<MethodDetailDto | null> {
    return this.http.get<MethodDetailDto>(TOUCH_UI_ENDPOINTS.method.queryMethodDetail, {
      params: { id },
    });
  }

  async getDefaultMethodSettings(
    instrumentSubType: InstrumentSubType,
    methodType: MethodType
  ): Promise<MethodRecord> {
    const res = await this.http.get<{ defaultSettings: PbDtoMethodSettings }>(
      TOUCH_UI_ENDPOINTS.method.getDefaultMethodSettings,
      {
        params: {
          instrumentType: 'UV',
          instrumentSubType,
          methodType: METHOD_TYPE_TO_ENUM[methodType],
        },
      }
    );
    return dtoToMethodRecord({
      methodInfo: {
        id: 0,
        name: `New_${methodType}`,
        description: '',
        methodType: METHOD_TYPE_TO_ENUM[methodType],
        instrumentType: 'UV',
        status: 3,
        createdAt: Date.now(),
        createdBy: '',
        updatedAt: Date.now(),
        updatedBy: '',
        ownerId: 0,
        ownerName: '',
        sopDocument: { name: '', path: '' },
        unlockCount: 0,
        fromType: 0,
        revision: 1,
        version: 1,
        isFavorited: false,
        instrumentSubType,
        createdByIdentity: '',
        updatedByIdentity: '',
      },
      methodSettings: res.defaultSettings ?? {},
      samples: [],
    });
  }

  async saveNewMethod(
    method: MethodRecord,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>> {
    const payload = methodRecordToDto(method);
    const saved = await this.http.post<MethodDetailDto>(
      TOUCH_UI_ENDPOINTS.method.saveNewMethod,
      payload,
      { signedTicket }
    );
    return { ok: true, data: dtoToMethodRecord(saved, { existing: method }) };
  }

  async updateMethod(
    method: MethodRecord,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>> {
    const payload = methodRecordToDto(method);
    await this.http.post(TOUCH_UI_ENDPOINTS.method.updateMethod, payload, { signedTicket });
    return { ok: true, data: { ...method, dirty: false, isNew: false } };
  }

  async deleteMethod(id: number, signedTicket?: SignedTicket): Promise<ServiceMutationResult> {
    await this.http.post(TOUCH_UI_ENDPOINTS.method.removeMethod, { id }, { signedTicket });
    return { ok: true };
  }

  async toggleFavorite(
    id: number,
    isFavorited: boolean
  ): Promise<ServiceMutationResult<MethodRecord>> {
    const form = new FormData();
    form.append('id', String(id));
    form.append('isFavorited', String(isFavorited));
    await this.http.post(TOUCH_UI_ENDPOINTS.method.updateFavorite, form);
    return { ok: true };
  }

  async lockESMethod(req: LockMethodRequest): Promise<ServiceMutationResult<MethodRecord>> {
    await this.http.post(
      TOUCH_UI_ENDPOINTS.method.lockESMethod,
      {
        id: req.methodId,
        revision: req.revision,
        comments: req.reason ? [{ auditCode: 'LOCK', comment: req.reason }] : undefined,
      },
      { signedTicket: req.signedTicket }
    );
    return { ok: true };
  }

  async getMethodAudit(methodId: number): Promise<MethodAuditDiffSummary | null> {
    const res = await this.http.get<{
      methodId: number;
      methodName: string;
      version: number;
      revision: number;
      updatedAt: number;
      updatedBy: string;
    }>(TOUCH_UI_ENDPOINTS.method.getMethodAudit, { params: { methodId, recursive: 0 } });
    return {
      methodId: res.methodId,
      methodName: res.methodName,
      version: res.version,
      revision: res.revision,
      updatedAt: new Date(res.updatedAt).toISOString(),
      updatedBy: res.updatedBy,
      entries: [],
    };
  }

  async exportMethod(id: number, signedTicket?: SignedTicket): Promise<Blob> {
    return this.http.get<Blob>(TOUCH_UI_ENDPOINTS.method.exportMethod, {
      params: { id },
      signedTicket,
      responseType: 'blob',
    });
  }

  async importMethod(
    fileName: string,
    payload?: string | Blob,
    _folderId?: string,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<MethodRecord>> {
    const form = new FormData();
    const blob = payload instanceof Blob ? payload : new Blob([payload ?? '']);
    form.append('file', blob, fileName);
    const res = await this.http.post<{ data?: MethodDetailDto }>(
      TOUCH_UI_ENDPOINTS.method.importMethod,
      form,
      { signedTicket }
    );
    return res.data
      ? { ok: true, data: dtoToMethodRecord(res.data) }
      : { ok: false, error: 'Import returned no method payload' };
  }

  async createFolder(
    name: string,
    parentId: string | null
  ): Promise<ServiceMutationResult<MethodFolder>> {
    const numericParent = parentId ? Number(parentId.replace(/\D/g, '')) || 0 : 0;
    const res = await this.http.post<{ id: number; name: string }>(
      TOUCH_UI_ENDPOINTS.folder.createFolder,
      { name, parentId: numericParent }
    );
    return {
      ok: true,
      data: { id: `f_${res.id}`, name: res.name, parentId },
    };
  }

  async renameFolder(folderId: string, name: string): Promise<ServiceMutationResult<MethodFolder>> {
    await this.http.post(TOUCH_UI_ENDPOINTS.folder.moveFolderTo, { id: folderId, name });
    return { ok: true, data: { id: folderId, name } };
  }

  async deleteFolder(folderId: string): Promise<ServiceMutationResult> {
    await this.http.post(TOUCH_UI_ENDPOINTS.folder.deleteFolder, { id: folderId });
    return { ok: true };
  }

  async moveFolder(
    folderId: string,
    targetParentId: string | null
  ): Promise<ServiceMutationResult<MethodFolder>> {
    await this.http.post(TOUCH_UI_ENDPOINTS.folder.moveFolderTo, {
      id: folderId,
      parentId: targetParentId,
    });
    return { ok: true };
  }

  async moveMethodToFolder(
    methodId: number,
    targetFolderId: string
  ): Promise<ServiceMutationResult> {
    await this.http.post(TOUCH_UI_ENDPOINTS.folder.moveItemTo, {
      itemId: methodId,
      targetFolderId,
    });
    return { ok: true };
  }
}

export class HttpTaskService implements ITaskService {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async listTasks(query?: TaskListQuery): Promise<PbDtoTask[]> {
    return this.http.get<PbDtoTask[]>(TOUCH_UI_ENDPOINTS.task.searchTasks, {
      params: { name: query?.search },
    });
  }

  async getTask(id: number): Promise<PbDtoTask | null> {
    return this.http.get<PbDtoTask>(TOUCH_UI_ENDPOINTS.task.getTask, { params: { id } });
  }

  async validateMethodForTask(
    method: MethodRecord
  ): Promise<{ valid: boolean; issues: ValidationIssue[] }> {
    const dto = methodRecordToDto(method, { filterDisabledSteps: true });
    const res = await this.http.post<{ valid?: boolean; issues?: ValidationIssue[] }>(
      TOUCH_UI_ENDPOINTS.task.validateSetting,
      dto
    );
    const issues = res.issues ?? [];
    return { valid: res.valid ?? issues.length === 0, issues };
  }

  async saveTask(req: SaveTaskRequest): Promise<ServiceMutationResult<PbDtoTask>> {
    const dto = methodRecordToDto(req.method, { filterDisabledSteps: true });
    const saved = await this.http.post<PbDtoTask>(
      TOUCH_UI_ENDPOINTS.task.saveTask,
      {
        name: req.name,
        description: req.description ?? req.method.description,
        fromMethodDetail: dto,
      },
      { signedTicket: req.signedTicket }
    );
    return { ok: true, data: saved };
  }

  async updateTaskStatus(
    id: number,
    status: PbDtoTask['status'],
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<PbDtoTask>> {
    const updated = await this.http.post<PbDtoTask>(
      TOUCH_UI_ENDPOINTS.task.updateTaskStatus,
      { id, newStatus: status },
      { signedTicket }
    );
    return { ok: true, data: updated };
  }

  async getCalibration(taskId: number): Promise<PbDtoCalibration | null> {
    return this.http.get<PbDtoCalibration>(TOUCH_UI_ENDPOINTS.task.getCalibration, {
      params: { id: taskId },
    });
  }

  async saveCalibration(
    calibration: PbDtoCalibration,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<PbDtoCalibration>> {
    const saved = await this.http.post<PbDtoCalibration>(
      TOUCH_UI_ENDPOINTS.task.saveCalibration,
      calibration,
      { signedTicket }
    );
    return { ok: true, data: saved };
  }
}

export class HttpReportService implements IReportService {
  private readonly http: HttpClient;

  constructor(http: HttpClient) {
    this.http = http;
  }

  async listReports(query?: ReportQuery): Promise<{ total: number; list: DtoReport[] }> {
    return this.http.get<{ total: number; list: DtoReport[] }>(
      TOUCH_UI_ENDPOINTS.report.queryReports,
      { params: { filter: query?.filter, limit: query?.limit, offset: query?.offset } }
    );
  }

  async downloadReport(id: number): Promise<Blob> {
    const url = TOUCH_UI_ENDPOINTS.report.downloadReport.replace(':id', String(id));
    return this.http.get<Blob>(url, { responseType: 'blob' });
  }

  async updateReportStatus(
    id: number,
    status: number,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<DtoReport>> {
    const url = TOUCH_UI_ENDPOINTS.report.updateReport.replace(':id', String(id));
    const data = await this.http.put<DtoReport>(url, { status }, { signedTicket });
    return { ok: true, data };
  }

  async deleteReport(id: number, signedTicket?: SignedTicket): Promise<ServiceMutationResult> {
    const url = TOUCH_UI_ENDPOINTS.report.deleteReport.replace(':id', String(id));
    await this.http.delete(url, { signedTicket });
    return { ok: true };
  }

  async listReportTemplates(
    query?: ReportQuery
  ): Promise<{ total: number; list: DtoReportTemplate[] }> {
    return this.http.get<{ total: number; list: DtoReportTemplate[] }>(
      TOUCH_UI_ENDPOINTS.report.queryReportTemplates,
      { params: { filter: query?.filter, limit: query?.limit, offset: query?.offset } }
    );
  }

  async saveReportTemplate(
    req: SaveReportTemplateRequest
  ): Promise<ServiceMutationResult<DtoReportTemplate>> {
    const res = await this.http.post<{ data: DtoReportTemplate }>(
      TOUCH_UI_ENDPOINTS.report.saveReportTemplate,
      {
        name: req.name,
        content: req.contentBase64,
        forceNew: Boolean(req.forceNew),
      },
      { signedTicket: req.signedTicket }
    );
    return { ok: true, data: res.data };
  }

  async deleteReportTemplate(
    id: number,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult> {
    const url = TOUCH_UI_ENDPOINTS.report.deleteReportTemplate.replace(':id', String(id));
    await this.http.delete(url, { signedTicket });
    return { ok: true };
  }

  async downloadReportTemplate(id: number): Promise<Blob> {
    const url = TOUCH_UI_ENDPOINTS.report.downloadReportTemplate.replace(':id', String(id));
    return this.http.get<Blob>(url, { responseType: 'blob' });
  }
}
