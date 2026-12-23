// VC-ADR-104 (owner 2026-12-23: photo folders a person can read, and gone when the vehicle is deleted). FO-01..05 the Drive
// side through the SIGNED bridge on a fake Drive with real folders; FO-06..11 the nightly step and the deletion of a vehicle.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash, createHmac} from 'node:crypto';
import {createMediaBridgeServer} from '../src/lib/infrastructure/media/MediaBridgeServer.js';
import {createMediaBridgeGateway} from '../src/adapters/outbound/gateways/media-bridge.mjs';
import {vehicleFolderPath, requestFolderPath, organizeRequest, pathText} from '../src/lib/domain/policies/PhotoLayout.js';
import {tidyPhotoFolders, FOLDERS_PER_RUN} from '../src/use-cases/photo-folders.mjs';
import {photosReplace, retentionExecute} from '../src/use-cases/photos-retention-audit.mjs';
import {nodeUtilities} from '../../cloudrun/runtime.mjs';

const ROOT = 'ROOT', SECRET = 's'.repeat(40), NOW = '2027-01-10T00:00:00.000Z', nowMs = Date.parse(NOW);
const SLOTS = ['FRONT', 'REAR', 'LEFT', 'RIGHT', 'FRONT_ANGLE'];
const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a0000000d494844520000050000000400', 'hex'), Buffer.alloc(2000)]).toString('base64');
const match = (r, f) => Object.entries(f || {}).every(([k, v]) => r[k] === v);
const vid = n => String(n).padStart(8, '0') + 'aaaaaaaa';

