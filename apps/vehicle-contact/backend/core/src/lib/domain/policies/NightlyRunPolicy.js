// VC-ADR-089 M2 (owner 2026-12-04 "ระบบควร maintenance less เพราะระบบราชการมักไม่มีคนที่เชี่ยวชาญด้านระบบ"): the nightly job
// (backup + cleanups) leaves ONE row saying when it last ran and how it went; the settings screen and the system admin's
// dashboard turn that into a plain warning when the job has stopped — so a missing night is seen by a person without
// anyone opening GitHub or Google Cloud. A failed backup already mails the owner; this covers the job not running at all.
// Pure: no store, no clock of its own.
export const NIGHTLY_RUN_KEY = 'nightly_run_last';
// the schedule runs once a day (03:30); GitHub may start it late — two missed nights before the warning, not one late start
export const NIGHTLY_LATE_HOURS = 48;

// report of the drive-photo-housekeeping job → the stored value (counts and codes only, never a row). VC-ADR-100: a night that
// was not due (weekly) keeps the last good backup, so backupComplete = "the last backup that was due is complete".
export function nightlyRunValue(report, at, lastBackupAt = '') {
  const r = report || {}, b = r.backup || {}, done = Boolean(b.complete);
  return {at: String(at), status: r.status === 'PASS' ? 'PASS' : 'PARTIAL', backupComplete: done || b.skipped === 'NOT_DUE',
    backupCode: b.code ? String(b.code) : '', backupSkipped: b.skipped ? String(b.skipped) : '', lastBackupAt: done ? String(at) : String(lastBackupAt || '')};
}

// the vc_settings row (or null) → what the screens show
export function nightlyRunView(row, nowMs, backupFrequency = '') {
  let v = row ? row.value : null;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = null; } }
  const at = v && typeof v.at === 'string' ? v.at : '';
  const atMs = Date.parse(at);
  if (!at || !Number.isFinite(atMs)) return {lastAt: '', status: 'NEVER', backupComplete: false, backupCode: '', late: true,
    backupSkipped: '', lastBackupAt: '', backupFrequency};
  // a row written before VC-ADR-100 has no lastBackupAt: its night was a backup night
  const lastBackupAt = typeof v.lastBackupAt === 'string' ? v.lastBackupAt : v.backupComplete ? at : '';
  return {lastAt: at, status: v.status === 'PASS' ? 'PASS' : 'PARTIAL', backupComplete: Boolean(v.backupComplete),
    backupCode: String(v.backupCode || ''), late: nowMs - atMs > NIGHTLY_LATE_HOURS * 3600000,
    backupSkipped: String(v.backupSkipped || ''), lastBackupAt, backupFrequency};
}
