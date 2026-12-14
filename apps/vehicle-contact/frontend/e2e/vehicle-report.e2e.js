// รายงานรถ (owner 2026-12-13): vehicles by room and by person, with Excel and PDF downloads.
import { test, expect, expectNoSeriousA11y, signIn } from './fixtures.js'

test('VREP-E2E-01 rooms then people; the counts, the over-quota mark, and both downloads', async ({ page, api }) => {
  await signIn(page, '/#/app/reports/vehicles')
  await expect(page.locator('[data-report-summary]')).toContainText('1 ห้อง · รถ 3 คัน')
  await expect(page.getByText('เกินโควตา', { exact: true })).toBeVisible()
  await expectNoSeriousA11y(page)
  const excel = page.waitForEvent('download')
  await page.locator('[data-report-excel]').click()
  expect((await excel).suggestedFilename()).toBe('VRR-TEST.xlsx')
  const pdf = page.waitForEvent('download')
  await page.locator('[data-report-pdf]').click()
  expect((await pdf).suggestedFilename()).toBe('VRR-TEST.pdf')
  await page.getByRole('tab', { name: 'ตามคน' }).click()
  await expect(page.locator('[data-report-summary]')).toContainText('1 คน · รถ 3 คัน')
  await expect(page.getByRole('cell', { name: '08-1234-5678' })).toBeVisible()
  expect(api.calls.filter((c) => c.op === 'vehicles.report').map((c) => c.payload.format)).toEqual(['VIEW', 'EXCEL', 'PDF', 'VIEW'])
})
