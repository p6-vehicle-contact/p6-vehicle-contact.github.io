// VC-ADR-104: the nightly step that keeps the Drive folders readable. It looks for what is not in its place and puts a few
// there each night (each one takes several Drive calls, and the whole night has 15 minutes):
//   a vehicle whose photo_folder_path is not the one its plate + province give (new names, a corrected plate, a failed call)
//   a request still waiting for its review whose photos have no folder yet (รอพิจารณา/…)
// Nothing here deletes a photo. The report holds counts and short codes only.
import {runFlowAsync} from '../lib/application/flows/FlowRunner.js';
import {organizeVehiclePhotosFlow} from '../lib/application/flows/PhotoLayoutFlow.js';
import {vehicleFolderPath, pendingOrganizeRequest, pathText} from '../lib/domain/policies/PhotoLayout.js';

export const FOLDERS_PER_RUN = 15;
export const FOLDERS_BUDGET_MS = 150000;
const PENDING = 'PENDING_APPROVAL', REQUESTS = 'vc_registration_requests';
const parse = text => { try { return JSON.parse(text || '{}') || {}; } catch { return {}; } };
const expectedPath = v => { try { return pathText(vehicleFolderPath(v)); } catch { return ''; } }; // '' = no name can be made: left alone

// one waiting request; the row is read again first, and written only if nobody reviewed it meanwhile. If it was approved while
// its files moved here, the vehicle's folder gets them back.
async function organizePending(requestId, {store, media}) {
  const read = {kind: 'versioned', name: REQUESTS, filter: {request_id: requestId}};
  const [{row, version}] = await store.readMany([read]);
  if (!row || row.status !== PENDING || row.photo_folder_id) return true;
  const request = pendingOrganizeRequest(row, parse(row.application_json));
  if (!request) return true;
  const {folderId} = await media.organize(request);
  try {
    await store.writeMany([{op: 'update', table: REQUESTS, key: {request_id: requestId}, fields: {photo_folder_id: folderId}, ...(version ? {ifVersion: version} : {})}]);
  } catch (e) {
    if (!e || !['WRITE_CONFLICT', 'NOT_FOUND'].includes(e.message)) throw e;
    const [again] = await store.readMany([read]);
    if (again.row && again.row.status === 'APPROVED') return (await runFlowAsync(organizeVehiclePhotosFlow(again.row.vehicle_id), {store, media})).organized;
  }
  return true;
}

export async function tidyPhotoFolders({store, media, apply = false, nowMs = Date.now(), clock = Date.now, limit = FOLDERS_PER_RUN, budgetMs = FOLDERS_BUDGET_MS}) {
  const out = {rule: 'photo-folders', mode: apply ? 'APPLY' : 'DRY_RUN', vehiclesWaiting: 0, requestsWaiting: 0, vehiclesDone: 0, requestsDone: 0, failed: 0, left: 0};
  try {
    const [vehicles, photos, requests] = await store.readMany([{kind: 'list', name: 'vc_vehicles'}, {kind: 'list', name: 'vc_vehicle_photos'},
      {kind: 'list', name: REQUESTS, filter: {status: PENDING}}]);
    const withPhotos = new Set((photos || []).filter(p => p.status === 'ACTIVE' && p.storage_ref).map(p => p.vehicle_id));
    const v = (vehicles || []).filter(x => withPhotos.has(x.vehicle_id) && expectedPath(x) && x.photo_folder_path !== expectedPath(x));
    const r = (requests || []).filter(x => x.status === PENDING && !x.photo_folder_id && (parse(x.application_json).photos || []).length);
    out.vehiclesWaiting = v.length; out.requestsWaiting = r.length;
    // waiting requests first (people look at them now); each night starts at another row, so a few that always fail never block the rest
    const turn = list => { const at = list.length ? Math.floor(nowMs / 86400000) * limit % list.length : 0; return [...list.slice(at), ...list.slice(0, at)]; };
    const work = [...turn(r).map(x => ({request: x.request_id})), ...turn(v).map(x => ({vehicle: x.vehicle_id}))];
    out.left = work.length;
    if (!apply) return Object.freeze({...out, status: 'PASS'});
    if (!media || typeof media.organize !== 'function') throw new Error('MEDIA_NOT_CONFIGURED');
    const started = clock();
    for (const item of work.slice(0, limit)) {
      if (clock() - started > budgetMs) break;
      let ok = false;
      try { ok = item.request ? await organizePending(item.request, {store, media}) : (await runFlowAsync(organizeVehiclePhotosFlow(item.vehicle), {store, media})).organized; }
      catch { /* counted; the next night tries again */ }
      if (!ok) { out.failed++; continue; }
      out.left--; if (item.request) out.requestsDone++; else out.vehiclesDone++;
    }
    return Object.freeze({...out, status: out.failed ? 'PARTIAL' : 'PASS'});
  } catch { return Object.freeze({...out, status: 'FAILED', code: 'PHOTO_FOLDERS_FAILED'}); }
}
