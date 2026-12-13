import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

describe('OCL the applicant knows what happens next (owner 2026-12-13)', () => {
  it('OCL-01 the receipt says no message is sent and how to come back; the sign-in page links to the status page', () => {
    expect(read('features/registrations/components/PublicReceiptCard.vue')).toContain('ระบบไม่ส่งข้อความแจ้งผล')
    expect(read('views/SignInView.vue')).toContain('data-signin-status-link')
  })
  it('OCL-02 a rejection says what to do', () => {
    expect(read('views/RegistrationStatusView.vue')).toContain('ยื่นใหม่ได้ โดยเปิดลิงก์ลงทะเบียนเดิมอีกครั้ง')
  })
  it('OCL-03 an owner-only account lands on its vehicles', () => {
    expect(read('components/auth/SignInForm.vue')).toContain("ownerOnly ? 'my-vehicles' : 'dashboard'")
  })
  it('OCL-04 the public reads no "upload" or "queue" while sending, and no size rule over the camera buttons', () => {
    const page = read('pages/RegistrationIntakePage.vue')
    expect(page).toContain('กดส่งแล้วรอประมาณ 20 วินาที อย่าปิดหน้านี้')
    expect(page).toContain('กดปุ่มแล้วถ่ายรูปรถได้เลย')
    expect(read('features/registrations/components/IntakeSendStatus.vue')).toContain("simple ? 'กำลังส่งรูป'")
  })
  it('OCL-05 a list that fits every page size offers no page size', () => {
    expect(read('components/common/PaginationControl.vue')).toContain('<label v-if="totalItems > 5"')
  })
})
