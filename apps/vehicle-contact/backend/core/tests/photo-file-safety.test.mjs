// VC-ADR-102 (owner 2026-12-23: the database and the photos in Google Drive must not contradict each other) PR 1: a photo that
// is in use is never lost. DC-01 / 02 replace, DC-03 / 04 the nightly cleanup, DC-05 a deletion that died, DC-06 the 90 days.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photosReplace, retentionExecute, retentionListExecutable} from '../src/use-cases/photos-retention-audit.mjs';
import {drivePhotoHousekeepingFlow} from '../src/lib/application/flows/DrivePhotoHousekeepingFlow.js';
import {runFlowAsync} from '../src/lib/application/flows/FlowRunner.js';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';

const NOW = '2027-06-01T00:00:00.000Z', DAY = 86400000, ago = d => new Date(Date.parse(NOW) - d * DAY).toISOString();
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d494844520000050000000400', 'hex'), Buffer.alloc(2000)]).toString('base64');
const match = (r, f) => Object.entries(f || {}).every(([k, v]) => r[k] === v);
// rows with versions (as Firestore: a guarded write fails when the row changed) + a Drive that knows root / vehicle folder
function world(seed = {}) {
  const T = {vc_vehicles: [{vehicle_id: 'v1', status: 'ACTIVE', plate_normalized: 'กก1', province_code: 'TH-65'}],
    vc_vehicle_photos: [{photo_id: 'p1', vehicle_id: 'v1', slot: 'FRONT', storage_ref: 'f-first', mime_type: 'image/png', status: 'ACTIVE', version: 1}], ...seed};
  const rows = t => (T[t] ||= []), versions = new WeakMap(), ver = r => versions.get(r) || 1;
  const find = (t, f) => rows(t).find(r => match(r, f));
  const files = new Map([['f-first', {folder: 'vehicle', trashed: false}]]);
  let n = 0;
  const store = {
    one: async (t, f) => find(t, f) || null, list: async (t, f) => rows(t).filter(r => match(r, f)).map(r => ({...r})),
    listNewest: async (t, f) => rows(t).filter(r => match(r, f)).reverse(),
    update: async (t, f, d) => store.writeMany([{op: 'update', table: t, key: f, fields: d}]), patch: async (t, f, d) => store.update(t, f, d),
    remove: async (t, f) => { T[t] = rows(t).filter(r => !match(r, f)); },
    readMany: async rs => Promise.all(rs.map(async r => (r.kind === 'one' ? store.one(r.name, r.filter)
      : r.kind === 'versioned' ? (x => ({row: x ? {...x} : null, version: x ? 'v' + ver(x) : null}))(find(r.name, r.filter)) : store.list(r.name, r.filter)))),
    writeMany: async ops => {
      for (const o of ops) if (o.op === 'update') { const r = find(o.table, o.key); if (!r) throw new Error('NOT_FOUND'); if (o.ifVersion && o.ifVersion !== 'v' + ver(r)) throw new Error('WRITE_CONFLICT'); }
      for (const o of ops) if (o.op === 'insert') rows(o.table).push({...o.data}); else { const r = find(o.table, o.key); Object.assign(r, o.fields); versions.set(r, ver(r) + 1); }
      return true;
    }};
  const media = {
    upload: async () => { const id = 'f-new' + (++n); files.set(id, {folder: 'root', trashed: false}); return {storage_ref: id, mime_type: 'image/png', size_bytes: 2024}; },
    trash: async ref => { const f = files.get(ref); if (!f) throw new Error('BRIDGE_DRIVE_FAILED'); f.trashed = true; return true; },
    organize: async req => { for (const f of req.files) files.get(f.ref).folder = 'vehicle'; return {folderId: 'folder1'}; },
    list: async () => ({files: [...files].filter(([, f]) => f.folder === 'root' && !f.trashed).map(([id]) => ({id, createdMs: Date.parse(ago(3)), trashed: false})), nextPageToken: null})};
  let k = 0;
  const ctx = {store, media, now: () => NOW, id: () => String(++k).padStart(64, '0'), retentionExecuteEnabled: true};
  return {T, rows, files, store, media, ctx, ref: () => rows('vc_vehicle_photos')[0].storage_ref,
    inDrive: () => [...files].filter(([, f]) => !f.trashed).map(([id]) => id).sort(),
    replace: () => photosReplace({vehicleId: 'v1', slot: 'FRONT', base64Image: PNG, mimeType: 'image/png'}, {userId: 'u1'}, ctx),
    night: (at = NOW, apply = true) => runFlowAsync(drivePhotoHousekeepingFlow({apply, nowMs: Date.parse(at)}), {store, media})};
}
const request = (id, ref, status = 'PENDING_APPROVAL') => ({request_id: id, status, application_json: JSON.stringify({photos: [{storageRef: ref}]})});

