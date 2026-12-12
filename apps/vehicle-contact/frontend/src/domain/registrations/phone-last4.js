// The status page asks for the last 4 digits, but people type the whole number (UAT 2026-12-12: a full number only
// answered "not found"). Any typed form is accepted: the last 4 digits are used.
export function phoneLast4(value) {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits.length >= 4 ? digits.slice(-4) : ''
}
