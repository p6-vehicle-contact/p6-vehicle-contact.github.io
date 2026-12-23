// Found by the UAT of the whole-system restore (2026-12-12): a restore brings a cancelled vehicle back as ACTIVE, but the
// retention job of its cancellation is history and stays. Approving or executing that job must never delete the vehicle.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {retentionApprove, retentionExecute} from '../src/use-cases/photos-retention-audit.mjs';

const day = 86400000, now = '2027-12-31T00:00:00.000Z';
function world(vehicleStatus) {
  const rows = {
    vc_vehicles: [{vehicle_id: 'v1', status: vehicleStatus}], vc_vehicle_photos: [{photo_id: 'p1', vehicle_id: 'v1', storage_ref: 'f1'}],
    vc_vehicle_contacts: [], vc_qr_tokens: [], vc_change_requests: [], vc_registration_requests: [], vc_change_audit: [],
    vc_retention_jobs: [{job_id: 'jw', vehicle_id: 'v1', status: 'WAITING_RETENTION', approved_by: '', due_at: new Date(Date.parse(now) - day).toISOString(), attempts: 0},
      {job_id: 'ja', vehicle_id: 'v1', status: 'DELETION_APPROVED', approved_by: 'u1', due_at: new Date(Date.parse(now) - day).toISOString(), attempts: 0}]};
  const match = (r, f) => Object.entries(f || {}).every(([k, v]) => r[k] === v);
  const trashed = [];
  const store = {
    one: async (t, f) => (rows[t] || []).find(r => match(r, f)) || null, list: async (t, f) => (rows[t] || []).filter(r => match(r, f)),
    listNewest: async (t, f) => (rows[t] || []).filter(r => match(r, f)),
    update: async (t, f, fields) => { Object.assign(rows[t].find(r => match(r, f)), fields); return true; },
    remove: async (t, f) => { rows[t] = rows[t].filter(r => !match(r, f)); return true; },
    writeMany: async ops => { for (const o of ops) { if (o.op === 'update') Object.assign(rows[o.table].find(r => match(r, o.key)), o.fields); else rows[o.table].push(o.data); } return true; }};
  return {rows, trashed, ctx: {store, now: () => now, id: () => 'a'.repeat(32), media: {trash: async ref => { trashed.push(ref); return true; }}, retentionExecuteEnabled: true}};
}

test('RAG-01 an ACTIVE vehicle (brought back by a restore): its waiting job cannot be approved, its approved job cannot be executed, nothing is deleted', async () => {
  const w = world('ACTIVE');
  await assert.rejects(retentionApprove({jobId: 'jw'}, {userId: 'u1'}, w.ctx), /RETENTION_NOT_APPROVABLE/);
  await assert.rejects(retentionExecute({jobId: 'ja'}, {userId: 'u2'}, w.ctx), /DELETION_NOT_AUTHORIZED/);
  assert.equal(w.rows.vc_vehicles.length, 1, 'the vehicle is still there');
  assert.deepEqual(w.trashed, [], 'no photo was trashed');
  assert.equal(w.rows.vc_retention_jobs.find(j => j.job_id === 'ja').status, 'DELETION_APPROVED', 'the job was not even started');
});

test('RAG-02 a CANCELLED vehicle: approve and execute work as before', async () => {
  const w = world('INACTIVE');
  assert.deepEqual(await retentionApprove({jobId: 'jw'}, {userId: 'u1'}, w.ctx), {jobId: 'jw', approved: true});
  assert.equal((await retentionExecute({jobId: 'ja'}, {userId: 'u2'}, w.ctx)).status, 'DELETION_COMPLETED');
  assert.equal(w.rows.vc_vehicles.length, 0);
  assert.deepEqual(w.trashed, ['f1']);
});
