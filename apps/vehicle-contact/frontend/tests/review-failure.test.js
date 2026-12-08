// Gap 1 (owner 2026-12-08): approving a plate that already has a vehicle in use reads as plain Thai with what to do next
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { reviewFailureText } from '../src/domain/review/review-failure.js'
import { REJECT_REASONS } from '../src/domain/review/reject-reasons.js'

const page = readFileSync(new URL('../src/pages/RegistrationReviewPage.vue', import.meta.url), 'utf8')

describe('REV-FAIL-01..02 the reviewer reads why an approval was refused', () => {
  it('REV-FAIL-01 DUPLICATE_VEHICLE: Thai, no code, names the real button and reject reason', () => {
    const text = reviewFailureText('DUPLICATE_VEHICLE')
    expect(text).not.toContain('DUPLICATE_VEHICLE')
    expect(text).toContain('ทะเบียนและจังหวัดนี้มีรถที่ใช้งานอยู่แล้ว')
    expect(page).toContain('>ปฏิเสธคำขอ</button>')
    expect(text).toContain('"ปฏิเสธคำขอ"')
    expect(text).toContain(`"${REJECT_REASONS.find((r) => r.code === 'DUPLICATE').label}"`)
  })

  it('REV-FAIL-02 any other code keeps the old line with the code; the page shows the text on both action panels', () => {
    expect(reviewFailureText('WRITE_CONFLICT')).toBe('บันทึกผลไม่สำเร็จ (WRITE_CONFLICT)')
    expect(reviewFailureText(undefined)).toBe('บันทึกผลไม่สำเร็จ (UNEXPECTED_ERROR)')
    expect(page.match(/\{\{ reviewFailureText\(work\.failure\.value\?\.code\) \}\}/g)).toHaveLength(2)
    expect(page).not.toContain('บันทึกผลไม่สำเร็จ ({{')
  })
})
