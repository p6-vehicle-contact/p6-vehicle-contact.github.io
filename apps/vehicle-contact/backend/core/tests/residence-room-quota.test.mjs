// VC-ADR-095: building + room on a vehicle and at most N vehicles per room (brief BRIEF_RESIDENCE_ROOM_QUOTA_20261208,
// owner "อนุมัติ เริ่ม PR 1"; a full room may be approved over N with a reason). RQ-01 … RQ-10.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError, asyncStoreOver} from './support/core-harness.mjs';
import {parseResidence, normalizeRoom, readResidence} from '../src/lib/domain/policies/ResidencePolicy.js';
import {roomQuota, guardWrite} from '../src/use-cases/room-quota.mjs';

const ON = {enabled: true, perRoom: 2, buildings: [{code: 'B1', label: 'อาคาร 1'}, {code: 'B2', label: 'อาคาร 2'}, {code: 'OLD', label: 'อาคารเก่า', active: false}]};
let plateNo = 3000;
async function submit(h, extra = {}) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  return assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken),
    {plate: 'กข ' + plateNo++, ...extra})), 'submit');
}
const review = (h, requestId, extra = {}) => h.as('reg', 'registrations.review', {requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true, ...extra});
const setting = (h, value) => h.as('sys', 'system.config.update', {values: {residence: value}});
async function harness(value = ON) { const h = createAcceptanceHarness(); assertOk(assert, await setting(h, value), 'setting'); return h; }
const vehicle = (h, vehicleId) => h.store.one('vc_vehicles', {vehicle_id: vehicleId});
const audits = (h, action) => h.read('vc_change_audit').filter(r => r.action === action && (action !== 'REGISTRATION_APPROVED' || r.entity_type === 'vehicle'));
const inRoom = {residenceBuilding: 'B1', residenceRoom: '1101'};

test('RQ-01 the setting: OFF by default, checked, audited; the form gets the active buildings only', async () => {
  assert.deepEqual(readResidence(null), {enabled: false, perRoom: 2, buildings: []});
  for (const bad of [{...ON, perRoom: 0}, {...ON, perRoom: 21}, {...ON, buildings: []}, {...ON, buildings: [{code: 'B1', label: 'a'}, {code: 'b1', label: 'b'}]},
    {...ON, buildings: [{code: 'ห้า', label: 'x'}]}, {...ON, extra: 1}, {...ON, buildings: [{code: 'B9', label: '=cmd'}]}])
    assert.throws(() => parseResidence(bad), /INVALID_SETTING_VALUE/);
  const h = createAcceptanceHarness();
  assert.equal((await setting(h, {...ON, perRoom: 99})).ok, false, 'bad value refused');
  assertOk(assert, await setting(h, ON), 'saved');
  assert.match(audits(h, 'RESIDENCE_UPDATED').at(-1).redacted_summary, /enabled=false .* -> enabled=true perRoom=2 buildings=2\/3/);
  const got = assertOk(assert, await h.as('sys', 'system.config.get', {}), 'get');
  assert.equal(got.residence.buildings.length, 3);
  const c = await h.createCampaign();
  const v = assertOk(assert, await h.call('campaigns.validate', {campaignToken: c.campaignToken}), 'validate');
  assert.deepEqual(v.residence, {enabled: true, perRoom: 2, buildings: [{code: 'B1', label: 'อาคาร 1'}, {code: 'B2', label: 'อาคาร 2'}]});
  for (const who of ['reg', 'staff']) assertError(assert, await h.as(who, 'system.config.update', {values: {residence: ON}}), 'FORBIDDEN', who);
});

test('RQ-02 a room as typed becomes one form; bad building / room / half a pair are refused at submit or approval', async () => {
  assert.deepEqual(['1101', ' ห้อง 1101 ', '๑๑๐๑', 'a-12'].map(normalizeRoom), ['1101', '1101', '1101', 'A-12']);
  for (const bad of ['', '   ', 'x'.repeat(21), '11;01']) assert.throws(() => normalizeRoom(bad), /INVALID_ROOM/);
  const h = await harness();
  const c = await h.createCampaign(), org = await h.createOrganization(), photos = await h.stagePhotos(c.campaignToken);
  assertError(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, photos, {residenceBuilding: 'B1'})), 'INVALID_RESIDENCE', 'half');
  assertError(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, photos, {residenceBuilding: 'B1', residenceRoom: '11;01'})), 'INVALID_ROOM', 'room');
  const a = await submit(h, {residenceBuilding: 'OLD', residenceRoom: '1'});
  assertError(assert, await review(h, a.requestId), 'UNKNOWN_BUILDING', 'a building turned off: the reviewer picks another');
  assertError(assert, await review(h, a.requestId, {residenceBuilding: 'NOPE', residenceRoom: '1'}), 'UNKNOWN_BUILDING', 'unknown');
  assertOk(assert, await review(h, a.requestId, {residenceBuilding: 'B2', residenceRoom: '1'}), 'fixed by the reviewer');
});

