// The photo and trim jobs see every row, however many: a file a later row uses is never taken for unused (WL-01..04).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {wholeList, wholeListStore, PAGE} from '../src/use-cases/whole-lists.mjs';
import {MAX_LIMIT} from '../src/lib/infrastructure/persistence/firestore/FirestoreRules.js';
import {runFlowAsync} from '../src/lib/application/flows/FlowRunner.js';
import {drivePhotoHousekeepingFlow} from '../src/lib/application/flows/DrivePhotoHousekeepingFlow.js';
import {approvedTrimFlow} from '../src/lib/application/flows/RequestLifecycleFlow.js';

const rows = Array.from({length: MAX_LIMIT + 3}, (_, i) => ({photo_id: 'p' + String(i).padStart(5, '0'), storage_ref: 'f' + i, status: 'CLAIMED', created_at: '2026-12-01T00:00:00Z'}));
function bigStore(staging) {
  const table = name => (name === 'vc_photo_staging' ? staging : []);
  return {
    list: async (name, _f, limit = MAX_LIMIT) => table(name).slice(0, limit),
    readMany: async reqs => reqs.map(r => table(r.name).filter(x => !r.filter || Object.entries(r.filter).every(([k, v]) => x[k] === v)).slice(0, MAX_LIMIT)),
    scanRaw: async (name, {after, limit}) => {
      const all = table(name), from = after ? all.findIndex(x => x.photo_id === after) + 1 : 0;
      return all.slice(from, from + limit).map(x => ({id: x.photo_id, fields: x}));
    }
  };
}

test('WL-01 every row is read, past the single-query limit', async () => {
  const got = await wholeList(bigStore(rows), 'vc_photo_staging');
  assert.equal(got.length, MAX_LIMIT + 3);
  assert.ok(PAGE < got.length);
});

test('WL-02 the newest rows keep their files: nothing is trashed', async () => {
  const media = {list: async () => ({files: rows.map(r => ({id: r.storage_ref, createdMs: 1, trashed: false})).slice(-10), nextPageToken: null}),
    trash: async () => { throw new Error('must not trash'); }};
  const staged = rows.map(r => ({...r, status: 'STAGED', created_at: '2026-12-30T00:00:00Z'}));
  const run = store => runFlowAsync(drivePhotoHousekeepingFlow({apply: false, nowMs: Date.parse('2026-12-31T00:00:00Z')}), {store, media});
  assert.equal((await run(bigStore(staged))).orphanFiles, 3, 'the fault this guards: a capped read calls them unused');
  assert.equal((await run(wholeListStore(bigStore(staged)))).orphanFiles, 0);
});

test('WL-03 a store that cannot page stops at the limit instead of guessing', async () => {
  const {scanRaw, ...noScan} = bigStore(rows);
  await assert.rejects(wholeList(noScan, 'vc_photo_staging'), /LIST_TRUNCATED/);
});

test('WL-04 the request trim sees approved requests past the single-query limit', async () => {
  const requests = rows.map((r, i) => ({request_id: r.photo_id, status: 'APPROVED', reviewed_at: i < MAX_LIMIT ? '2026-12-30T00:00:00Z' : '2026-01-01T00:00:00Z', application_json: '{}'}));
  const store = {readMany: async reqs => reqs.map(r => (r.kind === 'list' ? requests.slice(0, MAX_LIMIT) : null)),
    scanRaw: async (_n, {after, limit}) => { const from = after ? requests.findIndex(x => x.request_id === after) + 1 : 0; return requests.slice(from, from + limit).map(x => ({id: x.request_id, fields: x})); }};
  const run = s => runFlowAsync(approvedTrimFlow({apply: false, nowMs: Date.parse('2026-12-31T00:00:00Z'), id: () => 'x'}), {store: s});
  assert.equal((await run(store)).due, 0, 'a capped read never reaches them');
  assert.equal((await run(wholeListStore(store))).due, 3);
});
