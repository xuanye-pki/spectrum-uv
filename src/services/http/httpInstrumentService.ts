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

  private async safeMutate<T>(
    fn: () => Promise<T>,
    fallbackError: string
  ): Promise<ServiceMutationResult<T>> {
    try {
      const data = await fn();
      return { ok: true, data };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : fallbackError,
      };
    }
  }

  private async safeVoidMutate(
    fn: () => Promise<void>,
    fallbackError: string
  ): Promise<ServiceMutationResult> {
    try {
      await fn();
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : fallbackError,
      };
    }
  }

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
    return this.safeMutate(async () => {
      if (id === null) {
        await this.http.delete<void>(TOUCH_UI_ENDPOINTS.instrument.defaultInstrumentRoot);
        return null;
      }
      const path = TOUCH_UI_ENDPOINTS.instrument.defaultInstrument.replace(':id', encodeURIComponent(id));
      await this.http.put<void>(path);
      return id;
    }, 'Failed to update default instrument.');
  }

  async testConnection(input: TestConnectionInput): Promise<TestConnectionResult> {
    try {
      return await this.http.post<TestConnectionResult>(
        TOUCH_UI_ENDPOINTS.instrument.testConnection,
        input
      );
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Connection test failed.',
      };
    }
  }

  async registerInstrument(
    input: RegisterInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    return this.safeMutate(
      () => this.http.post<InstrumentRecord>(TOUCH_UI_ENDPOINTS.instrument.list, input),
      'Failed to register instrument.'
    );
  }

  async updateInstrument(
    id: string,
    input: UpdateInstrumentInput
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    return this.safeMutate(
      () =>
        this.http.put<InstrumentRecord>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}`,
          input
        ),
      'Failed to update instrument.'
    );
  }

  async archiveInstrument(id: string): Promise<ServiceMutationResult> {
    return this.safeVoidMutate(
      () => this.http.delete<void>(`${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}`),
      'Failed to remove instrument.'
    );
  }

  async lockAndConnect(
    id: string,
    options?: { force?: boolean }
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    return this.safeMutate(
      () =>
        this.http.put<InstrumentRecord>(TOUCH_UI_ENDPOINTS.instrument.selection, {
          instrumentId: id,
          force: Boolean(options?.force),
        }),
      'Failed to connect instrument.'
    );
  }

  async unlockAndDisconnect(_id: string): Promise<ServiceMutationResult> {
    return this.safeVoidMutate(
      () => this.http.delete<void>(TOUCH_UI_ENDPOINTS.instrument.selection),
      'Failed to disconnect instrument.'
    );
  }

  async updateLampAfterSelfCheck(
    id: string,
    setting: LampAfterSelfCheckSetting
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    return this.safeMutate(
      () =>
        this.http.post<InstrumentRecord>(TOUCH_UI_ENDPOINTS.instrument.lampAfterSelfCheck, {
          guid: id,
          ...setting,
        }),
      'Failed to update lamp after self-check setting.'
    );
  }

  async runSelfCheck(
    id: string,
    options?: {
      onStep?: (steps: SelfCheckStepState[]) => void;
      signal?: AbortSignal;
      timeoutMs?: number;
    }
  ): Promise<SelfCheckRunResult> {
    if (options?.signal?.aborted) {
      return {
        ok: false,
        simulated: false,
        aborted: true,
        steps: [],
        summary: 'Self-check aborted before starting',
        error: 'Self-check was aborted before starting.',
      };
    }
    const timeoutMs = options?.timeoutMs ?? 60_000;
    const internalController = new AbortController();
    let timedOut = false;
    const onExternalAbort = () => internalController.abort();
    options?.signal?.addEventListener('abort', onExternalAbort, { once: true });
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            internalController.abort();
          }, timeoutMs)
        : null;
    try {
      const path = TOUCH_UI_ENDPOINTS.instrument.selfCheck.replace(':id', encodeURIComponent(id));
      const res = await this.http.post<SelfCheckRunResult>(path, undefined, {
        signal: internalController.signal,
      });
      if (res.steps?.length) {
        options?.onStep?.(res.steps);
      }
      return { ...res, simulated: false };
    } catch (err) {
      if (timedOut) {
        return {
          ok: false,
          simulated: false,
          steps: [],
          summary: 'Self-check timed out',
          error: 'Instrument self-check timed out. Verify instrument status or reconnect before resuming control.',
        };
      }
      const isAbort =
        Boolean(options?.signal?.aborted) ||
        (err instanceof Error && err.name === 'AbortError');
      if (isAbort) {
        return {
          ok: false,
          simulated: false,
          aborted: true,
          steps: [],
          summary: 'Self-check abort requested (client cancelled)',
          error: 'HTTP request aborted. Verify instrument self-check state before resuming.',
        };
      }
      return {
        ok: false,
        simulated: false,
        steps: [],
        summary: 'Self-check failed',
        error: err instanceof Error ? err.message : 'Unable to reach instrument self-check endpoint.',
      };
    } finally {
      if (timer) clearTimeout(timer);
      options?.signal?.removeEventListener('abort', onExternalAbort);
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
    return this.safeMutate(
      () =>
        this.http.put<ManualControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/manual`,
          setting
        ),
      'Failed to apply manual settings.'
    );
  }

  async autoZero(id: string): Promise<ServiceMutationResult<{ measurementValue: number }>> {
    return this.safeMutate(
      () =>
        this.http.post<{ measurementValue: number }>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/autozero`
        ),
      'AutoZero failed.'
    );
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
    return this.safeMutate(
      () =>
        this.http.put<PeltierControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier`,
          setting
        ),
      'Failed to apply Peltier settings.'
    );
  }

  async setPeltierPower(
    id: string,
    on: boolean
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    return this.safeMutate(
      () =>
        this.http.post<PeltierControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/power`,
          { on }
        ),
      'Failed to switch Peltier power.'
    );
  }

  async setPeltierProbeOffset(
    id: string,
    probe: 1 | 2,
    offsetC: number
  ): Promise<ServiceMutationResult<PeltierControlSetting>> {
    return this.safeMutate(
      () =>
        this.http.post<PeltierControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/offset`,
          { probe, offsetC }
        ),
      `Failed to apply Probe ${probe} offset.`
    );
  }

  async autoTunePeltier(id: string): Promise<ServiceMutationResult> {
    return this.safeVoidMutate(
      () =>
        this.http.post<void>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/peltier/autotune`
        ),
      'Peltier Auto Tune failed.'
    );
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
    return this.safeMutate(
      () =>
        this.http.post<CellChangerControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/move`,
          { position }
        ),
      'Cell Changer move failed.'
    );
  }

  async runCellChangerCalibration(
    id: string
  ): Promise<ServiceMutationResult<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>> {
    return this.safeMutate(
      () =>
        this.http.post<{ steps: number[]; trace: CellChangerCalibrationPoint[] }>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/calibrate`
        ),
      'Cell Changer calibration failed.'
    );
  }

  async saveCellChangerCalibration(
    id: string,
    steps: number[],
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<CellChangerControlSetting>> {
    return this.safeMutate(
      () =>
        this.http.put<CellChangerControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/cell-changer/calibrate`,
          { steps },
          { signedTicket }
        ),
      'Failed to save Cell Changer calibration.'
    );
  }

  async getSipperSetting(id: string): Promise<SipperControlSetting> {
    return this.http.get<SipperControlSetting>(
      `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper`
    );
  }

  async fillSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    return this.safeVoidMutate(
      () =>
        this.http.post<void>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper/fill`,
          setting
        ),
      'Sipper fill failed.'
    );
  }

  async flushSipper(id: string, setting: SipperControlSetting): Promise<ServiceMutationResult> {
    return this.safeVoidMutate(
      () =>
        this.http.post<void>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/sipper/flush`,
          setting
        ),
      'Sipper flush failed.'
    );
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
    return this.safeMutate(async () => {
      await this.http.put<void>(
        `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/stirrer`,
        { speed }
      );
      return speed;
    }, 'Failed to apply stirrer speed.');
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
    return this.safeMutate(
      () =>
        this.http.put<AutosamplerControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler`,
          setting
        ),
      'Failed to update Autosampler settings.'
    );
  }

  async gotoAutosamplerPosition(
    id: string,
    position: number | 'home' | 'rinse'
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    return this.safeMutate(
      () =>
        this.http.post<AutosamplerControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler/position`,
          { position }
        ),
      'Autosampler move failed.'
    );
  }

  async setAutosamplerProbeDepth(
    id: string,
    depthMm: number
  ): Promise<ServiceMutationResult<AutosamplerControlSetting>> {
    return this.safeMutate(
      () =>
        this.http.post<AutosamplerControlSetting>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/accessories/autosampler/depth`,
          { depthMm }
        ),
      'Failed to set probe depth.'
    );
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
    return this.safeMutate(
      () =>
        this.http.put<InstrumentRecord>(
          `${TOUCH_UI_ENDPOINTS.instrument.list}/${encodeURIComponent(id)}/ipv-default`,
          { setupName }
        ),
      'Failed to update default IPV setup.'
    );
  }

  async performIpv(
    id: string,
    setupName: string,
    signedTicket?: SignedTicket,
    performId?: string
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    return this.safeMutate(
      () =>
        this.http.post<InstrumentRecord>(
          TOUCH_UI_ENDPOINTS.instrument.ipvPerform,
          { instrumentId: id, setupName, ...(performId ? { performGuid: performId } : {}) },
          { signedTicket }
        ),
      'IPV execution failed.'
    );
  }

  async saveIpvResult(
    id: string,
    performId: string,
    setupName: string,
    signedTicket?: SignedTicket
  ): Promise<ServiceMutationResult<InstrumentRecord>> {
    try {
      const res = await this.http.post<
        | { value?: boolean; Value?: boolean }
        | InstrumentRecord
      >(
        TOUCH_UI_ENDPOINTS.instrument.ipvSaveResult,
        { instrumentId: id, performGuid: performId, setupName },
        { signedTicket }
      );
      if (res && typeof res === 'object' && ('value' in res || 'Value' in res)) {
        const accepted = (res.value ?? res.Value) === true;
        return accepted
          ? { ok: true }
          : { ok: false, error: 'Server rejected saving IPV results.' };
      }
      if (res && typeof res === 'object' && 'id' in res && typeof res.id === 'string' && res.id.length > 0) {
        return { ok: true, data: res as InstrumentRecord };
      }
      return { ok: false, error: 'Unexpected response from IPV save endpoint.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to save IPV results.',
      };
    }
  }
}
