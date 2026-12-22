// VC-ADR-100 (owner 2026-12-22 "สัปดาห์ละครั้ง (แนะนำ)"): how often the nightly job backs up — DAILY, WEEKLY (the default) or
// OFF, set by a system admin. The job itself still runs every night (its cleanups do not depend on this). A failed backup does
// not count, so it is tried again the next night. "Back up now" is separate and always available. Pure.
export const BACKUP_SCHEDULE_KEY = 'backup_schedule';
export const BACKUP_FREQUENCIES = Object.freeze(['DAILY', 'WEEKLY', 'OFF']);
export const BACKUP_FREQUENCY_DEFAULT = 'WEEKLY';
export const BACKUP_WEEK_DAYS = 7;

export function parseBackupSchedule(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).join() !== 'frequency'
    || !BACKUP_FREQUENCIES.includes(value.frequency)) throw new Error('INVALID_SETTING_VALUE');
  return Object.freeze({frequency: value.frequency});
}
// stored row → setting; missing or unreadable → the default (never OFF by accident)
export function readBackupSchedule(row) {
  try { return parseBackupSchedule(JSON.parse(row.value)); } catch { return Object.freeze({frequency: BACKUP_FREQUENCY_DEFAULT}); }
}

// counted in Thai calendar days: GitHub starts the job hours early or late, and 6 days 20 hours must still be "a week later"
const thaiDay = ms => Math.floor((ms + 7 * 3600000) / 86400000);
// '' = back up tonight; otherwise why not
export function backupSkipReason(frequency, lastBackupAt, nowMs) {
  if (frequency === 'OFF') return 'OFF';
  const last = Date.parse(lastBackupAt);
  if (frequency !== 'WEEKLY' || !Number.isFinite(last) || last > nowMs) return '';
  return thaiDay(nowMs) - thaiDay(last) < BACKUP_WEEK_DAYS ? 'NOT_DUE' : '';
}
