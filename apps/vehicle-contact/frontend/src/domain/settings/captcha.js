// VC-ADR-093: the CAPTCHA switch (system admin). The core owns the rule (CaptchaPolicy.js: key, default OFF, only a boolean)
// and checks every save; the card only shows and sends it.
export { CAPTCHA_KEY } from '../../../../backend/core/src/lib/domain/policies/CaptchaPolicy.js'

// server value → the setting; anything else (older backend) → null, so the card is hidden
export const toCaptcha = (v) => (v && typeof v === 'object' && typeof v.enabled === 'boolean' ? Object.freeze({ enabled: v.enabled }) : null)

// shown on the 3 public pages when the core still refuses after the second try (plain words: the owners are elderly)
export const CAPTCHA_FAILED_TEXT = 'ระบบยังยืนยันไม่ได้ว่าท่านไม่ใช่โปรแกรมอัตโนมัติ กรุณากดปุ่มเดิมอีกครั้ง ถ้ามีกรอบขึ้นกลางจอ ให้กดที่ช่องสี่เหลี่ยมในกรอบ ถ้ายังไม่ได้ กรุณาลองใหม่ภายหลังหรือติดต่อหน่วยงาน'
