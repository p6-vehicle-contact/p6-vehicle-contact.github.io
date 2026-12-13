// VC-ADR-092 PR 5a: what the owner reads for each reason (the codes are the core's: vehicle-retire.mjs, sticker-request.mjs)
export const RETIRE_REASON_LABELS = Object.freeze({
  SOLD: 'ขายรถแล้ว',
  NOT_USED: 'ไม่ได้ใช้รถคันนี้แล้ว',
  STOLEN: 'รถถูกขโมย',
  MOVED: 'ย้ายไปทำงานที่อื่น',
  OTHER: 'อื่น ๆ (โปรดระบุ)',
})
export const STICKER_REASON_LABELS = Object.freeze({
  LOST: 'สติกเกอร์หาย',
  DAMAGED: 'สติกเกอร์ชำรุด / ลอก / สแกนไม่ได้',
  STOLEN: 'สติกเกอร์ถูกขโมย',
  OTHER: 'อื่น ๆ (โปรดระบุ)',
})
// RENEW (owner 2026-12-13) has its own button; it is not one of the "new sticker" reasons
export const RENEW_REASON = 'RENEW'
export const STICKER_REASON_TEXT = Object.freeze({ ...STICKER_REASON_LABELS, [RENEW_REASON]: 'ต่ออายุสติกเกอร์' })
// LOST / STOLEN: the core revokes the old sticker as soon as the owner asks (owner 2026-12-07 "ยกเลิกทันที")
export const STICKER_REVOKE_AT_ONCE = Object.freeze(['LOST', 'STOLEN'])
export const NOTE_MAX = 200

// the same rule as the core: OTHER needs a note; at most 200 characters; never a spreadsheet formula
export function noteProblem(reason, note) {
  const text = typeof note === 'string' ? note.trim() : ''
  if (text.length > NOTE_MAX) return `หมายเหตุยาวเกิน ${NOTE_MAX} ตัวอักษร`
  if (/^[=+@]/.test(text)) return 'หมายเหตุห้ามขึ้นต้นด้วย = + หรือ @'
  if (reason === 'OTHER' && !text) return 'เลือก "อื่น ๆ" ต้องระบุหมายเหตุ'
  return ''
}
