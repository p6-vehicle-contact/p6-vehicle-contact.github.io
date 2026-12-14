// The audit checks of the owner development runner (split out for the file-size rule, VC-ADR-077): audit.query / audit.export
// of the suite's approved vehicle, and UC-ADMIN-13 (VC-ADR-090) audit.userActivity of the suite's own staff account —
// its sign-ins and lookups are there, no phone / password / token, staff may not ask; PR 2: its report as a PDF whose
// SHA-256 is of exactly the bytes sent, and audit.verifyActivityReport knows that file (and not a changed one); the
// one-question report (sign-ins only) and audit.vehicleAccessReport — who opened the suite's vehicle (owner 2026-12-04).
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';

export async function auditChecks({test, request, ok, denied, adminToken, state}) {
  // owner 2026-12-13: vehicles by room / by person; the search officer may not ask
  await test('VEHICLES.REPORT','vehicles.report',async()=>{
   const rooms=ok(await request('vehicles.report',{kind:'ROOM',format:'VIEW'},state.tokens.reg));assert.ok(Array.isArray(rooms.rows)&&rooms.kind==='ROOM');
   const people=ok(await request('vehicles.report',{kind:'PERSON',format:'VIEW'},state.tokens.reg));assert.ok(people.vehicleCount>=1);
   const pdf=ok(await request('vehicles.report',{kind:'PERSON',format:'PDF'},state.tokens.reg));assert.match(pdf.sha256,/^[0-9a-f]{64}$/);
   denied(await request('vehicles.report',{kind:'ROOM',format:'VIEW'},state.tokens.staff),'FORBIDDEN');
  });
  // owner 2026-12-13: renewal at the desk — refused while expiry is off (or the new sticker is not due); staff may not
  await test('QR.RENEW','qr.renew',async()=>{
   const r=await request('qr.renew',{vehicleId:state.approved.vehicleId},state.tokens.reg);
   assert.equal(r.ok,false);assert.ok(['STICKER_NO_EXPIRY','STICKER_NOT_DUE'].includes(r.error.code),r.error.code);
   denied(await request('qr.renew',{vehicleId:state.approved.vehicleId},state.tokens.staff),'FORBIDDEN');
  });
  await test('AUDIT.QUERY', 'audit.query', async () => {
    assert.ok(ok(await request('audit.query', {vehicleId: state.approved.vehicleId, limit: 100}, adminToken)).length > 0);
  });
  await test('AUDIT.EXPORT', 'audit.export', async () => {
    assert.equal(ok(await request('audit.export', {vehicleId: state.approved.vehicleId, limit: 100}, adminToken)).format, 'JSON');
  });
  await test('AUDIT.USERACTIVITY', 'audit.userActivity', async () => {
    const staff = state.users.staff;
    const r = ok(await request('audit.userActivity', {userId: staff.userId, page: 1, pageSize: 100}, adminToken));
    assert.equal(r.user.userId, staff.userId);
    assert.ok(r.total >= r.items.length && r.items.length > 0, 'rows');
    assert.ok(r.items.some(x => x.kind === 'LOGIN' && x.result === 'SUCCESS'), 'the staff sign-in is there');
    const text = JSON.stringify(r);
    for (const bad of ['phone', 'password', 'sessionToken', 'username_digest']) assert.ok(!text.includes(bad), bad);
    const logins = ok(await request('audit.userActivity', {userId: staff.userId, kinds: ['LOGIN'], page: 1, pageSize: 10}, adminToken));
    assert.ok(logins.items.every(x => x.kind === 'LOGIN'), 'kinds filter');
    denied(await request('audit.userActivity', {userId: staff.userId, page: 1, pageSize: 10}, state.tokens.staff), 'FORBIDDEN');
  });
  const report = {};
  await test('AUDIT.USERACTIVITYREPORT', 'audit.userActivityReport', async () => {
    const staff = state.users.staff, today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const r = ok(await request('audit.userActivityReport', {userId: staff.userId, from: today, reference: 'P6VC live suite'}, adminToken));
    const bytes = Buffer.from(r.pdfBase64, 'base64');
    assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), r.sha256, 'hash of the bytes sent');
    assert.ok(r.rows > 0 && r.pages >= 2 && r.size === bytes.length, JSON.stringify({rows: r.rows, pages: r.pages}));
    denied(await request('audit.userActivityReport', {userId: staff.userId}, state.tokens.staff), 'FORBIDDEN');
    report.sha256 = r.sha256; report.reportId = r.reportId;
    // one question only (owner 2026-12-04): this user's sign-ins
    const logins = ok(await request('audit.userActivityReport', {userId: staff.userId, kinds: ['LOGIN'], from: today}, adminToken));
    assert.deepEqual([logins.kinds, logins.title, logins.rows > 0], [['LOGIN'], 'รายงานการเข้าสู่ระบบของผู้ใช้', true]);
  });
  await test('AUDIT.VERIFYACTIVITYREPORT', 'audit.verifyActivityReport', async () => {
    assert.ok(report.sha256, 'the report check ran');
    const v = ok(await request('audit.verifyActivityReport', {sha256: report.sha256}, adminToken));
    assert.deepEqual([v.match, v.reportId, v.userId], [true, report.reportId, state.users.staff.userId]);
    const other = ok(await request('audit.verifyActivityReport', {sha256: createHash('sha256').update(report.sha256).digest('hex')}, adminToken));
    assert.equal(other.match, false);
  });
  await test('AUDIT.VEHICLEACCESSREPORT', 'audit.vehicleAccessReport', async () => {
    // who opened the suite's vehicle today (its staff detail view is in the suite) — the IP whole, the hash recorded
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
    const r = ok(await request('audit.vehicleAccessReport', {plate: state.plate, province: 'TH-10', from: today, reference: 'P6VC live suite'}, adminToken));
    const bytes = Buffer.from(r.pdfBase64, 'base64');
    assert.equal(createHash('sha256').update(bytes).digest('hex'), r.sha256, 'hash of the bytes sent');
    assert.ok(r.rows > 0 && r.users >= 1 && r.pages >= 2 && /^VAR-/.test(r.reportId), JSON.stringify({rows: r.rows, users: r.users, pages: r.pages}));
    const v = ok(await request('audit.verifyActivityReport', {sha256: r.sha256}, adminToken));
    assert.deepEqual([v.match, v.reportKind, v.reportId], [true, 'VEHICLE', r.reportId]);
    denied(await request('audit.vehicleAccessReport', {plate: state.plate, province: 'TH-10'}, state.tokens.staff), 'FORBIDDEN');
  });
  await test('AUDIT.PHONEHISTORY', 'audit.phoneHistory', async () => {
    // VC-ADR-094: the system admin looks up the suite's synthetic phone (its registration request is there); others may not
    const r = ok(await request('audit.phoneHistory', {phone: '+66810000002'}, adminToken));
    assert.deepEqual([r.subject.kind, r.subject.phone], ['PHONE', '0810000002']);
    assert.ok(r.requests.length > 0, 'the suite request of this phone');
    denied(await request('audit.phoneHistory', {phone: '+66810000002'}, state.tokens.reg), 'FORBIDDEN');
    denied(await request('audit.phoneHistory', {phone: '+66810000002'}, state.tokens.staff), 'FORBIDDEN');
  });
}
