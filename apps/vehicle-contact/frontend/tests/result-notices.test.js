import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { nextTick, ref } from 'vue'
import { useScrollToNotice } from '../src/features/common/useScrollToNotice.js'

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

describe('NOTICE the result of an action is where the person can see it (UAT 2026-12-12, B-20..B-23)', () => {
  it('NOTICE-01 the page scrolls to the result notice when the action succeeds, and not when it is cleared', async () => {
    const scrollIntoView = vi.fn()
    globalThis.document = { querySelector: vi.fn(() => ({ scrollIntoView })) }
    const done = ref(false)
    useScrollToNotice(() => done.value)
    done.value = true; await nextTick(); await nextTick()
    expect(document.querySelector).toHaveBeenCalledWith('[data-result-notice]')
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    done.value = false; await nextTick(); await nextTick()
    expect(scrollIntoView).toHaveBeenCalledTimes(1)
    delete globalThis.document
  })
  it('NOTICE-02 QR governance and change review show the result above the list, not below it', () => {
    for (const page of ['pages/QrGovernancePage.vue', 'pages/ChangeReviewPage.vue']) {
      const text = src(page)
      expect(text).toContain('data-result-notice')
      expect(text).toContain('useScrollToNotice(')
      expect(text.indexOf('data-result-notice')).toBeLessThan(text.indexOf('</PageTemplateComponent>') - 900)
    }
  })
  it('NOTICE-03 after a password change the sign-in page says so', () => {
    const view = src('views/SignInView.vue')
    expect(view).toContain("route.query.reason === 'password-changed'")
    expect(view).toContain('data-password-changed')
    expect(view).toContain('เปลี่ยนรหัสผ่านแล้ว')
  })
  it('NOTICE-04 the words session and the backup variable name are not the only explanation', () => {
    const strip = src('components/page/OperationalContextStrip.vue')
    expect(strip).not.toContain('เซสชันสิ้นสุด')
    expect(strip).toContain('ใช้งานได้ถึง')
    expect(src('domain/settings/backup-review.js')).toContain('ต้องให้ผู้ดูแลระบบหลักตั้งค่าก่อน')
  })
})
