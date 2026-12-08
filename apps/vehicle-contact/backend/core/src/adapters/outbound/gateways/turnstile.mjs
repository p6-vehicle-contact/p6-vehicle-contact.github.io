// VC-ADR-093: Cloudflare Turnstile siteverify — the core asks Cloudflare whether a token from the web app is genuine.
// Through the shared HTTP client (the one place that calls fetch; it logs name / status / ms only, never the body, so the
// secret and the token are never logged). The visitor's IP is NOT sent (optional for Cloudflare; less data shared).
// No secret configured → null (the core then refuses while the switch is ON: fail closed).
// → {success, hostname, action}; Cloudflare unreachable / refusing → throws (the caller answers BOT_CHECK_FAILED).
import {createHttpClient} from '../http-client.mjs';

export const TURNSTILE_URL = 'https://challenges.cloudflare.com';

export function createTurnstileVerifier({secret, fetchImpl, timeoutMs = 5000}) {
  if (typeof secret !== 'string' || !secret.trim()) return null;
  const http = createHttpClient({name: 'turnstile', url: TURNSTILE_URL, timeoutMs, ...(fetchImpl ? {fetchImpl} : {})});
  return Object.freeze({
    async verify(token) {
      const {json} = await http.request({method: 'POST', path: '/turnstile/v0/siteverify',
        headers: {'content-type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams({secret: secret.trim(), response: token}).toString()});
      return {success: Boolean(json && json.success === true), hostname: String((json && json.hostname) || ''), action: String((json && json.action) || '')};
    }
  });
}
