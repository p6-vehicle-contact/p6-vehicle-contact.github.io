import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

const issuer = readFileSync(new URL('../src/features/vehicle-maintenance/components/ActivationCodeIssuer.vue', import.meta.url), 'utf8')

describe('ACB the one-time code box reads on a phone (owner 2026-12-13)', () => {
  it('ACB-01 is a plain column, not a daisyUI alert (its grid squeezed the four parts side by side)', () => {
    expect(issuer).toMatch(/class="mt-4 flex flex-col [^"]*bg-success[^"]*" role="status" data-activation-code-shown/)
    expect(issuer).not.toContain('alert alert-success')
  })
})
