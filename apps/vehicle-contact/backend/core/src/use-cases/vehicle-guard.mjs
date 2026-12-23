// VC-ADR-103: every commit that adds, revokes or renews a sticker also writes the vehicle row, guarded by the version read with
// the stickers. Two such commits at once (or one and a cancel) therefore cannot both land: the slower one gets WRITE_CONFLICT,
// so a vehicle never has two ACTIVE stickers, and a cancelled vehicle never gets a new one. The vehicle's own `version`
// (what an open edit form holds) is not moved: no field of that form changed.
export const vehicleRead = vehicleId => ({kind: 'versioned', name: 'vc_vehicles', filter: {vehicle_id: vehicleId}});
export const vehicleGuard = (read, at, actorId) => ({op: 'update', table: 'vc_vehicles', key: {vehicle_id: read.row.vehicle_id},
  fields: {updated_at: at, updated_by: actorId}, ...(read.version ? {ifVersion: read.version} : {})});
export async function retrying(times, fn, exhausted = 'BUSY') {
  for (let attempt = 1; ; attempt++) {
    try { return await fn(); }
    catch (error) { if (!error || error.message !== 'WRITE_CONFLICT') throw error; if (attempt >= times) throw new Error(exhausted); }
  }
}
