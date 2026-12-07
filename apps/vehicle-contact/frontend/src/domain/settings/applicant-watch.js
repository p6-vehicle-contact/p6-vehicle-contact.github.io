// VC-ADR-092 PR 5c-1 (FE 0.9.85): the thresholds of the applicant's warning badges at approval (setting applicant_watch).
// The server owns the rule (backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js: defaults + ranges) and lets the
// system admin change it, audited; this mirrors the ranges for the form (tests/applicant-watch-settings.test.js fails on drift).
export const APPLICANT_WATCH_KEY = 'applicant_watch'
export const WATCH_DEFAULTS = Object.freeze({ windowMonths: 12, stickerRepeat: 2, cancelResubmit: 2, rejectedOften: 2, manyActive: 3,
  phoneManyNames: 2, phoneChanges: 2, plateReuseDays: 90, quickRetireDays: 30, stickerNth: 3, phoneManyAccounts: 2 })
const WIDE = { windowMonths: [1, 60], plateReuseDays: [1, 3650], quickRetireDays: [1, 3650] }
export const watchRange = (key) => WIDE[key] || [1, 50]

// grouped as the approver reads the badges; each field says which badge it drives
export const WATCH_GROUPS = Object.freeze([
  { title: 'ช่วงเวลาที่นับ', fields: [{ key: 'windowMonths', label: 'นับย้อนหลัง', unit: 'เดือน', hint: 'ใช้กับข้อสังเกตแบบ "…ครั้งใน … เดือน"' }] },
  { title: 'คำขอและรถของผู้ยื่น', fields: [
    { key: 'rejectedOften', label: 'ถูกปฏิเสธตั้งแต่', unit: 'ครั้ง' },
    { key: 'cancelResubmit', label: 'รถเลิกใช้ / ถูกยกเลิกตั้งแต่', unit: 'คัน' },
    { key: 'manyActive', label: 'มีรถใช้งานพร้อมกันตั้งแต่', unit: 'คัน', hint: 'นับตลอด ไม่ขึ้นกับช่วงเวลา' },
    { key: 'quickRetireDays', label: 'รถเลิกใช้ภายใน … วันหลังลงทะเบียน', unit: 'วัน' }] },
  { title: 'สติกเกอร์', fields: [
    { key: 'stickerRepeat', label: 'ขอสติกเกอร์ใหม่ตั้งแต่', unit: 'ครั้ง' },
    { key: 'stickerNth', label: 'เตือนเมื่อเป็นสติกเกอร์ใบที่', unit: 'ใบ', hint: 'ของรถคันเดียวกัน (ใบแรก = 1)' }] },
  { title: 'เบอร์โทร', fields: [
    { key: 'phoneManyNames', label: 'เบอร์เดียวใช้กับชื่อตั้งแต่', unit: 'ชื่อ' },
    { key: 'phoneManyAccounts', label: 'รถของเบอร์นี้อยู่ในบัญชีตั้งแต่', unit: 'บัญชี' },
    { key: 'phoneChanges', label: 'เปลี่ยนเบอร์ตั้งแต่', unit: 'ครั้ง' }] },
  { title: 'ป้ายทะเบียน', fields: [{ key: 'plateReuseDays', label: 'ทะเบียนเพิ่งเลิกใช้จากคนอื่นภายใน', unit: 'วัน' }] },
])

export const validWatchField = (key, n) => Number.isSafeInteger(n) && n >= watchRange(key)[0] && n <= watchRange(key)[1]
export const validWatch = (v) => !!v && Object.keys(WATCH_DEFAULTS).every((k) => validWatchField(k, v[k]))

// server value → thresholds; anything else (an older backend) → null, so the card is hidden
export function toApplicantWatch(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !validWatch(value)) return null
  return Object.freeze(Object.fromEntries(Object.keys(WATCH_DEFAULTS).map((k) => [k, value[k]])))
}
