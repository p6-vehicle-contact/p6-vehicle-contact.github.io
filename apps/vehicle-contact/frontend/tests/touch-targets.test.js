import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

describe('TOUCH people who are not used to phones can hit the buttons and read the small print (UAT 2026-12-12, B-19)', () => {
  const css = read('styles-touch.css')
  it('TOUCH-01 fields and buttons are at least 44px tall', () => {
    expect(css).toMatch(/\.input[^{]*\{[^}]*min-height: 2\.75rem/)
    expect(css).toMatch(/\.btn:not\(\.btn-xs\):not\(\.btn-sm\)\s*\{\s*min-height: 2\.75rem/)
    expect(css).toMatch(/\.btn-sm\s*\{\s*min-height: 2\.75rem/) // small buttons too (UAT round 2: five 40px buttons were left)
  })
  it('TOUCH-02 links get a bigger tappable area without moving the text', () => {
    expect(css).toMatch(/\.link\s*\{[^}]*padding-block: 0\.85rem; margin-block: -0\.85rem/)
  })
  it('TOUCH-03 labels are 16px and small print is not under 15px', () => {
    expect(css).toMatch(/\.label-text\s*\{\s*font-size: 1rem/)
    expect(css).toMatch(/font-size: 0\.9375rem/)
  })
  it('TOUCH-04 the stylesheet is loaded after the base one', () => {
    const main = read('main.js')
    expect(main.indexOf("import './styles-touch.css'")).toBeGreaterThan(main.indexOf("import './styles.css'"))
  })
  it('TOUCH-05 the photo captions and the password note are not 12px', () => {
    expect(read('pages/RegistrationIntakePage.vue')).not.toContain('class="text-center text-xs"')
    expect(read('components/auth/SignInForm.vue')).not.toMatch(/text-xs[^"]*"[^>]*data-password-hint/)
  })
})
