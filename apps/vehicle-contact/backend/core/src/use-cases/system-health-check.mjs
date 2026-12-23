// system.healthCheck (owner 2026-12-13 "ควรมี system health ด้วยนะ"): one on-demand page for the system admin that says, in
// green / yellow / red, whether the parts a person cannot see are working. Read only, no schedule, no new cost: a few
// single-field reads and one metadata call through the photo bridge. Each check stands alone — one that cannot be read
// shows FAIL and the others still answer. Counts and codes only, never a row.
import {NIGHTLY_RUN_KEY, nightlyRunView} from '../lib/domain/policies/NightlyRunPolicy.js';
import {BACKUP_SCHEDULE_KEY, readBackupSchedule} from '../lib/domain/policies/BackupSchedulePolicy.js';
import {MAINTENANCE_KEY, readMaintenance, maintenanceState} from '../lib/domain/policies/MaintenancePolicy.js';
import {PUBLIC_REGISTRATION_KEY, readPublicRegistration} from '../lib/domain/policies/PublicRegistrationPolicy.js';
import {CAPTCHA_KEY, readCaptcha} from '../lib/domain/policies/CaptchaPolicy.js';
import {STUCK_DELETION_MS} from '../lib/domain/policies/DataLifecyclePolicy.js';
import {STICKER_EXPIRY_KEY, readStickerExpiry} from '../lib/domain/policies/StickerExpiryPolicy.js';

export const SLOW_DATABASE_MS = 3000;
export const OLD_QUEUE_DAYS = 7;
export const PHOTO_SAMPLE = 5;
// the browser gives up at 60 s and the bridge retries for longer: one slow part must not take the whole page with it
export const CHECK_DEADLINE_MS = 20000;

const RANK = {OK: 0, WARN: 1, FAIL: 2};
export const worstOf = levels => levels.reduce((a, b) => (RANK[b] > RANK[a] ? b : a), 'OK');
const guard = async (id, check, deadlineMs) => {
  let timer;
  const late = new Promise((_resolve, reject) => { timer = setTimeout(() => reject(new Error('CHECK_TIMEOUT')), deadlineMs); });
  try { return {id, ...await Promise.race([check(), late])}; }
  catch { return {id, level: 'FAIL', unreadable: true}; }
  finally { clearTimeout(timer); }
};

async function settingsRows(store) {
  const started = Date.now();
  const rows = await store.list('vc_settings', {});
  return {rows, ms: Date.now() - started};
}

const rowOf = (rows, key) => rows.find(r => r && r.key === key) || null;

async function photos(ctx) {
  const rows = await ctx.store.listNewest('vc_vehicle_photos', {}, PHOTO_SAMPLE);
  const refs = rows.map(r => r.storage_ref).filter(Boolean);
  const started = Date.now();
  const answer = await ctx.mediaOf().stat(refs);
  const found = (answer.files || []).filter(f => f.exists && !f.trashed).length;
  return {level: found === refs.length ? 'OK' : found ? 'WARN' : 'FAIL', ms: Date.now() - started, sampled: refs.length, found};
}

async function queue(store, at) {
  const registrations = {status: 'PENDING_APPROVAL'}, changes = {status: 'PENDING'};
  const [regCount, regOldest, changeCount, changeOldest] = await store.readMany([
    {kind: 'count', name: 'vc_registration_requests', filter: registrations},
    {kind: 'list', name: 'vc_registration_requests', filter: registrations, limit: 1},
    {kind: 'count', name: 'vc_change_requests', filter: changes},
    {kind: 'list', name: 'vc_change_requests', filter: changes, limit: 1}]);
  const times = [...regOldest, ...changeOldest].map(r => Date.parse(r.submitted_at)).filter(Number.isFinite);
  const oldestDays = times.length ? Math.max(0, Math.floor((Date.parse(at) - Math.min(...times)) / 86400000)) : 0;
  return {level: oldestDays >= OLD_QUEUE_DAYS ? 'WARN' : 'OK', registrations: Number(regCount), changes: Number(changeCount), oldestDays};
}

async function stuck(store, at) {
  const [operations, failed, running] = await store.readMany([
    {kind: 'count', name: 'vc_operation_journal', filter: {status: 'RECOVERY_REQUIRED'}},
    {kind: 'count', name: 'vc_retention_jobs', filter: {status: 'DELETION_FAILED'}},
    {kind: 'list', name: 'vc_retention_jobs', filter: {status: 'DELETION_IN_PROGRESS'}}]);
  // a delete that died half way stays IN_PROGRESS: a day later it counts as stuck (the nightly job then runs it again)
  const died = (running || []).filter(r => !(Date.parse(at) - Date.parse(r.updated_at) < STUCK_DELETION_MS)).length;
  const deletions = Number(failed) + died;
  return {level: Number(operations) + deletions > 0 ? 'WARN' : 'OK', operations: Number(operations), deletions};
}

function backup(rows, at) {
  const {frequency} = readBackupSchedule(rowOf(rows, BACKUP_SCHEDULE_KEY));
  const run = nightlyRunView(rowOf(rows, NIGHTLY_RUN_KEY), Date.parse(at), frequency);
  // switched off by an admin: always worth a look (WARN), because nothing else keeps a copy of the data
  const level = run.late ? 'FAIL' : run.status !== 'PASS' || !run.backupComplete || frequency === 'OFF' ? 'WARN' : 'OK';
  return {level, ...run};
}

function switches(rows, at) {
  const maintenance = maintenanceState(readMaintenance(rowOf(rows, MAINTENANCE_KEY)), Date.parse(at)).state;
  return {level: maintenance === 'OFF' ? 'OK' : 'WARN', maintenance,
    publicRegistration: readPublicRegistration(rowOf(rows, PUBLIC_REGISTRATION_KEY)).enabled,
    captcha: readCaptcha(rowOf(rows, CAPTCHA_KEY)).enabled,
    stickerDays: readStickerExpiry(rowOf(rows, STICKER_EXPIRY_KEY)).days};
}

export async function systemHealthCheck(_p, _actor, ctx) {
  const at = ctx.now(), deadline = ctx.checkDeadlineMs || CHECK_DEADLINE_MS;
  const one = (id, check) => guard(id, check, deadline);
  const settings = settingsRows(ctx.store);
  const checks = await Promise.all([
    one('database', async () => { const {ms} = await settings; return {level: ms >= SLOW_DATABASE_MS ? 'WARN' : 'OK', ms}; }),
    one('photos', () => photos(ctx)),
    one('backup', async () => backup((await settings).rows, at)),
    one('stuck', () => stuck(ctx.store, at)),
    one('queue', () => queue(ctx.store, at)),
    one('switches', async () => switches((await settings).rows, at))]);
  return {checkedAt: at, level: worstOf(checks.map(c => c.level)), checks};
}
