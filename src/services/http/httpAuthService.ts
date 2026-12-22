import {
  TOUCH_UI_ENDPOINTS,
  type ESignVerificationRequest,
  type ESignVerificationResult,
  type IAuthService,
  type SignedTicket,
} from '../contracts';
import type { HttpClient } from './httpClient';

/**
 * HTTP electronic signature verifier backed by server-side authentication and ticket issuance.
 * Fails closed when authentication fails or no ticket is issued.
 */
export class HttpAuthService implements IAuthService {
  constructor(private readonly http: HttpClient) {}

  async verifyESign(req: ESignVerificationRequest): Promise<ESignVerificationResult> {
    const username = req.username.trim();
    if (!username || !req.password) {
      return { ok: false, simulated: false, error: 'Username and password are required.' };
    }
    const timeoutMs = req.timeoutMs ?? 15_000;
    const controller = new AbortController();
    let timedOut = false;
    const timer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            controller.abort();
          }, timeoutMs)
        : null;
    try {
      const res = await this.http.post<{
        signedTicket?: SignedTicket;
        id?: SignedTicket;
        ID?: SignedTicket;
        signer?: string;
        ownerName?: string;
        OwnerName?: string;
        error?: string;
      }>(
        TOUCH_UI_ENDPOINTS.auth.verifyESign,
        {
          UserName: username,
          PinCode: req.password,
          SignatureName: req.signatureName ?? req.actionLabel,
          SignType: req.signType ?? 1,
          Reason: req.reason ?? '',
          Comment: req.reason ?? '',
          AuditCode: req.auditCode ?? '',
          TargetId: req.targetId ?? '',
          TargetName: req.targetName ?? '',
        },
        { signal: controller.signal }
      );
      const ticket = res.signedTicket ?? res.id ?? res.ID;
      if (ticket === undefined || ticket === '') {
        return {
          ok: false,
          simulated: false,
          error: res.error ?? 'Server did not issue a valid electronic signature ticket.',
        };
      }
      return {
        ok: true,
        signedTicket: ticket,
        signer: res.signer ?? res.ownerName ?? res.OwnerName ?? username,
        simulated: false,
      };
    } catch (err) {
      if (timedOut) {
        return {
          ok: false,
          simulated: false,
          error: 'Electronic signature verification timed out. Please retry.',
        };
      }
      return {
        ok: false,
        simulated: false,
        error: err instanceof Error ? err.message : 'Electronic signature verification failed.',
      };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
