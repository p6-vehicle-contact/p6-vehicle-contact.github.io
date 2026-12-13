// system.healthCheck: the checks as the core answers them (the Thai wording lives in features/system-health).
export function createCoreSystemHealthRepository({ callOperation }) {
  return Object.freeze({
    async check() {
      // the photo check goes through the bridge to Google Drive, which can be slow
      const response = await callOperation('system.healthCheck', {}, { timeoutMs: 60_000 })
      const d = response.data
      if (!d || !Array.isArray(d.checks) || typeof d.level !== 'string') throw Object.assign(new Error('Invalid health response'), { code: 'INVALID_ENVELOPE' })
      return d
    },
  })
}
