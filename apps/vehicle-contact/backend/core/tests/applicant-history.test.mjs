// VC-ADR-092 PR 4: registrations.applicantHistory — the applicant's history and warning badges at approval. AH-01 … AH-08
// of BRIEF_OWNER_REQUESTS_20261207 (owner 2026-12-07 "ข้อ 1 เพิ่มตามเสนอ").
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {APPLICANT_WATCH_DEFAULTS, parseApplicantWatch, badgesOf} from '../src/lib/domain/policies/ApplicantWatchPolicy.js';

let plateNo = 3000;
async function submit(h, extra = {}) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  return assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken),
    {plate: 'กข ' + plateNo++, ...extra})), 'submit');
}
const approve = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.review', {requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
const reject = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.review', {requestId, decision: 'REJECT', reason: 'PHOTO_UNCLEAR'}), 'reject');
const history = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.applicantHistory', {requestId}), 'history');
const codes = r => r.badges.map(b => b.code);

test('AH-01 a first-time applicant: his request only, no badge; viewing is audited', async () => {
  const h = createAcceptanceHarness();
  const r = await submit(h);
  const out = await history(h, r.requestId);
  assert.deepEqual([out.subject.kind, out.subject.phone, out.requests.length, out.vehicles.length, out.badges], ['REGISTRATION', '0810000001', 1, 0, []]);
  assert.deepEqual(out.watch, APPLICANT_WATCH_DEFAULTS);
  assert.ok(h.read('vc_change_audit').some(a => a.action === 'APPLICANT_HISTORY_VIEWED' && a.entity_id === r.requestId));
});

test('AH-02 the four parts: vehicles (held days, who ended it), requests (rejected + reason + reviewer), stickers, changes', async () => {
  const h = createAcceptanceHarness();
  const a = await submit(h); const va = await approve(h, a.requestId);
  const b = await submit(h); await reject(h, b.requestId);
  h.store.update('vc_vehicles', {vehicle_id: va.vehicleId}, {owner_user_id: 'u-owner'});
  assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: va.vehicleId, reason: 'DAMAGED'}), 'sticker');
  assertOk(assert, await h.as('owner', 'changes.submit', {vehicleId: va.vehicleId, color: 'แดง'}), 'change');
  const c = await submit(h);
  const out = await history(h, c.requestId);
  assert.deepEqual(out.requests.map(r => r.status).sort(), ['APPROVED', 'PENDING_APPROVAL', 'REJECTED']);
  const rej = out.requests.find(r => r.status === 'REJECTED');
  assert.equal(rej.reviewReason, 'PHOTO_UNCLEAR'); assert.ok(rej.reviewedBy, 'the reviewer name');
  assert.deepEqual(out.vehicles.map(v => [v.vehicleId, v.status, v.stickers, v.endedBy]), [[va.vehicleId, 'ACTIVE', 1, '']]);
  assert.equal(out.stickers.length, 1);
  assert.deepEqual(out.changes.map(x => x.type).sort(), ['CHANGE', 'STICKER']);
  assert.deepEqual(out.changes.find(x => x.type === 'CHANGE').fields, ['color'], 'the field names only, never values');
});

test('AH-03 badges: rejected often, many vehicles, changing vehicles, quick retire, stolen (red)', async () => {
  const h = createAcceptanceHarness();
  for (let i = 0; i < 2; i++) await reject(h, (await submit(h)).requestId);
  const vehicles = [];
  for (let i = 0; i < 3; i++) vehicles.push(await approve(h, (await submit(h)).requestId));
  for (const v of vehicles) h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: 'u-owner'});
  let out = await history(h, (await submit(h)).requestId);
  assert.deepEqual(codes(out), ['REJECTED_OFTEN', 'MANY_ACTIVE']);
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: vehicles[0].vehicleId, reason: 'SOLD'}), 'retire');
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: vehicles[1].vehicleId, reason: 'STOLEN'}), 'stolen');
  out = await history(h, (await submit(h)).requestId);
  assert.deepEqual(codes(out), ['STOLEN_REPORTED', 'CANCEL_RESUBMIT', 'REJECTED_OFTEN', 'QUICK_RETIRE']);
  assert.equal(out.badges[0].level, 'RED');
  assert.deepEqual(out.vehicles.filter(v => v.status === 'INACTIVE').map(v => [v.endedBy, v.heldDays, v.retireReason]).sort(), [['OWNER', 0, 'SOLD'], ['OWNER', 0, 'STOLEN']]);
});

