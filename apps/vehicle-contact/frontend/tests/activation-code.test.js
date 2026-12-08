// VC-ADR-092 PR 5c (FE 0.9.86): the one-time activation code — the key the owner types, the staff call, the page wiring
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { activationKeyOf } from '../src/domain/identity/activation-key.js'
import { createCoreVehicleMaintenanceRepository, VehicleMaintenanceContractError } from '../src/infrastructure/vehicles/core-vehicle-maintenance-repository.js'
import { intakeReviewRows } from '../src/features/registrations/intake-review-rows.js'
import { RECEIPT } from '../../backend/core/src/lib/domain/policies/PublicRegistrationPolicy.js'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const coreCode = read('../../backend/core/src/use-cases/activation-code.mjs')

describe('the activation key the owner types', () => {
  it('a receipt or a code, any case, the code with or without the dash → the form sent', () => {
    expect(activationKeyOf(' p6-7k3q-ap ')).toEqual({ kind: 'RECEIPT', value: 'P6-7K3Q-AP' })
    expect(activationKeyOf('k7m2p9qx')).toEqual({ kind: 'CODE', value: 'K7M2-P9QX' })
    expect(activationKeyOf('K7M2-P9QX')).toEqual({ kind: 'CODE', value: 'K7M2-P9QX' })
    for (const bad of ['', 'K7M2-P9Q', 'K7M2-P9Q0', 'I7M2-P9QX', 'P6-7K3Q-A', 'hello']) expect(activationKeyOf(bad), bad).toBeNull()
  })

  it('the shapes are the core shapes (the receipt alphabet, no I O 0 1)', () => {
    expect(coreCode).toContain('[A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4}')
    for (const r of ['P6-7K3Q-AP', 'P6-ABCD-EF', 'P6-7K3Q-A1', 'P6-7K3Q-AO']) expect(activationKeyOf(r)?.kind === 'RECEIPT', r).toBe(RECEIPT.test(r))
  })
})

describe('issuing a code (staff)', () => {
  it('sends {vehicleId} and accepts only XXXX-XXXX + an expiry', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: { vehicleId: 'v-1', code: 'K7M2-P9QX', expiresAt: '2026-12-09T00:00:00.000Z' }, requestId: 'r' })
    const repo = createCoreVehicleMaintenanceRepository({ callOperation })
    expect(await repo.issueActivationCode({ vehicleId: 'v-1' })).toEqual({ vehicleId: 'v-1', code: 'K7M2-P9QX', expiresAt: '2026-12-09T00:00:00.000Z', responseRequestId: 'r' })
    expect(callOperation).toHaveBeenCalledWith('owners.issueActivationCode', { vehicleId: 'v-1' })
    for (const data of [{ vehicleId: 'v-1', code: 'short', expiresAt: 'x' }, { vehicleId: 'v-2', code: 'K7M2-P9QX', expiresAt: 'x' }, null]) {
      const bad = createCoreVehicleMaintenanceRepository({ callOperation: vi.fn().mockResolvedValue({ data, requestId: 'r' }) })
      await expect(bad.issueActivationCode({ vehicleId: 'v-1' })).rejects.toBeInstanceOf(VehicleMaintenanceContractError)
    }
  })

  it('the code tab is only for vehicle.change.approve; the code is never stored on the device', () => {
    const page = read('../src/pages/VehicleMaintenancePage.vue'), issuer = read('../src/features/vehicle-maintenance/components/ActivationCodeIssuer.vue')
    expect(page).toContain("includes('vehicle.change.approve')")
    expect(page).toContain('<ActivationCodeIssuer')
    expect(issuer).toContain('useOneTimeSecretGuard')
    for (const s of ['localStorage', 'sessionStorage', 'fetch(']) expect(issuer).not.toContain(s)
  })
})

describe('the registration form', () => {
  it('the name is free text with the owner\'s example; the review rows are unchanged', () => {
    expect(read('../src/pages/RegistrationIntakePage.vue')).toContain('placeholder="เช่น ร.ต.อ. สมชาย ใจดี"')
    const rows = intakeReviewRows({ plate: 'กข1', contactName: 'ร.ต.อ. สมชาย ใจดี', contactPhone: '0812345678', stickerCategory: 'A' }, (_k, c) => c || '—', [{ code: 'A', label: 'นายตำรวจ' }])
    expect(rows.find(([l]) => l === 'ผู้ประสานงาน')[1]).toBe('ร.ต.อ. สมชาย ใจดี')
    expect(rows.find(([l]) => l === 'โทรศัพท์')[1]).toBe('08-1234-5678')
    expect(rows.at(-1)).toEqual(['ประเภทผู้ใช้รถ', 'นายตำรวจ'])
  })
})
