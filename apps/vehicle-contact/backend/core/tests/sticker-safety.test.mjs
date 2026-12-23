// VC-ADR-103: one ACTIVE sticker per vehicle whatever happens at the same moment (QS-01, 02), the desk's sticker survives a
// late approval (QS-03), "printed" is only recorded for the QR that was printed (QS-04).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';

const ok = (r, label) => assertOk(assert, r, label);
// the harness store has no versions: one per row (JSON), checked at the commit, as Firestore's update time does
function world() {
  const gate = {hold: null};
  const h = createAcceptanceHarness({wrapStore: s => {
    const ver = row => 'v' + JSON.stringify(row);
    return {...s,
      readMany: async (reqs, o) => { const out = (await s.readMany(reqs, o)).map((x, i) => (reqs[i].kind === 'versioned' && x.row ? {row: {...x.row}, version: ver(x.row)} : x));
        if (gate.hold && reqs.some(r => r.name === 'vc_qr_tokens')) await gate.hold(); return out; },
      writeMany: async ops => { for (const o of ops) if (o.ifVersion && ver(h.store.one(o.table, o.key)) !== o.ifVersion) throw new Error('WRITE_CONFLICT');
        const seen = ops.filter(o => o.op === 'update').map(o => o.table + JSON.stringify(o.key)); assert.equal(new Set(seen).size, seen.length, 'one write per row');
        return s.writeMany(ops.map(({ifVersion, ...o}) => o)); }};
  }});
  // the next two calls that read stickers both finish reading before either writes
  gate.together = () => { let n = 0, open; const both = new Promise(r => { open = r; }); gate.hold = async () => { if (++n === 2) { gate.hold = null; open(); } await both; }; };
  return {h, gate, active: v => h.read('vc_qr_tokens').filter(q => q.vehicle_id === v && q.status === 'ACTIVE')};
}
async function car(h) {
  const org = await h.createOrganization(), c = await h.createCampaign();
  const r = ok(await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken))), 'submit');
  const {vehicleId} = ok(await h.as('reg', 'registrations.review', {requestId: r.requestId, decision: 'APPROVE', stickerCategory: 'NCO', platePhotoVerified: true}), 'approve');
  h.store.update('vc_vehicles', {vehicle_id: vehicleId}, {owner_user_id: 'u-owner'});
  return vehicleId;
}
const replace = (h, vehicleId) => h.as('reg', 'qr.replace', {vehicleId, reason: 'DAMAGED'});

test('QS-01 two people replace the sticker at once: one succeeds, the other is told; one ACTIVE sticker, in the print queue', async () => {
  const {h, gate, active} = world(), v = await car(h);
  h.store.update('vc_vehicles', {vehicle_id: v}, {qr_print_state: 'PRINTED'});
  gate.together();
  const r = await Promise.all([replace(h, v), replace(h, v)]);
  assert.deepEqual(r.map(x => (x.ok ? 'ok' : x.error.code)).sort(), ['VERSION_CONFLICT', 'ok']);
  assert.equal(active(v).length, 1);
  assert.equal(h.read('vc_vehicles')[0].qr_print_state, 'NOT_PRINTED');
  ok(await h.as('staff', 'qr.resolve', {token: active(v)[0].qr_token}), 'the sticker still scans');
});

test('QS-02 a replace and a cancel at once: a cancelled vehicle has no ACTIVE sticker', async () => {
  const {h, gate, active} = world(), v = await car(h);
  h.setTime(new Date(Date.parse(h.now()) + 60000).toISOString()); // later than the approval: a write that changes nothing moves no version
  gate.together();
  await Promise.all([replace(h, v), h.as('reg', 'vehicles.cancel', {vehicleId: v})]);
  assert.equal(h.read('vc_vehicles')[0].status, 'INACTIVE');
  assert.equal(active(v).length, 0);
});

test('QS-03 lost, then a new sticker at the desk, then the waiting request is approved: the desk sticker stays', async () => {
  const {h, active} = world(), v = await car(h);
  const at = Date.parse(h.now());
  const {requestId} = ok(await h.as('owner', 'stickers.request', {vehicleId: v, reason: 'LOST'}), 'lost');
  h.setTime(new Date(at + 60000).toISOString());
  const desk = ok(await h.as('reg', 'qr.issue', {vehicleId: v, reason: 'LOST'}), 'desk');
  h.setTime(new Date(at + 120000).toISOString());
  ok(await h.as('reg', 'changes.review', {requestId, decision: 'APPROVE'}), 'approve');
  assert.deepEqual(active(v).map(q => q.qr_id), [desk.qrId]);
  assert.equal(h.read('vc_change_requests')[0].status, 'APPROVED');
});

test('QS-04 printed, but the sticker was replaced before the confirmation: skipped, still in the print queue', async () => {
  const {h, active} = world(), v = await car(h);
  const sheet = ok(await h.as('sys', 'qr.export', {vehicleIds: [v]}), 'export').items.map(x => x.qrId);
  ok(await replace(h, v), 'replace');
  const out = ok(await h.as('sys', 'qr.markPrinted', {vehicleIds: [v], qrIds: sheet}), 'confirm');
  assert.deepEqual([out.marked, out.skipped, h.read('vc_vehicles')[0].qr_print_state], [0, [v], 'NOT_PRINTED']);
  assert.equal(ok(await h.as('sys', 'qr.markPrinted', {vehicleIds: [v], qrIds: [active(v)[0].qr_id]}), 'the new one').marked, 1);
  assertError(assert, await h.as('sys', 'qr.markPrinted', {vehicleIds: [v], qrIds: 'x'}), 'INVALID_REQUEST', 'not a list');
});