// iterators also return trashed items (the worst case): the code must look at isTrashed itself
function drive() {
  const items = new Map([[ROOT, {id: ROOT, name: 'photos', parent: null, folder: true, trashed: false}]]);
  let n = 0, locked = 0;
  const lock = {free: true}, iter = list => { let i = 0; return {hasNext: () => i < list.length, next: () => list[i++]}; };
  const kids = (id, folder) => [...items.values()].filter(x => x.parent === id && x.folder === folder).map(wrap);
  function wrap(x) {
    return {getId: () => x.id, getName: () => x.name, setName: v => { x.name = v; }, isTrashed: () => x.trashed, setTrashed: v => { x.trashed = v; },
      getParents: () => iter(x.parent ? [wrap(items.get(x.parent))] : []), moveTo: t => { x.parent = t.getId(); },
      setSharing: () => { x.shared = true; }, getMimeType: () => 'image/png', getSize: () => 2024, getDateCreated: () => new Date(0),
      ...(x.folder ? {getFiles: () => iter(kids(x.id, false)), getFolders: () => iter(kids(x.id, true)), getFoldersByName: name => iter(kids(x.id, true).filter(f => f.getName() === name)),
        createFolder: name => { assert.equal(locked, 1, 'folders are created under the lock'); return add('d' + (++n), name, x.id, true); },
        createFile: () => add('up' + (++n), 'upload.png', x.id, false)} : {})};
  }
  function add(id, name, parent = ROOT, folder = false) { items.set(id, {id, name, parent, folder, trashed: false, shared: false}); return wrap(items.get(id)); }
  const get = id => { const x = items.get(id); if (!x) throw new Error('gone'); return wrap(x); };
  const lockService = {getScriptLock: () => ({tryLock: () => { if (!lock.free) return false; locked++; return true; }, releaseLock: () => { locked--; }})};
  const props = {VEHICLE_MEDIA_BRIDGE_SECRET: SECRET, VEHICLE_PHOTOS_FOLDER_ID: ROOT};
  const driveApp = {getFolderById: get, getFileById: get, Access: {ANYONE_WITH_LINK: 'A'}, Permission: {VIEW: 'V'}};
  const server = createMediaBridgeServer({propertiesService: {getScriptProperties: () => ({getProperty: k => props[k] ?? null})}, utilities: nodeUtilities({createHash, createHmac}), driveApp, lockService});
  const media = createMediaBridgeGateway({secret: SECRET, http: {request: async ({body}) => ({json: server.handle(JSON.parse(body))})}, sleep: async () => {}});
  const pathOf = id => { const out = []; for (let x = items.get(id); x; x = items.get(x.parent)) out.unshift(x.name); return out.join('/'); };
  const live = () => [...items.values()].filter(x => { for (let y = x; y; y = items.get(y.parent)) if (y.trashed) return false; return x.id !== ROOT; }).map(x => pathOf(x.id)).sort();
  return {items, add, media, lock, pathOf, live, locked: () => locked};
}
function world({vehicles = 1, layout = null} = {}) {
  const d = drive(), T = {vc_vehicles: [], vc_vehicle_photos: [], vc_registration_requests: [], vc_operation_journal: [], vc_retention_jobs: [], vc_change_audit: [], vc_settings: []};
  const rows = t => (T[t] ||= []), versions = new WeakMap(), ver = r => versions.get(r) || 1, find = (t, f) => rows(t).find(r => match(r, f));
  for (let i = 1; i <= vehicles; i++) {
    rows('vc_vehicles').push({vehicle_id: vid(i), status: 'ACTIVE', plate_normalized: 'กข' + (1000 + i), province_code: '65'});
    SLOTS.forEach(slot => { d.add(`v${i}-${slot}`, 'upload.png'); rows('vc_vehicle_photos').push({photo_id: `v${i}-${slot}`, vehicle_id: vid(i), slot, storage_ref: `v${i}-${slot}`, mime_type: 'image/png', status: 'ACTIVE', version: 1}); });
  }
  const store = {
    one: async (t, f) => find(t, f) || null, list: async (t, f) => rows(t).filter(r => match(r, f)).map(r => ({...r})), listNewest: async (t, f) => rows(t).filter(r => match(r, f)).reverse(),
    update: async (t, f, x) => store.writeMany([{op: 'update', table: t, key: f, fields: x}]), patch: async (t, f, x) => store.update(t, f, x),
    remove: async (t, f) => { T[t] = rows(t).filter(r => !match(r, f)); },
    readMany: async rs => Promise.all(rs.map(async r => (r.kind === 'one' ? store.one(r.name, r.filter) : r.kind === 'newest' ? (await store.listNewest(r.name, r.filter)).slice(0, r.limit)
      : r.kind === 'versioned' ? (x => ({row: x ? {...x} : null, version: x ? 'v' + ver(x) : null}))(find(r.name, r.filter)) : store.list(r.name, r.filter)))),
    writeMany: async ops => {
      for (const o of ops) if (o.op === 'update') { const r = find(o.table, o.key); if (!r) throw new Error('NOT_FOUND'); if (o.ifVersion && o.ifVersion !== 'v' + ver(r)) throw new Error('WRITE_CONFLICT'); }
      for (const o of ops) if (o.op === 'insert') rows(o.table).push({...o.data}); else { const r = find(o.table, o.key); Object.assign(r, o.fields); versions.set(r, ver(r) + 1); }
      return true;
    }};
  if (layout) layout(d, T);
  let k = 0;
  const ctx = {store, media: d.media, now: () => NOW, id: () => String(++k).padStart(64, '0'), retentionExecuteEnabled: true};
  const tidy = (over = {}) => tidyPhotoFolders({store, media: d.media, apply: true, nowMs, ...over});
  return {d, T, rows, store, ctx, tidy, vehicle: i => rows('vc_vehicles')[i - 1]};
}
const HOME = 'photos/รถ/พิษณุโลก/กข 1001 พิษณุโลก · 00000001';
const pending = (d, T, id = 'r1') => {
  const photos = SLOTS.map(slot => { d.add(`${id}-${slot}`, 'upload.png'); return {photoId: `${id}-${slot}`, slot, storageRef: `${id}-${slot}`, mimeType: 'image/png'}; });
  T.vc_registration_requests.push({request_id: id, vehicle_id: vid(9), status: 'PENDING_APPROVAL', receipt_code: 'P6-ABCD-12', application_json: JSON.stringify({plate_normalized: '1กท55', province_code: '10', photos})});
};

test('FO-01 names: plate with a space, province in Thai, an unknown province or plate as written; a waiting request by its receipt', () => {
  assert.deepEqual(vehicleFolderPath({vehicle_id: vid(1), plate_normalized: '1กท1234', province_code: '10'}), ['รถ', 'กรุงเทพมหานคร', '1กท 1234 กรุงเทพมหานคร · 00000001']);
  assert.deepEqual(vehicleFolderPath({vehicle_id: vid(1), plate_normalized: 'โล่12', province_code: 'X9'}), ['รถ', 'X9', 'โล่12 X9 · 00000001']);
  assert.deepEqual(requestFolderPath({status: 'PENDING_APPROVAL', receipt_code: 'P6-ABCD-12'}, {plate_normalized: 'กข1234', province_code: '65'}), ['รอพิจารณา', 'กข 1234 พิษณุโลก · P6-ABCD-12']);
});

