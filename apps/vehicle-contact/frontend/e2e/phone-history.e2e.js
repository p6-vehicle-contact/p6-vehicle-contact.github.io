// VC-ADR-094: the system admin types a mobile number on the audit page and sees its history (the approval panel).
// Mock API, synthetic data.
import { test, expect, signIn, expectNoSeriousA11y } from './fixtures.js'

test('PH-E2E-01 audit page: type a number in any form → the history of that number; a bad number reads plainly', async ({ page, api }) => {
  await signIn(page, '/#/app/admin/audit')
  const card = page.locator('[data-phone-history]')
  await expect(card).toContainText('ค้นประวัติด้วยเบอร์มือถือ')
  await expect(card.locator('[data-phone-history-search]')).toBeDisabled()
  await card.locator('[data-phone-history-input]').fill('081-234-5678')
  await card.locator('[data-phone-history-search]').click()
  const panel = card.locator('[data-applicant-history]')
  await expect(panel).toContainText('ประวัติของเบอร์นี้')
  await expect(panel.locator('#applicant-history-title')).toHaveText('ประวัติของเบอร์นี้ · 08-1234-5678') // no ' · —' when there is no name
  await expect(panel.locator('[data-applicant-badges] li').first()).toBeVisible()
  await panel.locator('[data-ah-tab="requests"]').click()
  await expect(panel).not.toContainText('(คำขอนี้)')
  expect(api.calls.filter((c) => c.op === 'audit.phoneHistory').map((c) => c.payload)).toEqual([{ phone: '081-234-5678' }])
  await expectNoSeriousA11y(page)
  await card.locator('[data-phone-history-input]').fill('12345')
  await card.locator('[data-phone-history-search]').click()
  await expect(card).toContainText('เบอร์มือถือไม่ถูกต้อง กรุณาตรวจแล้วพิมพ์ใหม่')
})
