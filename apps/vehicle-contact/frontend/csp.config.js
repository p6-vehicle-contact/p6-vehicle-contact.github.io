// Content Security Policy of the web app (owner 2026-12-04 "ทำส่วนที่ยังขาด"): a second wall if a bug ever lets
// someone's text run as script. GitHub Pages cannot send headers, so the policy is a <meta> written into index.html
// at BUILD time (the dev server stays without it). What the app needs, and nothing else:
//   scripts / workers  only this site (the Vite bundle; no inline script, no eval)
//   connect            this site + the core (VITE_CORE_API_URL) — every API call goes there — + Google Fonts (the font CSS is fetched)
//   images             this site + data: (QR codes, photos as base64) + blob: (photo previews before upload) + the Drive
//                      photo links (VC-ADR-050 PR B: drive.google.com/thumbnail answers 302 to lh3.googleusercontent.com;
//                      both hosts must be allowed, found blocked on the live site 2026-12-10 — the audited API path hid it)
//   styles / fonts     this site + Google Fonts (Krub); inline styles (Vue :style, html5-qrcode)
//   camera             mediastream: / blob: for the QR scanner
//   CAPTCHA            Cloudflare Turnstile (VC-ADR-093): its script, its frame and its calls — loaded only when the core asks
// frame-ancestors cannot be set from a <meta> (browsers ignore it there); see docs/SECURITY_ASSESSMENT_20261204.md.
import { TURNSTILE_ORIGIN } from './src/infrastructure/captcha/turnstile.js'

export const DRIVE_IMAGE_ORIGINS = Object.freeze(['https://drive.google.com', 'https://lh3.googleusercontent.com'])

export function buildCsp(coreUrl) {
  let core = ''
  try { core = coreUrl ? new URL(coreUrl).origin : '' } catch { core = '' }
  const directives = {
    'default-src': ["'self'"],
    'script-src': ["'self'", TURNSTILE_ORIGIN],
    'frame-src': [TURNSTILE_ORIGIN],
    'worker-src': ["'self'", 'blob:'],
    'connect-src': ["'self'", core, 'https://fonts.googleapis.com', 'https://fonts.gstatic.com', TURNSTILE_ORIGIN].filter(Boolean),
    'img-src': ["'self'", 'data:', 'blob:', ...DRIVE_IMAGE_ORIGINS],
    'media-src': ["'self'", 'blob:', 'mediastream:'],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
  }
  return Object.entries(directives).map(([k, v]) => `${k} ${v.join(' ')}`).join('; ')
}

// Vite plugin: the <meta http-equiv="Content-Security-Policy"> goes right after <meta charset> (before any script or
// style) in the built index.html only
export function cspPlugin(coreUrl) {
  const meta = () => `<meta http-equiv="Content-Security-Policy" content="${buildCsp(coreUrl)}" />`
  return {
    name: 'p6vc-csp',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler: (html) => (/<meta charset="UTF-8" \/>/i.test(html)
        ? html.replace(/<meta charset="UTF-8" \/>/i, (m) => `${m}\n    ${meta()}`)
        : html.replace('<head>', `<head>\n    ${meta()}`)),
    },
  }
}
