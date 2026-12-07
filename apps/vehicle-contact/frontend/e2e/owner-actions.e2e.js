// VC-ADR-092 PR 5a (FE 0.9.83): on "ยานพาหนะของฉัน" the owner asks for a new sticker and stops using a vehicle
// (UC-OWNER-03, UC-OWNER-04). Mock API, synthetic data; the owner role from the backend's own ROLE_PERMISSIONS.
import { test, expect, signIn, expectNoSeriousA11y } from './fixtures.js'

test.use({ mockRoles: ['OWNER'] })

async function openVehicle(page, plate) {
  await signIn(page, '/#/app/vehicles/mine')
  await page.locator('li', { hasText: plate }).getByRole('button', { name: 'ขอแก้ไขข้อมูล' }).click()
  await expect(page.locator('[data-owner-actions]')).toBeVisible()
}

test('OWN-E2E-01 a lost sticker: reason, confirm, the request shows with the sticker badge; a second one is blocked', async ({ page, api }) => {
  await openVehicle(page, 'กท5521')
  await page.locator('[data-owner-action="STICKER"]').click()
  await page.locator('[data-owner-submit]').click()
  await expect(page.getByRole('alert').filter({ hasText: 'เลือกเหตุผล' })).toBeVisible() // nothing sent without a reason
  await page.locator('[data-owner-reason="LOST"]').check()
  await expect(page.getByText('สติกเกอร์ใบเดิมจะใช้ไม่ได้ทันทีที่ส่งคำขอ')).toBeVisible()
  await expectNoSeriousA11y(page)
  await page.locator('[data-owner-submit]').click()
  const dialog = page.getByRole('dialog', { name: 'ยืนยันขอสติกเกอร์ใหม่' })
  await expect(dialog).toContainText('จะใช้ไม่ได้ทันที')
  await dialog.getByRole('button', { name: 'ยืนยันส่งคำขอ' }).click()
  await expect(page.locator('[data-owner-action-result="STICKER"]')).toContainText('สติกเกอร์ใบเดิมใช้ไม่ได้แล้ว')
  expect(api.calls.filter((c) => c.op === 'stickers.request').map((c) => c.payload)).toEqual([{ vehicleId: 'ov1', reason: 'LOST' }])
  await expect(page.getByText('ขอสติกเกอร์ใหม่: สติกเกอร์หาย')).toBeVisible()
  await expect(page.locator('[data-owner-action="STICKER"]')).toBeDisabled()
  await expect(page.getByText('มีคำขอสติกเกอร์ใหม่รอตรวจสอบอยู่')).toBeVisible()
})

test('OWN-E2E-02 "other" needs a note; cancel in the dialog sends nothing', async ({ page, api }) => {
  await openVehicle(page, '2ขข8810')
  await page.locator('[data-owner-action="STICKER"]').click()
  await page.locator('[data-owner-reason="OTHER"]').check()
  await page.locator('[data-owner-submit]').click()
  await expect(page.getByRole('alert').filter({ hasText: 'ต้องระบุหมายเหตุ' })).toBeVisible()
  await page.locator('[data-owner-note]').fill('สติกเกอร์ซีดจนอ่านไม่ออก')
  await page.locator('[data-owner-submit]').click()
  await page.getByRole('dialog', { name: 'ยืนยันขอสติกเกอร์ใหม่' }).getByRole('button', { name: 'ยกเลิก' }).click()
  expect(api.calls.some((c) => c.op === 'stickers.request')).toBe(false)
})

test('OWN-E2E-03 stop using a vehicle: warning, two steps, the vehicle leaves the list', async ({ page, api }) => {
  await openVehicle(page, '2ขข8810')
  await page.locator('[data-owner-action="RETIRE"]').click()
  await expect(page.locator('[data-owner-form="RETIRE"]')).toContainText('ยกเลิกเองไม่ได้')
  await page.locator('[data-owner-reason="STOLEN"]').check()
  await expect(page.getByText('จะเห็นว่าถูกแจ้งขโมย')).toBeVisible()
  await expectNoSeriousA11y(page)
  await page.locator('[data-owner-submit]').click()
  const dialog = page.getByRole('dialog', { name: 'ยืนยันเลิกใช้รถคันนี้' })
  await expect(dialog).toContainText('2ขข8810')
  await dialog.getByRole('button', { name: 'ยืนยันเลิกใช้' }).click()
  await expect(page.locator('[data-owner-retired]')).toContainText('รถถูกขโมย')
  expect(api.calls.filter((c) => c.op === 'vehicles.retire').map((c) => c.payload)).toEqual([{ vehicleId: 'ov2', reason: 'STOLEN' }])
  await expect(page.locator('li', { hasText: '2ขข8810' })).toHaveCount(0)
  await expect(page.locator('li', { hasText: 'กท5521' })).toBeVisible()
})

test('OWN-E2E-04 a refusal from the core reads in Thai', async ({ page, api }) => {
  api.data.owned[0].status = 'ACTIVE'
  await openVehicle(page, 'กท5521')
  await page.locator('[data-owner-action="STICKER"]').click()
  await page.locator('[data-owner-reason="DAMAGED"]').check()
  api.data.owned[0].status = 'INACTIVE' // retired elsewhere meanwhile
  await page.locator('[data-owner-submit]').click()
  await page.getByRole('dialog', { name: 'ยืนยันขอสติกเกอร์ใหม่' }).getByRole('button', { name: 'ยืนยันส่งคำขอ' }).click()
  await expect(page.getByRole('alert').filter({ hasText: 'รถคันนี้ไม่ได้ใช้งานอยู่แล้ว' })).toBeVisible()
})
