export const roleLabels = Object.freeze({
  SYSTEM_ADMIN: 'ผู้ดูแลระบบ',
  REGISTRATION_ADMIN: 'ผู้ตรวจสอบการลงทะเบียน',
  STAFF: 'เจ้าหน้าที่ค้นหาข้อมูล',
  OWNER: 'เจ้าของยานพาหนะ',
  RETENTION_WORKER: 'ผู้ปฏิบัติงานด้านการเก็บรักษาข้อมูล',
})

// one plain line for an account whose menu would otherwise be a bare list (owner 2026-12-12, UAT B-32)
export function roleHint(roles = []) {
  if (roles.length === 1 && roles[0] === 'RETENTION_WORKER') return 'บัญชีนี้ใช้ลบข้อมูลที่ผ่านการอนุมัติแล้วตามกำหนดเท่านั้น'
  return ''
}

export function labelsForRoles(roles = []) {
  return roles.map((role) => roleLabels[role] || 'บทบาทเฉพาะ')
}
