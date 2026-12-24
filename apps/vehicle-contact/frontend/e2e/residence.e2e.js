// VC-ADR-095 PR 1: building + room, at most N vehicles per room (owner 2026-12-08: N = 2, a full room may be approved with
// a reason, staff fill in the existing vehicles over time). Mock API with the core's own rules (mock-api-residence.js).
import { test, expect, signIn, expectNoSeriousA11y, AFTER_BOT_CHECK } from './fixtures.js'
import { PUBLIC_CAMPAIGN } from './mock-api.js'

const ON = { enabled: true, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคาร 1', active: true }, { code: 'B2', label: 'อาคาร 2', active: true }] }

test('RQ-E2E-01 settings: the switch cannot go ON without a building; a building is added, saved and kept', async ({ page, api }) => {
  await signIn(page, '/#/app/admin/settings')
  const card = page.locator('[data-residence-settings]')
  await expect(card.locator('[data-residence-per-room]')).toHaveValue('2')
  await card.locator('[data-residence-enabled]').check()
  await expect(card.getByRole('alert')).toContainText('อย่างน้อย 1 อาคาร')
  await expect(card.locator('[data-residence-save]')).toBeDisabled()
  await card.locator('[data-residence-new-label]').fill('อาคารแฟลต 1')
  await card.locator('[data-residence-add]').click()
  await expect(card.locator('[data-residence-building]')).toHaveCount(1)
  await expectNoSeriousA11y(page)
  await card.locator('[data-residence-save]').click()
  await expect(card.locator('[data-residence-saved]')).toBeVisible()
  const sent = api.calls.filter((c) => c.op === 'system.config.update').map((c) => c.payload.values.residence)
  expect(sent).toEqual([{ enabled: true, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคารแฟลต 1', active: true }] }])
  await page.reload()
  await expect(page.locator('[data-residence-building]')).toHaveCount(1)
  await expect(page.locator('[data-residence-enabled]')).toBeChecked()
})

test('RQ-E2E-02 the request form asks building + room only while ON, and sends them; the review step shows them', async ({ page, api }) => {
  test.slow()
  api.data.home.setting = ON
  api.setPublic({ enabled: true })
  await page.goto('/#/register?c=' + PUBLIC_CAMPAIGN)
  await expect(page.locator('[data-intake-progress]')).toContainText('ขั้นที่ 1 จาก 4') // the campaign step is passed by itself
  await page.getByLabel('เลขทะเบียน').fill('ขข 5678')
  await page.getByLabel('จังหวัดของทะเบียน').selectOption({ label: 'นครราชสีมา' })
  await page.getByLabel('ประเภทป้าย').selectOption({ label: 'รถส่วนบุคคล' })
  await page.getByLabel('ประเภทยานพาหนะ').selectOption({ label: 'รถเก๋ง' })
  const brand = page.getByRole('combobox', { name: 'ยี่ห้อ' })
  await brand.fill('Toyota'); await brand.press('Enter')
  await page.getByLabel('รุ่น').fill('Corolla')
  await page.locator('select').filter({ has: page.locator('option', { hasText: 'เลือกสี' }) }).selectOption({ label: 'ขาว' })
  const org = page.getByRole('combobox', { name: 'หน่วยงาน' })
  await org.fill('สภ.เมือง'); await org.press('Enter')
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await page.getByLabel('ชื่อคนที่ให้ติดต่อ').fill('สมชาย ใจดี')
  await page.getByLabel('เบอร์โทรศัพท์').fill('081-234-5678')
  await page.getByLabel('ความสัมพันธ์กับรถ').selectOption({ label: 'เจ้าของรถ' })
  await page.getByLabel('ประเภทผู้ใช้รถ').selectOption({ label: 'ส.ต.ต. – ด.ต.' })
  const home = page.locator('[data-residence-fields]')
  await expect(home).toBeVisible()
  await home.locator('[data-residence-yes]').check()
  await home.locator('[data-residence-building-select]').selectOption({ label: 'อาคาร 1' })
  await home.locator('[data-residence-room]').fill('ห้อง ๑๑๐๑')
  await expectNoSeriousA11y(page)
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  const jpeg = Buffer.from(await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); x.fillStyle = '#2a6f4f'; x.fillRect(0, 0, 1600, 1200); return c.toDataURL('image/jpeg', 0.85).split(',')[1] }), 'base64')
  for (const input of await page.locator('input[type=file]').all()) await input.setInputFiles({ name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpeg })
  await page.getByRole('button', { name: 'ถัดไป' }).click()
  await expect(page.getByText('อาคาร 1 ห้อง 1101')).toBeVisible()
  await page.locator('[data-accept-notice]').check()
  await page.getByRole('button', { name: 'ส่งคำขอลงทะเบียน' }).click()
  await expect.poll(() => api.calls.some((c) => c.op === 'registrations.submit'), AFTER_BOT_CHECK).toBe(true)
  expect(api.calls.find((c) => c.op === 'registrations.submit').payload).toMatchObject({ residenceBuilding: 'B1', residenceRoom: 'ห้อง ๑๑๐๑' })
})

test('RQ-E2E-03 approval: a full room shows who is in it; approving needs a reason, which is sent', async ({ page, api }) => {
  api.data.home.setting = ON
  api.addPending({ plate: 'ทด9471', province: '10' })
  api.data.home.asked['req-pub-1'] = { building_code: 'B1', room: '1101' }
  api.data.home.rooms['B1/1101'] = ['กข1111', 'กข2222']
  await signIn(page, '/#/app/registrations/review')
  await page.getByRole('button', { name: 'ตรวจรายละเอียด' }).first().click()
  const card = page.locator('[data-residence-review]')
  await expect(card.locator('[data-residence-asked]')).toContainText('อาคาร 1 ห้อง 1101')
  await expect(card.locator('[data-residence-used]')).toHaveText('2')
  await expect(card).toContainText('กข1111')
  await page.getByText('ตรวจสอบภาพป้ายทะเบียนแล้ว').click()
  const approve = page.getByRole('button', { name: 'อนุมัติการลงทะเบียน' })
  await expect(approve).toBeDisabled()
  await card.locator('[data-quota-reason]').fill('ผู้บังคับบัญชาอนุญาต')
  await expectNoSeriousA11y(page)
  await approve.click()
  await page.getByRole('button', { name: 'ยืนยันการอนุมัติ' }).click()
  await expect.poll(() => api.calls.some((c) => c.op === 'registrations.review')).toBe(true)
  const sent = api.calls.find((c) => c.op === 'registrations.review').payload
  expect(sent).toMatchObject({ decision: 'APPROVE', quotaReason: 'ผู้บังคับบัญชาอนุญาต' })
  expect(sent.residenceBuilding).toBeUndefined() // kept the applicant's room
  expect(api.data.home.rooms['B1/1101']).toHaveLength(3)
  // VC-ADR-105: the approval did not wait for Drive; the same decision went again to arrange the photos
  await expect.poll(() => api.calls.filter((c) => c.op === 'registrations.review').map((c) => c.payload.photosLater)).toEqual([true, undefined])
})

test('RQ-E2E-04 vehicle edit: move to a full room is refused in plain Thai; with a reason it saves', async ({ page, api }) => {
  api.data.home.setting = ON
  api.data.home.rooms['B2/201'] = ['กข1111', 'กข2222']
  await signIn(page, '/#/app/vehicles/maintenance/v1')
  await page.getByRole('tab', { name: 'ที่พัก' }).click()
  const box = page.locator('[data-vehicle-residence]')
  await expect(box.locator('[data-vehicle-residence-current]')).toHaveText('ไม่ได้พักในอาคารบ้านพัก')
  await box.locator('[data-residence-yes]').check()
  await box.locator('[data-residence-building-select]').selectOption({ label: 'อาคาร 2' })
  await box.locator('[data-residence-room]').fill('201')
  await box.locator('[data-vehicle-residence-save]').click()
  await expect(page.getByText('ห้องนี้มีรถครบจำนวนที่กำหนดแล้ว')).toBeVisible()
  await box.locator('[data-quota-reason]').fill('กรณีพิเศษ')
  await expectNoSeriousA11y(page)
  await box.locator('[data-vehicle-residence-save]').click()
  await expect(page.getByText('บันทึกที่พักแล้ว')).toBeVisible()
  await expect(box.locator('[data-vehicle-residence-current]')).toHaveText('อาคาร 2 ห้อง 201')
  const moves = api.calls.filter((c) => c.op === 'vehicles.update').map((c) => c.payload)
  expect(moves).toEqual([{ vehicleId: 'v1', expectedVersion: 3, residenceBuilding: 'B2', residenceRoom: '201' },
    { vehicleId: 'v1', expectedVersion: 3, residenceBuilding: 'B2', residenceRoom: '201', quotaReason: 'กรณีพิเศษ' }])
})
