// VC-ADR-095: a move to another room is an update of the vehicle (owner: "การย้ายห้องพัก ก็คือการปรับปรุงข้อมูลนั่นเอง").
// residenceMove(p, vehicle, actor, {store, now, id}) → {patch, summary, writes} for vehicles.update:
//   - nothing asked (no residence field) → nothing changes;
//   - residenceNone → building + room cleared (no longer a resident; allowed with the switch OFF too);
//   - residenceBuilding + residenceRoom → the building must be an active one of the setting; a different room is counted
//     (N per room, this vehicle not counted) and its guard row goes into the vehicle's own commit, so a move and an
//     approval into the same room at once cannot both pass unseen; over N needs quotaReason (audit ROOM_QUOTA_OVERRIDDEN).
// The vehicle itself stays guarded by its version (expectedVersion), as every vehicles.update.
import {residenceRead, readResidence, residenceFrom, residenceText, sameResidence} from '../lib/domain/policies/ResidencePolicy.js';
import {roomQuota, quotaReasonOf, guardWrite, overrideAudit} from './room-quota.mjs';

const NOTHING = Object.freeze({patch: {}, summary: '', writes: []});

export async function residenceMove(p, vehicle, actor, {store, now, id}) {
  const asked = p.residenceNone !== undefined || p.residenceBuilding !== undefined || p.residenceRoom !== undefined;
  if (!asked) return NOTHING;
  const current = vehicle.building_code ? {building_code: String(vehicle.building_code), room: String(vehicle.room || '')} : null;
  let next = null, setting = null;
  if (p.residenceNone !== true) {
    setting = readResidence(await store.one(residenceRead.name, residenceRead.filter));
    next = residenceFrom(p.residenceBuilding, p.residenceRoom, setting);
  }
  if (sameResidence(next, current)) return NOTHING;
  const patch = {building_code: next ? next.building_code : '', room: next ? next.room : ''};
  const summary = ` room ${residenceText(current)} -> ${residenceText(next)}`;
  if (!next) return {patch, summary, writes: []};
  const at = now(), vehicleId = String(vehicle.vehicle_id);
  const quota = await roomQuota(store, next, vehicleId, setting.perRoom), reason = quotaReasonOf(quota, p.quotaReason);
  const writes = [guardWrite(quota, {vehicleId, at, actorId: actor && actor.userId})];
  if (reason) writes.push(overrideAudit(quota, reason, {auditId: id(), actorId: actor && actor.userId, vehicleId, correlationId: id().slice(0, 16), at}));
  return {patch, summary, writes};
}