test('FO-02 a vehicle in the OLD layout is moved, not copied: same folder id, same file ids, the old province folder is gone', async () => {
  const w = world({layout: (d, T) => {
    d.add('top', 'รถ', ROOT, true); d.add('old65', '65', 'top', true); d.add('oldcar', '65 กข1001 · 00000001', 'old65', true);
    SLOTS.forEach(s => { d.items.get('v1-' + s).parent = 'oldcar'; d.items.get('v1-' + s).name = s + '.png'; });
    Object.assign(T.vc_vehicles[0], {photo_folder_id: 'oldcar'});
  }});
  assert.equal((await w.tidy()).vehiclesDone, 1);
  assert.equal(w.d.pathOf('oldcar'), HOME); assert.equal(w.vehicle(1).photo_folder_id, 'oldcar');
  assert.deepEqual(SLOTS.map(s => w.d.pathOf('v1-' + s)), ['1-หน้า', '2-หลัง', '3-ซ้าย', '4-ขวา', '5-หน้าเฉียง'].map(n => `${HOME}/${n}.png`));
  assert.equal(w.d.items.get('old65').trashed, true); assert.equal(w.d.items.get('top').trashed, false);
  assert.equal(w.vehicle(1).photo_folder_path, pathText(vehicleFolderPath(w.vehicle(1))));
  assert.equal((await w.tidy()).vehiclesWaiting, 0, 'the next night has nothing to do');
});

test('FO-03 a corrected province moves the folder; a neighbour in the old province keeps its own; a trashed folder is never reused', async () => {
  const w = world({vehicles: 2}); await w.tidy();
  w.vehicle(1).province_code = '10';
  assert.equal((await w.tidy()).vehiclesDone, 1);
  assert.match(w.d.pathOf('v1-FRONT'), /^photos\/รถ\/กรุงเทพมหานคร\/กข 1001 กรุงเทพมหานคร · 00000001\/1-หน้า\.png$/);
  assert.match(w.d.pathOf('v2-FRONT'), /\/พิษณุโลก\/กข 1002/);
  const before = w.vehicle(2).photo_folder_id; w.d.items.get(before).trashed = true; w.d.items.get(w.d.items.get(before).parent).trashed = true;
  const {folderId} = await w.d.media.organize(organizeRequest(w.vehicle(2), SLOTS.map(slot => ({slot, storage_ref: 'v2-' + slot, mime_type: 'image/png'})), before));
  assert.notEqual(folderId, before); assert.ok(w.d.live().some(p => p.endsWith('กข 1002 พิษณุโลก · 00000002/1-หน้า.png')));
});

test('FO-04 trash: only the LAST photo takes the folder; a file a person added keeps it; the photos folder and รถ always stay', async () => {
  const w = world(); await w.tidy();
  for (const s of SLOTS.slice(0, 4)) await w.d.media.trash('v1-' + s);
  assert.equal(w.d.items.get(w.vehicle(1).photo_folder_id).trashed, false);
  await w.d.media.trash('v1-FRONT_ANGLE');
  assert.deepEqual(w.d.live(), ['photos/รถ']);
  const x = world(); await x.tidy(); x.d.add('note', 'บันทึก.pdf', x.vehicle(1).photo_folder_id);
  for (const s of SLOTS) await x.d.media.trash('v1-' + s);
  assert.ok(x.d.live().includes(HOME + '/บันทึก.pdf'), 'a file the system did not make is never thrown away');
});

test('FO-05 a busy lock: organize says so and changes nothing; the lock is always given back', async () => {
  const w = world(); w.d.lock.free = false;
  await assert.rejects(w.d.media.organize(organizeRequest(w.vehicle(1), [{slot: 'FRONT', storage_ref: 'v1-FRONT', mime_type: 'image/png'}])), /PHOTO_FOLDER_BUSY/);
  assert.equal(w.d.pathOf('v1-FRONT'), 'photos/upload.png');
  const r = await w.tidy(); assert.deepEqual([r.status, r.failed, r.vehiclesDone], ['PARTIAL', 1, 0]);
  w.d.lock.free = true;
  assert.equal((await w.tidy()).status, 'PASS'); assert.equal(w.d.locked(), 0);
});

