// VC-ADR-088 PR 2: the bot check of the public path (BotProof.js), one checkpoint in the facade's dispatch for
// BOT_PROOF_OPS; only staff intake (registrations.submit with a session, which the facade verifies) skips it — a token sent to
// registrations.status / owners.activate is never checked, so it must not skip the proof. A valid proof is recorded once in
// vc_rate_limits (key "bp:<hash>", the table's 2-day TTL removes it) — the same proof a second time is refused.
// Every refusal is the one code BOT_CHECK_FAILED (the web app solves a new proof and sends again once).
import {BOT_PROOF_OPS, checkBotProof} from '../lib/domain/policies/BotProof.js';
import {RATE_TABLE} from '../lib/domain/policies/PublicRegistrationPolicy.js';
import {CAPTCHA_TOKEN, captchaActionOf} from '../lib/domain/policies/CaptchaPolicy.js';

const OPS = new Set(BOT_PROOF_OPS);
export const needsBotCheck = (op, staffIntake) => OPS.has(op) && !staffIntake;

export async function botCheckGate({store, op, proof, now, sha256}) {
  const at = now();
  const hash = checkBotProof({proof, op, nowSeconds: Math.floor(Date.parse(at) / 1000), sha256Hex: sha256});
  try {
    await store.writeMany([{op: 'insert', table: RATE_TABLE, data: {key: 'bp:' + hash.slice(0, 40), count: 1, created_at: at, updated_at: at}}]);
  } catch (e) {
    if (e && e.message === 'DUPLICATE_KEY') throw new Error('BOT_CHECK_FAILED'); // used before
    throw e;
  }
}

// VC-ADR-093: the CAPTCHA (Turnstile), after the proof of work, on the same public calls — only while the system admin has
// switched it ON (setting 'captcha'). The token must be confirmed by Cloudflare for this site (hostnames = the web app's) and
// this operation (action). Every refusal = BOT_CHECK_FAILED; a refusal that is not the visitor's fault (no secret configured,
// Cloudflare unreachable) is also logged as a code, so an outage can be seen (and the admin can switch it off).
export async function captchaGate({op, token, setting, verifier, hostnames, log = () => {}}) {
  if (!setting || setting.enabled !== true) return;
  if (typeof token !== 'string' || !CAPTCHA_TOKEN.test(token)) throw new Error('BOT_CHECK_FAILED');
  if (!verifier) { log({event: 'captcha-refused', op, cause: 'CAPTCHA_NOT_CONFIGURED'}); throw new Error('BOT_CHECK_FAILED'); }
  let answer;
  try { answer = await verifier.verify(token); }
  catch (e) { log({event: 'captcha-refused', op, cause: String((e && e.code) || 'CAPTCHA_UNAVAILABLE')}); throw new Error('BOT_CHECK_FAILED'); }
  if (!answer || answer.success !== true || !hostnames.includes(answer.hostname) || answer.action !== captchaActionOf(op)) throw new Error('BOT_CHECK_FAILED');
}
