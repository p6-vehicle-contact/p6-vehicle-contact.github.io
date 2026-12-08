// The mock core's bot check, like the real one: a public bot-checked request needs a proof of work (VC-ADR-088) and,
// while the CAPTCHA switch is ON, the stand-in Turnstile token of captcha.e2e.js (VC-ADR-093). Staff requests skip both.
import { BOT_PROOF_OPS } from '../../backend/core/src/lib/domain/policies/BotProof.js'

export const E2E_CAPTCHA_TOKEN = 'e2e.captcha-token'

export const refusedByBotCheck = (op, body, captcha) => BOT_PROOF_OPS.includes(op) && !body.sessionToken
  && (!/^\d+\.[0-9a-z]+$/.test(body.botProof || '') || (captcha.enabled && body.captchaToken !== E2E_CAPTCHA_TOKEN))
