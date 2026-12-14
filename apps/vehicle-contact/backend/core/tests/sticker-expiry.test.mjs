// Sticker expiry (owner 2026-12-13): days set by the system admin; an expired sticker still answers and says it is expired;
// renewal keeps the same sticker (the owner asks, the approver approves; or the approver renews at the desk).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {addDays, thaiDate, stickerState, renewedUntil, parseStickerExpiry} from '../src/lib/domain/policies/StickerExpiryPolicy.js';

let plateNo = 3000;
async function ownedVehicle(h) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  const r = assertOk(assert, await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken), {plate: 'กข ' + plateNo++})), 'submit');
  const v = assertOk(assert, await h.as('reg', 'registrations.review', {requestId: r.requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
  h.store.update('vc_vehicles', {vehicle_id: v.vehicleId}, {owner_user_id: 'u-owner'});
  return v;
}
const active = (h, id) => h.read('vc_qr_tokens').find(q => q.vehicle_id === id && q.status === 'ACTIVE');
const set = async (h, days) => assertOk(assert, await h.as('sys', 'system.config.update', {values: {sticker_expiry: {days}}}), 'setting ' + days);
const move = (h, id, until) => h.store.update('vc_qr_tokens', {qr_id: active(h, id).qr_id}, {valid_until: until});

test('SX-01 the rules: Thai days, legacy stickers count from the switch-on date, renewal opens 30 days before', () => {
  const on = {days: 365, since: '2026-12-13'};
  assert.equal(thaiDate('2026-12-13T17:30:00.000Z'), '2026-12-14');
  assert.equal(stickerState({issued_at: '2025-01-01T00:00:00Z'}, on, '2026-12-13T03:00:00Z').validUntil, addDays('2026-12-13', 365));
  assert.deepEqual(stickerState({valid_until: '2026-12-13'}, on, '2026-12-13T03:00:00Z'), {validUntil: '2026-12-13', expired: false, renewable: true});
  assert.equal(stickerState({valid_until: '2026-12-12'}, on, '2026-12-13T03:00:00Z').expired, true);
  assert.equal(stickerState({}, {days: 0, since: ''}, '2026-12-13T03:00:00Z').validUntil, '');
  assert.equal(renewedUntil({valid_until: '2026-12-20'}, on, '2026-12-13T03:00:00Z'), addDays('2026-12-20', 365), 'no days lost');
  assert.equal(renewedUntil({valid_until: '2026-01-01'}, on, '2026-12-13T03:00:00Z'), addDays('2026-12-13', 365), 'from today once expired');
  assert.throws(() => renewedUntil({valid_until: '2027-06-01'}, on, '2026-12-13T03:00:00Z'), /STICKER_NOT_DUE/);
  assert.equal(parseStickerExpiry({days: 30}, {days: 365, since: '2026-01-01'}, '2026-12-13T03:00:00Z').since, '2026-01-01');
  assert.throws(() => parseStickerExpiry({days: -1}, {}, '2026-12-13T03:00:00Z'), /INVALID_SETTING_VALUE/);
});

test('SX-02 off by default; on, an approval stamps the dates and an expired sticker still answers, saying so', async () => {
  const h = createAcceptanceHarness();
  const before = await ownedVehicle(h);
  assert.equal(active(h, before.vehicleId).valid_until || '', '');
  assert.equal(assertOk(assert, await h.as('staff', 'qr.resolve', {token: before.qrToken}), 'off').qr.validUntil || '', '');
  await set(h, 365);
  const v = await ownedVehicle(h), q = active(h, v.vehicleId);
  assert.equal(q.valid_until, addDays(q.valid_from, 365));
  assert.ok(assertOk(assert, await h.as('staff', 'qr.resolve', {token: before.qrToken}), 'legacy').qr.validUntil);
  move(h, v.vehicleId, '2000-01-01');
  const seen = assertOk(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'expired still answers');
  assert.equal(seen.qr.expired, true);
  const mine = assertOk(assert, await h.as('owner', 'vehicles.listMine', {page: 1, pageSize: 10}), 'mine');
  assert.equal(mine.items.find(x => x.vehicleId === v.vehicleId).stickerExpiry.renewable, true);
});

test('SX-03 the owner asks, the approver approves: the SAME sticker, a later end; not before it is due', async () => {
  const h = createAcceptanceHarness();
  await set(h, 365);
  const v = await ownedVehicle(h), first = active(h, v.vehicleId);
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'RENEW'}), 'STICKER_NOT_DUE', 'too early');
  move(h, v.vehicleId, '2000-01-01');
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'RENEW'}), 'ask');
  assert.equal(r.revoked, false);
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: r.requestId, decision: 'APPROVE'}), 'approve');
  const now = active(h, v.vehicleId);
  assert.equal(now.qr_id, first.qr_id);
  assert.equal(now.qr_token, first.qr_token);
  assert.ok(now.valid_until > '2026-01-01', 'moved forward');
  assert.equal(assertOk(assert, await h.as('staff', 'qr.resolve', {token: v.qrToken}), 'renewed').qr.expired, false);
});

