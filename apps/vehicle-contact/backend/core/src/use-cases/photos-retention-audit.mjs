// N2 (VC-ADR-051): photos, retention and audit as native async use cases on the core — photos.list / photos.replace,
// retention.listDue / listExecutable / approve / jobStatus / execute, audit.query / audit.export. Same behaviour as the legacy
// MediaRetentionOperations (the legacy acceptance tests run through the core as generated copies, incl. the partial-delete
// recovery DSEQ09-03). Independent reads are one parallel round; a write + its audit row are one commit.
// retention.execute deletes rows permanently: it stays OFF unless the composition root enables it (as the legacy engine:
// VEHICLE_RETENTION_EXECUTE_ENABLED, not set on Cloud Run) — the core does not change who may delete or when.
import {pageWindow, pageOf, paginate} from '../lib/application/pagination/Pagination.js';
import {runFlowAsync} from '../lib/application/flows/FlowRunner.js';
import {organizeVehiclePhotosFlow} from '../lib/application/flows/PhotoLayoutFlow.js';
import {photoLinks} from '../lib/domain/policies/PhotoLayout.js';
import {PHOTO_POLICY_KEY, readPhotoPolicy, checkPhotoSize} from '../lib/domain/policies/PhotoPolicy.js';
import {REPLACED_FILE_KEPT, PHOTO_REPLACE, replacedFileRow, cleanupRefOf} from '../lib/domain/policies/PhotoFilePolicy.js';
import {JOURNAL_CLEANUP_STATUSES} from '../lib/application/flows/DrivePhotoHousekeepingFlow.js';
import {deletionRunnable} from '../lib/domain/policies/DataLifecyclePolicy.js';
import {PHOTO_SLOTS} from '../lib/domain/policies/VehicleLifecycle.js';

const PAGE_OPTIONS = {defaultLimit: 50, maxLegacyLimit: 100};

const need = (v, name) => { if (typeof v !== 'string' || !v.trim() || v.length > 256) throw new Error('INVALID_' + name); return v.trim(); };
const auditRow = (id, at, actor, kind, entity, action) => ({op: 'insert', table: 'vc_change_audit', data: {audit_id: id(),
  actor_id: actor && actor.userId || 'PUBLIC_CAMPAIGN', entity_type: kind, entity_id: entity, action, redacted_summary: action,
  correlation_id: id().slice(0, 16), created_at: at}});
const held = j => j.legal_hold === true || String(j.legal_hold) === 'true';
const policyRead = {kind: 'one', name: 'vc_settings', filter: {key: PHOTO_POLICY_KEY}};

export async function photosList(p, _a, {store}) {
  const vehicleId = need(p.vehicleId, 'VEHICLE_ID');
  const [vehicle, policyRow, photos] = await store.readMany([
    {kind: 'one', name: 'vc_vehicles', filter: {vehicle_id: vehicleId}}, policyRead,
    {kind: 'list', name: 'vc_vehicle_photos', filter: {vehicle_id: vehicleId}}]);
  if (!vehicle || vehicle.status !== 'ACTIVE') throw new Error('VEHICLE_NOT_ACTIVE');
  const policy = readPhotoPolicy(policyRow);
  return (photos || []).filter(x => x.status === 'ACTIVE')
    .map(x => ({photoId: x.photo_id, slot: x.slot, storageRef: x.storage_ref, mimeType: x.mime_type, ...photoLinks(x.storage_ref, policy)}));
}

// photos.replace (VC-ADR-102): size rules and the photo's version are read before any Drive write; the new file → the slot
// row + the old file's cleanup row + audit in ONE commit guarded by that version, so of two people replacing the same side
// one gets VERSION_CONFLICT. Nothing is trashed here: a commit whose answer was lost may have been saved, so the new file
// stays; when no row uses it the nightly housekeeping (rule 2) trashes it.
export async function photosReplace(p, actor, {store, now, id, media}) {
  const vehicleId = need(p.vehicleId, 'VEHICLE_ID'), slot = need(p.slot, 'SLOT');
  if (!PHOTO_SLOTS.includes(slot)) throw new Error('INVALID_SLOT');
  const [vehicle, policyRow] = await store.readMany([{kind: 'one', name: 'vc_vehicles', filter: {vehicle_id: vehicleId}}, policyRead]);
  if (!vehicle || vehicle.status !== 'ACTIVE') throw new Error('VEHICLE_NOT_ACTIVE');
  checkPhotoSize(p.base64Image, readPhotoPolicy(policyRow)); // VC-ADR-049, before any Drive write
  if (!media) throw new Error('MEDIA_NOT_CONFIGURED');
  const existing = (await store.list('vc_vehicle_photos', {vehicle_id: vehicleId})).filter(x => x.slot === slot && x.status === 'ACTIVE');
  if (existing.length !== 1) throw new Error('PHOTO_SLOT_INVARIANT');
  const [{row: current, version}] = await store.readMany([{kind: 'versioned', name: 'vc_vehicle_photos', filter: {photo_id: existing[0].photo_id}}]);
  if (!current || current.slot !== slot || current.status !== 'ACTIVE') throw new Error('VERSION_CONFLICT');
  const file = await media.upload(p.base64Image, p.mimeType);
  const at = now(), audit = auditRow(id, at, actor, 'photo', vehicleId, 'PHOTO_REPLACED');
  audit.data.redacted_summary += ' slot=' + slot;
  try {
    await store.writeMany([{op: 'update', table: 'vc_vehicle_photos', key: {photo_id: current.photo_id},
      fields: {storage_ref: file.storage_ref, mime_type: file.mime_type, size_bytes: file.size_bytes, version: Number(current.version) + 1},
      ...(version ? {ifVersion: version} : {})},
    ...(current.storage_ref ? [{op: 'insert', table: 'vc_operation_journal', data: replacedFileRow({eventId: id(), vehicleId, actorId: actor.userId,
      slot, storageRef: current.storage_ref, mimeType: current.mime_type, at})}] : []), audit]);
  } catch (e) { if (e && ['WRITE_CONFLICT', 'NOT_FOUND'].includes(e.message)) throw new Error('VERSION_CONFLICT'); throw e; }
  // VC-ADR-050: the new file joins the vehicle's folder under the name of its side (best effort)
  if (typeof media.organize === 'function') try { await runFlowAsync(organizeVehiclePhotosFlow(vehicleId), {store, media}); } catch { /* best effort */ }
  return {vehicleId, slot, replaced: true};
}

