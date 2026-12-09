// VC-ADR-092 PR 5b (FE 0.9.84; UC-ADMIN-14, UC-OWNER-04): the applicant's history on the registration review and on
// the change queue, and a sticker request in the change queue. Mock API, synthetic data.
import { test, expect, signIn, expectNoSeriousA11y, expectTableRules } from './fixtures.js'

test('AH-E2E-01 registration review: red badge first, four tabs, numbers right-aligned, the request marked', async ({ page, api }) => {
  api.addPending({ plate: 'ทด9471', province: '10' })
  await signIn(page, '/#/app/registrations/review')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).first().click()
  const panel = page.locator('[data-applicant-history]')
  await expect(panel).toContainText('นายทดสอบ ประวัติ')
  const badges = panel.locator('[data-applicant-badges] li')
  await expect(badges.first()).toHaveAttribute('data-badge', 'STOLEN_REPORTED')
  await expect(badges.first()).toHaveClass(/badge-error/)
  await expect(panel.locator('[data-badge="REJECTED_OFTEN"]')).toContainText('ถูกปฏิเสธ 2 ครั้งใน 12 เดือน')
  await expect(panel.locator('[data-badge="PHONE_MANY_NAMES"]')).toBeVisible()
  await expect(panel).toContainText('ชื่อที่ใช้กับเบอร์นี้')
  const held = panel.locator('table td.p6-col-number').first()
  await expect(held).toHaveText('180')
  expect(await held.evaluate((td) => getComputedStyle(td).textAlign)).toBe('right')
  await expectTableRules(page)
  await expectNoSeriousA11y(page)
  await panel.locator('[data-ah-tab="requests"]').click()
  await expect(panel.getByRole('row').filter({ hasText: '(คำขอนี้)' })).toHaveCount(1)
  await expect(panel).toContainText('ภาพไม่ชัด')
  await panel.locator('[data-ah-tab="stickers"]').click()
  await expect(panel).toContainText('(เจ้าของแจ้ง)')
  await panel.locator('[data-ah-tab="changes"]').click()
  await expect(panel).toContainText('สติกเกอร์ชำรุด')
  await expectNoSeriousA11y(page)
  expect(api.calls.filter((c) => c.op === 'registrations.applicantHistory').length).toBe(1)
})

test('AH-E2E-02 a first-time applicant: no badge', async ({ page, api }) => {
  api.data.review.quiet = true
  api.addPending({ plate: 'ทด9471', province: '10' })
  await signIn(page, '/#/app/registrations/review')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).first().click()
  await expect(page.locator('[data-applicant-badges-none]')).toHaveText('ไม่พบข้อสังเกต')
  await expect(page.locator('[data-ah-tab="vehicles"]')).toHaveText('รถ (0)')
})

test('AH-E2E-03 change queue: a sticker request has its badge, the reason, the history, and its own approve text', async ({ page, api }) => {
  api.data.review.pending.push({ requestId: 'stk-9', vehicleId: 'v1', requestType: 'STICKER', submittedAt: new Date().toISOString(),
    proposedDelta: { reason: 'LOST', note: 'หายที่ตลาด' }, plate: 'กข1234', provinceCode: '30' })
  await signIn(page, '/#/app/vehicles/changes/review')
  await expect(page.locator('[data-queue-sticker]')).toHaveText('สติกเกอร์')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).click()
  const box = page.locator('[data-sticker-request]')
  await expect(box).toContainText('สติกเกอร์หาย')
  await expect(box).toContainText('หายที่ตลาด')
  await expect(box).toContainText('ถูกยกเลิกแล้วตั้งแต่เจ้าของแจ้ง')
  await expect(page.locator('[data-applicant-history]')).toBeVisible()
  await expectNoSeriousA11y(page)
  await page.getByRole('button', { name: 'อนุมัติออกสติกเกอร์ใหม่' }).click()
  const dialog = page.getByRole('dialog', { name: 'อนุมัติออกสติกเกอร์ใหม่หรือไม่' })
  await expect(dialog).toContainText('ออกสติกเกอร์ใหม่เข้าคิวพิมพ์')
  await dialog.getByRole('button', { name: 'ยืนยันการอนุมัติ' }).click()
  expect(api.calls.filter((c) => c.op === 'changes.review').map((c) => c.payload)).toEqual([{ requestId: 'stk-9', decision: 'APPROVE' }])
})

// VC-ADR-095 PR 2: the room of each vehicle / request, the rooms line, the MANY_ROOMS badge
test('RQ-E2E-05 history shows rooms: his vehicle in 1101, this request asks 1102 → "มีรถอยู่ 2 ห้องพัก"', async ({ page, api }) => {
  api.data.review.rooms = true
  api.addPending({ plate: 'ทด9471', province: '10' })
  await signIn(page, '/#/app/registrations/review')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).first().click()
  const panel = page.locator('[data-applicant-history]')
  await expect(panel.locator('[data-badge="MANY_ROOMS"]')).toContainText('มีรถอยู่ 2 ห้องพัก')
  await expect(panel.locator('[data-applicant-rooms]')).toHaveText('ห้องพัก: อาคาร 1 ห้อง 1101 (กก1002) · อาคาร 1 ห้อง 1102 ← ห้องที่ขอ')
  await panel.locator('[data-ah-tab="vehicles"]').click()
  await expect(panel.locator('[data-ah-room]')).toHaveText(['—', 'อาคาร 1 ห้อง 1101'])
  await panel.locator('[data-ah-tab="requests"]').click()
  await expect(panel.getByRole('row').filter({ hasText: '(คำขอนี้)' })).toContainText('อาคาร 1 ห้อง 1102')
  await expectTableRules(page)
  await expectNoSeriousA11y(page)
})

test('RQ-E2E-06 no rooms anywhere → no room column, no rooms line', async ({ page, api }) => {
  api.addPending({ plate: 'ทด9471', province: '10' })
  await signIn(page, '/#/app/registrations/review')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).first().click()
  const panel = page.locator('[data-applicant-history]')
  await expect(panel.locator('[data-applicant-badges] li').first()).toBeVisible()
  await expect(panel.locator('[data-applicant-rooms]')).toHaveCount(0)
  await expect(panel.getByRole('columnheader', { name: 'ห้องพัก' })).toHaveCount(0)
})
