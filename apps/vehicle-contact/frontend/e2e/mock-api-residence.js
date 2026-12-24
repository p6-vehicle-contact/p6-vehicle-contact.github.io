// VC-ADR-095: building + room, at most N vehicles per room — the mock answers like the core, with the core's own rules
// (ResidencePolicy.js). It wraps the base handlers: the setting in system.config, the choices in campaigns.validate, what was
// asked + who is in the room in registrations.detail, the quota in registrations.review and in vehicles.update (a move).
// Synthetic data; rooms are kept here as 'B1/1101' → [plates].
import { parseResidence, readResidence, residenceChoices, residenceFrom, RESIDENCE_DEFAULTS, RESIDENCE_KEY }
  from '../../backend/core/src/lib/domain/policies/ResidencePolicy.js'

export function residenceMock(handlers) {
  const home = { setting: { ...RESIDENCE_DEFAULTS }, asked: {}, rooms: {}, vehicles: {}, versions: {} }
  const key = (r) => `${r.building_code}/${r.room}`
  const fail = (fn) => { try { return fn() } catch (e) { return { error: e.message } } }
  const roomOf = (r) => (r ? { buildingCode: r.building_code, room: r.room, used: (home.rooms[key(r)] || []).length, limit: home.setting.perRoom,
    plates: (home.rooms[key(r)] || []).map((plate) => ({ plate, province: '30' })) } : null)
  // over N: ROOM_FULL unless a reason is given (owner: "อนุมัติเกินได้ + เหตุผล")
  const place = (r, plate, reason) => {
    const inRoom = home.rooms[key(r)] || []
    if (inRoom.length + 1 > home.setting.perRoom && !String(reason || '').trim()) return { error: 'ROOM_FULL' }
    home.rooms[key(r)] = [...inRoom, plate]
    return null
  }
  const wrap = (op, fn) => { const base = handlers[op]; handlers[op] = (p, b) => fn(base ? base(p, b) : null, p, b) }

  wrap('system.config.get', (out) => ({ ...out, [RESIDENCE_KEY]: home.setting }))
  wrap('system.config.update', (out, p) => {
    if (!p.values || !(RESIDENCE_KEY in p.values)) return out
    return fail(() => { home.setting = parseResidence(p.values[RESIDENCE_KEY]); return handlers['system.config.get']() })
  })
  wrap('campaigns.validate', (out) => (out && out.valid ? { ...out, residence: residenceChoices(home.setting) } : out))
  wrap('registrations.submit', (out, p) => {
    if (out && out.requestId && p.residenceBuilding) home.asked[out.requestId] = { building_code: p.residenceBuilding, room: p.residenceRoom }
    return out
  })
  wrap('registrations.detail', (out, p) => {
    if (!out || out.error) return out
    const a = home.asked[p.requestId] || null
    let room = null
    try { room = home.setting.enabled && a ? roomOf(residenceFrom(a.building_code, a.room, home.setting)) : null } catch { room = null }
    return { ...out, residence: { ...residenceChoices(home.setting), asked: a ? { buildingCode: a.building_code, room: a.room } : null, room } }
  })
  const approved = {} // like the core: the same decision again is a replay (FE 0.9.121 sends it to arrange the photos)
  handlers['registrations.review'] = (p) => fail(() => {
    if (approved[p.requestId]) return approved[p.requestId]
    if (p.decision === 'REJECT') return { requestId: p.requestId, status: 'REJECTED' }
    const set = p.residenceNone === true || p.residenceBuilding !== undefined
    const a = home.asked[p.requestId]
    const r = !home.setting.enabled || p.residenceNone === true ? null
      : set ? residenceFrom(p.residenceBuilding, p.residenceRoom, home.setting) : a ? residenceFrom(a.building_code, a.room, home.setting) : null
    const refused = r && place(r, 'req-' + p.requestId, p.quotaReason)
    return refused || (approved[p.requestId] = { requestId: p.requestId, status: 'APPROVED', vehicleId: 'veh-' + p.requestId, qrToken: '', qrId: '' })
  })
  wrap('vehicles.detail', (out, p) => {
    if (!out || out.error) return out
    const r = home.vehicles[p.vehicleId] || null, s = readResidence({ value: home.setting })
    home.versions[p.vehicleId] ||= out.version || 1
    return { ...out, version: home.versions[p.vehicleId], residence: { ...residenceChoices(s), buildingCode: r ? r.building_code : '', room: r ? r.room : '',
      buildingLabel: r ? (s.buildings.find((x) => x.code === r.building_code) || {}).label || r.building_code : '' } }
  })
  // a move only (the other vehicle fields are not part of this mock)
  wrap('vehicles.update', (out, p) => fail(() => {
    const version = home.versions[p.vehicleId] || 1
    if (p.expectedVersion !== version) return { error: 'VERSION_CONFLICT' }
    if (p.residenceNone === true) delete home.vehicles[p.vehicleId]
    else if (p.residenceBuilding !== undefined) {
      const r = residenceFrom(p.residenceBuilding, p.residenceRoom, home.setting)
      const refused = place(r, p.vehicleId, p.quotaReason)
      if (refused) return refused
      home.vehicles[p.vehicleId] = r
    } else if (out) return out
    home.versions[p.vehicleId] = version + 1
    return { vehicleId: p.vehicleId, version: version + 1 }
  }))
  return home
}
