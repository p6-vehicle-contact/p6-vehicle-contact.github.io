// Sticker expiry (owner 2026-12-13): the system admin sets how many days a sticker is valid; 0 = stickers do not expire
// (the default). A sticker issued while it is on keeps its own dates on its QR row (valid_from → valid_until, Thai days),
// so changing the setting never moves a sticker already issued. A sticker issued before the switch-on has no stored date:
// it is valid from the switch-on date (`since`) for the days set at the switch-on (`sinceDays`), so a later change of the days
// does not move it either. With the setting off no sticker has an end date. An expired sticker still works — the scan says it is expired.
// Renewal keeps the same sticker and moves valid_until forward; it is open from RENEW_WINDOW_DAYS before the end.
export const STICKER_EXPIRY_KEY = 'sticker_expiry';
export const STICKER_EXPIRY_MAX_DAYS = 3650;
export const RENEW_WINDOW_DAYS = 30;
const DAY = 86400000, THAI = 7 * 3600000;

export const thaiDate = iso => new Date(Date.parse(iso) + THAI).toISOString().slice(0, 10);
export const addDays = (date, days) => new Date(Date.parse(date + 'T00:00:00Z') + days * DAY).toISOString().slice(0, 10);
const validDays = n => Number.isSafeInteger(n) && n >= 0 && n <= STICKER_EXPIRY_MAX_DAYS;

// stored row (vc_settings) → {days, since}; missing or unreadable = off
export function readStickerExpiry(row) {
  try {
    const v = JSON.parse(row && row.value);
    if (validDays(v.days)) {
      const since = v.days && /^\d{4}-\d{2}-\d{2}$/.test(v.since) ? v.since : '';
      return {days: v.days, since, sinceDays: since ? (validDays(v.sinceDays) && v.sinceDays) || v.days : 0};
    }
  } catch { /* off */ }
  return {days: 0, since: '', sinceDays: 0};
}

// admin input {days} → what is stored; `since` + `sinceDays` are fixed at the switch-on and stay while it stays on
export function parseStickerExpiry(value, before, nowIso) {
  if (!value || typeof value !== 'object' || !validDays(value.days)) throw new Error('INVALID_SETTING_VALUE');
  if (!value.days) return {days: 0, since: '', sinceDays: 0};
  return {days: value.days, since: before.since || thaiDate(nowIso), sinceDays: before.since ? before.sinceDays || before.days : value.days};
}

// the dates a sticker issued now carries (nothing while expiry is off)
export function stickerPeriod(setting, nowIso) {
  if (!setting.days) return {};
  const from = thaiDate(nowIso);
  return {valid_from: from, valid_until: addDays(from, setting.days)};
}

// the last valid day of a sticker ('' = it does not expire)
export function validUntilOf(qr, setting) {
  if (!qr || !setting.days) return '';
  if (qr.valid_until) return qr.valid_until;
  if (!setting.since) return '';
  const issued = qr.issued_at ? thaiDate(qr.issued_at) : setting.since;
  return addDays(issued > setting.since ? issued : setting.since, setting.sinceDays || setting.days);
}

// what the screens read: {validUntil, expired, renewable}
export function stickerState(qr, setting, nowIso) {
  const validUntil = validUntilOf(qr, setting), today = thaiDate(nowIso);
  return {validUntil, expired: Boolean(validUntil) && today > validUntil,
    renewable: Boolean(validUntil) && setting.days > 0 && addDays(validUntil, -RENEW_WINDOW_DAYS) <= today};
}

// the new last day: from the current end while still valid (no days lost), else from today
export function renewedUntil(qr, setting, nowIso) {
  if (!setting.days) throw new Error('STICKER_NO_EXPIRY');
  const state = stickerState(qr, setting, nowIso);
  if (!state.renewable) throw new Error('STICKER_NOT_DUE');
  const today = thaiDate(nowIso);
  return addDays(state.validUntil > today ? state.validUntil : today, setting.days);
}