test('FO-06 a few each night, the time limit holds, a dry run changes nothing, and some that always fail never block the rest', async () => {
  const w = world({vehicles: FOLDERS_PER_RUN * 2 + 3});
  const dry = await w.tidy({apply: false}); assert.deepEqual([dry.vehiclesWaiting, dry.vehiclesDone], [FOLDERS_PER_RUN * 2 + 3, 0]); assert.ok(!w.d.live().includes('photos/รถ'));
  let t = 0; assert.equal((await w.tidy({clock: () => (t += 60000), budgetMs: 100000})).vehiclesDone, 1);
  for (let i = 1; i <= FOLDERS_PER_RUN; i++) for (const s of SLOTS) if (!w.vehicle(i).photo_folder_id) w.d.items.delete(`v${i}-${s}`); // their files are gone: they fail every night
  let last; for (let n = 1; n <= 6; n++) last = await w.tidy({nowMs: nowMs + n * 86400000});
  assert.ok(last.failed > 0 && last.status === 'PARTIAL');
  for (let i = FOLDERS_PER_RUN + 1; i <= FOLDERS_PER_RUN * 2 + 3; i++) assert.ok(w.vehicle(i).photo_folder_path, 'vehicle ' + i);
});

test('FO-07 a request that waits past a night gets รอพิจารณา/<plate province · receipt> once, not shared by link; approval empties it', async () => {
  const w = world({vehicles: 0, layout: pending});
  assert.equal((await w.tidy()).requestsDone, 1);
  const dir = 'photos/รอพิจารณา/1กท 55 กรุงเทพมหานคร · P6-ABCD-12', req = w.rows('vc_registration_requests')[0];
  assert.equal(w.d.pathOf('r1-REAR'), dir + '/2-หลัง.png'); assert.equal(w.d.items.get(req.photo_folder_id).shared, false);
  assert.equal((await w.tidy()).requestsWaiting, 0);
  req.status = 'APPROVED'; w.rows('vc_vehicles').push({vehicle_id: vid(9), status: 'ACTIVE', plate_normalized: '1กท55', province_code: '10'});
  SLOTS.forEach(slot => w.rows('vc_vehicle_photos').push({photo_id: 'r1-' + slot, vehicle_id: vid(9), slot, storage_ref: 'r1-' + slot, mime_type: 'image/png', status: 'ACTIVE', version: 1}));
  assert.equal((await w.tidy()).vehiclesDone, 1);
  assert.deepEqual(w.d.live().filter(p => p.includes('รอพิจารณา')), ['photos/รอพิจารณา']);
});

test('FO-12 a rejected (or expired) request goes to ไม่อนุมัติ/…: the SAME folder moves from รอพิจารณา; one rejected the same day gets its folder too', async () => {
  const w = world({vehicles: 0, layout: (d, T) => { pending(d, T); pending(d, T, 'r2'); T.vc_registration_requests[1].status = 'REJECTED'; T.vc_registration_requests[1].receipt_code = 'P6-ZZZZ-99'; }});
  assert.equal((await w.tidy()).requestsDone, 2);
  const [a, b] = w.rows('vc_registration_requests'), before = a.photo_folder_id;
  assert.equal(w.d.pathOf('r2-FRONT'), 'photos/ไม่อนุมัติ/1กท 55 กรุงเทพมหานคร · P6-ZZZZ-99/1-หน้า.png'); assert.equal(b.photo_folder_path, 'ไม่อนุมัติ/1กท 55 กรุงเทพมหานคร · P6-ZZZZ-99');
  a.status = 'EXPIRED';
  assert.equal((await w.tidy()).requestsDone, 1); assert.equal(a.photo_folder_id, before);
  assert.equal(w.d.pathOf('r1-FRONT'), 'photos/ไม่อนุมัติ/1กท 55 กรุงเทพมหานคร · P6-ABCD-12/1-หน้า.png');
  assert.equal((await w.tidy()).requestsWaiting, 0);
  for (const s of SLOTS) await w.d.media.trash('r2-' + s); // its retention
  assert.equal(w.d.live().some(p => p.includes('P6-ZZZZ-99')), false);
});

