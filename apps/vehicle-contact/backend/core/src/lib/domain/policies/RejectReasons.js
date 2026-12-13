// UAT 2026-12-01 F4 (owner "ทำ F2-F9"): a rejection carries a REASON CODE from this list — never free text, so no name or
// number lands in the journal or the audit. registrations.review / changes.review take it as an optional `reason`
// (older clients keep working); the web app asks for one before a reject. The ONE owner of the list.
export const REJECT_REASONS = Object.freeze(['PHOTO_UNCLEAR', 'PLATE_MISMATCH', 'INCOMPLETE', 'DUPLICATE', 'NOT_ELIGIBLE', 'OTHER']);

// payload value → '' (not given) or a known code; anything else is refused
export function parseRejectReason(value) {
  if (value === undefined || value === null || value === '') return '';
  if (!REJECT_REASONS.includes(value)) throw new Error('INVALID_REJECT_REASON');
  return value;
}

// owner 2026-12-13: the reviewer may add a few words to a rejection. The applicant reads it on the status page, so it lives on
// the request row only (deleted with the rejected request) and never goes into the audit log.
export const REJECT_DETAIL_MAX = 200;
export function parseRejectDetail(value) {
  if (typeof value !== 'string') return '';
  const text = value.replace(/\s+/g, ' ').trim();
  if (text.length > REJECT_DETAIL_MAX) throw new Error('INVALID_REJECT_REASON');
  return text;
}
