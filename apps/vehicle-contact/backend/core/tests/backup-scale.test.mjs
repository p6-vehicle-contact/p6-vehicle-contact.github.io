// VC-ADR-099: the sizes the owner expects (> 2,000 vehicles) stay inside the brakes, and a restore writes only what differs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BACKUP_READ_CAP, BACKUP_WARN_AT, BACKUP_TABLES} from '../src/lib/domain/policies/BackupPolicy.js';
import {RESTORE_ALL_MAX_WRITES, tableDiff} from '../src/use-cases/restore-all.mjs';
import {runNightlyBackup} from '../src/use-cases/nightly-backup.mjs';

test('BS-01 5,000 vehicles at the high estimate fit, with room before the warning', () => {
  assert.ok(5000 * 35 + 1000 < BACKUP_READ_CAP * BACKUP_WARN_AT);
  assert.ok(RESTORE_ALL_MAX_WRITES >= 5000 * 12);
});

test('BS-02 past 80 % the owner is told and the night still runs; past the cap it does not start', async () => {
  const mails = [];
  const media = {mailOwner: async subject => { mails.push(subject); }, backupList: async () => { throw new Error('STOP_HERE'); }};
  const rows = 10 * BACKUP_TABLES.length;
  const run = readCap => runNightlyBackup({store: {count: async () => 10}, media, apply: true, nowMs: 0, codec: {}, readCap});
  const near = await run(Math.ceil(rows * 1.1));
  assert.equal(near.nearCap, true);
  assert.match(mails[0], /ใกล้เพดาน/);
  assert.equal((await run(rows * 2)).nearCap, false);
  assert.equal((await run(rows - 1)).code, 'BACKUP_READ_CAP');
});

test('BS-03 a row that is the same is neither written nor lost from the expected count', () => {
  const row = line => ({fields: {}, line});
  const d = tableDiff('vc_vehicles', new Map([['a', row('1')], ['b', row('2')]]), new Map([['a', row('1')], ['b', row('9')], ['c', row('3')]]), 'me');
  assert.deepEqual([d.replace, d.drops, d.same, d.expected], [['b'], ['c'], 1, 2]);
});
