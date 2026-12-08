// VC-ADR-093 (owner 2026-12-08 "เพิ่มแคปชาให้ระบบ", brief approved "อนุมัติ เริ่ม PR 1"): a CAPTCHA (Cloudflare Turnstile) on the
// three public operations of the bot check (BotProof.js), as a SECOND layer: the proof of work stays. The system admin turns it
// on / off in the settings (setting 'captcha', audited); OFF by default, so nothing changes until it is switched on after the
// secret is in place. When ON, a public call must carry a Turnstile token that Cloudflare confirms for this site and this
// operation; anything else answers the one code BOT_CHECK_FAILED (like the proof of work). The secret key lives only in Secret
// Manager (P6VC_TURNSTILE_SECRET); the site key is public and goes into the web app build (PR 2).
export const CAPTCHA_KEY = 'captcha';
export const CAPTCHA_DEFAULTS = Object.freeze({enabled: false});
// a Turnstile token: up to 2048 characters (Cloudflare's limit); letters, digits and . _ - only
export const CAPTCHA_TOKEN = /^[A-Za-z0-9._-]{1,2048}$/;
// the Turnstile "action" of an operation (Turnstile allows [a-z0-9_-], up to 32): registrations.status → registrations_status
export const captchaActionOf = op => String(op).replace(/\./g, '_');

export function parseCaptcha(value) {
  const v = typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return null; } })() : value;
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k => !(k in CAPTCHA_DEFAULTS))) throw new Error('INVALID_SETTING_VALUE');
  if (typeof v.enabled !== 'boolean') throw new Error('INVALID_SETTING_VALUE');
  return Object.freeze({enabled: v.enabled});
}

// a stored row → the setting; missing or unreadable → the defaults (OFF)
export function readCaptcha(row) {
  try { return row && row.value !== undefined && row.value !== '' ? parseCaptcha(row.value) : CAPTCHA_DEFAULTS; }
  catch { return CAPTCHA_DEFAULTS; }
}
export const captchaSummary = s => `enabled=${s.enabled}`;

// the web app's origins (P6VC_ALLOWED_ORIGINS, comma separated) → the host names Turnstile must report back
export function captchaHostnamesOf(origins) {
  return String(origins || '').split(',').map(o => { try { return new URL(o.trim()).hostname; } catch { return ''; } }).filter(Boolean);
}
