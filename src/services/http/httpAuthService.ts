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
    try {
      const res = await this.http.post<{
        signedTicket?: SignedTicket;
        signer?: string;
        error?: string;
      }>(TOUCH_UI_ENDPOINTS.auth.verifyESign, {
        username,
        password: req.password,
        actionLabel: req.actionLabel,
        reason: req.reason,
      });
      if (res.signedTicket === undefined || res.signedTicket === '') {
        return {
          ok: false,
          simulated: false,
          error: res.error ?? 'Server did not issue a valid electronic signature ticket.',
        };
      }
      return {
        ok: true,
        signedTicket: res.signedTicket,
        signer: res.signer ?? username,
        simulated: false,
      };
    } catch (err) {
      return {
        ok: false,
        simulated: false,
        error: err instanceof Error ? err.message : 'Electronic signature verification failed.',
      };
    }
  }
}
