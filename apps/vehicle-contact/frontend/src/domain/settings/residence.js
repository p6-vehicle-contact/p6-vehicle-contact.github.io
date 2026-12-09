// VC-ADR-095: building + room and at most N vehicles per room. The core owns the rule (ResidencePolicy.js: key, limits, how a
// room is written) and checks every save; the web app shows it and sends it.
export { RESIDENCE_KEY, RESIDENCE_LIMITS, normalizeRoom } from '../../../../backend/core/src/lib/domain/policies/ResidencePolicy.js'

// server value → the setting; anything else (older backend) → null, so the card / the fields are hidden
export function toResidence(v) {
  if (!v || typeof v !== 'object' || typeof v.enabled !== 'boolean' || !Number.isInteger(v.perRoom) || !Array.isArray(v.buildings)) return null
  return Object.freeze({ enabled: v.enabled, perRoom: v.perRoom,
    buildings: Object.freeze(v.buildings.filter((b) => b && typeof b.code === 'string').map((b) => Object.freeze({ code: b.code, label: String(b.label || b.code), active: b.active !== false }))) })
}

// the label of a building code ('' code → '')
export const buildingLabel = (buildings, code) => (code ? (buildings || []).find((b) => b.code === code)?.label || code : '')
export const residenceLine = (buildings, buildingCode, room) => (buildingCode ? `${buildingLabel(buildings, buildingCode)} ห้อง ${room}` : 'ไม่ได้พักในอาคารบ้านพัก')

// the core's codes for building / room / the limit, in plain Thai
const TEXT = Object.freeze({
  ROOM_FULL: 'ห้องนี้มีรถครบจำนวนที่กำหนดแล้ว ถ้าจำเป็นต้องอนุมัติเกิน ให้ใส่เหตุผล',
  UNKNOWN_BUILDING: 'ไม่มีอาคารนี้ในรายการ (อาจถูกปิดใช้แล้ว) กรุณาเลือกอาคารใหม่',
  INVALID_ROOM: 'เลขห้องไม่ถูกต้อง ใช้ตัวเลข ตัวอักษร หรือ - . / ได้ไม่เกิน 20 ตัว',
  INVALID_RESIDENCE: 'กรุณาเลือกอาคารและกรอกเลขห้องให้ครบทั้งสองช่อง',
  RESIDENCE_DISABLED: 'ระบบยังไม่เปิดใช้ข้อมูลอาคาร/ห้องพัก',
  INVALID_QUOTA_REASON: 'เหตุผลต้องไม่เกิน 200 ตัวอักษร และห้ามขึ้นต้นด้วย = + - @',
})
export const residenceErrorText = (code) => TEXT[code] || ''

// registrations.detail → what the review screen shows (null = older backend or switch OFF with nothing asked)
const str = (v) => (typeof v === 'string' ? v : '')
export function toResidenceReview(v) {
  const base = toResidence(v)
  if (!base) return null
  const asked = v.asked && typeof v.asked === 'object' && v.asked.buildingCode ? Object.freeze({ buildingCode: str(v.asked.buildingCode), room: str(v.asked.room) }) : null
  const r = v.room && typeof v.room === 'object' && Number.isInteger(v.room.used) ? v.room : null
  const room = r ? Object.freeze({ buildingCode: str(r.buildingCode), room: str(r.room), used: r.used, limit: Number.isInteger(r.limit) ? r.limit : base.perRoom,
    plates: Object.freeze((Array.isArray(r.plates) ? r.plates : []).map((p) => Object.freeze({ plate: str(p?.plate), province: str(p?.province) }))) }) : null
  return Object.freeze({ ...base, asked, room })
}

// vehicles.detail → where the vehicle is kept now + the buildings it may move to (null = older backend)
export function toVehicleResidence(v) {
  const base = toResidence(v)
  return base ? Object.freeze({ ...base, buildingCode: str(v.buildingCode), buildingLabel: str(v.buildingLabel), room: str(v.room) }) : null
}