const vehicleInUse = async (store, vehicleId) => { const v = await store.one('vc_vehicles', {vehicle_id: vehicleId}); return Boolean(v) && v.status === 'ACTIVE'; };

export async function retentionListDue(p, _a, {store, now}) {
  const cutoff = Date.parse(now());
  const items = (await store.list('vc_retention_jobs', {status: 'WAITING_RETENTION'}))
    .filter(j => j.status === 'WAITING_RETENTION' && Date.parse(j.due_at) <= cutoff && !held(j))
    .map(j => ({jobId: j.job_id, vehicleId: j.vehicle_id, dueAt: j.due_at, status: j.status}));
  return paginate(items, p, PAGE_OPTIONS);
}
// RETENTION_WORKER-scoped read: only jobs the worker may execute (approved / failed / stuck for a day, approved by someone, due, no hold)
export async function retentionListExecutable(p, _a, {store, now}) {
  const cutoff = Date.parse(now());
  const items = (await store.list('vc_retention_jobs'))
    .filter(j => deletionRunnable(j, cutoff) && j.approved_by && Date.parse(j.due_at) <= cutoff && !held(j))
    .map(j => ({jobId: j.job_id, vehicleId: j.vehicle_id, dueAt: j.due_at, status: j.status, attempts: Number(j.attempts), lastError: j.last_error}));
  return paginate(items, p, PAGE_OPTIONS);
}
export async function retentionApprove(p, actor, {store, now, id}) {
  const jobId = need(p.jobId, 'JOB_ID');
  const job = await store.one('vc_retention_jobs', {job_id: jobId});
  const at = now();
  if (!job || job.status !== 'WAITING_RETENTION' || Date.parse(job.due_at) > Date.parse(at) || held(job)) throw new Error('RETENTION_NOT_APPROVABLE');
  if (await vehicleInUse(store, job.vehicle_id)) throw new Error('RETENTION_NOT_APPROVABLE'); // the vehicle is ACTIVE again (e.g. a restore)
  await store.writeMany([{op: 'update', table: 'vc_retention_jobs', key: {job_id: jobId},
    fields: {status: 'DELETION_APPROVED', approved_by: actor.userId, approved_at: at, updated_at: at}},
  auditRow(id, at, actor, 'retention', jobId, 'DELETION_APPROVED')]);
  return {jobId, approved: true};
}
export async function retentionJobStatus(p, _a, {store}) {
  const job = await store.one('vc_retention_jobs', {job_id: need(p.jobId, 'JOB_ID')});
  return job ? {jobId: job.job_id, vehicleId: job.vehicle_id, status: job.status, attempts: Number(job.attempts), lastError: job.last_error} : null;
}

const DELETE_KEYS = {vc_vehicle_photos: 'photo_id', vc_vehicle_contacts: 'contact_id', vc_qr_tokens: 'qr_id',
  vc_change_requests: 'change_id', vc_registration_requests: 'request_id'};
