import { EnumFromType, type DtoReport, type DtoReportTemplate } from '@/contracts';
import { deepClone } from '@/store/seeds/methodSeeds';
import type {
  IReportService,
  ReportQuery,
  SaveReportTemplateRequest,
  ServiceMutationResult,
} from '../contracts';

const INITIAL_TEMPLATES: DtoReportTemplate[] = [
  {
    id: 1,
    name: 'Standard_Quant_Report_v2',
    checksum: 'local-sha256-quant-v2',
    revision: 2,
    status: 1,
    fromType: EnumFromType.Default,
    createdAt: Date.parse('2026-12-01T00:00:00.000Z'),
    createdBy: 'QA_Chen',
    updatedAt: Date.parse('2026-12-10T00:00:00.000Z'),
    updatedBy: 'QA_Chen',
  },
  {
    id: 2,
    name: 'Pharmacopoeia_Scan_SOP_v1',
    checksum: 'local-sha256-scan-v1',
    revision: 1,
    status: 1,
    fromType: EnumFromType.Default,
    createdAt: Date.parse('2026-12-01T00:00:00.000Z'),
    createdBy: 'Wang_QC',
    updatedAt: Date.parse('2026-12-05T00:00:00.000Z'),
    updatedBy: 'Wang_QC',
  },
];

export class LocalReportService implements IReportService {
  private reports: DtoReport[] = [];
  private templates: DtoReportTemplate[] = deepClone(INITIAL_TEMPLATES);
  private templateBlobs = new Map<number, string>();
  private nextTemplateId = 10;

  async listReports(query?: ReportQuery): Promise<{ total: number; list: DtoReport[] }> {
    let list = this.reports;
    if (query?.filter?.trim()) {
      const needle = query.filter.trim().toLowerCase();
      list = list.filter((r) => r.name.toLowerCase().includes(needle));
    }
    const offset = query?.offset ?? 0;
    const sliced = query?.limit ? list.slice(offset, offset + query.limit) : list.slice(offset);
    return { total: list.length, list: deepClone(sliced) };
  }

  async downloadReport(id: number): Promise<Blob> {
    const report = this.reports.find((r) => r.id === id);
    if (!report) throw new Error(`Report ${id} not found`);
    return new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  }

  async updateReportStatus(id: number, status: number): Promise<ServiceMutationResult<DtoReport>> {
    const idx = this.reports.findIndex((r) => r.id === id);
    if (idx === -1) return { ok: false, error: 'Report not found' };
    this.reports[idx] = { ...this.reports[idx], status, updatedAt: Date.now() };
    return { ok: true, data: deepClone(this.reports[idx]) };
  }

  async deleteReport(id: number): Promise<ServiceMutationResult> {
    const exists = this.reports.some((r) => r.id === id);
    if (!exists) return { ok: false, error: 'Report not found' };
    this.reports = this.reports.filter((r) => r.id !== id);
    return { ok: true };
  }

  async listReportTemplates(
    query?: ReportQuery
  ): Promise<{ total: number; list: DtoReportTemplate[] }> {
    let list = this.templates;
    if (query?.filter?.trim()) {
      const needle = query.filter.trim().toLowerCase();
      list = list.filter((t) => t.name.toLowerCase().includes(needle));
    }
    const offset = query?.offset ?? 0;
    const sliced = query?.limit ? list.slice(offset, offset + query.limit) : list.slice(offset);
    return { total: list.length, list: deepClone(sliced) };
  }

  async saveReportTemplate(
    req: SaveReportTemplateRequest
  ): Promise<ServiceMutationResult<DtoReportTemplate>> {
    const name = req.name.trim();
    if (!name) return { ok: false, error: 'Template name is required' };
    const now = Date.now();
    const created: DtoReportTemplate = {
      id: this.nextTemplateId++,
      name,
      checksum: `local-${now.toString(16)}`,
      revision: 1,
      status: 1,
      fromType: EnumFromType.Default,
      createdAt: now,
      createdBy: 'Dr. Lin',
      updatedAt: now,
      updatedBy: 'Dr. Lin',
    };
    this.templates = [created, ...this.templates];
    this.templateBlobs.set(created.id, req.contentBase64);
    return { ok: true, data: deepClone(created) };
  }

  async deleteReportTemplate(id: number): Promise<ServiceMutationResult> {
    if (!this.templates.some((t) => t.id === id)) {
      return { ok: false, error: 'Report template not found' };
    }
    this.templates = this.templates.filter((t) => t.id !== id);
    this.templateBlobs.delete(id);
    return { ok: true };
  }

  async downloadReportTemplate(id: number): Promise<Blob> {
    const tpl = this.templates.find((t) => t.id === id);
    if (!tpl) throw new Error(`Report template ${id} not found`);
    const content = this.templateBlobs.get(id) ?? JSON.stringify(tpl);
    return new Blob([content], { type: 'application/octet-stream' });
  }
}
