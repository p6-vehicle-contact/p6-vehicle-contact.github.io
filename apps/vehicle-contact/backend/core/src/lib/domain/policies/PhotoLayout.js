// Where an approved vehicle's photos live in the owner's Drive (VC-ADR-050, owner 2026-11-27: "สร้างโฟลเดอร์ของรถคันนั้นๆ ...
// ชื่อรูปต้องสื่อความหมายว่าเป็นด้านใดของรถ" → "อนุมัติ"). ONE source for the names; the caller computes them and the GAS bridge
// only creates / moves / renames / shares (it stays a plain bridge):
// VC-ADR-104 (owner 2026-12-23 "ควรเก็บเป็น folder เพื่อให้คนดูรู้เรื่อง ระบบก็เข้าใจ"): Thai names a person can read —
//   <photos folder>/รถ/พิษณุโลก/กข 1234 พิษณุโลก · <vehicle_id first 8>/1-หน้า.jpg | 2-หลัง.jpg | 3-ซ้าย.jpg | 4-ขวา.jpg | 5-หน้าเฉียง.jpg
//   <photos folder>/รอพิจารณา/กข 1234 พิษณุโลก · <receipt code>/1-หน้า.jpg …   (a request that waited past a night)
//   <photos folder>/ไม่อนุมัติ/…   the same for a rejected / expired request, until its retention deletes the photos
// The plate + province help a person find the car; the id part keeps two registrations of one plate apart. The system never
// looks a folder up by name: it keeps the folder id on the vehicle and each file's Drive id on the photo row.
import {PHOTO_SLOTS} from './VehicleLifecycle.js';
import {platePartsOf} from './PlateQuery.js';
import {cleanupRefOf} from './PhotoFilePolicy.js';
import {REFERENCE_SEED_V1} from '../reference/ReferenceSeedV1.js';
import {PROVINCE_ADDITIONS} from '../reference/ReferenceAdditions.js';

export const VEHICLES_FOLDER = 'รถ';
// a request's top folder by its status; an APPROVED request has none (its photos are the vehicle's)
export const REQUEST_FOLDERS = Object.freeze({PENDING_APPROVAL: 'รอพิจารณา', REJECTED: 'ไม่อนุมัติ', EXPIRED: 'ไม่อนุมัติ'});
const PROVINCES = new Map([...REFERENCE_SEED_V1.rows.filter(r => r.catalog === 'PROVINCE').map(r => [String(r.code), r.label_th]),
  ...PROVINCE_ADDITIONS.map(([code, label]) => [String(code), label])]);
const SLOT_NAMES = Object.freeze({FRONT: '1-หน้า', REAR: '2-หลัง', LEFT: '3-ซ้าย', RIGHT: '4-ขวา', FRONT_ANGLE: '5-หน้าเฉียง'});
const EXT = Object.freeze({'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp'});
const SAFE = /[\\/:*?"<>|\u0000-\u001f]/g; // characters Drive or a downloaded copy would not keep in a name
const clean = (text, max) => String(text || '').replace(SAFE, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

// "กข 1234" + "พิษณุโลก"; a province code nobody knows stays as the code
function plateWords(row) {
  const code = clean(row.province_code, 32), {plate_series: series, plate_number: number} = platePartsOf(row.plate_normalized);
  const plate = clean(series ? `${series} ${number}` : row.plate_normalized, 40), province = clean(PROVINCES.get(code) || code, 40);
  if (!plate || !province) throw new Error('INVALID_PHOTO_LAYOUT');
  return {plate, province};
}
// [top folder, province folder, vehicle folder] for a vehicle row (plate_normalized, province_code, vehicle_id)
export function vehicleFolderPath(vehicle) {
  const {plate, province} = plateWords(vehicle), id = clean(vehicle.vehicle_id, 64).slice(0, 8);
  if (id.length < 8) throw new Error('INVALID_PHOTO_LAYOUT');
  return [VEHICLES_FOLDER, province, `${plate} ${province} · ${id}`];
}
// [top folder, request folder] for a request that is not a vehicle (its row + its parsed application)
export function requestFolderPath(request, application) {
  const top = REQUEST_FOLDERS[request.status];
  const {plate, province} = plateWords(application), code = clean(request.receipt_code, 40) || clean(request.request_id, 64).slice(0, 8);
  if (!top || !code) throw new Error('INVALID_PHOTO_LAYOUT');
  return [top, `${plate} ${province} · ${code}`];
}
export const pathText = path => path.join('/'); // what the bridge answers and vc_vehicles.photo_folder_path keeps
// the file name of a photo: its side + the extension of its type (1-หน้า.jpg)
export function photoFileName(slot, mime) {
  if (!PHOTO_SLOTS.includes(slot) || !EXT[mime]) throw new Error('INVALID_PHOTO_LAYOUT');
  return `${SLOT_NAMES[slot]}.${EXT[mime]}`;
}
// a replaced photo kept for 90 days (its REPLACED_FILE_KEPT journal row): "รูปเดิม 2026-12-23 1-หน้า.jpg", so that a person never
// sees two files with the name of one side. optional: a file that is gone does not stop the others.
function replacedFile(row) {
  let detail = {};
  try { detail = JSON.parse(row.detail_json || '{}'); } catch { /* no ref → left out below */ }
  const ref = cleanupRefOf(row);
  if (!ref || !PHOTO_SLOTS.includes(detail.slot)) return [];
  return [{ref, optional: true, name: `รูปเดิม ${clean(row.created_at, 10)} ${photoFileName(detail.slot, EXT[detail.mimeType] ? detail.mimeType : 'image/jpeg')}`}];
}
// a bridge `organize` request for a vehicle's ACTIVE photos ({storage_ref, slot, mime_type} rows) + its replaced ones
export function organizeRequest(vehicle, photos, folderId = '', replaced = []) {
  const inUse = new Set(photos.map(p => String(p.storage_ref)));
  return {folderId: folderId || '', path: vehicleFolderPath(vehicle),
    files: [...photos.map(p => ({ref: String(p.storage_ref), name: photoFileName(p.slot, p.mime_type)})),
      ...replaced.flatMap(replacedFile).filter(f => !inUse.has(f.ref))]};
}
// the same for such a request; null = it has no photos
export function requestOrganizeRequest(request, application) {
  const photos = (application.photos || []).filter(p => p && p.storageRef);
  return photos.length ? {folderId: request.photo_folder_id || '', path: requestFolderPath(request, application),
    files: photos.map(p => ({ref: String(p.storageRef), name: photoFileName(p.slot, p.mimeType)}))} : null;
}

// VC-ADR-050 PR B: the links a browser loads a photo from (the files are shared "anyone with the link can view"; Google makes
// the thumbnail). ONE source for the format; the web app accepts only links of this shape. sizes = the photo policy.
export const DRIVE_IMAGE_URL = /^https:\/\/drive\.google\.com\/thumbnail\?id=[A-Za-z0-9_-]{10,200}&sz=w[0-9]{2,4}$/;
export function photoLinks(storageRef, {thumbSide, maxSide}) {
  const id = String(storageRef || '');
  if (!/^[A-Za-z0-9_-]{10,200}$/.test(id)) return {thumbUrl: '', fullUrl: ''};
  const at = w => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
  return {thumbUrl: at(thumbSide), fullUrl: at(maxSide)};
}
