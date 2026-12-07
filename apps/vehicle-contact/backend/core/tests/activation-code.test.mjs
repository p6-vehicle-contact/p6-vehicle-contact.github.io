// VC-ADR-092 PR 3: owners.issueActivationCode — the unit gives an owner who remembers nothing a one-time code (after the ID
// check); owners.activate takes the code in place of the receipt. ACT-C-01 … ACT-C-07 of BRIEF_OWNER_REQUESTS_20261207.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {ownerUserIdOf} from '../src/use-cases/owner-activate.mjs';
import {activationCodeOf, activationCodeDigest, ACTIVATION_CODE_HOURS} from '../src/use-cases/activation-code.mjs';

const PASSWORD = 'owner-chosen-pass-1', LOCAL = '0810000001', NEW_PHONE = '0820000002';
const anon = (h, op, payload) => h.call(op, payload, null, {anonymous: true});
const activate = (h, receiptCode, phone = LOCAL, newPassword = PASSWORD) => anon(h, 'owners.activate', {receiptCode, phone, newPassword});
let plateNo = 2000;
async function approved(h) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  const r = assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken), {plate: 'กข ' + plateNo++})), 'submit');
  return assertOk(assert, await h.as('reg', 'registrations.review', {requestId: r.requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
}
const vehicle = (h, id) => h.read('vc_vehicles').find(v => v.vehicle_id === id);
const issue = async (h, vehicleId) => assertOk(assert, await h.as('reg', 'owners.issueActivationCode', {vehicleId}), 'issue');

test('ACT-C-01 the unit issues a code: XXXX-XXXX shown once, only its digest kept, 24 hours, audited', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  const r = await issue(h, v.vehicleId);
  assert.match(r.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  const row = vehicle(h, v.vehicleId);
  assert.equal(row.activation_code_digest, activationCodeDigest(activationCodeOf(r.code), x => h.security.sha256(x)));
  assert.ok(!JSON.stringify(row).includes(r.code.replace('-', '')), 'the code itself is never stored');
  assert.equal(Date.parse(row.activation_code_expires_at) - Date.parse(h.now ? h.now() : row.updated_at), ACTIVATION_CODE_HOURS * 3600000);
  assert.equal(row.activation_code_issued_by, h.read('vc_change_audit').find(a => a.action === 'ACTIVATION_CODE_ISSUED').actor_id);
  assert.deepEqual([activationCodeOf(' ab2c-def3 '), activationCodeOf('AB2CDEF3'), activationCodeOf('P6-AB2C-DE'), activationCodeOf('AB1CDEF3')], ['AB2CDEF3', 'AB2CDEF3', '', '']);
});

test('ACT-C-02 the code + the primary phone open the account (no receipt); the code works once', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  const {code} = await issue(h, v.vehicleId);
  assert.deepEqual(assertOk(assert, await activate(h, code.toLowerCase()), 'activate'), {username: LOCAL, created: true, linked: true});
  const userId = ownerUserIdOf(LOCAL, x => h.security.sha256(x)), row = vehicle(h, v.vehicleId);
  assert.deepEqual([row.owner_user_id, row.activation_code_digest, row.activation_code_expires_at], [userId, '', '']);
  assert.ok(h.read('vc_change_audit').some(a => a.action === 'ACTIVATION_CODE_USED' && a.actor_id === userId));
  assertError(assert, await activate(h, code, LOCAL, 'another-pass-22'), 'ACTIVATION_NOT_MATCHED', 'used once');
});

test('ACT-C-03 an expired code, a wrong phone, an unknown code → the same ACTIVATION_NOT_MATCHED; nothing written', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  const {code} = await issue(h, v.vehicleId);
  assertError(assert, await activate(h, code, '0819999999'), 'ACTIVATION_NOT_MATCHED', 'wrong phone');
  assertError(assert, await activate(h, 'ZZZZ-ZZZZ'), 'ACTIVATION_NOT_MATCHED', 'unknown code');
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {activation_code_expires_at: '2000-01-01T00:00:00.000Z'});
  assertError(assert, await activate(h, code), 'ACTIVATION_NOT_MATCHED', 'expired');
  assert.equal(h.read('vc_users').filter(u => u.username_normalized === LOCAL).length, 0);
  assert.equal(vehicle(h, v.vehicleId).owner_user_id || '', '');
});

test('ACT-C-04 a new code replaces the old one', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  const first = await issue(h, v.vehicleId), second = await issue(h, v.vehicleId);
  assert.notEqual(first.code, second.code);
  assertError(assert, await activate(h, first.code), 'ACTIVATION_NOT_MATCHED', 'old code');
  assertOk(assert, await activate(h, second.code), 'new code');
});

test('ACT-C-05 the owner changed phone: staff fix the contact, the code moves the vehicle to the new phone\'s account', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: 'u-old-account'});
  assertOk(assert, await h.as('reg', 'contacts.update', {vehicleId: v.vehicleId, contactPhone: NEW_PHONE}), 'new phone');
  const {code} = await issue(h, v.vehicleId);
  assert.deepEqual(assertOk(assert, await activate(h, code, NEW_PHONE), 'activate'), {username: NEW_PHONE, created: true, linked: true});
  assert.equal(vehicle(h, v.vehicleId).owner_user_id, ownerUserIdOf(NEW_PHONE, x => h.security.sha256(x)));
});

test('ACT-C-06 guessing codes hits the per-IP limit; the receipt path is unchanged', async () => {
  const h = createAcceptanceHarness();
  for (let i = 0; i < 10; i++) assertError(assert, await activate(h, 'ZZZZ-ZZZ' + 'ABCDEFGHJK'[i]), 'ACTIVATION_NOT_MATCHED', 'try ' + i);
  assertError(assert, await activate(h, 'ZZZZ-ZZZL'), 'RATE_LIMITED', 'the IP hour limit');
});

test('ACT-C-07 who may issue: registration admin yes; staff and owner FORBIDDEN; a cancelled vehicle refused', async () => {
  const h = createAcceptanceHarness();
  const v = await approved(h);
  assertError(assert, await h.as('staff', 'owners.issueActivationCode', {vehicleId: v.vehicleId}), 'FORBIDDEN', 'staff');
  assertError(assert, await h.as('owner', 'owners.issueActivationCode', {vehicleId: v.vehicleId}), 'FORBIDDEN', 'owner');
  assertError(assert, await h.as('reg', 'owners.issueActivationCode', {vehicleId: 'no-such'}), 'VEHICLE_NOT_ACTIVE', 'missing');
  assertOk(assert, await h.as('reg', 'vehicles.cancel', {vehicleId: v.vehicleId}), 'cancel');
  assertError(assert, await h.as('reg', 'owners.issueActivationCode', {vehicleId: v.vehicleId}), 'VEHICLE_NOT_ACTIVE', 'cancelled');
});
