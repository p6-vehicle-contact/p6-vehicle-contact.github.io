// VC-ADR-093 PR 2: the CAPTCHA (Cloudflare Turnstile). Hermetic: the Turnstile script is a stand-in served here (the real
// host is never reached); the mock core refuses a public request without the stand-in's token while the switch is ON.
import { test, expect, signIn, AFTER_BOT_CHECK } from './fixtures.js'
import { E2E_CAPTCHA_TOKEN } from './mock-api-bot.js'

const TURNSTILE = 'https://challenges.cloudflare.com/**'
const FAKE_TURNSTILE = `window.turnstile={render(el,o){setTimeout(()=>o.callback('${E2E_CAPTCHA_TOKEN}'),50);return 'w1'},remove(){}}`
// the stand-in that wants a click (what an elderly owner may meet): a tick box inside the centred box
const CLICK_TURNSTILE = `window.turnstile={render(el,o){const b=document.createElement('button');b.type='button';b.textContent='ฉันไม่ใช่โปรแกรม';b.onclick=()=>o.callback('${E2E_CAPTCHA_TOKEN}');el.appendChild(b);o['before-interactive-callback']();return 'w2'},remove(){}}`
const serveTurnstile = (page, seen, body = FAKE_TURNSTILE) => page.route(TURNSTILE, (route) => { seen.push(route.request().url()); return route.fulfill({ status: 200, contentType: 'text/javascript', body }) })
const checkStatus = async (page) => {
  await page.goto('/#/register/status')
  await page.locator('[data-status-receipt]').fill('P6-7K3Q-9A')
  await page.locator('[data-status-last4]').fill('5678')
  await page.getByRole('button', { name: 'ตรวจสถานะ' }).click()
}

test('CAP-E2E-01 the system admin switches the CAPTCHA on in the settings (general tab)', async ({ page, api }) => {
  await signIn(page, '/#/app/admin/settings')
  const card = page.locator('[data-captcha-settings]')
  await expect(card).toContainText('ปิดอยู่')
  await card.locator('[data-captcha-enabled]').check()
  await card.locator('[data-captcha-save]').click()
  await expect(card.locator('[data-captcha-saved]')).toBeVisible()
  expect(api.captcha()).toEqual({ enabled: true })
})

test('CAP-E2E-02 switch OFF: a public request goes as before and nothing is loaded from Cloudflare', async ({ page, api }) => {
  const seen = []
  await serveTurnstile(page, seen)
  api.addPending({ plate: 'กข 1234', province: 'พิษณุโลก' })
  await checkStatus(page)
  await expect(page.locator('[data-status-badge]')).toHaveText('รอเจ้าหน้าที่ตรวจสอบ', AFTER_BOT_CHECK)
  expect(seen).toEqual([])
  expect(api.calls.filter((c) => c.op === 'registrations.status').map((c) => c.captchaToken)).toEqual([''])
})

test('CAP-E2E-03 switch ON: the core refuses once, the page gets a Turnstile token and the second try passes', async ({ page, api }) => {
  const seen = []
  await serveTurnstile(page, seen)
  api.setCaptcha(true)
  api.addPending({ plate: 'กข 1234', province: 'พิษณุโลก' })
  await checkStatus(page)
  await expect(page.locator('[data-status-badge]')).toHaveText('รอเจ้าหน้าที่ตรวจสอบ', AFTER_BOT_CHECK)
  expect(seen).toHaveLength(1)
  expect(api.calls.filter((c) => c.op === 'registrations.status').map((c) => c.captchaToken)).toEqual(['', E2E_CAPTCHA_TOKEN])
})

test('CAP-E2E-04 switch ON and Cloudflare out of reach: a clear Thai message, no endless wait', async ({ page, api }) => {
  await page.route(TURNSTILE, (route) => route.abort())
  api.setCaptcha(true)
  await checkStatus(page)
  await expect(page.getByRole('alert')).toContainText('ระบบยังยืนยันไม่ได้ว่าท่านไม่ใช่โปรแกรมอัตโนมัติ', AFTER_BOT_CHECK)
})

test('CAP-E2E-05 when Cloudflare wants a click: a box in the middle of the screen with one big Thai instruction; one tick and the page goes on', async ({ page, api }) => {
  await serveTurnstile(page, [], CLICK_TURNSTILE)
  api.setCaptcha(true)
  api.addPending({ plate: 'กข 1234', province: 'พิษณุโลก' })
  await checkStatus(page)
  const box = page.getByRole('dialog', { name: 'ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ' })
  await expect(box).toBeVisible(AFTER_BOT_CHECK)
  await expect(box).toContainText('กรุณากดที่ช่องสี่เหลี่ยมด้านล่าง 1 ครั้ง')
  await box.getByRole('button', { name: 'ฉันไม่ใช่โปรแกรม' }).click()
  await expect(page.locator('[data-status-badge]')).toHaveText('รอเจ้าหน้าที่ตรวจสอบ', AFTER_BOT_CHECK)
  await expect(box).toHaveCount(0)
})
