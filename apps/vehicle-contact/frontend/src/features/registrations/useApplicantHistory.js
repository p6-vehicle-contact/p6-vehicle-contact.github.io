// VC-ADR-092 PR 5b: load the applicant's history for one request (registration or change / sticker request). Only the
// registration admin may read it (vehicle.registration.approve); without it the panel stays hidden and nothing is called.
import { computed, ref, unref } from 'vue'

// VC-ADR-094: byPhone = the system admin's lookup from a mobile number (audit.phoneHistory, permission audit.read)
export function useApplicantHistory({ repository, permissions, byPhone = false }) {
  if (!repository || typeof repository.load !== 'function') throw new TypeError('invalid applicant history repository')
  const phase = ref('idle') // idle | hidden | loading | success | forbidden | error
  const history = ref(null)
  const failure = ref(null)
  const allowed = computed(() => (Array.isArray(unref(permissions)) ? unref(permissions) : []).includes(byPhone ? 'audit.read' : 'vehicle.registration.approve'))
  let latest = 0

  async function load(key) { // a request id, or a phone when byPhone
    const ticket = ++latest
    history.value = null; failure.value = null
    if (!allowed.value) { phase.value = 'hidden'; return false }
    if (!key) { phase.value = 'idle'; return false }
    phase.value = 'loading'
    try {
      const result = await (byPhone ? repository.loadByPhone(key) : repository.load(key))
      if (ticket !== latest) return false // another request was opened meanwhile
      history.value = result.history
      phase.value = 'success'
      return true
    } catch (error) {
      if (ticket !== latest) return false
      failure.value = { code: error?.code || 'UNEXPECTED_ERROR', requestId: error?.requestId || '' }
      phase.value = error?.code === 'FORBIDDEN' ? 'forbidden' : 'error'
      return false
    }
  }
  return { phase, history, failure, allowed, load }
}
