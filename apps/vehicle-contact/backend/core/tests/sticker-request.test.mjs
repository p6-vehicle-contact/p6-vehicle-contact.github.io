// VC-ADR-092 PR 2: stickers.request — the owner asks for a new sticker; LOST / STOLEN revoke the old one at once (owner
// 2026-12-07 "ยกเลิกทันที"); the registration admin approves in the change queue and the new QR is issued in that commit.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {STICKER_REASONS} from '../src/use-cases/sticker-request.mjs';

let plateNo = 1000;
async function ownedVehicle(h, owner = 'u-owner') {
  const org = await h.createOrganization(), c = await h.createCampaign();
  const r = assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken), {plate: 'กข ' + plateNo++})), 'submit');
  const v = assertOk(assert, await h.as('reg', 'registrations.review', {requestId: r.requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: owner});
  return v;
}
const qrs = (h, id) => h.read('vc_qr_tokens').filter(q => q.vehicle_id === id);
const requests = (h, id) => h.read('vc_change_requests').filter(r => r.vehicle_id === id);
const actions = (h, ids) => h.read('vc_change_audit').filter(a => ids.includes(a.entity_id)).map(a => a.action);

test('STK-01 LOST: the old sticker stops answering at once; the request waits in the change queue', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'LOST'}), 'request');
  assert.deepEqual([r.status, r.revoked], ['PENDING', true]);
  assert.deepEqual(qrs(h, v.vehicleId).map(q => [q.status, q.revoke_reason, q.revoked_by]), [['REVOKED', 'LOST', 'u-owner']]);
  assertError(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'QR_REVOKED', 'old sticker');
  const row = requests(h, v.vehicleId)[0];
  assert.deepEqual([row.request_type, row.status, JSON.parse(row.proposed_delta)], ['STICKER', 'PENDING', {reason: 'LOST', note: ''}]);
  const queue = assertOk(assert, await h.as('reg', 'changes.listPending', {}), 'queue');
  const item = (queue.items || queue).find(i => i.requestId === r.requestId);
  assert.deepEqual([item.requestType, item.proposedDelta.reason], ['STICKER', 'LOST']);
  assert.ok(actions(h, [v.vehicleId, r.requestId]).includes('STICKER_REQUESTED'));
  assert.ok(actions(h, [v.vehicleId]).includes('QR_REVOKED'));
});

test('STK-02 DAMAGED: the old sticker keeps working until approval; approval = one new ACTIVE QR in the print queue', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'DAMAGED'}), 'request');
  assert.equal(r.revoked, false);
  assertOk(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'still answers');
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: r.requestId, decision: 'APPROVE'}), 'approve');
  const list = qrs(h, v.vehicleId), old = list.find(q => q.status === 'REVOKED'), fresh = list.filter(q => q.status === 'ACTIVE');
  assert.equal(fresh.length, 1);
  assert.deepEqual([old.revoke_reason, fresh[0].reason, fresh[0].replaces_qr_id], ['DAMAGED', 'DAMAGED', old.qr_id]);
  assertError(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'QR_REVOKED', 'old after approval');
  assert.equal(h.read('vc_vehicles').find(x => x.vehicle_id === v.vehicleId).qr_print_state, 'NOT_PRINTED');
  assert.equal(requests(h, v.vehicleId)[0].status, 'APPROVED');
  assert.ok(actions(h, [v.vehicleId]).includes('QR_REPLACED'));
});

test('STK-03 STOLEN approved after the revoke: the new QR replaces the revoked one; nothing else on the vehicle changes', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const before = {...h.read('vc_vehicles').find(x => x.vehicle_id === v.vehicleId)};
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'STOLEN'}), 'request');
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: r.requestId, decision: 'APPROVE'}), 'approve');
  const list = qrs(h, v.vehicleId);
  assert.deepEqual(list.map(q => q.status).sort(), ['ACTIVE', 'REVOKED']);
  assert.equal(list.find(q => q.status === 'ACTIVE').replaces_qr_id, list.find(q => q.status === 'REVOKED').qr_id);
  const after = h.read('vc_vehicles').find(x => x.vehicle_id === v.vehicleId);
  for (const k of ['status', 'plate_normalized', 'make', 'model', 'color', 'owner_user_id', 'stolen_reported_at']) assert.equal(after[k], before[k], k);
});

test('STK-04 one pending sticker request per vehicle; a change request does not block it', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  assertOk(assert, await h.as('owner', 'changes.submit', {vehicleId: v.vehicleId, color: 'แดง'}), 'change');
  assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'DAMAGED'}), 'first');
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'LOST'}), 'STICKER_REQUEST_PENDING', 'second');
  assert.equal(qrs(h, v.vehicleId).filter(q => q.status === 'ACTIVE').length, 1, 'the refused LOST revoked nothing');
});

test('STK-05 rejected: no new QR; a LOST sticker stays revoked (staff can issue one with qr.issue)', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'LOST'}), 'request');
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: r.requestId, decision: 'REJECT', reason: 'OTHER'}), 'reject');
  assert.deepEqual(qrs(h, v.vehicleId).map(q => q.status), ['REVOKED']);
  assert.equal(requests(h, v.vehicleId)[0].status, 'REJECTED');
});

test('STK-06 refused alike: not his / no such vehicle; staff FORBIDDEN; not ACTIVE; bad reason or note; nothing written', async () => {
  const h = createAcceptanceHarness();
  assert.deepEqual(STICKER_REASONS, ['LOST', 'DAMAGED', 'STOLEN', 'OTHER', 'RENEW']);
  const other = await ownedVehicle(h, 'u-someone-else'), mine = await ownedVehicle(h);
  const snap = () => JSON.stringify([h.read('vc_change_requests'), h.read('vc_qr_tokens')]);
  const before = snap();
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: other.vehicleId, reason: 'LOST'}), 'OWNERSHIP_NOT_VERIFIED', 'another owner');
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: 'no-such', reason: 'LOST'}), 'OWNERSHIP_NOT_VERIFIED', 'none');
  assertError(assert, await h.as('staff', 'stickers.request', {vehicleId: mine.vehicleId, reason: 'LOST'}), 'FORBIDDEN', 'staff');
  for (const bad of [{reason: 'GONE'}, {reason: 'EXPIRED'}, {reason: 'OTHER'}, {reason: 'LOST', note: 'x'.repeat(201)}, {reason: 'LOST', note: '=1+1'}, {}])
    assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: mine.vehicleId, ...bad}), 'INVALID_REQUEST', JSON.stringify(bad));
  assert.equal(snap(), before);
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: mine.vehicleId, reason: 'SOLD'}), 'retire');
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: mine.vehicleId, reason: 'LOST'}), 'VEHICLE_NOT_ACTIVE', 'retired');
});

test('STK-07 unchanged: a change request is approved exactly as before; the owner sees both kinds in his own list', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const c = assertOk(assert, await h.as('owner', 'changes.submit', {vehicleId: v.vehicleId, color: 'แดง'}), 'change');
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: c.requestId, decision: 'APPROVE'}), 'approve change');
  assert.equal(h.read('vc_vehicles').find(x => x.vehicle_id === v.vehicleId).color, 'แดง');
  assert.equal(qrs(h, v.vehicleId).filter(q => q.status === 'ACTIVE').length, 1, 'no new QR for a change');
  assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'OTHER', note: 'ซีด'}), 'sticker');
  const mine = assertOk(assert, await h.as('owner', 'changes.listMine', {}), 'mine');
  assert.deepEqual((mine.items || mine).map(i => i.requestType).sort(), ['CHANGE', 'STICKER']);
});
