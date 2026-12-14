// สุขภาพระบบ (owner 2026-12-13): the system admin's page — the overall line, each check, and checking again.
import { test, expect, expectNoSeriousA11y, signIn } from './fixtures.js'

test('SH-E2E-01 the checks in plain words, the trouble marked, and check again', async ({ page, api }) => {
  await signIn(page, '/#/app/system-health')
  await expect(page.locator('[data-health-overall]')).toContainText('มีเรื่องที่ควรดู')
  await expect(page.locator('[data-health]')).toHaveCount(6)
  await expect(page.locator('[data-health="queue"]')).toContainText('เก่าที่สุดรอมาแล้ว 9 วัน')
  await expect(page.locator('[data-health="queue"]')).toContainText('ต้องทำ:')
  await expect(page.locator('[data-health="database"]')).not.toContainText('ต้องทำ:')
  await expectNoSeriousA11y(page)
  await page.locator('[data-health-check]').click()
  await expect.poll(() => api.calls.filter((c) => c.op === 'system.healthCheck').length).toBe(2)
})
