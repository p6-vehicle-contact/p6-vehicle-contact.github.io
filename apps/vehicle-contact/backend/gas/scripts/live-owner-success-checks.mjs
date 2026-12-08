// VC-ADR-092 success paths run live by run-live-owner-dev-regression.mjs (owner 2026-12-08 "ทดสอบบนเว็บจริง … ด้วยข้อมูล
// synthetic"), on the suite's own ACTIVE vehicle BEFORE the staff cancel (the refusal checks in live-owner-checks.mjs run after it):
//  - STICKERS.REQUEST.SUCCESS: the owner asks for a new sticker (LOST → the active QR is revoked at once), the registration
//    admin approves it in the change queue → one new ACTIVE QR with the owner's reason, chained to the revoked one
//  - OWNERS.ISSUE_ACTIVATION_CODE.SUCCESS: the registration admin issues a one-time code; the owner opens the account of the
//    primary contact's phone with the code (a random password, never printed), signs in and sees the vehicle; the same code
//    again is refused. The vehicle is then given back to the suite's owner (vehicles.update) so the later checks still apply.
//    The synthetic phone's OWNER account stays in DEV (one per phone, like the receipt path's).
// vehicles.retire has no separate success here: it commits the same writes as the staff cancel that follows (RET-01..06).
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

export async function ownerSuccessChecks({test, request, ok, denied, state, adminToken, phone}) {
  const vehicleId = state.approved && state.approved.vehicleId;
  await test('STICKERS.REQUEST.SUCCESS', 'stickers.request', async () => {
    const asked = ok(await request('stickers.request', {vehicleId, reason: 'LOST'}, state.tokens.owner));
    assert.equal(asked.status, 'PENDING'); assert.equal(asked.revoked, true, 'a lost sticker is revoked at once');
    denied(await request('stickers.request', {vehicleId, reason: 'DAMAGED'}, state.tokens.owner), 'STICKER_REQUEST_PENDING');
    const mine = ok(await request('changes.listMine', {limit: 100}, state.tokens.owner));
    assert.ok((mine.items || mine).some(r => r.requestId === asked.requestId), 'in the owner\'s requests');
    const queue = ok(await request('changes.listPending', {limit: 100}, state.tokens.reg));
    assert.ok((queue.items || queue).some(r => r.requestId === asked.requestId), 'in the change queue');
    assert.equal(ok(await request('changes.review', {requestId: asked.requestId, decision: 'APPROVE'}, state.tokens.reg)).status, 'APPROVE');
    const h = ok(await request('qr.history', {vehicleId}, adminToken));
    assert.equal(h.items.length, 4, 'four issuances');
    assert.equal(h.items[0].reason, 'LOST'); assert.equal(h.items[0].status, 'ACTIVE');
    assert.equal(h.items[1].revokeReason, 'LOST'); assert.equal(h.items[0].replacesQrId, h.items[1].qrId, 'replacement chain');
    assert.ok(!JSON.stringify(h).match(/token|digest/i), 'no token or digest in history');
  });
  await test('OWNERS.ISSUE_ACTIVATION_CODE.SUCCESS', 'owners.issueActivationCode', async () => {
    const issued = ok(await request('owners.issueActivationCode', {vehicleId}, state.tokens.reg));
    assert.match(issued.code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/); assert.ok(Date.parse(issued.expiresAt) > Date.now());
    const newPassword = crypto.randomBytes(18).toString('base64url');
    const local = '0' + String(phone).replace(/^\+66/, '');
    const done = ok(await request('owners.activate', {receiptCode: issued.code, phone, newPassword}));
    assert.equal(done.username, local); assert.equal(done.linked, true, 'the vehicle moved to the phone\'s account');
    const session = ok(await request('auth.login', {username: local, password: newPassword}));
    const mine = ok(await request('vehicles.listMine', {}, session.sessionToken));
    assert.ok((mine.items || mine).some(v => v.vehicleId === vehicleId), 'the activated owner sees the vehicle');
    await request('auth.logout', {}, session.sessionToken);
    const again = await request('owners.activate', {receiptCode: issued.code, phone, newPassword});
    assert.equal(again.ok, false); assert.ok(['ACTIVATION_NOT_MATCHED', 'RATE_LIMITED'].includes(again.error.code), 'a used code is refused');
  });
  // always give the vehicle back, even when the case above failed half way (the later owner checks need it)
  await test('VEHICLES.UPDATE.OWNER_BACK', 'vehicles.update', async () => {
    const v = ok(await request('vehicles.detail', {vehicleId}, state.tokens.reg)).version;
    ok(await request('vehicles.update', {vehicleId, expectedVersion: v, ownerUserId: state.users.owner.userId}, state.tokens.reg));
  });
}
