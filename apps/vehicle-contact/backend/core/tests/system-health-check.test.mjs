// system.healthCheck (owner 2026-12-13): the system admin's one page — every part answers on its own, counts only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {systemHealthCheck, worstOf} from '../src/use-cases/system-health-check.mjs';

const NOW = '2026-12-13T05:00:00.000Z';
const nightly = value => ({key: 'nightly_run_last', value: JSON.stringify(value)});
function fakeStore({settings = [], photos = [], counts = {}, oldest = {}, broken = ''} = {}) {
  const fail = name => { if (name === broken) throw new Error('BOOM'); };
  return {
    list: async name => { fail(name); return settings; },
    listNewest: async name => { fail(name); return photos; },
    readMany: async reqs => reqs.map(r => { fail(r.name); return r.kind === 'count' ? counts[r.name] || 0 : oldest[r.name] ? [oldest[r.name]] : []; })
  };
}
const ctx = (store, files) => ({store, now: () => NOW,
  mediaOf: () => ({stat: async refs => ({files: files || refs.map(id => ({id, exists: true, trashed: false}))})})});
const good = [nightly({at: '2026-12-12T20:30:00.000Z', status: 'PASS', backupComplete: true})];
const of = (r, id) => r.checks.find(c => c.id === id);

test('SH-01 all well: six checks, all OK, nothing but counts and codes', async () => {
  const r = await systemHealthCheck({}, {}, ctx(fakeStore({settings: good, photos: [{storage_ref: 'ref-secret'}]})));
  assert.deepEqual(r.checks.map(c => c.id), ['database', 'photos', 'backup', 'stuck', 'queue', 'switches']);
  assert.equal(r.level, 'OK');
  assert.equal(of(r, 'photos').found, 1);
  assert.doesNotMatch(JSON.stringify(r), /ref-secret|storage_ref/);
});

test('SH-02 each trouble shows at its own check', async () => {
  const store = fakeStore({settings: [], photos: [{storage_ref: 'gone'}],
    counts: {vc_operation_journal: 1, vc_retention_jobs: 2, vc_registration_requests: 3},
    oldest: {vc_registration_requests: {submitted_at: '2026-12-01T00:00:00.000Z'}}});
  const r = await systemHealthCheck({}, {}, ctx(store, [{id: 'gone', exists: false, trashed: false}]));
  assert.equal(of(r, 'backup').level, 'FAIL', 'never ran');
  assert.equal(of(r, 'photos').level, 'FAIL', 'none of them opens');
  assert.deepEqual([of(r, 'stuck').level, of(r, 'stuck').operations, of(r, 'stuck').deletions], ['WARN', 1, 2]);
  assert.deepEqual([of(r, 'queue').level, of(r, 'queue').registrations, of(r, 'queue').oldestDays], ['WARN', 3, 12]);
  assert.equal(r.level, 'FAIL');
});

test('SH-03 one part that cannot be read never hides the others', async () => {
  const noBridge = {store: fakeStore({settings: good}), now: () => NOW, mediaOf: () => { throw new Error('MEDIA_BRIDGE_NOT_CONFIGURED'); }};
  const r = await systemHealthCheck({}, {}, noBridge);
  assert.deepEqual(of(r, 'photos'), {id: 'photos', level: 'FAIL', unreadable: true});
  assert.equal(of(r, 'database').level, 'OK');
  const broken = await systemHealthCheck({}, {}, ctx(fakeStore({settings: good, broken: 'vc_retention_jobs'})));
  assert.equal(of(broken, 'stuck').unreadable, true);
  assert.equal(of(broken, 'queue').level, 'OK');
  assert.equal(worstOf(['OK', 'WARN', 'OK']), 'WARN');
});

test('SH-04 through the core: the system admin only; it answers on the real store', async () => {
  const h = createAcceptanceHarness();
  const r = assertOk(assert, await h.as('sys', 'system.healthCheck', {}), 'sys');
  assert.equal(r.checks.length, 6);
  assert.deepEqual(r.checks.filter(c => c.unreadable && c.id !== 'photos'), []);
  for (const who of ['reg', 'staff', 'owner']) assertError(assert, await h.as(who, 'system.healthCheck', {}), 'FORBIDDEN', who);
});

test('SH-05 a hanging bridge, a part of the photos gone, a delete that died half way', async () => {
  const hanging = {...ctx(fakeStore({settings: good, photos: [{storage_ref: 'a'}]})), checkDeadlineMs: 30, mediaOf: () => ({stat: () => new Promise(() => {})})};
  const slow = await systemHealthCheck({}, {}, hanging);
  assert.equal(of(slow, 'photos').unreadable, true);
  assert.equal(of(slow, 'queue').level, 'OK');
  const some = await systemHealthCheck({}, {}, ctx(fakeStore({settings: good, photos: [{storage_ref: 'a'}, {storage_ref: 'b'}]}),
    [{id: 'a', exists: true, trashed: false}, {id: 'b', exists: true, trashed: true}]));
  assert.equal(of(some, 'photos').level, 'WARN');
  const died = fakeStore({settings: good});
  died.readMany = async reqs => reqs.map(r => r.kind === 'count' ? 0
    : r.filter.status === 'DELETION_IN_PROGRESS' ? [{updated_at: '2026-12-10T00:00:00.000Z'}, {updated_at: NOW}] : []);
  assert.equal(of(await systemHealthCheck({}, {}, ctx(died)), 'stuck').deletions, 1);
});
