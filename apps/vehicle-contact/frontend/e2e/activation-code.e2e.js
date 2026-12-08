// VC-ADR-092 PR 5c (FE 0.9.86; UC-OWNER-05): the unit issues a one-time code after an ID check; the owner opens his
// account with it on the activation page. Mock API, synthetic data.
import { test, expect, signIn, expectNoSeriousA11y, AFTER_BOT_CHECK } from './fixtures.js'

test('ACT-E2E-01 staff: ID check first, confirm, the code shown once; then the owner opens his account with it once', async ({ page, api }) => {
  await signIn(page, '/#/app/vehicles/maintenance/v1')
  await page.getByRole('tab', { name: 'รหัสเปิดใช้' }).click()
  const box = page.locator('[data-activation-code]')
  await expect(box.locator('[data-activation-issue]')).toBeDisabled()
  await box.locator('[data-activation-id-checked]').check()
  await expectNoSeriousA11y(page)
  await box.locator('[data-activation-issue]').click()
  await page.getByRole('dialog', { name: 'ออกรหัสเปิดใช้ใหม่หรือไม่' }).getByRole('button', { name: 'ออกรหัส' }).click()
  await expect(box.locator('[data-activation-code-value]')).toHaveText('K7M2-P9QX')
  expect(api.calls.filter((c) => c.op === 'owners.issueActivationCode').map((c) => c.payload)).toEqual([{ vehicleId: 'v1' }])
  await box.locator('[data-activation-code-close]').click()
  await expect(box.locator('[data-activation-code-value]')).toHaveCount(0) // gone from the screen once handed over

  // the owner, signed out, types the code in lower case without the dash
  await page.goto('/#/owner/activate')
  await page.locator('[data-activate-receipt]').fill('k7m2p9qx')
  await page.locator('[data-activate-phone]').fill('081-234-5678')
  await page.locator('input[autocomplete="new-password"]').first().fill('synthetic-pass-123')
  await page.locator('input[autocomplete="new-password"]').nth(1).fill('synthetic-pass-123')
  await page.locator('[data-activate-submit]').click()
  await expect(page.locator('[data-activate-signin]')).toBeVisible(AFTER_BOT_CHECK)
  expect(api.calls.filter((c) => c.op === 'owners.activate').at(-1).payload.receiptCode).toBe('K7M2-P9QX')
})

test('ACT-E2E-02 a vehicle that is not active: no code', async ({ page, api }) => {
  api.data.vehicles[0].status = 'INACTIVE'
  await signIn(page, '/#/app/vehicles/maintenance/v1')
  await page.getByRole('tab', { name: 'รหัสเปิดใช้' }).click()
  await expect(page.locator('[data-activation-issue]')).toBeDisabled()
  await expect(page.locator('[data-activation-code]')).toContainText('ไม่ได้ใช้งานอยู่')
})
