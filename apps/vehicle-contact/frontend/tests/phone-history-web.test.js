// VC-ADR-094: the system admin's lookup by mobile number on the audit page — the same panel as at approval
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { APPLICANT_WATCH_DEFAULTS } from '../../backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js'
import { createCoreApplicantHistoryRepository } from '../src/infrastructure/registrations/core-applicant-history-repository.js'
import { useApplicantHistory } from '../src/features/registrations/useApplicantHistory.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const answer = { subject: { kind: 'PHONE', requestId: '', name: '', phone: '0812345678', plate: '', provinceCode: '' }, badges: [],
  vehicles: [], requests: [{ requestId: 'r-1', status: 'APPROVED' }], stickers: [], changes: [], names: [], watch: APPLICANT_WATCH_DEFAULTS, truncated: false }

describe('PH-W-01..03 lookup by mobile number', () => {
  it('PH-W-01 sends {phone} to audit.phoneHistory and maps the same answer', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: answer, requestId: 'q' })
    const { history } = await createCoreApplicantHistoryRepository({ callOperation }).loadByPhone('081-234-5678')
    expect(callOperation).toHaveBeenCalledWith('audit.phoneHistory', { phone: '081-234-5678' })
    expect([history.subject.kind, history.subject.phone, history.requests.length]).toEqual(['PHONE', '0812345678', 1])
  })

  it('PH-W-02 needs audit.read (the system admin); approval rights alone show nothing and call nothing', async () => {
    const repository = { load: vi.fn(), loadByPhone: vi.fn().mockResolvedValue({ history: { ok: 1 } }) }
    const approver = useApplicantHistory({ repository, permissions: ['vehicle.registration.approve'], byPhone: true })
    await approver.load('0812345678')
    expect(approver.phase.value).toBe('hidden')
    const admin = useApplicantHistory({ repository, permissions: ['audit.read'], byPhone: true })
    await admin.load('0812345678')
    expect(admin.phase.value).toBe('success')
    expect(repository.loadByPhone).toHaveBeenCalledTimes(1)
    expect(repository.load).not.toHaveBeenCalled()
  })

  it('PH-W-03 the audit page shows the card only with audit.read; the card reuses the approval panel', () => {
    const pageSrc = read('../src/pages/AuditReviewPage.vue'), card = read('../src/features/registrations/components/PhoneHistoryCard.vue')
    expect(pageSrc).toContain(`<PhoneHistoryCard v-if="permissions.includes('audit.read')"`)
    expect(card).toContain('<ApplicantHistoryPanel v-if="phone" :key="phone" :phone="phone"')
    for (const s of ['localStorage', 'sessionStorage', 'fetch(']) expect(card).not.toContain(s)
  })
})