test('RQ-03 a non-resident is exactly as before: no building fields on the request or the vehicle, no guard row', async () => {
  const h = await harness();
  const a = await submit(h);
  const app = JSON.parse(h.store.one('vc_registration_requests', {request_id: a.requestId}).application_json);
  assert.equal('residence_building' in app, false);
  const v = assertOk(assert, await review(h, a.requestId), 'approve');
  assert.equal('building_code' in vehicle(h, v.vehicleId), false);
  assert.equal(h.read('vc_room_guards').length, 0);
  assert.doesNotMatch(audits(h, 'REGISTRATION_APPROVED').at(-1).redacted_summary, /room=/);
});

test('RQ-04 N per room: two fit, the third is ROOM_FULL; with a reason it is approved and audited', async () => {
  const h = await harness();
  for (const room of ['1101', ' ห้อง ๑๑๐๑ ']) {
    const v = assertOk(assert, await review(h, (await submit(h, {residenceBuilding: 'b1', residenceRoom: room})).requestId), room);
    assert.deepEqual([vehicle(h, v.vehicleId).building_code, vehicle(h, v.vehicleId).room], ['B1', '1101']);
  }
  const third = await submit(h, inRoom);
  assertError(assert, await review(h, third.requestId), 'ROOM_FULL', 'third');
  assertError(assert, await review(h, third.requestId, {quotaReason: '=cmd'}), 'INVALID_QUOTA_REASON', 'bad reason');
  assert.equal(h.store.one('vc_registration_requests', {request_id: third.requestId}).status, 'PENDING_APPROVAL', 'nothing written');
  assertOk(assert, await review(h, third.requestId, {quotaReason: 'ผู้บังคับบัญชาอนุญาต'}), 'over N with a reason');
  const o = audits(h, 'ROOM_QUOTA_OVERRIDDEN');
  assert.equal(o.length, 1);
  assert.match(o[0].redacted_summary, /room=B1\/1101 used=2 limit=2 reason=ผู้บังคับบัญชาอนุญาต/);
  assert.equal(h.read('vc_room_guards').length, 1, 'one guard row per room');
  // another room of the same building is free
  assertOk(assert, await review(h, (await submit(h, {residenceBuilding: 'B1', residenceRoom: '1102'})).requestId), 'other room');
});

test('RQ-05 the reviewer changes the room or says "not a resident"; the audit keeps what was asked', async () => {
  const h = await harness();
  const a = await submit(h, inRoom);
  const v = assertOk(assert, await review(h, a.requestId, {residenceBuilding: 'B2', residenceRoom: '201'}), 'moved at approval');
  assert.deepEqual([vehicle(h, v.vehicleId).building_code, vehicle(h, v.vehicleId).room], ['B2', '201']);
  assert.match(audits(h, 'REGISTRATION_APPROVED').at(-1).redacted_summary, /room=B2\/201 asked=B1\/1101/);
  const b = await submit(h, inRoom);
  const w = assertOk(assert, await review(h, b.requestId, {residenceNone: true}), 'not a resident');
  assert.equal('building_code' in vehicle(h, w.vehicleId), false);
  assert.match(audits(h, 'REGISTRATION_APPROVED').at(-1).redacted_summary, /room=none asked=B1\/1101/);
});

test('RQ-06 a move = vehicles.update: version-guarded, N counted (this vehicle not), reason over N, "not a resident" clears', async () => {
  const h = await harness({...ON, perRoom: 1});
  const x = assertOk(assert, await review(h, (await submit(h, inRoom)).requestId), 'x');
  const y = assertOk(assert, await review(h, (await submit(h, {residenceBuilding: 'B1', residenceRoom: '1102'})).requestId), 'y');
  const ver = id => Number(vehicle(h, id).version);
  assertOk(assert, await h.as('reg', 'vehicles.update', {vehicleId: x.vehicleId, expectedVersion: ver(x.vehicleId), ...inRoom}), 'same room: no change');
  assertError(assert, await h.as('reg', 'vehicles.update', {vehicleId: y.vehicleId, expectedVersion: ver(y.vehicleId), ...inRoom}), 'ROOM_FULL', 'full');
  assertError(assert, await h.as('reg', 'vehicles.update', {vehicleId: y.vehicleId, expectedVersion: ver(y.vehicleId) - 1, ...inRoom, quotaReason: 'x'}), 'VERSION_CONFLICT', 'stale');
  assertOk(assert, await h.as('reg', 'vehicles.update', {vehicleId: y.vehicleId, expectedVersion: ver(y.vehicleId), ...inRoom, quotaReason: 'ครอบครัวเดียวกัน'}), 'over with reason');
  assert.equal(vehicle(h, y.vehicleId).room, '1101');
  assert.match(audits(h, 'VEHICLE_UPDATED').at(-1).redacted_summary, /room B1\/1102 -> B1\/1101/);
  assert.equal(audits(h, 'ROOM_QUOTA_OVERRIDDEN').length, 1);
  assertOk(assert, await h.as('reg', 'vehicles.update', {vehicleId: y.vehicleId, expectedVersion: ver(y.vehicleId), residenceNone: true}), 'moved out');
  assert.deepEqual([vehicle(h, y.vehicleId).building_code, vehicle(h, y.vehicleId).room], ['', '']);
  assert.match(audits(h, 'VEHICLE_UPDATED').at(-1).redacted_summary, /room B1\/1101 -> none/);
});

