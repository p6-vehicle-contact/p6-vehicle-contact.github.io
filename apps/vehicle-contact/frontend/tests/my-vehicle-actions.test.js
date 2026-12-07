// VC-ADR-092 PR 5a (FE 0.9.83): the owner's own actions — the repository contract, the state, the labels and the page wiring
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { createCoreMyVehiclesRepository, MyVehiclesContractError, RETIRE_REASONS, STICKER_REASONS } from '../src/infrastructure/vehicles/core-my-vehicles-repository.js'
import { useVehicleOwnerActions } from '../src/features/vehicle-changes/useVehicleOwnerActions.js'
import { RETIRE_REASON_LABELS, STICKER_REASON_LABELS, noteProblem } from '../src/domain/vehicles/owner-actions.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const coreRetire = read('../../backend/core/src/use-cases/vehicle-retire.mjs')
const coreSticker = read('../../backend/core/src/use-cases/sticker-request.mjs')
const page = read('../src/pages/MyVehiclesPage.vue')
const actions = read('../src/features/vehicle-changes/components/MyVehicleActions.vue')

describe('owner actions repository contract', () => {
  it('retire sends {vehicleId, reason, note?} and accepts only the INACTIVE answer', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: { vehicleId: 'v-1', status: 'INACTIVE', reason: 'SOLD' }, requestId: 'r1' })
    const repo = createCoreMyVehiclesRepository({ callOperation })
    expect(await repo.retire({ vehicleId: ' v-1 ', reason: 'SOLD', note: '  ' })).toEqual({ vehicleId: 'v-1', status: 'INACTIVE', responseRequestId: 'r1' })
    expect(callOperation).toHaveBeenCalledWith('vehicles.retire', { vehicleId: 'v-1', reason: 'SOLD' })
    await repo.retire({ vehicleId: 'v-1', reason: 'GONE', note: ' x ' })
    expect(callOperation).toHaveBeenLastCalledWith('vehicles.retire', { vehicleId: 'v-1', reason: '', note: 'x' }) // an unknown reason never passes through
    for (const data of [{ vehicleId: 'v-1', status: 'ACTIVE' }, { status: 'INACTIVE' }, null]) {
      const bad = createCoreMyVehiclesRepository({ callOperation: vi.fn().mockResolvedValue({ data, requestId: 'r' }) })
      await expect(bad.retire({ vehicleId: 'v-1', reason: 'SOLD' })).rejects.toBeInstanceOf(MyVehiclesContractError)
    }
  })

  it('requestSticker sends the reason + note and maps {requestId, PENDING, revoked}', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: { requestId: 'c-1', status: 'PENDING', revoked: true }, requestId: 'r2' })
    const repo = createCoreMyVehiclesRepository({ callOperation })
    expect(await repo.requestSticker({ vehicleId: 'v-1', reason: 'LOST', note: 'หายที่ตลาด' })).toEqual({ requestId: 'c-1', status: 'PENDING', revoked: true, responseRequestId: 'r2' })
    expect(callOperation).toHaveBeenCalledWith('stickers.request', { vehicleId: 'v-1', reason: 'LOST', note: 'หายที่ตลาด' })
    const bad = createCoreMyVehiclesRepository({ callOperation: vi.fn().mockResolvedValue({ data: { requestId: 'c-1', status: 'APPROVED' }, requestId: 'r' }) })
    await expect(bad.requestSticker({ vehicleId: 'v-1', reason: 'LOST' })).rejects.toBeInstanceOf(MyVehiclesContractError)
  })

  it('the owner track keeps the request type; a sticker request shows its reason, never its note or vehicle fields', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: { items: [
      { requestId: 's-1', vehicleId: 'v-1', requestType: 'STICKER', status: 'PENDING', proposedDelta: { reason: 'DAMAGED', note: 'private' } },
      { requestId: 'c-1', vehicleId: 'v-1', status: 'APPROVED', proposedDelta: { brand: 'Honda' } }], total: 2, page: 1, pageSize: 50, totalPages: 1 }, requestId: 't' })
    const { changes } = await createCoreMyVehiclesRepository({ callOperation }).listMyChanges()
    expect(changes.map((c) => [c.requestType, c.stickerReason, c.proposedDelta])).toEqual([['STICKER', 'DAMAGED', {}], ['CHANGE', '', { brand: 'Honda' }]])
    expect(JSON.stringify(changes)).not.toContain('private')
  })

  it('the reason lists equal the core and every reason has a Thai label', () => {
    for (const r of RETIRE_REASONS) { expect(coreRetire).toContain(`'${r}'`); expect(RETIRE_REASON_LABELS[r]).toBeTruthy() }
    for (const r of STICKER_REASONS) { expect(coreSticker).toContain(`'${r}'`); expect(STICKER_REASON_LABELS[r]).toBeTruthy() }
    expect(Object.keys(RETIRE_REASON_LABELS)).toEqual([...RETIRE_REASONS])
    expect(Object.keys(STICKER_REASON_LABELS)).toEqual([...STICKER_REASONS])
  })

  it('the note rule is the core rule: OTHER needs one, at most 200, no formula', () => {
    expect(noteProblem('SOLD', '')).toBe('')
    expect(noteProblem('OTHER', '  ')).toContain('ต้องระบุ')
    expect(noteProblem('LOST', 'x'.repeat(201))).toContain('200')
    expect(noteProblem('LOST', '=HYPERLINK()')).toContain('ห้ามขึ้นต้น')
  })
})

