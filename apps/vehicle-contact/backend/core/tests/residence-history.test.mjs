// VC-ADR-095 PR 2: the room in the applicant's history (registrations.applicantHistory) and the phone history
// (audit.phoneHistory), and the warning badge MANY_ROOMS (his ACTIVE vehicles + the room asked are in 2 rooms or more).
// RQ-11 … RQ-15. Read only: nothing here writes a room.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk} from './support/core-harness.mjs';
import {APPLICANT_WATCH_DEFAULTS, badgesOf} from '../src/lib/domain/policies/ApplicantWatchPolicy.js';

const ON = {enabled: true, perRoom: 2, buildings: [{code: 'B1', label: 'อาคาร 1'}, {code: 'B2', label: 'อาคาร 2'}]};
let plateNo = 5000;
async function submit(h, extra = {}) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  return assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken),
    {plate: 'กข ' + plateNo++, ...extra})), 'submit');
}
const approve = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.review',
  {requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
const history = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.applicantHistory', {requestId}), 'history');
const setting = async (h, value) => assertOk(assert, await h.as('sys', 'system.config.update', {values: {residence: value}}), 'setting');
async function harness() { const h = createAcceptanceHarness(); await setting(h, ON); return h; }
const room = (b, r) => ({residenceBuilding: b, residenceRoom: r});

test('RQ-11 moved rooms: a vehicle in B1/1101 and a new request for B1/1102 → each row shows its room, MANY_ROOMS', async () => {
  const h = await harness();
  const old = await approve(h, (await submit(h, room('B1', '1101'))).requestId);
  const r = await submit(h, room('B1', 'ห้อง ๑๑๐๒'));
  const out = await history(h, r.requestId);
  assert.deepEqual([out.subject.buildingCode, out.subject.room, out.subject.buildingLabel], ['B1', '1102', 'อาคาร 1']);
  assert.deepEqual(out.vehicles.map(v => [v.vehicleId, v.buildingCode, v.room, v.buildingLabel]), [[old.vehicleId, 'B1', '1101', 'อาคาร 1']]);
  assert.deepEqual(out.requests.map(q => q.room).sort(), ['1101', '1102']);
  assert.deepEqual(out.rooms.map(x => [x.room, x.plates.length, x.asked]), [['1101', 1, false], ['1102', 0, true]]);
  const b = out.badges.find(x => x.code === 'MANY_ROOMS');
  assert.deepEqual([b.level, b.count, b.threshold], ['YELLOW', 2, 2]);
});

test('RQ-12 the same room again, or no room at all → no MANY_ROOMS', async () => {
  const h = await harness();
  await approve(h, (await submit(h, room('B1', '1101'))).requestId);
  let out = await history(h, (await submit(h, room('B1', '1101'))).requestId);
  assert.deepEqual(out.rooms.map(x => [x.room, x.plates.length, x.asked]), [['1101', 1, true]]);
  assert.equal(out.badges.some(x => x.code === 'MANY_ROOMS'), false);
  out = await history(h, (await submit(h)).requestId);
  assert.deepEqual([out.subject.buildingCode, out.subject.room, out.rooms.length], ['', '', 1]);
  assert.equal(out.badges.some(x => x.code === 'MANY_ROOMS'), false);
});

test('RQ-13 a vehicle no longer in use does not hold a room', async () => {
  const h = await harness();
  const old = await approve(h, (await submit(h, room('B1', '1101'))).requestId);
  h.store.update('vc_vehicles', {vehicle_id: old.vehicleId}, {status: 'INACTIVE'});
  const out = await history(h, (await submit(h, room('B2', '201'))).requestId);
  assert.deepEqual(out.vehicles.map(v => [v.status, v.room]), [['INACTIVE', '1101']], 'its room is still shown on the row');
  assert.deepEqual(out.rooms.map(x => [x.buildingCode, x.room]), [['B2', '201']]);
  assert.equal(out.badges.some(x => x.code === 'MANY_ROOMS'), false);
});

test('RQ-14 the phone history: rooms of the vehicles in use; a building turned off keeps its name', async () => {
  const h = await harness();
  const a = await approve(h, (await submit(h, room('B1', '1101'))).requestId);
  await approve(h, (await submit(h, room('B2', '201'))).requestId);
  await setting(h, {...ON, buildings: [ON.buildings[0], {...ON.buildings[1], active: false}]});
  const out = assertOk(assert, await h.as('sys', 'audit.phoneHistory', {phone: '0810000001'}), 'phone history');
  assert.deepEqual([out.subject.kind, out.subject.buildingCode, out.subject.room], ['PHONE', '', '']);
  assert.deepEqual(out.rooms.map(x => [x.buildingLabel, x.room, x.asked]).sort(), [['อาคาร 1', '1101', false], ['อาคาร 2', '201', false]]);
  assert.equal(out.vehicles.find(v => v.vehicleId === a.vehicleId).buildingLabel, 'อาคาร 1');
  assert.ok(out.badges.some(x => x.code === 'MANY_ROOMS'));
});

test('RQ-15 badgesOf: MANY_ROOMS from 2 rooms, fixed (not a setting)', () => {
  const none = {stolen: 0, plateHeldByOther: 0, plateByOther: 0, plateReusedSoon: 0, stickerRepeat: 0, endedInWindow: 0, rejectedInWindow: 0,
    active: 0, names: 0, accounts: 0, phoneChanges: 0, quickRetire: 0, stickerNumber: 0};
  assert.deepEqual(badgesOf({...none, rooms: 1}, APPLICANT_WATCH_DEFAULTS), []);
  assert.deepEqual(badgesOf({...none}, APPLICANT_WATCH_DEFAULTS), [], 'older facts without rooms');
  assert.deepEqual(badgesOf({...none, rooms: 3}, APPLICANT_WATCH_DEFAULTS), [{code: 'MANY_ROOMS', level: 'YELLOW', count: 3, threshold: 2}]);
  assert.equal('manyRooms' in APPLICANT_WATCH_DEFAULTS, false);
});
