// The rows of the review step (step 5) of the intake form: label + the value as the submitter reads it.
// Moved out of RegistrationIntakePage.vue (VC-ADR-077: one job per file).
import { formatThaiPhone } from '../../domain/reference/vehicle-presentation.js'

export function intakeReviewRows(fields, labelOf, stickerChoices) {
  return [
  ['เลขทะเบียน', fields.plate], ['จังหวัด', labelOf('provinces', fields.province)], ['ประเภทป้าย', labelOf('plateTypes', fields.plateType)],
  ['ประเภทยานพาหนะ', labelOf('vehicleTypes', fields.vehicleType)], ['ยี่ห้อ', labelOf('brands', fields.brand)], ['รุ่น', fields.model],
  ['สี', labelOf('colors', fields.color)], ['หน่วยงาน', labelOf('organizations', fields.organizationId)],
  ['ผู้ประสานงาน', fields.contactName], ['โทรศัพท์', formatThaiPhone(fields.contactPhone)], ['ความสัมพันธ์', labelOf('relationships', fields.relationship)],
  ...(stickerChoices.length ? [['ประเภทผู้ใช้รถ', stickerChoices.find((c) => c.code === fields.stickerCategory)?.label || '—']] : []),
]
}