test('AH-04 the plate: held by someone else (red), had someone else, ended under someone else lately', async () => {
  const h = createAcceptanceHarness();
  const other = await submit(h, {plate: 'ขค 1111', contactPhone: '0899999999', contactName: 'Another Person'});
  const vo = await approve(h, other.requestId);
  // submit refuses a plate in use, so a request naming it is made by hand (an older request, or a staff intake)
  const mine = await submit(h, {plate: 'ขค 2222'}), held = h.read('vc_vehicles').find(v => v.vehicle_id === vo.vehicleId);
  const app = JSON.parse(h.read('vc_registration_requests').find(r => r.request_id === mine.requestId).application_json);
  h.store.update('vc_registration_requests', {request_id: mine.requestId},
    {application_json: JSON.stringify({...app, plate_normalized: held.plate_normalized, province_code: held.province_code})});
  let out = await history(h, mine.requestId);
  assert.deepEqual(codes(out).slice(0, 2), ['PLATE_HELD_BY_OTHER', 'PLATE_BY_OTHER']);
  assertOk(assert, await h.as('reg', 'vehicles.cancel', {vehicleId: vo.vehicleId}), 'cancel');
  out = await history(h, mine.requestId);
  assert.ok(!codes(out).includes('PLATE_HELD_BY_OTHER'));
  assert.ok(codes(out).includes('PLATE_BY_OTHER') && codes(out).includes('PLATE_REUSED_SOON'));
});

test('AH-05 one phone, two names; a sticker request in the change queue shows the same history', async () => {
  const h = createAcceptanceHarness();
  const v = await approve(h, (await submit(h, {contactName: 'Name One'})).requestId);
  await submit(h, {contactName: 'Name  Two'});
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: 'u-owner'});
  const s = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'LOST'}), 'sticker');
  const out = await history(h, s.requestId);
  assert.equal(out.subject.kind, 'STICKER');
  assert.ok(codes(out).includes('PHONE_MANY_NAMES'));
  assert.deepEqual(out.names.sort(), ['Name One', 'Name Two']);
});

test('AH-06 the thresholds are a setting: the system admin changes them, audited; bad values refused', async () => {
  const h = createAcceptanceHarness();
  assertOk(assert, await h.as('sys', 'system.config.update', {values: {applicant_watch: {rejectedOften: 1}}}), 'set');
  await reject(h, (await submit(h)).requestId);
  const out = await history(h, (await submit(h)).requestId);
  assert.equal(out.watch.rejectedOften, 1);
  assert.deepEqual(codes(out), ['REJECTED_OFTEN']);
  assert.ok(h.read('vc_change_audit').some(a => a.action === 'APPLICANT_WATCH_UPDATED'));
  for (const bad of [{rejectedOften: 0}, {windowMonths: 61}, {nope: 1}, {stickerNth: 1.5}])
    assert.throws(() => parseApplicantWatch(bad), /INVALID_SETTING_VALUE/, JSON.stringify(bad));
  assert.equal((await h.as('sys', 'system.config.update', {values: {applicant_watch: {rejectedOften: 0}}})).ok, false);
});

test('AH-07 who may read: registration admin yes; staff and owner FORBIDDEN; unknown request NOT_FOUND', async () => {
  const h = createAcceptanceHarness();
  const r = await submit(h);
  assertError(assert, await h.as('staff', 'registrations.applicantHistory', {requestId: r.requestId}), 'FORBIDDEN', 'staff');
  assertError(assert, await h.as('owner', 'registrations.applicantHistory', {requestId: r.requestId}), 'FORBIDDEN', 'owner');
  assertError(assert, await h.as('reg', 'registrations.applicantHistory', {requestId: 'no-such'}), 'NOT_FOUND', 'missing');
});

test('AH-08 the badge rule: a count reaches its threshold; every other badge stays off', () => {
  const zero = {stolen: 0, plateHeldByOther: 0, plateByOther: 0, plateReusedSoon: 0, stickerRepeat: 0, endedInWindow: 0, rejectedInWindow: 0,
    active: 0, names: 1, accounts: 1, phoneChanges: 0, quickRetire: 0, stickerNumber: 1};
  assert.deepEqual(badgesOf(zero, APPLICANT_WATCH_DEFAULTS), []);
  assert.deepEqual(badgesOf({...zero, stickerRepeat: 2, phoneChanges: 1, stickerNumber: 3, accounts: 2}, APPLICANT_WATCH_DEFAULTS).map(b => [b.code, b.count, b.threshold]),
    [['STICKER_REPEAT', 2, 2], ['PHONE_MANY_ACCOUNTS', 2, 2], ['STICKER_NTH', 3, 3]]);
});
