// VC-ADR-100: how often the nightly job backs up — weekly by default, daily or off by a system admin (BS-01..06).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError, asyncStoreOver} from './support/core-harness.mjs';
import {BACKUP_SCHEDULE_KEY as KEY, backupSkipReason, readBackupSchedule} from '../src/lib/domain/policies/BackupSchedulePolicy.js';
import {NIGHTLY_RUN_KEY} from '../src/lib/domain/policies/NightlyRunPolicy.js';
import {JOBS} from '../src/facade/jobs.mjs';

const H = 3600000, DAY = 24 * H;
// a Drive folder in memory, enough for the backup writer and the photo cleanup
function drive() {
  const files = [], mails = [], self = {files, mails, down: false, list: async () => ({files: [], nextPageToken: null}), trash: async () => ({}), stat: async () => ({files: []}),
    mailOwner: async (...m) => { mails.push(m); }, backupTrash: async () => ({}),
    backupList: async () => ({files: files.map(f => ({...f})), nextPageToken: null}),
    backupPut: async (name, base64) => { if (self.down) throw new Error('BRIDGE_DRIVE_FAILED');
      files.push({id: 'f' + files.length, name}); return {id: 'f' + (files.length - 1), name, size: Buffer.from(base64, 'base64').length, replaced: 0}; }};
  return self;
}
const setup = () => {
  const h = createAcceptanceHarness(), store = {...asyncStoreOver(h.store), count: async () => 0, scanRaw: async () => []}, start = Date.parse(h.security.now());
  const night = (media, n, apply = true) => JOBS['drive-photo-housekeeping']({store, media, apply, nowMs: start + n * DAY});
  const stored = () => JSON.parse(h.read('vc_settings').find(r => r.key === NIGHTLY_RUN_KEY).value);
  const set = frequency => h.as('sys', 'system.config.update', {values: {[KEY]: {frequency}}});
  return {h, start, night, stored, set};
};

test('BS-01 due: off never, daily always, weekly on the 7th Thai day whatever the hour; unknown last time = now', () => {
  const at = '2026-12-01T19:00:00.000Z', t = Date.parse(at); // 2 December 02:00 in Thailand
  assert.equal(backupSkipReason('OFF', '', t), 'OFF');
  assert.equal(backupSkipReason('DAILY', at, t + H), '');
  assert.equal(backupSkipReason('WEEKLY', '', t), '');
  assert.equal(backupSkipReason('WEEKLY', at, t + 6 * DAY), 'NOT_DUE');
  assert.equal(backupSkipReason('WEEKLY', at, t + 7 * DAY - H), '', 'a start one hour early is not another night lost');
  assert.equal(backupSkipReason('WEEKLY', new Date(t + DAY).toISOString(), t), '', 'a time in the future is not trusted');
});

test('BS-02 the setting: weekly by default and when unreadable; admin only; audited; anything else refused', async () => {
  const {h, set} = setup();
  assert.equal(readBackupSchedule({value: '{broken'}).frequency, 'WEEKLY');
  const got = assertOk(assert, await h.as('sys', 'system.config.get', {}), 'get');
  assert.deepEqual(got[KEY], {frequency: 'WEEKLY'});
  assert.equal(got.nightlyRun.backupFrequency, 'WEEKLY');
  assert.deepEqual(assertOk(assert, await set('OFF'), 'off')[KEY], {frequency: 'OFF'});
  assert.equal(h.read('vc_change_audit').find(a => a.action === 'BACKUP_SCHEDULE_UPDATED').redacted_summary, 'BACKUP_SCHEDULE_UPDATED WEEKLY -> OFF');
  for (const bad of ['MONTHLY', '', null]) assertError(assert, await set(bad), 'INVALID_REQUEST', 'bad ' + bad);
});

test('BS-03 weekly: the first night backs up, six nights do not, the seventh does; no mail and no warning in between', async () => {
  const {h, night, stored} = setup(), media = drive();
  const first = await night(media, 0);
  assert.equal(first.backup.complete, true);
  const at = stored().lastBackupAt, files = media.files.length;
  for (let n = 1; n < 7; n++) {
    const r = await night(media, n);
    assert.deepEqual([r.backup.mode, r.backup.skipped, r.backup.status], ['SKIPPED', 'NOT_DUE', 'PASS'], 'night ' + n);
    assert.deepEqual([stored().backupComplete, stored().lastBackupAt], [true, at]);
  }
  assert.deepEqual([media.files.length, media.mails.length], [files, 0]);
  assert.equal(assertOk(assert, await h.as('sys', 'system.config.get', {}), 'get').nightlyRun.lastBackupAt, at);
  assert.equal((await night(media, 7)).backup.complete, true);
  assert.notEqual(stored().lastBackupAt, at);
});

test('BS-04 a failed weekly backup is told and tried again the next night, not a week later', async () => {
  const {night, stored} = setup(), media = drive();
  media.down = true;
  assert.equal((await night(media, 0)).backup.status, 'PARTIAL');
  assert.deepEqual([stored().backupComplete, stored().lastBackupAt, media.mails.length], [false, '', 1]);
  media.down = false;
  assert.equal((await night(media, 1)).backup.complete, true);
});

test('BS-05 off: nothing is written, the cleanups still run; daily again: the next night backs up', async () => {
  const {night, stored, set} = setup(), media = drive();
  await night(media, 0);
  const files = media.files.length, at = stored().lastBackupAt;
  assertOk(assert, await set('OFF'), 'off');
  const r = await night(media, 9);
  assert.equal(r.backup.skipped, 'OFF');
  assert.ok(r.requestExpiry && r.requestTrim && r.vehicleDelete);
  assert.deepEqual([media.files.length, stored().backupSkipped, stored().lastBackupAt, stored().backupComplete], [files, 'OFF', at, false]);
  assertOk(assert, await set('DAILY'), 'daily');
  assert.equal((await night(media, 10)).backup.complete, true);
  assert.equal((await night(media, 11)).backup.complete, true);
});

test('BS-06 the health page: weekly between two backups is OK, off is WARN; approved vehicle deletes wait for a backup night', async () => {
  const {h, night, set} = setup(), media = drive();
  await night(media, 0); await night(media, 1);
  const check = async () => assertOk(assert, await h.as('sys', 'system.healthCheck', {}), 'health').checks.find(c => c.id === 'backup');
  const weekly = await check();
  assert.deepEqual([weekly.backupFrequency, weekly.backupSkipped, weekly.backupComplete], ['WEEKLY', 'NOT_DUE', true]);
  assert.equal(weekly.level, weekly.status === 'PASS' ? 'OK' : 'WARN');
  assertOk(assert, await set('OFF'), 'off');
  assert.equal((await check()).level, 'WARN');
  assertOk(assert, await h.as('sys', 'system.config.update', {values: {data_lifecycle: {pendingExpireEnabled: false, pendingExpireDays: 30, cancelledDeleteEnabled: true}}}), 'delete on');
  assert.equal((await night(media, 2)).vehicleDelete.mode, 'SKIPPED_NO_BACKUP');
});
