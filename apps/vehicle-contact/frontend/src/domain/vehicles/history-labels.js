// One Thai label for every action the system writes on a vehicle's change history (owner 2026-12-12, UAT B-28: the table said
// only "บันทึกการเปลี่ยนแปลง"). The history keeps who and when; it does not keep before / after values.
export const historyLabels = Object.freeze({
  REGISTRATION_APPROVED: 'อนุมัติการลงทะเบียน',
  VEHICLE_UPDATED: 'แก้ไขข้อมูลยานพาหนะ',
  CONTACT_UPDATED: 'แก้ไขผู้ประสานงาน',
  RESIDENCE_UPDATED: 'แก้ไขที่พักอาศัย',
  PHOTO_REPLACED: 'เปลี่ยนรูปประกอบ',
  QR_REPLACED: 'ออก QR ใหม่ (ใบเดิมใช้ไม่ได้)',
  VEHICLE_CANCELLED: 'ยกเลิกยานพาหนะ',
  VEHICLE_RETIRED_BY_OWNER: 'เจ้าของแจ้งเลิกใช้รถ',
  ROOM_QUOTA_OVERRIDDEN: 'อนุมัติพิเศษเกินจำนวนรถต่อห้อง',
  DELETION_APPROVED: 'อนุมัติลบข้อมูลตามระยะเก็บรักษา',
})
export const historyLabel = (action) => historyLabels[action] || 'การเปลี่ยนแปลงอื่นของระบบ'
