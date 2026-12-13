// vehicles.report answer → the rows of the Excel file: one line per vehicle, the room / person repeated on every line so the
// sheet can be filtered and sorted.
import { formatThaiPhone } from '../../domain/reference/vehicle-presentation.js'
import { provinceLabel } from '../../domain/reference/provinces.js'

export const phoneText = (phone) => (phone ? formatThaiPhone(phone) || phone : '')
export const plateText = (v) => `${v.plate} ${provinceLabel(v.province) || v.provinceName || v.province}`.trim()
export const carText = (v) => [v.brand, v.model, v.color].filter(Boolean).join(' ')

const ROOM_HEAD = ['อาคาร', 'ห้อง', 'รถในห้อง (คัน)', 'เกินโควตา', 'เหตุผลที่เกิน', 'ทะเบียน', 'ยี่ห้อ', 'รุ่น', 'สี', 'ผู้ที่ให้ติดต่อ', 'เบอร์โทร', 'หน่วยงาน']
const PERSON_HEAD = ['ผู้ที่ให้ติดต่อ', 'เบอร์โทร', 'รถของคนนี้ (คัน)', 'หลายชื่อ', 'ทะเบียน', 'ยี่ห้อ', 'รุ่น', 'สี', 'ชื่อในรถคันนี้', 'หน่วยงาน']

export function reportSheet(report, issuedAt) {
  const room = report.kind === 'ROOM'
  const lines = report.rows.flatMap((r) => r.vehicles.map((v) => (room
    ? [r.building, r.room, r.count, r.over ? 'เกิน' : '', r.reason || '', plateText(v), v.brand, v.model, v.color, v.contactName, phoneText(v.phone), v.organization]
    : [r.name, phoneText(r.phone), r.count, r.manyNames ? 'ใช่' : '', plateText(v), v.brand, v.model, v.color, v.contactName, v.organization])))
  const intro = [[report.title], [`เลขที่รายงาน ${report.reportId} · ออกเมื่อ ${issuedAt} · ${report.rowCount} ${room ? 'ห้อง' : 'คน'} · รถ ${report.vehicleCount} คัน`]]
  return {
    name: room ? 'รถตามห้องพัก' : 'รถตามคน',
    rows: [...intro, room ? ROOM_HEAD : PERSON_HEAD, ...lines],
    boldRows: [0, 2],
    widths: room ? [16, 10, 14, 11, 24, 18, 14, 14, 10, 24, 14, 24] : [24, 14, 16, 9, 18, 14, 14, 10, 24, 24],
  }
}
