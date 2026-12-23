// Put an approved vehicle's photos into its own Drive folder, named by side (VC-ADR-050, names VC-ADR-104).
// Used after a registration is approved and after a photo is replaced; the nightly job (use-cases/photo-folders.mjs) runs it
// for every vehicle whose folder is not where its plate says (moved plate, a failed call, the names before VC-ADR-104).
// Best effort by design: the Drive file ids do not change when a file moves, so a failure leaves every photo readable where
// it is; the caller never undoes its own work because of it. → {organized, folderId} | {organized: false, reason}
// Effects: reads, mediaOrganize, patch.
import {organizeRequest} from '../../domain/policies/PhotoLayout.js';
import {PHOTO_REPLACE, REPLACED_FILE_KEPT} from '../../domain/policies/PhotoFilePolicy.js';

const REPLACED_READ = 10; // the newest replaced files that get their "old photo" name in one call

export function* organizeVehiclePhotosFlow(vehicleId) {
  const [vehicle, photos, journal] = yield {reads: [{kind: 'one', name: 'vc_vehicles', filter: {vehicle_id: vehicleId}},
    {kind: 'list', name: 'vc_vehicle_photos', filter: {vehicle_id: vehicleId}},
    {kind: 'newest', name: 'vc_operation_journal', filter: {operation: PHOTO_REPLACE, entity_id: vehicleId}, limit: REPLACED_READ}]};
  const active = (photos || []).filter(p => p.status === 'ACTIVE' && p.storage_ref);
  if (!vehicle || !active.length) return {organized: false, reason: 'NOTHING_TO_ORGANIZE'};
  const save = fields => ({patch: {table: 'vc_vehicles', filter: {vehicle_id: vehicleId}, fields}});
  try {
    const replaced = (journal || []).filter(r => r.status === REPLACED_FILE_KEPT);
    // path: only a bridge that also MOVES the folder answers it; without it the nightly job tries again
    const {folderId, path = ''} = yield {mediaOrganize: organizeRequest(vehicle, active, vehicle.photo_folder_id, replaced)};
    if (folderId && (folderId !== vehicle.photo_folder_id || path !== (vehicle.photo_folder_path || '')))
      yield save({photo_folder_id: folderId, photo_folder_path: path});
    return {organized: true, folderId};
  } catch (e) {
    // the folder is no longer known to be right (e.g. a new photo still outside it): the nightly job does it again
    if (vehicle.photo_folder_path) try { yield save({photo_folder_path: ''}); } catch { /* best effort */ }
    return {organized: false, reason: String(e?.message || 'ORGANIZE_FAILED').slice(0, 64)};
  }
}
