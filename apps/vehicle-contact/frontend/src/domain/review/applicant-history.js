// VC-ADR-092 PR 5b: what the approver reads in the applicant's history. The badge codes are the core's
// (backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js BADGES, drift-tested); a badge informs, the approver decides.
import { RETIRE_REASON_LABELS, STICKER_REASON_LABELS } from '../vehicles/owner-actions.js'
import { rejectReasonLabel } from './reject-reasons.js'

// {count} = what was found, w = the thresholds in force (the applicant_watch setting)
export const BADGE_TEXT = Object.freeze({
  STOLEN_REPORTED: () => 'เคยแจ้งว่ารถถูกขโมย',
  PLATE_HELD_BY_OTHER: () => 'ทะเบียนนี้ใช้งานอยู่ในชื่อคนอื่น',
  PLATE_BY_OTHER: () => 'ทะเบียนนี้เคยลงทะเบียนโดยคนอื่น',
  PLATE_REUSED_SOON: (b, w) => `ทะเบียนนี้เพิ่งเลิกใช้จากคนอื่นภายใน ${w.plateReuseDays ?? '-'} วัน`,
  STICKER_REPEAT: (b, w) => `ขอสติกเกอร์ใหม่ ${b.count} ครั้งใน ${w.windowMonths ?? '-'} เดือน`,
  CANCEL_RESUBMIT: (b, w) => `รถเลิกใช้ / ถูกยกเลิก ${b.count} คันใน ${w.windowMonths ?? '-'} เดือน`,
  REJECTED_OFTEN: (b, w) => `ถูกปฏิเสธ ${b.count} ครั้งใน ${w.windowMonths ?? '-'} เดือน`,
  MANY_ACTIVE: (b) => `มีรถใช้งานอยู่ ${b.count} คัน`,
  MANY_ROOMS: (b) => `มีรถอยู่ ${b.count} ห้องพัก (อาจย้ายห้องแล้ว รถเดิมยังอยู่ห้องเก่า)`,
  PHONE_MANY_NAMES: (b) => `เบอร์นี้ใช้กับ ${b.count} ชื่อ`,
  PHONE_MANY_ACCOUNTS: (b) => `รถของเบอร์นี้อยู่ใน ${b.count} บัญชี`,
  PHONE_CHANGES: (b, w) => `เปลี่ยนเบอร์ ${b.count} ครั้งใน ${w.windowMonths ?? '-'} เดือน`,
  QUICK_RETIRE: (b, w) => `มีรถที่เลิกใช้ภายใน ${w.quickRetireDays ?? '-'} วันหลังลงทะเบียน`,
  STICKER_NTH: (b) => `สติกเกอร์ใบที่ ${b.count} ของรถคันนี้`,
})
export const badgeText = (badge, watch = {}) => (BADGE_TEXT[badge.code] ? BADGE_TEXT[badge.code](badge, watch) : badge.code)

const VEHICLE_STATUS = { ACTIVE: 'ใช้งาน', INACTIVE: 'เลิกใช้ / ยกเลิก' }
const ENDED_BY = { OWNER: 'เจ้าของแจ้งเลิกใช้', STAFF: 'เจ้าหน้าที่ยกเลิก' }
const REQUEST_STATUS = { PENDING_APPROVAL: 'รอตรวจ', PENDING: 'รอตรวจ', APPROVED: 'อนุมัติ', REJECTED: 'ปฏิเสธ', CANCELLED: 'ยกเลิก', EXPIRED: 'หมดอายุ' }
const STICKER_STATUS = { ACTIVE: 'ใช้งาน', REVOKED: 'ยกเลิกแล้ว' }
const FIELD = { contactName: 'ชื่อผู้ประสานงาน', contactPhone: 'เบอร์โทร', brand: 'ยี่ห้อ', model: 'รุ่น', color: 'สี' }

export const vehicleStatusLabel = (s) => VEHICLE_STATUS[s] || s || '—'
export const endedByLabel = (s) => ENDED_BY[s] || s || '—'
export const requestStatusLabel = (s) => REQUEST_STATUS[s] || s || '—'
export const stickerStatusLabel = (s) => STICKER_STATUS[s] || s || '—'
export const retireReasonLabel = (s) => RETIRE_REASON_LABELS[s] || s || ''
export const stickerRequestReasonLabel = (s) => STICKER_REASON_LABELS[s] || s || '—'
export const reviewReasonLabel = (s) => rejectReasonLabel(s) || s || ''
// VC-ADR-095 PR 2: "อาคาร 1 ห้อง 1101", '' when no room
export const roomLabel = (x) => (x && x.room ? `${x.buildingLabel || x.buildingCode} ห้อง ${x.room}` : '')
export const changeFieldsLabel = (fields) => fields.map((f) => FIELD[f] || f).join(', ') || '—'
