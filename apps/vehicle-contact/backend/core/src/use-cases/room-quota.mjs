// VC-ADR-095: at most N ACTIVE vehicles per room (ResidencePolicy.js). Used by an approval (registration-review.mjs) and a
// move (vehicles.update, vehicle-admin.mjs).
//   roomQuota(store, residence, vehicleId, perRoom) → {used, plates, over, guard}: the ACTIVE vehicles already in the room
//     (this vehicle not counted) and whether one more goes over N;
//   guardWrite(quota, ctx) → the write that goes into the SAME commit as the vehicle: the room's guard row
//     (vc_room_guards, one per room) is inserted, or updated with the version read while counting. Two commits into one
//     room at once therefore cannot both land on the count they read: the second gets WRITE_CONFLICT and counts again.
//   A cancel / retire needs nothing here: only ACTIVE vehicles count, so the place frees itself (no counter to decrement,
//   no row deleted — VC-ADR-095 "ต้องระวังเรื่อง update/delete ขัดแย้งกัน").
//   Over N: refused with ROOM_FULL unless the caller gives a reason (owner: "อนุมัติเกินได้ + เหตุผล"); the reason goes
//   into the audit row ROOM_QUOTA_OVERRIDDEN.
import {roomGuardKey, residenceText} from '../lib/domain/policies/ResidencePolicy.js';

export const GUARDS = 'vc_room_guards';
const ROOM_READ_CAP = 50; // a room never holds this many; the count is exact below it

export const roomVehiclesRead = r => ({kind: 'list', name: 'vc_vehicles',
  filter: {building_code: r.building_code, room: r.room, status: 'ACTIVE'}, limit: ROOM_READ_CAP});

export async function roomQuota(store, residence, vehicleId, perRoom) {
  const [guard, inRoom] = await store.readMany([
    {kind: 'versioned', name: GUARDS, filter: {guard_key: roomGuardKey(residence)}}, roomVehiclesRead(residence)]);
  const others = (inRoom || []).filter(v => String(v.vehicle_id) !== String(vehicleId));
  return {residence, used: others.length, plates: others.map(v => v.plate_normalized), over: others.length + 1 > perRoom,
    perRoom, guard: guard || {row: null, version: null}};
}

// reason: '' or the caller's text; refuses an over-full room without one
export function quotaReasonOf(quota, reason) {
  const text = typeof reason === 'string' ? reason.trim().replace(/\s+/g, ' ') : '';
  if (text && (text.length > 200 || /^[=+@-]/.test(text))) throw new Error('INVALID_QUOTA_REASON');
  if (quota.over && !text) throw new Error('ROOM_FULL');
  return quota.over ? text : '';
}

export function guardWrite(quota, {vehicleId, at, actorId}) {
  const data = {last_vehicle_id: String(vehicleId), updated_at: at, updated_by: String(actorId || '')};
  const key = roomGuardKey(quota.residence);
  return quota.guard.row
    ? {op: 'update', table: GUARDS, key: {guard_key: key}, fields: data, ...(quota.guard.version ? {ifVersion: quota.guard.version} : {})}
    : {op: 'insert', table: GUARDS, data: {guard_key: key, building_code: quota.residence.building_code, room: quota.residence.room, ...data}};
}

export const overrideAudit = (quota, reason, {auditId, actorId, vehicleId, correlationId, at}) => ({op: 'insert', table: 'vc_change_audit',
  data: {audit_id: auditId, actor_id: actorId, entity_type: 'vehicle', entity_id: vehicleId, action: 'ROOM_QUOTA_OVERRIDDEN',
    redacted_summary: `ROOM_QUOTA_OVERRIDDEN room=${residenceText(quota.residence)} used=${quota.used} limit=${quota.perRoom} reason=${reason}`.slice(0, 500),
    correlation_id: correlationId, created_at: at}});

// what a screen shows about a room: who is there and how many places are left
export async function roomView(store, residence, vehicleId, perRoom) {
  if (!residence) return null;
  const inRoom = (await store.list('vc_vehicles', roomVehiclesRead(residence).filter, ROOM_READ_CAP))
    .filter(v => String(v.vehicle_id) !== String(vehicleId));
  return {buildingCode: residence.building_code, room: residence.room, used: inRoom.length, limit: perRoom,
    plates: inRoom.map(v => ({plate: v.plate_normalized, province: v.province_code}))};
}
