// VC-ADR-092 PR 5a (FE 0.9.83): the owner's own actions on one vehicle — stop using it (vehicles.retire) and ask for a
// new sticker (stickers.request). Both need vehicle.change.submit; the core re-checks ownership and the reason.
import { computed, ref, unref } from 'vue'

const WRITE_UNCERTAIN = new Set(['TIMEOUT', 'NETWORK_ERROR'])
// the core's refusals the owner can act on, in Thai
export const OWNER_ACTION_ERRORS = Object.freeze({
  STICKER_NOT_DUE: 'ยังไม่ถึงเวลาต่ออายุ (ต่อได้ก่อนหมดอายุ 30 วัน)',
  STICKER_NO_EXPIRY: 'ขณะนี้สติกเกอร์ไม่มีวันหมดอายุ ไม่ต้องต่ออายุ',
  STICKER_REQUEST_PENDING: 'มีคำขอสติกเกอร์ใหม่ของรถคันนี้รอตรวจสอบอยู่แล้ว',
  VEHICLE_NOT_ACTIVE: 'รถคันนี้ไม่ได้ใช้งานอยู่แล้ว',
  OWNERSHIP_NOT_VERIFIED: 'ไม่พบรถคันนี้ในบัญชีของคุณ',
  INVALID_REQUEST: 'ข้อมูลไม่ครบ ตรวจเหตุผลและหมายเหตุอีกครั้ง',
})

export function useVehicleOwnerActions({ repository, permissions }) {
  if (!repository || typeof repository.retire !== 'function' || typeof repository.requestSticker !== 'function') {
    throw new TypeError('invalid owner actions repository')
  }
  const phase = ref('idle') // idle | submitting | success | forbidden | uncertain | error
  const kind = ref('') // RETIRE | STICKER — the action of the current phase
  const failure = ref(null)
  const result = ref(null)
  const canAct = computed(() => (Array.isArray(unref(permissions)) ? unref(permissions) : []).includes('vehicle.change.submit'))

  async function run(action, call) {
    kind.value = action; result.value = null; failure.value = null
    if (!canAct.value) { phase.value = 'forbidden'; return false }
    phase.value = 'submitting'
    try {
      result.value = Object.freeze(await call())
      phase.value = 'success'
      return true
    } catch (error) {
      failure.value = { code: error?.code || 'UNEXPECTED_ERROR', requestId: error?.requestId || '' }
      phase.value = error?.code === 'FORBIDDEN' ? 'forbidden' : WRITE_UNCERTAIN.has(error?.code) ? 'uncertain' : 'error'
      return false
    }
  }

  return {
    phase, kind, failure, result, canAct,
    retire: (vehicleId, reason, note) => run('RETIRE', () => repository.retire({ vehicleId, reason, note })),
    requestSticker: (vehicleId, reason, note) => run('STICKER', () => repository.requestSticker({ vehicleId, reason, note })),
    errorText: () => OWNER_ACTION_ERRORS[failure.value?.code] || `ทำรายการไม่สำเร็จ (${failure.value?.code || '-'})`,
    reset: () => { phase.value = 'idle'; kind.value = ''; failure.value = null; result.value = null },
  }
}
