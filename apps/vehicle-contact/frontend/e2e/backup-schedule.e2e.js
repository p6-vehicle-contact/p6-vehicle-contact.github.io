// VC-ADR-100: the system admin chooses how often the nightly job backs up; weekly by default, off warns first.
import { test, expect, expectNoSeriousA11y, signIn } from './fixtures.js'

test('BS-E2E-01 weekly by default; switching it off warns, saves the frequency only', async ({ page, api }) => {
  await signIn(page, '/#/app/admin/settings')
  await page.getByRole('tab', { name: 'ข้อมูลระบบ' }).click()
  const card = page.locator('[data-backup-schedule]')
  await expect(card.locator('[data-backup-frequency="WEEKLY"]')).toBeChecked()
  await expect(card.locator('[data-backup-schedule-save]')).toBeDisabled()
  await card.locator('[data-backup-frequency="OFF"]').check()
  await expect(card).toContainText('ระบบไม่มีสำเนาข้อมูลอื่น')
  await expectNoSeriousA11y(page)
  await card.locator('[data-backup-schedule-save]').click()
  await expect(card).toContainText('บันทึกความถี่การสำรองแล้ว')
  expect(api.calls.filter((c) => c.op === 'system.config.update').at(-1).payload).toEqual({ values: { backup_schedule: { frequency: 'OFF' } } })
})
