import type {
  AutosamplerControlSetting,
  CellChangerCalibrationPoint,
  CellChangerControlSetting,
  InstrumentIpvSetup,
  InstrumentRecord,
  LampAfterSelfCheckSetting,
  ManualControlSetting,
  PeltierControlSetting,
  RegisterInstrumentInput,
  SelfCheckRunResult,
  SelfCheckStepState,
  SipperControlSetting,
  StirrerSpeed,
  TestConnectionInput,
  TestConnectionResult,
  UpdateInstrumentInput,
} from '@/contracts';
import type { InstrumentSubType } from '@/schemas/methodSchema';
import {
  TOUCH_UI_ENDPOINTS,
  type IInstrumentService,
  type ServiceMutationResult,
  type SignedTicket,
} from '../contracts';
import type { HttpClient } from './httpClient';

/**
 * HTTP/REST adapter for IInstrumentService targeting TouchUI + workstation endpoints.
 */
export class HttpInstrumentService implements IInstrumentService {
  constructor(private readonly http: HttpClient) {}

  async listInstruments(): Promise<InstrumentRecord[]> {
    return this.http.get<InstrumentRecord[]>(TOUCH_UI_ENDPOINTS.instrument.list);
  }

  async getDefaultInstrumentId(): Promise<string | null> {
    const res = await this.http.get<{ defaultInstrumentId: string | null }>(
      TOUCH_UI_ENDPOINTS.instrument.selection
    );
    return res.defaultInstrumentId ?? null;
  }

  async setDefaultInstrument(id: string | null): Promise<ServiceMutationResult<string | null>> {
    if (id === null) {
      await this.http.delete<void>(TOUCH_UI_ENDPOINTS.instrument.defaultInstrumentRoot);
      return { ok: true, data: null };
    }
    const path = TOUCH_UI_ENDPOINTS.instrument.defaultInstrument.replace(':id', encodeURIComponent(id));
    await this.http.put<void>(path);
    return { ok: true, data: id };
  }

  async testConnection(input: TestConnectionInput): Promise<TestConnectionResult> {
    return this.http.post<TestConnectionResult>(TOUCH_UI_ENDPOINTS.instrument.testConnection, input);
  }

  async registerInstrument(
    input: RegisterInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.post<InstrumentRecord>(TOUCH_UI_ENDPOINTS.instrument.list, input);
    return { ok: true, data };
  }