test('DC-01 the commit was saved but its answer was lost: the photo the vehicle now uses is not trashed, that night or later', async () => {
  const w = world(), real = w.store.writeMany;
  w.store.writeMany = async o => { await real(o); throw new Error('DEADLINE_EXCEEDED'); };
  await assert.rejects(w.replace(), /DEADLINE_EXCEEDED/);
  w.store.writeMany = real;
  await w.night(); await w.night(new Date(Date.parse(NOW) + 91 * DAY).toISOString());
  assert.equal(w.ref(), 'f-new1'); assert.deepEqual(w.inDrive(), ['f-new1']);
});

test('DC-01b the commit was NOT saved: the vehicle keeps its photo, the unused file is cleaned by the nightly job', async () => {
  const w = world(), real = w.store.writeMany;
  w.store.writeMany = async () => { throw new Error('UNAVAILABLE'); };
  await assert.rejects(w.replace(), /UNAVAILABLE/);
  w.store.writeMany = real;
  await w.night();
  assert.equal(w.ref(), 'f-first'); assert.deepEqual(w.inDrive(), ['f-first']);
});

test('DC-02 two people replace the same side at once: one succeeds, the other gets VERSION_CONFLICT, no file is left over', async () => {
  const w = world(), upload = w.media.upload; let open, waiting = 0;
  const both = new Promise(ok => { open = ok; });
  w.media.upload = async () => { if (++waiting === 2) open(); await both; return upload(); };
  const r = await Promise.allSettled([w.replace(), w.replace()]);
  assert.deepEqual(r.map(x => x.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(r.find(x => x.status === 'rejected').reason.message, 'VERSION_CONFLICT');
  assert.equal(w.rows('vc_vehicle_photos')[0].version, 2);
  const out = await w.night();
  assert.deepEqual([w.inDrive(), out.replacedKept], [['f-first', w.ref()].sort(), 1], 'the photo in use + the old one inside its 90 days');
});

test('DC-03 a registration sent while the nightly cleanup runs keeps its photo; an upload already marked EXPIRED is refused', async () => {
  const w = world({vc_photo_staging: ['a', 'b'].map(x => ({photo_id: x, storage_ref: 'f-' + x, status: 'STAGED', created_at: ago(8)}))});
  for (const x of ['a', 'b']) w.files.set('f-' + x, {folder: 'root', trashed: false});
  const trash = w.media.trash; let first = true;
  w.media.trash = async ref => {
    if (first) { first = false; await w.store.update('vc_photo_staging', {photo_id: 'b'}, {status: 'CLAIMED', used_at: NOW}); w.rows('vc_registration_requests').push(request('r1', 'f-b')); }
    return trash(ref); };
  await w.night();
  assert.equal(w.files.get('f-a').trashed, true); assert.equal(w.files.get('f-b').trashed, false, 'claimed meanwhile');
  assert.deepEqual(w.rows('vc_photo_staging').map(s => [s.photo_id, s.status]), [['b', 'CLAIMED']]);
  const h = createAcceptanceHarness(), org = await h.createOrganization(), camp = await h.createCampaign(), photos = await h.stagePhotos(camp.campaignToken);
  h.store.update('vc_photo_staging', {photo_id: photos[0].photoId}, {status: 'EXPIRED'});
  assertError(assert, await h.call('registrations.submit', h.registrationPayload(camp.campaignToken, org, photos)), 'PHOTO_NOT_STAGED', 'expired upload');
});

test('DC-03b the claim of a registration is guarded by the version of each upload', async () => {
  const h = createAcceptanceHarness({wrapStore: s => ({...s,
    readMany: async (rs, o) => (await s.readMany(rs, o)).map((x, i) => (rs[i].kind === 'versioned' && rs[i].name === 'vc_photo_staging' ? {...x, version: 'v7'} : x)),
    writeMany: async ops => { claims.push(...ops.filter(o => o.table === 'vc_photo_staging').map(o => o.ifVersion)); return s.writeMany(ops.map(({ifVersion, ...o}) => o)); }})});
  const claims = [], org = await h.createOrganization(), camp = await h.createCampaign(), photos = await h.stagePhotos(camp.campaignToken);
  claims.length = 0;
  assertOk(assert, await h.call('registrations.submit', h.registrationPayload(camp.campaignToken, org, photos)), 'submit');
  assert.deepEqual(claims, Array(5).fill('v7'));
});

test('DC-04 the photo of a waiting request is kept without its upload row; one unreadable request = no file is trashed by rules 2 and 3', async () => {
  const w = world({vc_registration_requests: [request('r1', 'f-wait')]});
  w.files.set('f-wait', {folder: 'root', trashed: false}); w.files.set('f-junk', {folder: 'root', trashed: false});
  const first = await w.night();
  assert.deepEqual([w.inDrive(), first.status, first.usageUnknown], [['f-first', 'f-wait'], 'PASS', false]);
  w.files.set('f-junk2', {folder: 'root', trashed: false}); w.rows('vc_registration_requests').push({request_id: 'r2', status: 'PENDING_APPROVAL', application_json: '{broken'});
  const second = await w.night();
  assert.deepEqual([w.inDrive(), second.status, second.usageUnknown], [['f-first', 'f-junk2', 'f-wait'], 'PARTIAL', true]);
});

test('DC-05 a deletion that died half way runs again after a day (not before) and takes the replaced files with it', async () => {
  const w = world(); await w.replace();
  w.rows('vc_vehicles')[0].status = 'INACTIVE';
  const job = {job_id: 'j1', vehicle_id: 'v1', status: 'DELETION_IN_PROGRESS', approved_by: 'u9', due_at: ago(5), attempts: 1, updated_at: ago(0.5)};
  w.rows('vc_retention_jobs').push(job);
  await assert.rejects(retentionExecute({jobId: 'j1'}, {userId: 'x'}, w.ctx), /DELETION_NOT_AUTHORIZED/, 'may still be running');
  job.updated_at = ago(2);
  assert.deepEqual((await retentionListExecutable({}, null, w.ctx)).map(j => j.jobId), ['j1']);
  assert.equal((await retentionExecute({jobId: 'j1'}, {userId: 'x'}, w.ctx)).status, 'DELETION_COMPLETED');
  assert.deepEqual([w.inDrive(), w.rows('vc_vehicles'), w.rows('vc_vehicle_photos')], [[], [], []]);
  assert.deepEqual(w.rows('vc_operation_journal').map(j => j.status), ['FILE_CLEANUP_DONE']);
});

test('DC-06 the old file waits 90 days, also when it lies in the root; then it goes, though its approved request still names it; back in use = kept', async () => {
  const seed = () => ({vc_registration_requests: [request('r1', 'f-first', 'APPROVED')], vc_photo_staging: [{photo_id: 'p1', storage_ref: 'f-first', status: 'CLAIMED', used_at: ago(200), created_at: ago(200)}]});
  const after = d => new Date(Date.parse(NOW) + d * DAY).toISOString();
  const w = world(seed()); w.files.get('f-first').folder = 'root';
  await w.replace();
  assert.deepEqual([(await w.night(after(89))).replacedKept, w.files.get('f-first').trashed], [1, false]);
  assert.equal((await w.night(after(90), false)).cleanupRequests, 1); assert.equal(w.files.get('f-first').trashed, false, 'a dry run changes nothing');
  const out = await w.night(after(90));
  assert.deepEqual([out.cleanupDone, out.replacedKept, w.inDrive()], [1, 0, [w.ref()]]);
  const purged = world(); await purged.replace(); // the same file asked for by a purge: trashed once, both rows closed
  purged.rows('vc_operation_journal').push({event_id: 'e9', status: 'FILE_CLEANUP_REQUIRED', detail_json: '{"storageRef":"f-first"}', created_at: NOW});
  await purged.night();
  assert.deepEqual(purged.rows('vc_operation_journal').map(j => j.status), ['FILE_CLEANUP_DONE', 'FILE_CLEANUP_DONE']);
  const back = world(seed()); await back.replace(); back.rows('vc_vehicle_photos')[0].storage_ref = 'f-first'; // a restore
  await back.night(after(90));
  assert.equal(back.files.get('f-first').trashed, false);
  assert.equal(back.rows('vc_operation_journal')[0].status, 'FILE_CLEANUP_STILL_REFERENCED');
});
