// VC-ADR-092 PR 5a: the owner's own operations like the core — vehicles.listMine (ACTIVE only), changes.listMine / submit,
// vehicles.retire, stickers.request (one pending sticker request per vehicle; LOST / STOLEN revoked at once). Synthetic data.
const RETIRE = ['SOLD', 'NOT_USED', 'STOLEN', 'MOVED', 'OTHER']
const STICKER = ['LOST', 'DAMAGED', 'STOLEN', 'OTHER', 'RENEW']
const noteBad = (reason, note) => (note !== undefined && (typeof note !== 'string' || note.length > 200 || /^[=+@]/.test(note.trim()))) || (reason === 'OTHER' && !String(note || '').trim())

// VC-ADR-092 PR 5c: owners.activate takes the receipt P6-7K3Q-AP or the last code issued (one use); the phone 0812345678
export function ownerHandlers({ page, roles, at, vehicles = [] }) {
  let code = ''
  const staff = () => roles.some((r) => ['REGISTRATION_ADMIN', 'SYSTEM_ADMIN'].includes(r))
  const isOwner = () => roles.includes('OWNER')
  const mine = [
    { vehicleId: 'ov1', plate: 'กท5521', province: '30', status: 'ACTIVE', vehicleType: 'RY01', brand: 'TOYOTA', model: 'Vios', color: 'WHITE', colorLabel: 'ขาว', version: 2, qrActive: true },
    { vehicleId: 'ov2', plate: '2ขข8810', province: '30', status: 'ACTIVE', vehicleType: 'RY03', brand: 'HONDA', model: 'Click 125i', color: 'BLACK', colorLabel: 'ดำ', version: 1, qrActive: true },
  ]
  const changes = [{ requestId: 'chg-1', vehicleId: 'ov1', requestType: 'CHANGE', status: 'APPROVED', submittedAt: at(-300), reviewedAt: at(-200), proposedDelta: { color: 'ขาว' } }]
  const own = (id) => mine.find((v) => v.vehicleId === id)
  const guard = (fn) => (p) => (isOwner() ? fn(p) : { error: 'FORBIDDEN' })
  const view = ({ qrActive, ...v }) => v
  const handlers = {
    'owners.activate': (p) => {
      const byCode = Boolean(code) && p.receiptCode === code
      if (!(p.receiptCode === 'P6-7K3Q-AP' || byCode) || p.phone !== '0812345678' || !(p.newPassword.length >= 12)) return { error: 'ACTIVATION_NOT_MATCHED' }
      if (byCode) code = ''
      return { username: '0812345678', created: true, linked: true }
    },
    'owners.issueActivationCode': (p) => {
      if (!staff()) return { error: 'FORBIDDEN' }
      const v = vehicles.find((x) => x.vehicleId === p.vehicleId)
      if (!v || v.status !== 'ACTIVE') return { error: 'VEHICLE_NOT_ACTIVE' }
      code = code === 'K7M2-P9QX' ? 'H3RT-W8ZD' : 'K7M2-P9QX' // a new code replaces the old one
      return { vehicleId: v.vehicleId, code, expiresAt: at(24 * 60) }
    },
    'vehicles.listMine': guard((p) => page(mine.filter((v) => v.status === 'ACTIVE').map(view), p)),
    'changes.listMine': guard((p) => page([...changes].reverse(), p)),
    'changes.submit': guard((p) => {
      if (!own(p.vehicleId)) return { error: 'OWNERSHIP_NOT_VERIFIED' }
      const requestId = 'chg-' + (changes.length + 1)
      const { vehicleId, ...delta } = p
      changes.push({ requestId, vehicleId, requestType: 'CHANGE', status: 'PENDING', submittedAt: at(0), reviewedAt: '', proposedDelta: delta })
      return { requestId, status: 'PENDING' }
    }),
    'vehicles.retire': guard((p) => {
      const v = own(p.vehicleId)
      if (!RETIRE.includes(p.reason) || noteBad(p.reason, p.note)) return { error: 'INVALID_REQUEST' }
      if (!v) return { error: 'OWNERSHIP_NOT_VERIFIED' }
      if (v.status !== 'ACTIVE') return { error: 'VEHICLE_NOT_ACTIVE' }
      v.status = 'INACTIVE'; v.qrActive = false; v.retireReason = p.reason
      return { vehicleId: v.vehicleId, status: 'INACTIVE', reason: p.reason }
    }),
    'stickers.request': guard((p) => {
      const v = own(p.vehicleId)
      if (!STICKER.includes(p.reason) || noteBad(p.reason, p.note)) return { error: 'INVALID_REQUEST' }
      if (!v) return { error: 'OWNERSHIP_NOT_VERIFIED' }
      if (v.status !== 'ACTIVE') return { error: 'VEHICLE_NOT_ACTIVE' }
      if (changes.some((c) => c.vehicleId === v.vehicleId && c.requestType === 'STICKER' && c.status === 'PENDING')) return { error: 'STICKER_REQUEST_PENDING' }
      const revoked = ['LOST', 'STOLEN'].includes(p.reason) && v.qrActive
      if (revoked) v.qrActive = false
      const requestId = 'stk-' + (changes.length + 1)
      changes.push({ requestId, vehicleId: v.vehicleId, requestType: 'STICKER', status: 'PENDING', submittedAt: at(0), reviewedAt: '', proposedDelta: { reason: p.reason, note: p.note || '' } })
      return { requestId, status: 'PENDING', revoked }
    }),
  }
  return { handlers, mine }
}
