// VC-ADR-092 PR 1: vehicles.retire — the owner stops using his own vehicle at once (owner 2026-12-05 "ถ้าผู้ใช้รถแจ้งว่า
// รถคันนี้ไม่ใช้แล้วนะ ระบบเรารองรับอย่างไร"); "stolen" is told to an officer who scans its sticker or searches its plate.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {RETIRE_REASONS} from '../src/use-cases/vehicle-retire.mjs';

// one approved vehicle, linked to the fixture's OWNER account (u-owner), with its QR token known
async function ownedVehicle(h, extra = {}, owner = 'u-owner') {
  const org = await h.createOrganization(), c = await h.createCampaign();
  const r = assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken), extra)), 'submit');
  const v = assertOk(assert, await h.as('reg', 'registrations.review', {requestId: r.requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: owner});
  return v;
}
const vehicle = (h, id) => h.read('vc_vehicles').find(x => x.vehicle_id === id);
const qrs = (h, id) => h.read('vc_qr_tokens').filter(q => q.vehicle_id === id);

test('RET-01 the owner stops using his vehicle: INACTIVE, every QR revoked, a retention job, the reason kept, audited', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  assert.deepEqual(assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, reason: 'SOLD'}), 'retire'),
    {vehicleId: v.vehicleId, status: 'INACTIVE', reason: 'SOLD'});
  const row = vehicle(h, v.vehicleId);
  assert.deepEqual([row.status, row.retire_reason, row.retire_note, row.retired_by_owner, row.stolen_reported_at], ['INACTIVE', 'SOLD', '', true, undefined]);
  assert.deepEqual(qrs(h, v.vehicleId).map(q => [q.status, q.revoke_reason]), [['REVOKED', 'VEHICLE_SOLD']]);
  assert.equal(h.read('vc_retention_jobs').filter(j => j.vehicle_id === v.vehicleId).length, 1);
  assert.deepEqual(h.read('vc_change_audit').filter(a => a.entity_id === v.vehicleId && a.actor_id === 'u-owner').map(a => a.action), ['VEHICLE_RETIRED_BY_OWNER']);
  // the vehicle is gone from "my vehicles"
  const mine = assertOk(assert, await h.as('owner', 'vehicles.listMine', {}), 'mine');
  assert.equal((mine.items || mine).length, 0);
});

test('RET-02 not his vehicle, no such vehicle, staff → refused alike; nothing written', async () => {
  const h = createAcceptanceHarness();
  const other = await ownedVehicle(h, {}, 'u-someone-else');
  const before = JSON.stringify([h.read('vc_vehicles'), h.read('vc_qr_tokens'), h.read('vc_change_audit').length]);
  assertError(assert, await h.as('owner', 'vehicles.retire', {vehicleId: other.vehicleId, reason: 'SOLD'}), 'OWNERSHIP_NOT_VERIFIED', 'another owner');
  assertError(assert, await h.as('owner', 'vehicles.retire', {vehicleId: 'no-such-vehicle', reason: 'SOLD'}), 'OWNERSHIP_NOT_VERIFIED', 'none');
  assertError(assert, await h.as('staff', 'vehicles.retire', {vehicleId: other.vehicleId, reason: 'SOLD'}), 'FORBIDDEN', 'staff');
  assertError(assert, await h.as('reg', 'vehicles.retire', {vehicleId: other.vehicleId, reason: 'SOLD'}), 'FORBIDDEN', 'registration admin uses vehicles.cancel');
  assert.equal(JSON.stringify([h.read('vc_vehicles'), h.read('vc_qr_tokens'), h.read('vc_change_audit').length]), before);
});

test('RET-03 the reason is one of five; OTHER needs a note; a note is at most 200 characters, no formula', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  assert.deepEqual(RETIRE_REASONS, ['SOLD', 'NOT_USED', 'STOLEN', 'MOVED', 'OTHER']);
  for (const bad of [{reason: 'GONE'}, {reason: 'OTHER'}, {reason: 'OTHER', note: '  '}, {reason: 'SOLD', note: 'x'.repeat(201)}, {reason: 'SOLD', note: '=HYPERLINK(1)'}, {}])
    assertError(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, ...bad}), 'INVALID_REQUEST', JSON.stringify(bad));
  assert.equal(vehicle(h, v.vehicleId).status, 'ACTIVE');
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, reason: 'OTHER', note: ' ให้ลูกใช้ '}), 'other + note');
  assert.deepEqual([vehicle(h, v.vehicleId).retire_reason, vehicle(h, v.vehicleId).retire_note], ['OTHER', 'ให้ลูกใช้']);
  assert.deepEqual(qrs(h, v.vehicleId).map(q => q.revoke_reason), ['VEHICLE_CANCELLED']);
});

test('RET-04 once only: a stopped vehicle cannot be stopped again', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, reason: 'NOT_USED'}), 'first');
  assertError(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, reason: 'NOT_USED'}), 'VEHICLE_NOT_ACTIVE', 'second');
  assert.equal(h.read('vc_retention_jobs').filter(j => j.vehicle_id === v.vehicleId).length, 1);
});

test('RET-05 stolen: the sticker scan and the plate search tell the officer; both are logged', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  const before = assertOk(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'scan before');
  assert.equal(before.vehicleId, v.vehicleId);
  assertOk(assert, await h.as('owner', 'vehicles.retire', {vehicleId: v.vehicleId, reason: 'STOLEN'}), 'stolen');
  assert.ok(vehicle(h, v.vehicleId).stolen_reported_at);
  assert.deepEqual(qrs(h, v.vehicleId).map(q => q.revoke_reason), ['STOLEN']);
  assertError(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'VEHICLE_REPORTED_STOLEN', 'scan');
  const plate = vehicle(h, v.vehicleId);
  assertError(assert, await h.as('staff', 'vehicles.lookup', {plate: plate.plate_normalized, province: plate.province_code}), 'VEHICLE_REPORTED_STOLEN', 'search');
  const logged = h.read('vc_lookup_audit').filter(a => a.vehicle_id === v.vehicleId && a.result === 'REPORTED_STOLEN').map(a => a.lookup_source).sort();
  assert.deepEqual(logged, ['PLATE', 'QR']);
});

test('RET-06 unchanged: staff cancel, a revoked sticker without a stolen report, a plate never registered', async () => {
  const h = createAcceptanceHarness();
  const v = await ownedVehicle(h);
  assertOk(assert, await h.as('reg', 'vehicles.cancel', {vehicleId: v.vehicleId}), 'staff cancel');
  const row = vehicle(h, v.vehicleId);
  assert.deepEqual([row.status, row.retire_reason, row.retired_by_owner], ['INACTIVE', undefined, undefined]);
  assert.deepEqual(qrs(h, v.vehicleId).map(q => q.revoke_reason), ['VEHICLE_CANCELLED']);
  assert.deepEqual(h.read('vc_change_audit').filter(a => a.entity_id === v.vehicleId && a.action.startsWith('VEHICLE_')).map(a => a.action), ['VEHICLE_CANCELLED']);
  assertError(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'QR_REVOKED', 'revoked, not stolen');
  const r = await h.as('staff', 'vehicles.lookup', {plate: 'ขข 9999', province: 'TH-10'});
  assert.equal(r.ok, true); assert.equal(r.data, null);
});
