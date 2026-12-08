// VC-ADR-092 PR 5c (FE 0.9.86; UC-OWNER-02 / UC-OWNER-05): what the owner types to open his account — the receipt of his
// approved request (P6-XXXX-XX) or a one-time code from the unit (XXXX-XXXX, with or without the dash, any case). The
// shapes are the core's (owner-activate.mjs RECEIPT, activation-code.mjs ACTIVATION_CODE): the receipt alphabet, no I O 0 1.
const RECEIPT = /^P6-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{2}$/
const CODE = /^[A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4}$/

// typed text → { kind: 'RECEIPT' | 'CODE', value } (the value as sent), or null when it is neither
export function activationKeyOf(typed) {
  const text = String(typed || '').trim().toUpperCase().replace(/\s+/g, '')
  if (RECEIPT.test(text)) return { kind: 'RECEIPT', value: text }
  if (CODE.test(text)) return { kind: 'CODE', value: `${text.replace('-', '').slice(0, 4)}-${text.replace('-', '').slice(4)}` }
  return null
}
