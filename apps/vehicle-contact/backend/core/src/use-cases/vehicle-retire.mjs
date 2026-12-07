// vehicles.retire (VC-ADR-092 PR 1, owner 2026-12-05 "ถ้าผู้ใช้รถแจ้งว่า รถคันนี้ไม่ใช้แล้วนะ ระบบเรารองรับอย่างไร"): the
// owner stops using his own vehicle — at once, no approval (it only takes a right away). The same one commit as the staff
// cancel (vehicle INACTIVE + every ACTIVE QR revoked + a retention job + audit), plus why: the reason is kept on the vehicle,
// the QR is revoked as VEHICLE_SOLD / STOLEN / VEHICLE_CANCELLED, and "stolen" marks the vehicle so a scan or a plate search
// says so (VehicleReadFlows).
import {cancelVehicle} from './vehicle-admin.mjs';
import {QR_SYSTEM_REASONS} from '../lib/domain/policies/QrReasonPolicy.js';

export const RETIRE_REASONS = Object.freeze(['SOLD', 'NOT_USED', 'STOLEN', 'MOVED', 'OTHER']);
const QR_REASON_OF = Object.freeze({SOLD: 'VEHICLE_SOLD', STOLEN: 'STOLEN'});
const NOTE_MAX = 200;

function noteOf(value, reason) {
  if (value !== undefined && (typeof value !== 'string' || value.length > NOTE_MAX || /^[=+@]/.test(value.trim()))) throw new Error('INVALID_RETIRE_NOTE');
  const note = typeof value === 'string' ? value.trim() : '';
  if (reason === 'OTHER' && !note) throw new Error('INVALID_RETIRE_NOTE'); // "other" must say what
  return note;
}

export async function vehiclesRetire(p, a, deps) {
  const vehicleId = typeof p.vehicleId === 'string' ? p.vehicleId.trim() : '';
  if (!vehicleId || vehicleId.length > 200) throw new Error('INVALID_VEHICLE_ID');
  if (!RETIRE_REASONS.includes(p.reason)) throw new Error('INVALID_RETIRE_REASON');
  const reason = p.reason, note = noteOf(p.note, reason);
  // not his vehicle (or no such vehicle) reads the same: nothing about another owner's vehicle is told
  const check = row => { if (!row || !a.userId || String(row.owner_user_id || '') !== String(a.userId)) throw new Error('OWNERSHIP_NOT_VERIFIED'); };
  const fields = at => ({retire_reason: reason, retire_note: note, retired_by_owner: true, ...(reason === 'STOLEN' ? {stolen_reported_at: at} : {})});
  const r = await cancelVehicle(vehicleId, a, deps, {check, fields, qrReason: QR_REASON_OF[reason] || QR_SYSTEM_REASONS.cancel, action: 'VEHICLE_RETIRED_BY_OWNER'});
  return {...r, reason};
}
