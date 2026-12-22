// VC-ADR-100 (owner 2026-12-22): how often the nightly job backs up. The server decides when a backup is due; the screen words it.
export const BACKUP_SCHEDULE_KEY = 'backup_schedule'
export const BACKUP_FREQUENCIES = Object.freeze([
  { value: 'WEEKLY', label: 'สัปดาห์ละครั้ง (แนะนำ)', help: 'ถ้าข้อมูลเสียหาย อาจเสียข้อมูลย้อนหลังได้ประมาณ 7 วัน' },
  { value: 'DAILY', label: 'ทุกคืน', help: 'ข้อมูลสำรองใหม่ที่สุด แต่มีค่าใช้จ่ายมากที่สุดเมื่อมีรถจำนวนมาก' },
  { value: 'OFF', label: 'ปิดการสำรองอัตโนมัติ', help: 'กู้ข้อมูลได้แค่จากชุดเก่า หรือชุดที่กดสำรองเอง' },
])
const VALUES = BACKUP_FREQUENCIES.map((f) => f.value)
export const isBackupFrequency = (value) => VALUES.includes(value)
// server value → {frequency}; an older backend (no field) → null, so the card is hidden
export const toBackupSchedule = (value) => (isBackupFrequency(value?.frequency) ? Object.freeze({ frequency: value.frequency }) : null)
