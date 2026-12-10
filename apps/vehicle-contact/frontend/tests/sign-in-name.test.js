import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { signInName } from '../src/application/auth/sign-in-name.js'

describe('SIGNIN-NAME an owner can type the phone the way the screens show it', () => {
  it('SIGNIN-NAME-01 every usual way of typing a phone becomes the stored username', () => {
    for (const typed of ['08-0000-0001', '080 000 0001', ' 0800000001 ', '+66 80 000 0001'])
      expect(signInName(typed)).toBe('0800000001')
  })
  it('SIGNIN-NAME-02 other usernames are only trimmed', () => {
    for (const name of ['admin', 'somchai.k', 'staff-01', 'demo_owner1', '12345'])
      expect(signInName(` ${name} `)).toBe(name)
  })
  it('SIGNIN-NAME-03 the sign-in form sends and remembers that form', () => {
    const form = readFileSync(new URL('../src/components/auth/SignInForm.vue', import.meta.url), 'utf8')
    expect(form).toContain('const username = signInName(form.username)')
    expect(form).toContain('auth.signIn(username, form.password)')
    expect(form).not.toContain('form.username.trim(), form.password')
  })
})
