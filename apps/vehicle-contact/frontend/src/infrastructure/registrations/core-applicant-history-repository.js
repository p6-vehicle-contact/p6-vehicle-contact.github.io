// VC-ADR-092 PR 5b (FE 0.9.84): registrations.applicantHistory {requestId} — the applicant's history and warning badges
// (UC-ADMIN-14). Every field goes through an allowlist; a bad answer fails closed.

export class ApplicantHistoryContractError extends Error {
  constructor() {
    super('Applicant history response does not match the contract')
    this.name = 'ApplicantHistoryContractError'
    this.code = 'INVALID_ENVELOPE'
    this.requestId = ''
  }
}

const text = (v) => (typeof v === 'string' ? v : '')
const count = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0)
const list = (v, map) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object').map((x) => Object.freeze(map(x))) : [])
const pick = (x, keys) => Object.fromEntries(keys.map((k) => [k, text(x[k])]))

const ROOM = ['buildingCode', 'room', 'buildingLabel'] // VC-ADR-095 PR 2
const mapRoom = (x) => ({ ...pick(x, ROOM), plates: Array.isArray(x.plates) ? x.plates.filter((p) => typeof p === 'string') : [], asked: x.asked === true })
const mapBadge = (b) => ({ code: text(b.code), level: b.level === 'RED' ? 'RED' : 'YELLOW', count: count(b.count), threshold: count(b.threshold) })
const mapVehicle = (v) => ({ ...pick(v, ['vehicleId', 'plate', 'provinceCode', 'status', 'registeredAt', 'endedAt', 'endedBy', 'retireReason', 'stolenReportedAt', 'printState', ...ROOM]),
  heldDays: Number.isSafeInteger(v.heldDays) ? v.heldDays : null, stickers: count(v.stickers) })
const mapRequest = (r) => pick(r, ['requestId', 'submittedAt', 'status', 'reviewedAt', 'reviewedBy', 'reviewReason', 'plate', 'provinceCode', 'vehicleId', ...ROOM])
const mapSticker = (q) => ({ ...pick(q, ['vehicleId', 'plate', 'status', 'issuedAt', 'reason', 'revokedAt', 'revokeReason']), revokedByOwner: q.revokedByOwner === true })
const mapChange = (c) => ({ ...pick(c, ['requestId', 'vehicleId', 'plate', 'submittedAt', 'status', 'reviewedAt', 'reviewedBy', 'reviewReason', 'reason']),
  type: c.type === 'STICKER' ? 'STICKER' : 'CHANGE', fields: Array.isArray(c.fields) ? c.fields.filter((f) => typeof f === 'string') : [] })

export function mapApplicantHistory(data) {
  if (!data || typeof data !== 'object' || !data.subject || typeof data.subject !== 'object' || !Array.isArray(data.badges)) throw new ApplicantHistoryContractError()
  const watch = data.watch && typeof data.watch === 'object' ? Object.fromEntries(Object.entries(data.watch).filter(([, v]) => Number.isSafeInteger(v))) : {}
  return Object.freeze({
    subject: Object.freeze(pick(data.subject, ['kind', 'requestId', 'vehicleId', 'name', 'phone', 'plate', 'provinceCode', ...ROOM])),
    badges: list(data.badges, mapBadge).filter((b) => b.code),
    vehicles: list(data.vehicles, mapVehicle),
    requests: list(data.requests, mapRequest),
    stickers: list(data.stickers, mapSticker),
    rooms: list(data.rooms, mapRoom).filter((x) => x.room),
    changes: list(data.changes, mapChange),
    names: Array.isArray(data.names) ? data.names.filter((n) => typeof n === 'string') : [],
    watch: Object.freeze(watch),
    truncated: data.truncated === true,
  })
}

export function createCoreApplicantHistoryRepository({ callOperation }) {
  if (typeof callOperation !== 'function') throw new TypeError('callOperation is required')
  return Object.freeze({
    async load(requestId) {
      const response = await callOperation('registrations.applicantHistory', { requestId: String(requestId || '') })
      return { history: mapApplicantHistory(response.data), requestId: response.requestId }
    },
    // VC-ADR-094: the same history from a mobile number (audit.phoneHistory, system admin only)
    async loadByPhone(phone) {
      const response = await callOperation('audit.phoneHistory', { phone: String(phone || '') })
      return { history: mapApplicantHistory(response.data), requestId: response.requestId }
    },
  })
}
