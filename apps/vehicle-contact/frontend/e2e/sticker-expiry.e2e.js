// Sticker expiry (owner 2026-12-13): the owner sees it at the top of the vehicle and renews with one press + confirm.
import { test, expect, signIn, expectNoSeriousA11y } from './fixtures.js'

test.use({ mockRoles: ['OWNER'] })

test('STX-E2E-01 expired: a yellow notice with the button; confirm sends RENEW for the same sticker', async ({ page, api }) => {
  api.data.owned[0].stickerExpiry = { validUntil: '2026-01-05', expired: true, renewable: true }
  await signIn(page, '/#/app/vehicles/mine')
  await page.locator('li', { hasText: api.data.owned[0].plate }).getByRole('button', { name: 'ขอแก้ไขข้อมูล' }).click()
  await expect(page.locator('[data-sticker-expiry]')).toContainText('สติกเกอร์หมดอายุเมื่อ 5 มกราคม 2569')
  await expectNoSeriousA11y(page)
  await page.locator('[data-owner-action="RENEW"]').click()
  await page.getByRole('dialog', { name: 'ยืนยันต่ออายุสติกเกอร์' }).getByRole('button', { name: 'ยืนยันส่งคำขอ' }).click()
  await expect(page.locator('[data-owner-action-result="RENEW"]')).toContainText('ส่งคำขอต่ออายุสติกเกอร์แล้ว')
  expect(api.calls.filter((c) => c.op === 'stickers.request').map((c) => c.payload)).toEqual([{ vehicleId: api.data.owned[0].vehicleId, reason: 'RENEW' }])
})