describe('owner actions state', () => {
  const repo = (over = {}) => ({ retire: vi.fn().mockResolvedValue({ vehicleId: 'v-1', status: 'INACTIVE' }), requestSticker: vi.fn().mockResolvedValue({ requestId: 'c-1', status: 'PENDING', revoked: false }), ...over })

  it('needs vehicle.change.submit and never calls the core without it', async () => {
    const r = repo()
    const act = useVehicleOwnerActions({ repository: r, permissions: ['vehicle.own.read'] })
    expect(await act.retire('v-1', 'SOLD')).toBe(false)
    expect(act.phase.value).toBe('forbidden')
    expect(r.retire).not.toHaveBeenCalled()
    expect(() => useVehicleOwnerActions({ repository: { retire: vi.fn() }, permissions: [] })).toThrow(TypeError)
  })

  it('success keeps the result; a refusal reads in Thai; a timeout is uncertain and not retried', async () => {
    const r = repo({ requestSticker: vi.fn().mockRejectedValueOnce(Object.assign(new Error('x'), { code: 'STICKER_REQUEST_PENDING' }))
      .mockRejectedValueOnce(Object.assign(new Error('t'), { code: 'TIMEOUT', requestId: 'sup' })) })
    const act = useVehicleOwnerActions({ repository: r, permissions: ['vehicle.change.submit'] })
    expect(await act.retire('v-1', 'SOLD')).toBe(true)
    expect([act.phase.value, act.kind.value, act.result.value.status]).toEqual(['success', 'RETIRE', 'INACTIVE'])
    expect(await act.requestSticker('v-1', 'LOST')).toBe(false)
    expect([act.phase.value, act.errorText()]).toEqual(['error', 'มีคำขอสติกเกอร์ใหม่ของรถคันนี้รอตรวจสอบอยู่แล้ว'])
    expect(await act.requestSticker('v-1', 'LOST')).toBe(false)
    expect([act.phase.value, act.failure.value.requestId]).toEqual(['uncertain', 'sup'])
    expect(r.requestSticker).toHaveBeenCalledTimes(2)
  })

  it('the page shows the actions on the selected vehicle; retiring needs a confirm step; no direct fetch or storage', () => {
    expect(page).toContain('<MyVehicleActions')
    expect(page).toContain('requestSummary(item)')
    expect(actions).toContain('<ConfirmDialog')
    expect(actions).toContain('ยกเลิกเองไม่ได้')
    for (const s of [page, actions]) { expect(s).not.toContain('fetch('); expect(s).not.toContain('localStorage') }
  })
})
