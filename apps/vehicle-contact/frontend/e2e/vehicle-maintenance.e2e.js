// FE 0.9.119: the edit page of one vehicle never shows what was done to another one. Found on live 2026-12-24: after a
// cancel, opening the next vehicle directly still said "ยกเลิกยานพาหนะแล้ว" and its cancel button could not be pressed.
import { test, expect, signIn } from './fixtures.js'

test('VM-E2E-01 cancel one vehicle, open the next one directly: nothing of the first one is left', async ({ page, api }) => {
  await signIn(page, '/#/app/vehicles/maintenance/v1')
  await expect(page.getByRole('heading', { name: /กข1234/ })).toBeVisible()
  await page.getByRole('tab', { name: 'ยกเลิกรถ' }).click()
  await page.locator('#mp-cancel').getByRole('button', { name: 'ยกเลิกยานพาหนะ' }).click()
  await page.getByRole('dialog', { name: 'ยกเลิกยานพาหนะหรือไม่' }).getByRole('button', { name: 'ยืนยันยกเลิกยานพาหนะ' }).click()
  await expect(page.getByText('ยกเลิกยานพาหนะแล้ว')).toBeVisible()
  await expect(page.locator('#mp-cancel').getByRole('button', { name: 'ยกเลิกยานพาหนะ' })).toBeDisabled()

  await page.evaluate(() => { location.hash = '#/app/vehicles/maintenance/v2' }) // the same page, another vehicle
  await expect(page.getByRole('heading', { name: /1กก9999/ })).toBeVisible()
  await expect(page.getByText('ยกเลิกยานพาหนะแล้ว')).toHaveCount(0)
  await expect(page.getByRole('tab', { name: 'ข้อมูลรถ' })).toHaveAttribute('aria-selected', 'true')
  await page.getByRole('tab', { name: 'ยกเลิกรถ' }).click()
  await expect(page.locator('#mp-cancel').getByRole('button', { name: 'ยกเลิกยานพาหนะ' })).toBeEnabled()
  expect(api.calls.filter((c) => c.op === 'vehicles.cancel').map((c) => c.payload.vehicleId)).toEqual(['v1'])
})
