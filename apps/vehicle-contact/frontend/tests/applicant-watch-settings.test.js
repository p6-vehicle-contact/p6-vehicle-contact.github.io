// VC-ADR-092 (FE 0.9.85): the approval warning thresholds on the settings page — the form mirrors the core rule
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { APPLICANT_WATCH_DEFAULTS, parseApplicantWatch } from '../../backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js'
import { WATCH_DEFAULTS, WATCH_GROUPS, toApplicantWatch, validWatch, watchRange } from '../src/domain/settings/applicant-watch.js'
import { createCoreSystemSettingsRepository } from '../src/infrastructure/settings/core-system-settings-repository.js'
import { useSystemSettings } from '../src/features/settings/useSystemSettings.js'

const keys = Object.keys(APPLICANT_WATCH_DEFAULTS)

describe('applicant watch settings', () => {
  it('the defaults, keys and ranges equal the core (each edge accepted, one past refused)', () => {
    expect(WATCH_DEFAULTS).toEqual(APPLICANT_WATCH_DEFAULTS)
    expect(WATCH_GROUPS.flatMap((g) => g.fields.map((f) => f.key)).sort()).toEqual([...keys].sort())
    for (const k of keys) {
      const [lo, hi] = watchRange(k)
      expect(() => parseApplicantWatch({ [k]: lo })).not.toThrow()
      expect(() => parseApplicantWatch({ [k]: hi })).not.toThrow()
      expect(() => parseApplicantWatch({ [k]: lo - 1 })).toThrow()
      expect(() => parseApplicantWatch({ [k]: hi + 1 })).toThrow()
      expect(validWatch({ ...WATCH_DEFAULTS, [k]: hi + 1 })).toBe(false)
    }
  })

  it('maps the server value (an older backend without it → null, the card hidden)', () => {
    expect(toApplicantWatch({ ...APPLICANT_WATCH_DEFAULTS, extra: 1 })).toEqual(APPLICANT_WATCH_DEFAULTS)
    expect(toApplicantWatch(undefined)).toBeNull()
    expect(toApplicantWatch({ ...APPLICANT_WATCH_DEFAULTS, windowMonths: 0 })).toBeNull()
  })

  it('saves all eleven thresholds under applicant_watch, nothing else', async () => {
    const data = { idle_timeout_minutes: '30', retention_days: '365', applicant_watch: { ...APPLICANT_WATCH_DEFAULTS, rejectedOften: 1 } }
    const callOperation = vi.fn().mockResolvedValue({ data, requestId: 'r' })
    const repo = createCoreSystemSettingsRepository({ callOperation })
    const out = await repo.updateApplicantWatch({ value: { ...APPLICANT_WATCH_DEFAULTS, rejectedOften: 1, nope: 9 } })
    expect(callOperation.mock.calls[0][1]).toEqual({ values: { applicant_watch: { ...APPLICANT_WATCH_DEFAULTS, rejectedOften: 1 } } })
    expect(out.settings.applicantWatch.rejectedOften).toBe(1)
  })

  it('only a session that manages settings may save', async () => {
    const repository = { get: vi.fn(), update: vi.fn(), updateApplicantWatch: vi.fn() }
    const work = useSystemSettings({ repository, permissions: ['system.settings.read'] })
    expect(await work.saveApplicantWatch(APPLICANT_WATCH_DEFAULTS)).toBe(false)
    expect(work.watchPhase.value).toBe('forbidden')
    expect(repository.updateApplicantWatch).not.toHaveBeenCalled()
  })

  it('the card is on the settings page', () => {
    expect(readFileSync(new URL('../src/pages/SystemSettingsPage.vue', import.meta.url), 'utf8')).toContain('<ApplicantWatchSettings')
  })
})