// retention.execute (RETENTION_WORKER): OFF unless enabled; an approved, due job without a hold → Drive files trashed, the
// vehicle's rows removed (change + lookup audits are kept, retained-evidence policy), job DELETION_COMPLETED; any failure →
// DELETION_FAILED + DELETION_RETRY_REQUIRED (the worker retries; the rows already removed stay removed, as the legacy)
export async function retentionExecute(p, actor, {store, now, id, media, retentionExecuteEnabled = false}) {
  if (!retentionExecuteEnabled) throw new Error('RETENTION_EXECUTION_DISABLED');
  const jobId = need(p.jobId, 'JOB_ID');
  const job = await store.one('vc_retention_jobs', {job_id: jobId});
  if (!job || !deletionRunnable(job, Date.parse(now())) || !job.approved_by
    || Date.parse(job.due_at) > Date.parse(now()) || held(job)) throw new Error('DELETION_NOT_AUTHORIZED');
  // a retention job is for a CANCELLED vehicle: if the vehicle is ACTIVE now (a restore from a backup brought it back while its
  // job was kept: jobs are history, never restored), nothing is deleted — checked before anything is touched
  if (await vehicleInUse(store, job.vehicle_id)) throw new Error('DELETION_NOT_AUTHORIZED');
  await store.update('vc_retention_jobs', {job_id: jobId}, {status: 'DELETION_IN_PROGRESS', attempts: Number(job.attempts) + 1, updated_at: now()});
  try {
    const vehicleId = job.vehicle_id;
    if (!media) throw new Error('MEDIA_NOT_CONFIGURED');
    for (const photo of await store.list('vc_vehicle_photos', {vehicle_id: vehicleId})) await media.trash(photo.storage_ref);
    // the replaced files of this vehicle still waiting for their 90 days go now too (newest: the index operation + entity_id)
    const kept = (await store.listNewest('vc_operation_journal', {operation: PHOTO_REPLACE, entity_id: vehicleId}))
      .filter(r => [REPLACED_FILE_KEPT, ...JOURNAL_CLEANUP_STATUSES].includes(r.status));
    for (const row of kept) {
      const ref = cleanupRefOf(row);
      if (ref) await media.trash(ref);
      await store.update('vc_operation_journal', {event_id: row.event_id}, {status: 'FILE_CLEANUP_DONE'});
    }
    for (const [table, key] of Object.entries(DELETE_KEYS))
      for (const row of await store.list(table, {vehicle_id: vehicleId})) await store.remove(table, {[key]: row[key]});
    if (await store.one('vc_vehicles', {vehicle_id: vehicleId})) await store.remove('vc_vehicles', {vehicle_id: vehicleId});
    const at = now();
    await store.writeMany([{op: 'update', table: 'vc_retention_jobs', key: {job_id: jobId}, fields: {status: 'DELETION_COMPLETED', last_error: '', updated_at: at}},
      auditRow(id, at, actor, 'retention', jobId, 'DELETION_COMPLETED')]);
    return {jobId, status: 'DELETION_COMPLETED'};
  } catch (e) {
    await store.update('vc_retention_jobs', {job_id: jobId}, {status: 'DELETION_FAILED', last_error: String(e.message || 'FAILURE').slice(0, 120), updated_at: now()});
    throw new Error('DELETION_RETRY_REQUIRED');
  }
}

// audit.query (TUNEUP R1): the newest page*pageSize of each trail + a COUNT of each in ONE round; merged, cut to the page
export async function auditQuery(p, _a, {store}) {
  const w = pageWindow(p, PAGE_OPTIONS);
  const lf = p.vehicleId ? {vehicle_id: need(p.vehicleId, 'VEHICLE_ID')} : {}, cf = p.vehicleId ? {entity_id: need(p.vehicleId, 'VEHICLE_ID')} : {};
  const [l, c, ln, cn] = await store.readMany([{kind: 'newest', name: 'vc_lookup_audit', filter: lf, limit: w.n},
    {kind: 'newest', name: 'vc_change_audit', filter: cf, limit: w.n},
    {kind: 'count', name: 'vc_lookup_audit', filter: lf}, {kind: 'count', name: 'vc_change_audit', filter: cf}]);
  // UAT F2: the actor's display name (the users of this page in ONE read round; '' for a system / public actor)
  const actorIds = [...new Set([...(l || []), ...(c || [])].map(x => String(x.actor_id || '')).filter(x => x && !/^[A-Z_]+$/.test(x)))];
  const users = actorIds.length ? await store.readMany(actorIds.map(user_id => ({kind: 'one', name: 'vc_users', filter: {user_id}}))) : [];
  const names = new Map((users || []).filter(Boolean).map(u => [String(u.user_id), String(u.display_name || u.username_normalized || '')]));
  const actorName = x => names.get(String(x.actor_id)) || '';
  const lookup = (l || []).map(x => ({type: 'LOOKUP', eventId: x.audit_id, actorId: x.actor_id, actorName: actorName(x), vehicleId: x.vehicle_id, action: x.lookup_source, at: x.created_at, ip: x.client_ip || ''}));
  const changes = (c || []).map(x => ({type: 'CHANGE', eventId: x.audit_id, actorId: x.actor_id, actorName: actorName(x), entityId: x.entity_id, action: x.action, at: x.created_at, ip: x.client_ip || ''}));
  const items = [...lookup, ...changes].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  return pageOf(items.slice(0, w.n), Number(ln) + Number(cn), w);
}
export async function auditExport(p, a, deps) {
  return {format: 'JSON', rows: await auditQuery({...(p.vehicleId ? {vehicleId: p.vehicleId} : {}), limit: 100}, a, deps)};
}
