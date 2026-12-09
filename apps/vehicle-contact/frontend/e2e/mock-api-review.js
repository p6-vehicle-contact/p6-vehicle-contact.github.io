// VC-ADR-092 PR 5b: the approver's side like the core — registrations.applicantHistory (the shape of
// backend/core/src/use-cases/applicant-history.mjs; badges from the core's own badgesOf) and the change queue with
// sticker requests (changes.listPending / changes.review). Synthetic data.
import { APPLICANT_WATCH_DEFAULTS, badgesOf } from '../../backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js'

const NONE = { stolen: 0, plateHeldByOther: 0, plateByOther: 0, plateReusedSoon: 0, stickerRepeat: 0, endedInWindow: 0, rejectedInWindow: 0,
  active: 0, names: 1, accounts: 1, phoneChanges: 0, quickRetire: 0, stickerNumber: 1 }

export function reviewHandlers({ page, at }) {
  const review = { quiet: false, rooms: false, pending: [] } // quiet = a first-time applicant (no badge); rooms = VC-ADR-095 PR 2
  // rooms: his vehicle hv2 sits in อาคาร 1 / 1101 and this request asks for 1102 (he moved) → MANY_ROOMS
  const B1 = (room) => ({ buildingCode: 'B1', room, buildingLabel: 'อาคาร 1' })
  const withRooms = (out) => (!review.rooms ? out : {
    ...out, badges: badgesOf({ ...NONE, rooms: 2 }, APPLICANT_WATCH_DEFAULTS),
    subject: { ...out.subject, ...B1('1102') },
    vehicles: out.vehicles.map((v) => (v.vehicleId === 'hv2' ? { ...v, ...B1('1101') } : v)),
    requests: out.requests.map((r, i) => (i === 0 ? { ...r, ...B1('1102') } : r)),
    rooms: [{ ...B1('1101'), plates: ['กก1002'], asked: false }, { ...B1('1102'), plates: [], asked: true }] })
  const history = (requestId) => {
    const facts = review.quiet ? NONE : { ...NONE, stolen: 1, rejectedInWindow: 2, names: 2 }
    return withRooms({
      subject: { kind: 'REGISTRATION', requestId, vehicleId: '', name: 'นายทดสอบ ประวัติ', phone: '0812345678', plate: 'ทด9471', provinceCode: '10' },
      badges: badgesOf(facts, APPLICANT_WATCH_DEFAULTS),
      vehicles: review.quiet ? [] : [
        { vehicleId: 'hv1', plate: 'กก1001', provinceCode: '30', status: 'INACTIVE', registeredAt: at(-60 * 24 * 200), endedAt: at(-60 * 24 * 20), endedBy: 'OWNER', heldDays: 180, retireReason: 'STOLEN', stolenReportedAt: at(-60 * 24 * 20), stickers: 2, printState: 'PRINTED' },
        { vehicleId: 'hv2', plate: 'กก1002', provinceCode: '30', status: 'ACTIVE', registeredAt: at(-60 * 24 * 10), endedAt: '', endedBy: '', heldDays: 10, retireReason: '', stolenReportedAt: '', stickers: 1, printState: 'NOT_PRINTED' }],
      requests: [
        { requestId, submittedAt: at(0), status: 'PENDING_APPROVAL', reviewedAt: '', reviewedBy: '', reviewReason: '', plate: 'ทด9471', provinceCode: '10', vehicleId: '' },
        ...(review.quiet ? [] : [0, 1].map((i) => ({ requestId: 'old-' + i, submittedAt: at(-60 * 24 * (30 + i)), status: 'REJECTED', reviewedAt: at(-60 * 24 * (29 + i)), reviewedBy: 'เจ้าหน้าที่ 1', reviewReason: 'PHOTO_UNCLEAR', plate: 'กก100' + i, provinceCode: '30', vehicleId: '' })))],
      stickers: review.quiet ? [] : [{ vehicleId: 'hv1', plate: 'กก1001', status: 'REVOKED', issuedAt: at(-60 * 24 * 200), reason: 'REGISTRATION_APPROVED', revokedAt: at(-60 * 24 * 20), revokeReason: 'STOLEN', revokedByOwner: true }],
      changes: review.quiet ? [] : [{ requestId: 'hc1', type: 'STICKER', vehicleId: 'hv1', plate: 'กก1001', submittedAt: at(-60 * 24 * 90), status: 'APPROVED', reviewedAt: at(-60 * 24 * 89), reviewedBy: 'เจ้าหน้าที่ 1', reviewReason: '', reason: 'DAMAGED', fields: [] }],
      names: review.quiet ? ['นายทดสอบ ประวัติ'] : ['นายทดสอบ ประวัติ', 'ทดสอบ ประวัติ'],
      watch: APPLICANT_WATCH_DEFAULTS,
      truncated: false,
    })
  }
  const handlers = {
    'registrations.applicantHistory': (p) => (p.requestId ? history(p.requestId) : { error: 'INVALID_REQUEST' }),
    // VC-ADR-094: the same history from a mobile number (the core checks the number and that the caller is a system admin)
    'audit.phoneHistory': (p) => { const d = String(p.phone || '').replace(/\D/g, ''); return /^0[689]\d{8}$/.test(d) ? { ...history(''), subject: { kind: 'PHONE', requestId: '', vehicleId: '', name: '', phone: d, plate: '', provinceCode: '' } } : { error: 'INVALID_REQUEST' } },
    'changes.listPending': (p) => page(review.pending, p),
    'changes.review': (p) => {
      const i = review.pending.findIndex((c) => c.requestId === p.requestId)
      if (i < 0) return { error: 'NOT_FOUND' }
      review.pending.splice(i, 1)
      return { requestId: p.requestId, status: p.decision }
    },
  }
  return { handlers, review }
}