test('SX-04 the approver renews at the desk; staff and the owner may not; a new sticker gets a new period', async () => {
  const h = createAcceptanceHarness();
  await set(h, 100);
  const v = await ownedVehicle(h);
  move(h, v.vehicleId, '2000-01-01');
  for (const who of ['staff', 'owner']) assertError(assert, await h.as(who, 'qr.renew', {vehicleId: v.vehicleId}), 'FORBIDDEN', who);
  const done = assertOk(assert, await h.as('reg', 'qr.renew', {vehicleId: v.vehicleId}), 'renew');
  assert.equal(done.validUntil, active(h, v.vehicleId).valid_until);
  assert.ok(h.read('vc_change_audit').some(a => a.entity_id === v.vehicleId && a.action === 'STICKER_RENEWED'));
  assertOk(assert, await h.as('reg', 'qr.replace', {vehicleId: v.vehicleId, reason: 'DAMAGED'}), 'replace');
  assert.equal(active(h, v.vehicleId).valid_until, addDays(active(h, v.vehicleId).valid_from, 100));
});

test('SX-05 the report lists expired and soon-ending stickers, soonest first, with the phone; PDF too', async () => {
  const h = createAcceptanceHarness();
  await set(h, 365);
  const a = await ownedVehicle(h), b = await ownedVehicle(h), far = await ownedVehicle(h);
  move(h, a.vehicleId, '2000-02-01'); move(h, b.vehicleId, '2000-01-01');
  const d = assertOk(assert, await h.as('reg', 'vehicles.report', {kind: 'EXPIRY', format: 'VIEW'}), 'view');
  assert.deepEqual(d.rows.map(r => r.vehicles[0].vehicleId), [b.vehicleId, a.vehicleId]);
  assert.ok(d.rows[0].expired && d.rows[0].phone && !d.rows.some(r => r.vehicles[0].vehicleId === far.vehicleId));
  assert.match(assertOk(assert, await h.as('reg', 'vehicles.report', {kind: 'EXPIRY', format: 'PDF'}), 'pdf').fileName, /^VRE-/);
});

test('SX-06 a waiting renewal never stops a lost or stolen report: revoked at once, one request', async () => {
  const h = createAcceptanceHarness();
  await set(h, 365);
  const v = await ownedVehicle(h);
  move(h, v.vehicleId, '2000-01-01');
  const renew = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'RENEW'}), 'renew');
  const lost = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'STOLEN'}), 'stolen');
  assert.deepEqual([lost.requestId, lost.revoked], [renew.requestId, true]);
  assert.equal(h.read('vc_change_requests').filter(r => r.vehicle_id === v.vehicleId).length, 1);
  assertError(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'LOST'}), 'STICKER_REQUEST_PENDING', 'only one');
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: lost.requestId, decision: 'APPROVE'}), 'approve');
  assert.ok(active(h, v.vehicleId));
});

test('SX-07 renewed at the desk while the request waits: approving still works and moves nothing', async () => {
  const h = createAcceptanceHarness();
  await set(h, 365);
  const v = await ownedVehicle(h);
  move(h, v.vehicleId, '2000-01-01');
  const r = assertOk(assert, await h.as('owner', 'stickers.request', {vehicleId: v.vehicleId, reason: 'RENEW'}), 'ask');
  assertOk(assert, await h.as('reg', 'qr.renew', {vehicleId: v.vehicleId}), 'desk');
  const until = active(h, v.vehicleId).valid_until;
  assertOk(assert, await h.as('reg', 'changes.review', {requestId: r.requestId, decision: 'APPROVE'}), 'approve');
  assert.equal(active(h, v.vehicleId).valid_until, until);
});

test('SX-08 off hides every end date; a changed number of days does not move an old sticker', () => {
  const now = '2026-12-13T03:00:00Z';
  assert.equal(stickerState({valid_until: '2026-01-01'}, {days: 0, since: '', sinceDays: 0}, now).expired, false);
  const first = parseStickerExpiry({days: 365}, {days: 0, since: ''}, now);
  const changed = parseStickerExpiry({days: 30}, first, '2027-03-01T03:00:00Z');
  assert.equal(stickerState({}, changed, '2027-03-01T03:00:00Z').validUntil, addDays('2026-12-13', 365));
});
