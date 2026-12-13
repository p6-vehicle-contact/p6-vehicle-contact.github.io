import { CAPTCHA_FAILED_TEXT } from '../settings/captcha.js'

// Why a campaign link does not work (owner 2026-12-12, UAT B-26 / B-33): the server now says which, so the page does too.
export const campaignLinkErrors = Object.freeze({
  CAMPAIGN_REVOKED: 'ลิงก์นี้ถูกยกเลิกแล้ว กรุณาติดต่อเจ้าหน้าที่เพื่อขอลิงก์ใหม่',
  CAMPAIGN_NOT_STARTED: 'ลิงก์นี้ยังไม่ถึงเวลาเปิดรับ กรุณากลับมาใหม่ตามวันเวลาที่เจ้าหน้าที่แจ้ง',
  CAMPAIGN_ENDED: 'ลิงก์นี้หมดเขตรับแล้ว กรุณาติดต่อเจ้าหน้าที่',
  CAMPAIGN_FULL: 'ลิงก์นี้รับคำขอครบจำนวนแล้ว กรุณาติดต่อเจ้าหน้าที่',
  CAMPAIGN_INVALID: 'ลิงก์นี้ใช้ยื่นคำขอไม่ได้ในขณะนี้ อาจพิมพ์ลิงก์ไม่ครบ หรือยังไม่เปิดให้ประชาชนยื่นเอง กรุณาติดต่อเจ้าหน้าที่',
})

// every message of the public form that has its own sentence
export const publicFormErrors = Object.freeze({
  ...campaignLinkErrors,
  RATE_LIMITED: 'ส่งคำขอหรืออัปโหลดรูปถี่เกินไปจากเครือข่ายนี้ กรุณาลองใหม่ภายหลัง',
  BOT_CHECK_FAILED: CAPTCHA_FAILED_TEXT,
  CAMPAIGN_BUSY: 'ระบบกำลังรับคำขอจำนวนมาก กรุณากดส่งอีกครั้ง',
})
