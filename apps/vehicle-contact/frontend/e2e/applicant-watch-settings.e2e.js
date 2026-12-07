// VC-ADR-092 (FE 0.9.85; UC-ADMIN-14): the system admin sets the thresholds of the approval warning badges on the
// settings page (owner 2026-12-07 "ผู้ใช้สามารถตั้งค่าได้ผ่านหน้า setting"). Mock API with the core's own parser.
import { test, expect, signIn, expectNoSeriousA11y } from './fixtures.js'

test('AW-E2E-01 the defaults show; a value out of range cannot be saved; a change is sent and kept; back to defaults', async ({ page, api }) => {
  await signIn(page, '/#/app/admin/settings')
  const card = page.locator('[data-applicant-watch]')
  await expect(card.locator('[data-watch="rejectedOften"]')).toHaveValue('2')
  await expect(card.locator('[data-watch="windowMonths"]')).toHaveValue('12')
  await expect(card.locator('[data-applicant-watch-defaults]')).toBeDisabled()
  await expectNoSeriousA11y(page)
  await card.locator('[data-watch="windowMonths"]').fill('61')
  await expect(card.getByRole('alert')).toContainText('ช่วงที่กำหนด')
  await expect(card.locator('[data-applicant-watch-save]')).toBeDisabled()
  await card.locator('[data-watch="windowMonths"]').fill('6')
  await card.locator('[data-watch="rejectedOften"]').fill('1')
  await card.locator('[data-applicant-watch-save]').click()
  await expect(card.locator('[data-applicant-watch-saved]')).toBeVisible()
  const sent = api.calls.filter((c) => c.op === 'system.config.update').map((c) => c.payload.values.applicant_watch)
  expect(sent).toEqual([{ windowMonths: 6, stickerRepeat: 2, cancelResubmit: 2, rejectedOften: 1, manyActive: 3, phoneManyNames: 2,
    phoneChanges: 2, plateReuseDays: 90, quickRetireDays: 30, stickerNth: 3, phoneManyAccounts: 2 }])
  await page.reload()
  await expect(page.locator('[data-watch="rejectedOften"]')).toHaveValue('1')
  await page.locator('[data-applicant-watch-defaults]').click()
  await expect(page.locator('[data-watch="rejectedOften"]')).toHaveValue('2')
  await expect(page.locator('[data-applicant-watch-save]')).toBeEnabled()
})
