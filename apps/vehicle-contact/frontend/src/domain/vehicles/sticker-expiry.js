// Sticker expiry (owner 2026-12-13): what the core sends about one sticker, and the date as people read it.
export function toExpiry(value) {
  if (!value || typeof value.validUntil !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value.validUntil)) return null
  return Object.freeze({ validUntil: value.validUntil, expired: value.expired === true, renewable: value.renewable === true })
}

const DAY_TEXT = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
export const thaiDay = (date) => (/^\d{4}-\d{2}-\d{2}$/.test(date || '') ? DAY_TEXT.format(new Date(`${date}T00:00:00Z`)) : '')