  async updateInstrument(
    id: string,
    input: UpdateInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.put<InstrumentRecord>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}`,
      input
    );
    return { ok: true, data };
  }

  async archiveInstrument(id: string): Promise<ServiceMutationResult> {
    await this.http.delete<void>(`${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}`);
    return { ok: true };
  }

  async lockAndConnect(
    id: string,
    options?: { force?: boolean }
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.put<InstrumentRecord>(TOUCH_UI_ENDPOINTS.instrument.selection, {
      instrumentId: id,
      force: Boolean(options?.force),
    });
    return { ok: true, data };
  }

  async unlockAndDisconnect(_id: string): Promise<ServiceMutationResult> {
    await this.http.delete<void>(TOUCH_UI_ENDPOINTS.instrument.selection);
    return { ok: true };
  }

  async updateLampAfterSelfCheck(
    id: string,
    setting: LampAfterSelfCheckSetting
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.post<InstrumentRecord>(
      TOUCH_UI_ENDPOINTS.instrument.lampAfterSelfCheck,
      { guid: id, ...setting }
    );
    return { ok: true, data };
  }

  async runSelfCheck(
    id: string,
    options?: {
      onStep?: (steps: SelfCheckStepState[]) => void;
      signal?: AbortSignal;
    }
  ): Promise<SelfCheckRunResult> {
    if (options?.signal?.aborted) {
      return {
        ok: false,
        simulated: false,
        aborted: true,
        steps: [],
        summary: 'Self-check aborted',
        error: 'Self-check was aborted before starting.',
      };
    }
    try {
      const path = TOUCH_UI_ENDPOINTS.instrument.selfCheck.replace(':id', encodeURIComponent(id));
      const res = await this.http.post<SelfCheckRunResult>(path);
      if (res.steps?.length) {
        options?.onStep?.(res.steps);
      }
      return { ...res, simulated: false };
    } catch (err) {
      return {
        ok: false,
        simulated: false,
        steps: [],
        summary: 'Self-check failed',
        error: err instanceof Error ? err.message : 'Unable to reach instrument self-check endpoint.',
      };
    }
  }

  async getManualSetting(id: string): Promise<ManualControlSetting> {
    return this.http.get<ManualControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/manual`
    );
  }

  async applyManualSetting(
    id: string,
    setting: ManualControlSetting
  ): Promise<ServiceMutationResult<ManualControlSetting>> {
    const data = await this.http.put<ManualControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/manual`,
      setting
    );
    return { ok: true, data };
  }

  async autoZero(id: string): Promise<ServiceMutationResult<{ measurementValue: number }>> {
    const data = await this.http.post<{ measurementValue: number }>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/autozero`
    );
    return { ok: true, data };
  }

  async getPeltierSetting(id: string): Promise<PeltierControlSetting> {
    return this.http.get<PeltierControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier`
    );
  }

  async applyPeltierSetting(
    id: string,
    setting: PeltierControlSetting
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const data = await this.http.put<PeltierControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier`,
      setting
    );
    return { ok: true, data };
  }

  async setPeltierPower(
    id: string,
    on: boolean
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const data = await this.http.post<PeltierControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/power`,
      { on }
    );
    return { ok: true, data };
  }

  async setPeltierProbeOffset(
    id: string,
    probe: 1 | 2,
    offsetC: number
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    const data = await this.http.post<PeltierControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/offset`,
      { probe, offsetC }
    );
    return { ok: true, data };
  }

  async autoTunePeltier(id: string): Promise<ServiceMutationResult> {
    await this.http.post<void>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/autotune`
    );
    return { ok: true };
  }

  async getCellChangerSetting(id: string): Promise<CellChangerControlSetting> {
    return this.http.get<CellChangerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer`
    );
  }

  async moveCellChanger(
    id: string,
    position: number
  ): Promise<ServiceMutationResult<CellChangerControlSetting>> {
    const data = await this.http.post<CellChangerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/move`,
      { position }
    );
    return { ok: true, data };
  }

  async runCellChangerCalibration(
    id: string
  ): Promise<ServiceMutationResult<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>> {
    const data = await this.http.post<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/calibrate`
    );
    return { ok: true, data };
  }

  async saveCellChangerCalibration(
    id: string,
    steps: number[],
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<CellChangerControlSetting>> {
    const data = await this.http.put<CellChangerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/calibrate`,
      { steps },
      { signedTicket }
    );
    return { ok: true, data };
  }

  async getSipperSetting(id: string): Promise<SipperControlSetting> {
    return this.http.get<SipperControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper`
    );
  }

  async fillSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    await this.http.post<void>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper/fill`,
      setting
    );
    return { ok: true };
  }

  async flushSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    await this.http.post<void>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper/flush`,
      setting
    );
    return { ok: true };
  }

  async getStirrerSpeed(id: string): Promise<StirrerSpeed> {
    const res = await this.http.get<{ speed: StirrerSpeed }>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/stirrer`
    );
    return res.speed;
  }

  async applyStirrerSpeed(
    id: string,
    speed: StirrerSpeed
  ): Promise<ServiceMutationResult<StirrerSpeed>> {
    await this.http.put<void>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/stirrer`,
      { speed }
    );
    return { ok: true, data: speed };
  }

  async getAutosamplerSetting(id: string): Promise<AutosamplerControlSetting> {
    return this.http.get<AutosamplerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler`
    );
  }

  async updateAutosamplerSetting(
    id: string,
    setting: AutosamplerControlSetting
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const data = await this.http.put<AutosamplerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler`,
      setting
    );
    return { ok: true, data };
  }

  async gotoAutosamplerPosition(
    id: string,
    position: number | 'home' | 'rinse'
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const data = await this.http.post<AutosamplerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler/position`,
      { position }
    );
    return { ok: true, data };
  }

  async setAutosamplerProbeDepth(
    id: string,
    depthMm: number
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    const data = await this.http.post<AutosamplerControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler/depth`,
      { depthMm }
    );
    return { ok: true, data };
  }

  async listIpvSetups(subType: InstrumentSubType): Promise<InstrumentIpvSetup[]> {
    return this.http.get<InstrumentIpvSetup[]>(TOUCH_UI_ENDPOINTS.instrument.ipvSetups, {
      params: { subType },
    });
  }

  async setDefaultIpvSetup(
    id: string,
    setupName: string | null
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.put<InstrumentRecord>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/ipv-default`,
      { setupName }
    );
    return { ok: true, data };
  }

  async performIpv(
    id: string,
    setupName: string,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    const data = await this.http.post<InstrumentRecord>(
      TOUCH_UI_ENDPOINTS.instrument.ipvPerform,
      { instrumentId: id, setupName },
      { signedTicket }
    );
    return { ok: true, data };
  }
}
