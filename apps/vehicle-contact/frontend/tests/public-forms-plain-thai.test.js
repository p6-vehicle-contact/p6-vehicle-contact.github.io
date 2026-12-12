import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { submitHintOf } from '../src/features/registrations/submit-hint.js'
import { phoneLast4 } from '../src/domain/registrations/phone-last4.js'
import { isKnownSignInError } from '../src/application/auth/sign-in-messages.js'

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

describe('PLAIN-A the public forms and the owner pages say things plainly (UAT 2026-12-12)', () => {
  it('PLAIN-A-01 the grey send button says what is missing', () => {
    const ok = { campaignReady: true, allPhotosReady: true, isPublic: true, accepted: true }
    expect(submitHintOf(ok)).toBe('')
    expect(submitHintOf({ ...ok, accepted: false })).toContain('ติ๊กช่อง')
    expect(submitHintOf({ ...ok, allPhotosReady: false })).toContain('5 ภาพ')
    expect(submitHintOf({ ...ok, campaignReady: false })).toContain('ลิงก์')
    expect(submitHintOf({ ...ok, isPublic: false, accepted: false })).toBe('')
  })
  it('PLAIN-A-02 the status page takes a whole phone number or the last 4 digits', () => {
    expect(phoneLast4('0800000001')).toBe('0001')
    expect(phoneLast4('08-0000-0001')).toBe('0001')
    expect(phoneLast4('+66 80 000 0001')).toBe('0001')
    expect(phoneLast4('0001')).toBe('0001')
    expect(phoneLast4('123')).toBe('')
    expect(phoneLast4('')).toBe('')
  })
  it('PLAIN-A-03 a sign-in error with a Thai sentence hides its code; an unknown one keeps it for support', () => {
    expect(isKnownSignInError({ code: 'INVALID_CREDENTIALS' })).toBe(true)
    expect(isKnownSignInError({ code: 'HTTP_503' })).toBe(true)
    expect(isKnownSignInError({ code: 'SOMETHING_ELSE' })).toBe(false)
    expect(isKnownSignInError(null)).toBe(false)
  })
  it('PLAIN-A-04 the screens use them', () => {
    expect(src('components/auth/SignInForm.vue')).toContain('v-if="!isKnownSignInError(error)"')
    expect(src('views/RegistrationStatusView.vue')).toContain('phoneLast4(last4.value)')
    expect(src('pages/RegistrationIntakePage.vue')).toContain('v-if="!fromLink ||')
    expect(src('pages/RegistrationIntakePage.vue')).toContain('data-submit-hint')
  })
  it('PLAIN-A-05 the owner is told the username is the mobile number, and dashes are fine', () => {
    expect(src('views/SignInView.vue')).toContain('ชื่อผู้ใช้คือเบอร์มือถือที่ลงทะเบียนไว้')
    const activate = src('views/OwnerActivateView.vue')
    expect(activate).toContain('พิมพ์มีขีดหรือไม่มีก็ได้')
    expect(activate).not.toContain('พิมพ์ตัวเลขติดกัน')
    expect(activate).toContain('กำลังเปิดใช้บัญชี')
  })
  it('PLAIN-A-06 a list option never shows its internal code unless asked', () => {
    const combo = src('features/reference-data/components/SearchableReferenceCombobox.vue')
    expect(combo).toContain('showCode: { type: Boolean, default: false }')
    expect(combo).toContain('v-if="showCode"')
  })
})
