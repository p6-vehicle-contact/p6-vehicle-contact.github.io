// VC-ADR-094: audit.phoneHistory — the system admin types a mobile number and sees its vehicles, requests, stickers and
// change / sticker requests (owner 2026-12-08 "ให้ systemadmin มีสิทธิ์นี้เท่านั้น"). PH-01 … PH-04 of the brief.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';

let plateNo = 7000;
async function submit(h, extra = {}) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  return assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken),
    {plate: 'กข ' + plateNo++, ...extra})), 'submit');
}
const approve = async (h, requestId) => assertOk(assert, await h.as('reg', 'registrations.review', {requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
const lookup = (h, phone, as = 'sys') => h.as(as, 'audit.phoneHistory', {phone});

test('PH-01 the system admin sees everything of the phone, typed in any Thai form; same parts as the approval history', async () => {
  const h = createAcceptanceHarness();
  const a = await submit(h); const va = await approve(h, a.requestId);
  h.store.update('vc_vehicles', {vehicle_id: va.vehicleId}, {owner_user_id: 'u-owner'});
  assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: va.vehicleId, reason: 'DAMAGED'}), 'sticker');
  await submit(h);
  await submit(h, {contactPhone: '0899999999'}); // another phone: not in the answer
  for (const typed of ['0810000001', '081-000-0001', '+66810000001']) {
    const out = assertOk(assert, await lookup(h, typed), typed);
    assert.deepEqual([out.subject.kind, out.subject.phone, out.subject.requestId, out.subject.plate], ['PHONE', '0810000001', '', '']);
    assert.deepEqual(out.requests.map(r => r.status).sort(), ['APPROVED', 'PENDING_APPROVAL']);
    assert.deepEqual(out.vehicles.map(v => [v.vehicleId, v.status]), [[va.vehicleId, 'ACTIVE']]);
    assert.ok(out.stickers.length >= 1, 'the sticker of the vehicle');
    assert.ok(out.changes.some(c => c.requestType === 'STICKER' || c.reason === 'DAMAGED'), 'the sticker request');
    assert.ok(!out.badges.some(b => b.code.startsWith('PLATE_')), 'no plate badge: no plate given');
  }
});

test('PH-02 only the system admin: registration admin, staff and owner FORBIDDEN', async () => {
  const h = createAcceptanceHarness();
  for (const who of ['reg', 'staff', 'owner']) assertError(assert, await lookup(h, '0810000001', who), 'FORBIDDEN', who);
});

test('PH-03 a bad phone is INVALID_REQUEST (like every phone field); a phone with nothing answers empty lists, not an error', async () => {
  const h = createAcceptanceHarness();
  for (const bad of ['12345', 'abc', '0'.repeat(31)]) assertError(assert, await lookup(h, bad), 'INVALID_REQUEST', bad);
  assertError(assert, await h.as('sys', 'audit.phoneHistory', {}), 'INVALID_REQUEST', 'no phone');
  const out = assertOk(assert, await lookup(h, '0898765432'), 'empty');
  assert.deepEqual([out.vehicles, out.requests, out.stickers, out.changes, out.badges], [[], [], [], [], []]);
});

test('PH-04 every lookup writes one audit row naming the phone and who searched; nothing else is written', async () => {
  const h = createAcceptanceHarness();
  await submit(h);
  const before = h.read('vc_change_audit').length, vehicles = h.read('vc_vehicles').length, requests = h.read('vc_registration_requests').length;
  assertOk(assert, await lookup(h, '081-000-0001'), 'lookup');
  const rows = h.read('vc_change_audit').slice(before);
  assert.deepEqual(rows.map(r => [r.action, r.entity_type, r.entity_id]), [['PHONE_HISTORY_VIEWED', 'phone', '0810000001']]);
  assert.ok(rows[0].actor_id, 'who searched');
  assert.deepEqual([h.read('vc_vehicles').length, h.read('vc_registration_requests').length], [vehicles, requests]);
});
