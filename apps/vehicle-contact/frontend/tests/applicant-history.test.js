// VC-ADR-092 PR 5b (FE 0.9.84): the applicant's history at approval and a sticker request in the change queue
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { BADGES, APPLICANT_WATCH_DEFAULTS } from '../../backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js'
import { createCoreApplicantHistoryRepository, ApplicantHistoryContractError } from '../src/infrastructure/registrations/core-applicant-history-repository.js'
import { createCoreChangeReviewRepository } from '../src/infrastructure/vehicles/core-change-review-repository.js'
import { BADGE_TEXT, badgeText, changeFieldsLabel } from '../src/domain/review/applicant-history.js'
import { useApplicantHistory } from '../src/features/registrations/useApplicantHistory.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const answer = { subject: { kind: 'REGISTRATION', requestId: 'r-1', name: 'A', phone: '0812345678', plate: 'กก1', provinceCode: '30', secret: 'x' },
  badges: [{ code: 'STOLEN_REPORTED', level: 'RED', count: 1, threshold: 1 }, { code: 'REJECTED_OFTEN', level: 'YELLOW', count: 2, threshold: 2, extra: 'drop' }],
  vehicles: [{ vehicleId: 'v', plate: 'กก1', status: 'INACTIVE', heldDays: 3, stickers: 2, owner_user_id: 'drop' }],
  requests: [{ requestId: 'r-1', status: 'PENDING_APPROVAL' }], stickers: [{ vehicleId: 'v', status: 'REVOKED', revokedByOwner: true, token: 'drop' }],
  changes: [{ requestId: 'c', type: 'STICKER', reason: 'LOST', fields: ['brand', 3] }], names: ['A', 'B'], watch: APPLICANT_WATCH_DEFAULTS, truncated: false }

describe('applicant history repository', () => {
  it('sends {requestId} and maps every part through an allowlist', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: answer, requestId: 'q' })
    const { history } = await createCoreApplicantHistoryRepository({ callOperation }).load('r-1')
    expect(callOperation).toHaveBeenCalledWith('registrations.applicantHistory', { requestId: 'r-1' })
    expect(history.badges.map((b) => [b.code, b.level, b.count])).toEqual([['STOLEN_REPORTED', 'RED', 1], ['REJECTED_OFTEN', 'YELLOW', 2]])
    expect([history.vehicles[0].heldDays, history.vehicles[0].stickers, history.stickers[0].revokedByOwner]).toEqual([3, 2, true])
    expect(history.changes[0].fields).toEqual(['brand'])
    expect(JSON.stringify(history)).not.toMatch(/drop|secret/)
  })

  it('fails closed without a subject or a badge list', async () => {
    for (const data of [null, { badges: [] }, { subject: {} }]) {
      const repo = createCoreApplicantHistoryRepository({ callOperation: vi.fn().mockResolvedValue({ data, requestId: 'q' }) })
      await expect(repo.load('r-1')).rejects.toBeInstanceOf(ApplicantHistoryContractError)
    }
  })
})

describe('applicant history labels and state', () => {
  it('every badge of the core has a Thai text, and none extra', () => {
    expect(Object.keys(BADGE_TEXT).sort()).toEqual(BADGES.map(([code]) => code).sort())
    expect(badgeText({ code: 'REJECTED_OFTEN', count: 3 }, APPLICANT_WATCH_DEFAULTS)).toBe('ถูกปฏิเสธ 3 ครั้งใน 12 เดือน')
    expect(badgeText({ code: 'QUICK_RETIRE', count: 1 }, { quickRetireDays: 30 })).toContain('30 วัน')
    expect(changeFieldsLabel(['color', 'contactPhone'])).toBe('สี, เบอร์โทร')
  })

  it('needs vehicle.registration.approve; without it nothing is called', async () => {
    const repository = { load: vi.fn() }
    const work = useApplicantHistory({ repository, permissions: ['vehicle.change.approve'] })
    await work.load('r-1')
    expect(work.phase.value).toBe('hidden')
    expect(repository.load).not.toHaveBeenCalled()
  })

  it('a slow answer for an old request never replaces the open one', async () => {
    let release
    const repository = { load: vi.fn().mockImplementationOnce(() => new Promise((r) => { release = r })).mockResolvedValueOnce({ history: { subject: { requestId: 'r-2' } } }) }
    const work = useApplicantHistory({ repository, permissions: ['vehicle.registration.approve'] })
    const first = work.load('r-1')
    await work.load('r-2')
    release({ history: { subject: { requestId: 'r-1' } } })
    await first
    expect(work.history.value.subject.requestId).toBe('r-2')
  })
})

describe('change queue: sticker requests', () => {
  it('maps the type, the reason and the owner note; a sticker request has no vehicle-field delta', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: { items: [{ requestId: 's', vehicleId: 'v', requestType: 'STICKER', proposedDelta: { reason: 'LOST', note: 'n', brand: 'X' } }], total: 1, page: 1, pageSize: 10, totalPages: 1 }, requestId: 'l' })
    const { changes } = await createCoreChangeReviewRepository({ callOperation }).listPending()
    expect([changes[0].requestType, changes[0].stickerReason, changes[0].stickerNote, changes[0].proposedDelta]).toEqual(['STICKER', 'LOST', 'n', {}])
  })

  it('both review pages show the panel; the change page has the sticker approve text', () => {
    for (const page of ['../src/pages/RegistrationReviewPage.vue', '../src/pages/ChangeReviewPage.vue']) expect(read(page)).toContain('<ApplicantHistoryPanel')
    expect(read('../src/pages/ChangeReviewPage.vue')).toContain('อนุมัติออกสติกเกอร์ใหม่')
    expect(read('../src/features/registrations/components/ApplicantHistoryPanel.vue')).toContain('p6-col-number')
  })
})
