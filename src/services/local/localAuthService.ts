import type {
  ESignVerificationRequest,
  ESignVerificationResult,
  IAuthService,
} from '../contracts';

/**
 * Local/simulated electronic signature verifier for offline prototype workflows.
 * Explicitly tags issued tickets as `simulated: true`.
 */
export class LocalAuthService implements IAuthService {
  async verifyESign(req: ESignVerificationRequest): Promise<ESignVerificationResult> {
    const username = req.username.trim();
    if (!username || !req.password) {
      return { ok: false, simulated: true, error: 'Username and password are required.' };
    }
    return {
      ok: true,
      signer: username,
      signedTicket: `local-es-${username}-${Date.now()}`,
      simulated: true,
    };
  }
}
