// The applicant's warning badges at approval (VC-ADR-092 PR 4; owner 2026-12-05 "บางคนมีพฤติกรรม … ระบบจึงต้องแสดง
// ประวัติที่จำเป็น เพื่อประกอบการพิจารณา", 2026-12-07 "ข้อ 1 เพิ่มตามเสนอ"). The thresholds are a system-admin setting
// (VC-ADR-058 rule: what an admin could tune is a setting, not code). A badge informs; the approver decides — nothing is
// blocked by it.
export const APPLICANT_WATCH_KEY = 'applicant_watch';
export const APPLICANT_WATCH_DEFAULTS = Object.freeze({
  windowMonths: 12,      // how far back the "often" badges count
  stickerRepeat: 2,      // new stickers (lost / damaged / stolen / other) in the window
  cancelResubmit: 2,     // his vehicles that ended in the window (cancelled or stopped), i.e. changing vehicles round and round
  rejectedOften: 2,      // his rejected requests in the window
  manyActive: 3,         // his vehicles in use at once
  phoneManyNames: 2,     // different names used with this phone
  phoneChanges: 2,       // phone changes on his vehicles in the window
  plateReuseDays: 90,    // the plate ended under someone else within these days
  quickRetireDays: 30,   // one of his vehicles ended within these days of its registration
  stickerNth: 3,         // this vehicle's sticker number (1 = the first) from which it warns
  phoneManyAccounts: 2,  // owner accounts his vehicles are linked to
});
const RANGES = Object.freeze({windowMonths: [1, 60], plateReuseDays: [1, 3650], quickRetireDays: [1, 3650]});
const rangeOf = k => RANGES[k] || [1, 50];

export function parseApplicantWatch(value) {
  const v = typeof value === 'string' ? (() => { try { return JSON.parse(value); } catch { return null; } })() : value;
  if (!v || typeof v !== 'object' || Array.isArray(v) || Object.keys(v).some(k => !(k in APPLICANT_WATCH_DEFAULTS))) throw new Error('INVALID_SETTING_VALUE');
  const out = {};
  for (const k of Object.keys(APPLICANT_WATCH_DEFAULTS)) {
    const n = k in v ? v[k] : APPLICANT_WATCH_DEFAULTS[k], [lo, hi] = rangeOf(k);
    if (!Number.isSafeInteger(n) || n < lo || n > hi) throw new Error('INVALID_SETTING_VALUE');
    out[k] = n;
  }
  return out;
}
// a stored row (or none / a bad one) → the thresholds in force; never throws
export function readApplicantWatch(row) {
  try { return row && row.value ? parseApplicantWatch(row.value) : {...APPLICANT_WATCH_DEFAULTS}; } catch { return {...APPLICANT_WATCH_DEFAULTS}; }
}
export const applicantWatchSummary = s => Object.entries(s).map(([k, v]) => `${k}=${v}`).join(' ');

// RED = look before anything else; YELLOW = worth a look. Order = the order shown.
export const BADGES = Object.freeze([
  ['STOLEN_REPORTED', 'RED'], ['PLATE_HELD_BY_OTHER', 'RED'], ['PLATE_BY_OTHER', 'YELLOW'], ['PLATE_REUSED_SOON', 'YELLOW'],
  ['STICKER_REPEAT', 'YELLOW'], ['CANCEL_RESUBMIT', 'YELLOW'], ['REJECTED_OFTEN', 'YELLOW'], ['MANY_ACTIVE', 'YELLOW'], ['MANY_ROOMS', 'YELLOW'],
  ['PHONE_MANY_NAMES', 'YELLOW'], ['PHONE_MANY_ACCOUNTS', 'YELLOW'], ['PHONE_CHANGES', 'YELLOW'], ['QUICK_RETIRE', 'YELLOW'],
  ['STICKER_NTH', 'YELLOW']]);

// MANY_ROOMS (VC-ADR-095 PR 2): his ACTIVE vehicles + the room this request asks for are in 2 rooms or more — e.g. he moved
// from 1101 to 1102 and the old vehicle still sits in 1101; the approver moves or ends it. 2 = the meaning, not a setting.
// facts (counts read by applicant-history.mjs) + the thresholds → the badges that apply: [{code, level, count, threshold}]
export function badgesOf(f, s) {
  const at = {
    STOLEN_REPORTED: [f.stolen, 1], PLATE_HELD_BY_OTHER: [f.plateHeldByOther, 1], PLATE_BY_OTHER: [f.plateByOther, 1],
    PLATE_REUSED_SOON: [f.plateReusedSoon, 1], STICKER_REPEAT: [f.stickerRepeat, s.stickerRepeat],
    CANCEL_RESUBMIT: [f.endedInWindow, s.cancelResubmit], REJECTED_OFTEN: [f.rejectedInWindow, s.rejectedOften],
    MANY_ACTIVE: [f.active, s.manyActive], MANY_ROOMS: [f.rooms || 0, 2], PHONE_MANY_NAMES: [f.names, s.phoneManyNames],
    PHONE_MANY_ACCOUNTS: [f.accounts, s.phoneManyAccounts], PHONE_CHANGES: [f.phoneChanges, s.phoneChanges],
    QUICK_RETIRE: [f.quickRetire, 1], STICKER_NTH: [f.stickerNumber, s.stickerNth]};
  return BADGES.filter(([code]) => at[code][0] >= at[code][1]).map(([code, level]) => ({code, level, count: at[code][0], threshold: at[code][1]}));
}
