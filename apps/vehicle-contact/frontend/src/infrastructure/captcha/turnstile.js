// VC-ADR-093 PR 2: the CAPTCHA (Cloudflare Turnstile) on the 3 public requests. One place for everything the web app needs.
// The system admin switches it on / off in the settings (setting 'captcha'); the core decides. The web app never asks first:
// it sends a public request as before, and only when the core answers BOT_CHECK_FAILED it gets a Turnstile token and tries
// once more (core-api-client.js). So while the switch is OFF nothing is loaded from Cloudflare at all.
//
// The site key is public (it is in every page that shows the widget). To use another Cloudflare widget, change it here and
// merge (Pages rebuilds by itself). The SECRET key never goes in this repository: ops/turnstile-secret-setup.sh stores it.
export const TURNSTILE_SITE_KEY = '0x4AAAAAAGmI2OZebwBSfaEx'
export const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com'
const SCRIPT_URL = `${TURNSTILE_ORIGIN}/turnstile/v0/api.js?render=explicit`

let loading = null
function loadTurnstile(doc) {
  if (globalThis.turnstile) return Promise.resolve(globalThis.turnstile)
  loading ||= new Promise((resolve, reject) => {
    const script = doc.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (globalThis.turnstile ? resolve(globalThis.turnstile) : reject(new Error('TURNSTILE_MISSING')))
    script.onerror = () => { loading = null; reject(new Error('TURNSTILE_LOAD_FAILED')) }
    doc.head.appendChild(script)
  })
  return loading
}

// Owner 2026-12-08: the vehicle owners are elderly and not used to technology. Most of the time Cloudflare needs no click and
// nothing is seen. When it does want one, a box opens in the middle of the screen with one big plain instruction above the
// tick box, and closes by itself once ticked.
export const CAPTCHA_PROMPT_TEXT = 'ขั้นตอนสุดท้าย: กรุณากดที่ช่องสี่เหลี่ยมด้านล่าง 1 ครั้ง เพื่อยืนยันว่าท่านไม่ใช่โปรแกรมอัตโนมัติ'
function openBox(doc) {
  const box = doc.createElement('div')
  box.setAttribute('data-captcha-box', '')
  box.setAttribute('role', 'dialog')
  box.setAttribute('aria-modal', 'true')
  box.setAttribute('aria-label', 'ยืนยันว่าไม่ใช่โปรแกรมอัตโนมัติ')
  // hidden (not display:none, so the widget can still run) until Cloudflare asks for a click
  box.style.cssText = 'position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.5);visibility:hidden'
  const panel = doc.createElement('div')
  panel.style.cssText = 'background:#fff;color:#111;border-radius:16px;padding:24px;max-width:24rem;text-align:center'
  const text = doc.createElement('p')
  text.textContent = CAPTCHA_PROMPT_TEXT
  text.style.cssText = 'font-size:1.25rem;font-weight:700;line-height:1.6;margin:0 0 16px'
  const slot = doc.createElement('div')
  panel.appendChild(text)
  panel.appendChild(slot)
  box.appendChild(panel)
  doc.body.appendChild(box)
  return { box, slot, show: () => { box.style.visibility = 'visible' } }
}

// A one-use token for this action ('' when it cannot be had: blocked, offline, timed out — the core then refuses and the
// page shows CAPTCHA_FAILED_TEXT, domain/settings/captcha.js).
export async function getTurnstileToken(action, { doc = globalThis.document, timeoutMs = 90_000 } = {}) {
  let api = null, id = null, box = null
  try {
    api = await loadTurnstile(doc)
    const opened = openBox(doc)
    box = opened.box
    return await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(''), timeoutMs)
      const done = (token) => { clearTimeout(timer); resolve(typeof token === 'string' ? token : '') }
      id = api.render(opened.slot, { sitekey: TURNSTILE_SITE_KEY, action, appearance: 'interaction-only', language: 'th', size: 'flexible',
        'before-interactive-callback': opened.show,
        callback: done, 'error-callback': () => done(''), 'expired-callback': () => done(''), 'timeout-callback': () => done('') })
    })
  } catch {
    return ''
  } finally {
    try { if (api && id !== null) api.remove(id) } catch { /* the widget is gone already */ }
    box?.remove()
  }
}
