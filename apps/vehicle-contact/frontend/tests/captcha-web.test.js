// VC-ADR-093 PR 2: the CAPTCHA (Cloudflare Turnstile) in the web app — the widget helper and the settings switch
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CAPTCHA_TOKEN, captchaActionOf } from '../../backend/core/src/lib/domain/policies/CaptchaPolicy.js'
import { CAPTCHA_PROMPT_TEXT, TURNSTILE_SITE_KEY, getTurnstileToken } from '../src/infrastructure/captcha/turnstile.js'
import { toCaptcha } from '../src/domain/settings/captcha.js'
import { createCoreSystemSettingsRepository } from '../src/infrastructure/settings/core-system-settings-repository.js'
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
// the tests run in node: a tiny page with a <body> the widget box is added to and removed from
function fakePage() {
  const body = new Set()
  const doc = { head: { appendChild: () => {} }, body: { appendChild: (el) => { body.add(el); el.isConnected = true } },
    createElement: () => { const el = { attrs: {}, style: {}, kids: [], isConnected: false, setAttribute: (k, v) => { el.attrs[k] = v }, appendChild: (c) => el.kids.push(c), remove: () => { body.delete(el); el.isConnected = false } }; return el } }
  return { doc, boxes: () => [...body].filter((el) => 'data-captcha-box' in el.attrs) }
}

afterEach(() => { delete globalThis.turnstile })

describe('CAP-W-01..05 CAPTCHA in the web app', () => {
  it('CAP-W-01 the site key is a Turnstile key; the action of every public operation is one Turnstile accepts', () => {
    expect(TURNSTILE_SITE_KEY).toMatch(/^0x[0-9A-Za-z_-]{16,}$/)
    for (const op of ['registrations.submit', 'registrations.status', 'owners.activate']) expect(captchaActionOf(op)).toMatch(/^[a-z0-9_-]{1,32}$/)
  })

  it('CAP-W-02 the widget gets a token for the action; the box opens (big Thai instruction) only when Cloudflare wants a click, then is removed', async () => {
    const remove = vi.fn()
    const page = fakePage()
    globalThis.turnstile = { render: vi.fn((slot, opts) => {
      const [box] = page.boxes()
      expect(box.style.cssText).toContain('visibility:hidden')
      expect(box.kids[0].kids[0].textContent).toBe(CAPTCHA_PROMPT_TEXT)
      expect(box.kids[0].kids[1]).toBe(slot)
      opts['before-interactive-callback']()
      expect(box.style.visibility).toBe('visible')
      queueMicrotask(() => opts.callback('tok.EN_1-x')); return 'w1' }), remove }
    const token = await getTurnstileToken('owners_activate', { doc: page.doc })
    expect(token).toBe('tok.EN_1-x')
    expect(CAPTCHA_TOKEN.test(token)).toBe(true)
    const opts = globalThis.turnstile.render.mock.calls[0][1]
    expect(opts).toMatchObject({ sitekey: TURNSTILE_SITE_KEY, action: 'owners_activate', appearance: 'interaction-only' })
    expect(remove).toHaveBeenCalledWith('w1')
    expect(page.boxes()).toEqual([])
  })

  it('CAP-W-03 a widget error or a timeout gives no token (the core then refuses; nothing throws)', async () => {
    globalThis.turnstile = { render: vi.fn((box, opts) => { queueMicrotask(() => opts['error-callback']('300030')); return 'w2' }), remove: vi.fn() }
    const page = fakePage()
    expect(await getTurnstileToken('registrations_status', { doc: page.doc })).toBe('')
    globalThis.turnstile = { render: vi.fn(() => 'w3'), remove: vi.fn() }
    expect(await getTurnstileToken('registrations_status', { doc: page.doc, timeoutMs: 5 })).toBe('')
    expect(page.boxes()).toEqual([])
  })

  it('CAP-W-04 the setting: a boolean from the core, else hidden (older backend); saved under captcha only', async () => {
    expect(toCaptcha({ enabled: true })).toEqual({ enabled: true })
    expect(toCaptcha(undefined)).toBeNull()
    expect(toCaptcha({ enabled: 'yes' })).toBeNull()
    const callOperation = vi.fn().mockResolvedValue({ data: { idle_timeout_minutes: '30', retention_days: '365', captcha: { enabled: true } }, requestId: 'r' })
    const out = await createCoreSystemSettingsRepository({ callOperation }).updateCaptcha({ value: { enabled: true, extra: 1 } })
    expect(callOperation.mock.calls[0][1]).toEqual({ values: { captcha: { enabled: true } } })
    expect(out.settings.captcha).toEqual({ enabled: true })
  })

  it('CAP-W-05 the card sends only the switch, only for a session that manages settings; the page shows it', () => {
    const card = read('../src/features/settings/components/CaptchaSettings.vue'), page = read('../src/pages/SystemSettingsPage.vue')
    expect(card).toContain("emit('save', { enabled: enabled.value })")
    expect(card).toContain(':disabled="!canManage || busy"')
    expect(card).toContain('v-if="canManage"')
    expect(page).toContain('<CaptchaSettings v-if="systemSettings.settings.value?.captcha"')
    for (const s of ['localStorage', 'sessionStorage', 'fetch(']) expect(card).not.toContain(s)
  })
})
