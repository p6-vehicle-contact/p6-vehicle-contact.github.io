// VC-ADR-102: the database is the truth, Drive only holds the files. A file that a photo row stops using is never trashed by the
// screen: the same commit writes a journal row (REPLACED_FILE_KEPT) and the nightly housekeeping trashes the file later, after
// checking again that no row uses it. The ONE owner of the status, the days and the row. Pure.
// 90 days + 30 days in the Drive trash = 120 days, longer than the 14 weekly backup sets reach back (~98 days): a restored
// photo row can still find its file.
export const REPLACED_FILE_KEPT = 'REPLACED_FILE_KEPT';
export const REPLACED_KEEP_DAYS = 90;
export const PHOTO_REPLACE = 'photos.replace';

export const replacedFileRow = ({eventId, vehicleId, actorId, slot, storageRef, mimeType = '', at}) => ({event_id: eventId, operation: PHOTO_REPLACE,
  entity_id: vehicleId, actor_id: actorId, status: REPLACED_FILE_KEPT, detail_json: JSON.stringify({storageRef, slot, ...(mimeType ? {mimeType} : {})}), created_at: at});
// a row whose date cannot be read is kept, never trashed on a guess
export const replacedFileDue = (row, nowMs) => nowMs - Date.parse(row.created_at) >= REPLACED_KEEP_DAYS * 86400000;
export function cleanupRefOf(row) {
  try { return String(JSON.parse(row.detail_json || '{}').storageRef || ''); } catch { return ''; }
}