test('FO-08 approved WHILE its files move to รอพิจารณา: they end in the vehicle\'s folder, never the other way round', async () => {
  const w = world({vehicles: 0, layout: pending}), organize = w.d.media.organize;
  let first = true;
  const media = {...w.d.media, organize: async req => {
    const out = await organize(req);
    if (first) { first = false; await w.store.update('vc_registration_requests', {request_id: 'r1'}, {status: 'APPROVED'});
      w.rows('vc_vehicles').push({vehicle_id: vid(9), status: 'ACTIVE', plate_normalized: '1กท55', province_code: '10'});
      SLOTS.forEach(slot => w.rows('vc_vehicle_photos').push({photo_id: 'r1-' + slot, vehicle_id: vid(9), slot, storage_ref: 'r1-' + slot, mime_type: 'image/png', status: 'ACTIVE', version: 1})); }
    return out;
  }};
  assert.equal((await w.tidy({media})).status, 'PASS');
  assert.match(w.d.pathOf('r1-FRONT'), /^photos\/รถ\/กรุงเทพมหานคร\//); assert.equal(w.rows('vc_registration_requests')[0].photo_folder_id, undefined);
});

test('FO-09 a replaced photo: the new one has the side\'s name, the old one says it is old; a failed call is caught up at night', async () => {
  const w = world(); await w.tidy();
  await photosReplace({vehicleId: vid(1), slot: 'FRONT', base64Image: PNG, mimeType: 'image/png'}, {userId: 'u1'}, w.ctx);
  const names = () => w.d.live().filter(p => p.startsWith(HOME + '/')).map(p => p.slice(HOME.length + 1));
  assert.deepEqual(names(), ['1-หน้า.png', '2-หลัง.png', '3-ซ้าย.png', '4-ขวา.png', '5-หน้าเฉียง.png', 'รูปเดิม 2027-01-10 1-หน้า.png']);
  w.d.items.delete('v1-FRONT'); // the old file is gone (someone emptied the trash): the rest still works
  w.d.lock.free = false;
  await photosReplace({vehicleId: vid(1), slot: 'REAR', base64Image: PNG, mimeType: 'image/png'}, {userId: 'u1'}, w.ctx);
  assert.equal(w.vehicle(1).photo_folder_path, ''); w.d.lock.free = true;
  assert.equal((await w.tidy()).vehiclesDone, 1);
  assert.deepEqual(names(), ['1-หน้า.png', '2-หลัง.png', '3-ซ้าย.png', '4-ขวา.png', '5-หน้าเฉียง.png', 'รูปเดิม 2027-01-10 2-หลัง.png']);
});

test('FO-10 permanent deletion leaves no plate in Drive: photos, replaced photos, the vehicle\'s folder and an empty province folder', async () => {
  const w = world({vehicles: 2}); await w.tidy();
  await photosReplace({vehicleId: vid(1), slot: 'FRONT', base64Image: PNG, mimeType: 'image/png'}, {userId: 'u1'}, w.ctx);
  for (const i of [1, 2]) {
    w.vehicle(1).status = 'INACTIVE';
    w.rows('vc_retention_jobs').push({job_id: 'j' + i, vehicle_id: vid(i), status: 'DELETION_APPROVED', approved_by: 'u2', due_at: '2027-01-01T00:00:00.000Z', attempts: 0});
    await retentionExecute({jobId: 'j' + i}, {userId: 'w'}, w.ctx);
    assert.equal(w.d.live().some(p => p.includes('กข 100' + i)), false, 'vehicle ' + i);
    assert.equal(w.d.live().includes('photos/รถ/พิษณุโลก'), i === 1);
  }
  assert.deepEqual(w.d.live(), ['photos/รถ']); assert.equal(w.rows('vc_vehicles').length, 0);
});

test('FO-11 the reset that empties the photos folder also removes the folders with plates in their names', async () => {
  const w = world({vehicles: 2, layout: pending}); await w.tidy();
  assert.equal((await w.d.media.trashAll()).more, false);
  assert.deepEqual(w.d.live(), []);
});