test('RQ-07 a cancelled vehicle frees its place by itself (only ACTIVE counts; nothing deleted)', async () => {
  const h = await harness({...ON, perRoom: 1});
  const x = assertOk(assert, await review(h, (await submit(h, inRoom)).requestId), 'x');
  const next = await submit(h, inRoom);
  assertError(assert, await review(h, next.requestId), 'ROOM_FULL', 'full');
  assertOk(assert, await h.as('reg', 'vehicles.cancel', {vehicleId: x.vehicleId}), 'cancel');
  assertOk(assert, await review(h, next.requestId), 'the place is free');
  assert.equal(h.read('vc_room_guards').length, 1, 'the guard row stays, holds no count');
});

test('RQ-08 two approvals into one room at once: both counted an empty room, the second commit collides on the guard', async () => {
  const h = await harness({...ON, perRoom: 1});
  const store = asyncStoreOver(h.store), room = {building_code: 'B1', room: '1101'};
  const first = await roomQuota(store, room, 'veh-a', 1), second = await roomQuota(store, room, 'veh-b', 1);
  assert.deepEqual([first.over, second.over], [false, false], 'each alone sees a free place');
  await store.writeMany([guardWrite(first, {vehicleId: 'veh-a', at: 'now', actorId: 'u'})]);
  await assert.rejects(store.writeMany([guardWrite(second, {vehicleId: 'veh-b', at: 'now', actorId: 'u'})]), /DUPLICATE_KEY/,
    'the approval maps this to WRITE_CONFLICT and counts again');
  // once the room has its guard row, the next commit is an update carrying the version it read
  const later = await roomQuota(store, room, 'veh-c', 1);
  assert.equal(guardWrite({...later, guard: {row: later.guard.row, version: 'v-read'}}, {vehicleId: 'veh-c', at: 'now'}).ifVersion, 'v-read');
});

test('RQ-09 switch OFF: what a request asked is kept but unused; the reviewer cannot set a room; a move is refused', async () => {
  const h = await harness();
  const a = await submit(h, inRoom);
  assertOk(assert, await setting(h, {...ON, enabled: false}), 'OFF');
  assertError(assert, await review(h, a.requestId, {residenceBuilding: 'B1', residenceRoom: '1'}), 'RESIDENCE_DISABLED', 'reviewer');
  const v = assertOk(assert, await review(h, a.requestId), 'approve');
  assert.equal('building_code' in vehicle(h, v.vehicleId), false);
  assertError(assert, await h.as('reg', 'vehicles.update', {vehicleId: v.vehicleId, expectedVersion: Number(vehicle(h, v.vehicleId).version), ...inRoom}), 'RESIDENCE_DISABLED', 'move');
});

test('RQ-10 the review screen gets the buildings, what was asked and who is already in that room', async () => {
  const h = await harness();
  const x = assertOk(assert, await review(h, (await submit(h, {...inRoom, plate: 'ทด 1'})).requestId), 'x');
  const a = await submit(h, inRoom);
  const d = assertOk(assert, await h.as('reg', 'registrations.detail', {requestId: a.requestId}), 'detail');
  assert.deepEqual(d.residence.asked, {buildingCode: 'B1', room: '1101'});
  assert.equal(d.residence.buildings.length, 2);
  assert.deepEqual([d.residence.room.used, d.residence.room.limit, d.residence.room.plates.map(p => p.plate)], [1, 2, [vehicle(h, x.vehicleId).plate_normalized]]);
  const none = assertOk(assert, await h.as('reg', 'registrations.detail', {requestId: (await submit(h)).requestId}), 'non-resident');
  assert.deepEqual([none.residence.asked, none.residence.room], [null, null]);
});
