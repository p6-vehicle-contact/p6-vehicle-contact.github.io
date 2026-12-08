// Gap 1 (owner 2026-12-08 "Fix gap 1 now"): when an approval is refused, the reviewer reads what happened and what to do
// in plain Thai, not a code. Codes not listed keep the old line with the code (for support).
import { residenceErrorText } from '../settings/residence.js'
const TEXT = Object.freeze({
  // the core refuses to approve a plate + province that already has a vehicle in use (RegistrationReviewOperation.js)
  DUPLICATE_VEHICLE: 'อนุมัติไม่ได้ เพราะทะเบียนและจังหวัดนี้มีรถที่ใช้งานอยู่แล้วในระบบ ให้กด "ปฏิเสธคำขอ" แล้วเลือกเหตุผล "ซ้ำกับรายการที่มีอยู่แล้ว" ถ้าเจ้าของต้องการลงทะเบียนใหม่ ต้องยกเลิกรถคันเดิมก่อน',
})

export const reviewFailureText = (code) => TEXT[code] || residenceErrorText(code) || `บันทึกผลไม่สำเร็จ (${code || 'UNEXPECTED_ERROR'})`
