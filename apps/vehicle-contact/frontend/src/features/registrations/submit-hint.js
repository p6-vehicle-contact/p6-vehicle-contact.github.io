// Why the "send request" button is still grey, in plain Thai (UAT 2026-12-12: the button was grey with no reason).
// Order = what the person can do next: photos first, then the confirmation tick.
export function submitHintOf({ campaignReady, allPhotosReady, isPublic, accepted }) {
  if (!campaignReady) return 'ยังตรวจลิงก์ลงทะเบียนไม่ผ่าน กลับไปขั้นที่ 1'
  if (!allPhotosReady) return 'ภาพยังไม่ครบ 5 ภาพ กลับไปขั้นที่ 4 เพื่อถ่ายภาพที่เหลือ'
  if (isPublic && !accepted) return 'ติ๊กช่อง “ข้าพเจ้ารับทราบและยืนยันว่าข้อมูลถูกต้อง” ก่อน จึงจะส่งได้'
  return ''
}
