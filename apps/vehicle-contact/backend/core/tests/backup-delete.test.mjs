// VC-ADR-101 (UC-ADMIN-11): a system admin deletes one chosen backup set — to the Drive trash, the manifest first.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backupDelete} from '../src/use-cases/backup-delete.mjs';
import {KEYS} from '../src/lib/domain/policies/LifecyclePolicy.js';
import {summarizeSets} from '../src/lib/domain/policies/BackupPolicy.js';
import {createFirestoreStoreAsync} from '../src/adapters/firestore/store.mjs';
import {fakeGateway, fakeDrive} from './support/backup-fakes.mjs';

const ADMIN = {userId: 'adm-2', roles: ['SYSTEM_ADMIN']}, NOW = '2026-12-22T20:40:00.000Z'; // 23 December 03:40 in Thailand
async function world(settings = {}) {
  const gw = fakeGateway({vc_settings: Object.entries(settings).map(([key, v]) => ({id: key, fields: {key, value: JSON.stringify(v), _seq: 1}}))});
  const media = fakeDrive(), order = [], trash = media.backupTrash; let k = 0;
  media.backupTrash = async id => { const {name} = media.files.get(id); if (media.failOn && name.includes(media.failOn)) throw new Error('BRIDGE_DRIVE_FAILED'); order.push(name); return trash(id); };
  for (const set of ['20261215', '20261222', '20261222T1530']) {
    for (const t of ['vc_users', 'vc_vehicles', 'vc_settings', 'vc_campaigns', 'vc_qr_tokens']) await media.backupPut(`p6vc-${set}-${t}-01.jsonl`, 'eA==');
    await media.backupPut(`p6vc-${set}-manifest.json`, 'e30=');
  }
  await media.backupPut('p6vc-20261223-vc_users-01.jsonl', 'eA=='); // tonight, no manifest yet
  const ctx = {store: createFirestoreStoreAsync({gateway: gw}), media, now: () => NOW, id: () => 'id-' + (++k) + '-0123456789abcdef'};
  const audits = () => [...gw.coll('vc_change_audit').values()].map(d => d.fields.redacted_summary);
  return {ctx, media, order, audits, sets: () => summarizeSets([...media.files.values()]).map(s => s.date + (s.complete ? '' : '?'))};
}

test('BD-01 only the chosen set goes, manifest first; the day set and the T set of one day are different sets; audited', async () => {
  const w = await world();
  assert.deepEqual(await backupDelete({date: '20261222', confirm: true}, ADMIN, w.ctx), {date: '20261222', deleted: 6, failed: 0});
  assert.equal(w.order[0], 'p6vc-20261222-manifest.json');
  assert.deepEqual(w.sets().sort(), ['20261215', '20261222T1530', '20261223?']);
  await backupDelete({date: '20261222T1530', confirm: true}, ADMIN, w.ctx);
  assert.deepEqual(w.sets().sort(), ['20261215', '20261223?']);
  assert.deepEqual(w.audits(), ['BACKUP_SET_DELETED set=20261222 files=6 failed=0', 'BACKUP_SET_DELETED set=20261222T1530 files=6 failed=0']);
});

test('BD-02 refused with nothing deleted: other roles, no confirm, bad or unknown set, a run going, the set being written now', async () => {
  const w = await world(), before = w.sets();
  const no = (p, code, actor = ADMIN, ctx = w.ctx) => assert.rejects(backupDelete(p, actor, ctx), new RegExp(code));
  await no({date: '20261215', confirm: true}, 'FORBIDDEN', {userId: 'u', roles: ['REGISTRAR']});
  await no({date: '20261215', confirm: false}, 'BACKUP_DELETE_NOT_CONFIRMED');
  for (const date of ['2026-12-15', '', '20261215-x', '*']) await no({date, confirm: true}, 'INVALID_REQUEST');
  await no({date: '20200101', confirm: true}, 'BACKUP_SET_NOT_FOUND');
  await no({date: '20261223', confirm: true}, 'BACKUP_SET_IN_USE');
  assert.deepEqual([w.sets(), w.order, w.audits()], [before, [], []]);
  const busy = await world({[KEYS.run]: {runId: 'r', kind: 'RESTORE', status: 'RUNNING', startedAt: '2026-12-22T20:39:00.000Z'}});
  await no({date: '20261215', confirm: true}, 'LIFECYCLE_IN_PROGRESS', ADMIN, busy.ctx);
  assert.deepEqual(busy.order, []);
});

test('BD-03 a Drive error: on the manifest nothing changes; on a part it is counted, the set reads incomplete and can be deleted again', async () => {
  const w = await world();
  w.media.failOn = '20261215-manifest';
  await assert.rejects(backupDelete({date: '20261215', confirm: true}, ADMIN, w.ctx), /BRIDGE_DRIVE_FAILED/);
  assert.deepEqual(w.order, []);
  w.media.failOn = '20261215-vc_users';
  assert.deepEqual(await backupDelete({date: '20261215', confirm: true}, ADMIN, w.ctx), {date: '20261215', deleted: 5, failed: 1});
  assert.ok(w.sets().includes('20261215?'));
  w.media.failOn = '';
  assert.equal((await backupDelete({date: '20261215', confirm: true}, ADMIN, w.ctx)).deleted, 1);
  assert.ok(!w.sets().some(s => s.startsWith('20261215')));
});
