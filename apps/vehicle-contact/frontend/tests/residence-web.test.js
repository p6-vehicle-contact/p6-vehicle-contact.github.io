// VC-ADR-095 PR 1 (web side): building + room, at most N vehicles per room. The core owns the rule; these tests check that
// the web app reads the server's values safely, sends only what the person set, and shows plain Thai for the core's codes.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { residenceErrorText, residenceLine, toResidence, toResidenceReview, toVehicleResidence } from '../src/domain/settings/residence.js'
import { reviewFailureText } from '../src/domain/review/review-failure.js'
import { useIntakeResidence } from '../src/features/registrations/useIntakeResidence.js'
import { createCoreRegistrationIntakeRepository } from '../src/infrastructure/registrations/core-registration-intake-repository.js'
import { createCoreRegistrationReviewRepository } from '../src/infrastructure/registrations/core-registration-review-repository.js'
import { createCoreVehicleMaintenanceRepository } from '../src/infrastructure/vehicles/core-vehicle-maintenance-repository.js'

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const SETTING = { enabled: true, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคาร 1' }, { code: 'B2', label: 'อาคาร 2', active: false }] }

describe('VC-ADR-095 residence (web)', () => {
  it('RQ-W-01 reads the setting; anything else (older backend) is null', () => {
    expect(toResidence(SETTING)).toEqual({ enabled: true, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคาร 1', active: true }, { code: 'B2', label: 'อาคาร 2', active: false }] })
    for (const bad of [null, undefined, {}, { enabled: 'yes', perRoom: 2, buildings: [] }, { enabled: true, perRoom: 1.5, buildings: [] }]) expect(toResidence(bad)).toBeNull()
  })

  it('RQ-W-02 the review view and the vehicle view keep only known fields', () => {
    const r = toResidenceReview({ ...SETTING, asked: { buildingCode: 'B1', room: '1101' }, room: { buildingCode: 'B1', room: '1101', used: 2, limit: 2, plates: [{ plate: 'กข1234', province: 'TH-10', x: 1 }] } })
    expect(r.asked).toEqual({ buildingCode: 'B1', room: '1101' })
    expect(r.room).toEqual({ buildingCode: 'B1', room: '1101', used: 2, limit: 2, plates: [{ plate: 'กข1234', province: 'TH-10' }] })
    expect(toResidenceReview({ ...SETTING, asked: null, room: null })).toMatchObject({ asked: null, room: null })
    expect(toVehicleResidence({ ...SETTING, buildingCode: 'B1', buildingLabel: 'อาคาร 1', room: '1101' })).toMatchObject({ buildingCode: 'B1', room: '1101' })
    expect(toVehicleResidence(undefined)).toBeNull()
  })

  it('RQ-W-03 the intake form sends building + room only for a resident, and only while the switch is ON', () => {
    const campaign = ref({ residence: toResidence(SETTING) })
    const home = useIntakeResidence(campaign)
    expect(home.asked.value).toBe(true)
    home.value.value = { resident: 'yes', building: 'B1', room: ' 1101 ' }
    expect(home.payload()).toEqual({ residenceBuilding: 'B1', residenceRoom: '1101' })
    expect(home.reviewRows()).toEqual([['ที่พัก', 'อาคาร 1 ห้อง 1101']])
    home.value.value = { resident: 'no', building: '', room: '' }
    expect(home.payload()).toEqual({})
    expect(home.reviewRows()).toEqual([['ที่พัก', residenceLine()]])
    campaign.value = { residence: { ...toResidence(SETTING), enabled: false } }
    home.value.value = { resident: 'yes', building: 'B1', room: '1101' }
    expect(home.payload()).toEqual({})
    expect(home.reviewRows()).toEqual([])
    home.reset()
    expect(home.value.value).toEqual({ resident: '', building: '', room: '' })
  })

  it('RQ-W-04 the campaign check passes the residence choices on (null from an older backend)', async () => {
    const data = { valid: true, campaignId: 'c1', residence: { enabled: true, perRoom: 2, buildings: [{ code: 'B1', label: 'อาคาร 1' }] } }
    const repo = createCoreRegistrationIntakeRepository({ callPublicOperation: vi.fn(async () => ({ data, requestId: 'q' })) })
    expect((await repo.validateCampaign('x')).residence).toMatchObject({ enabled: true, perRoom: 2 })
    const old = createCoreRegistrationIntakeRepository({ callPublicOperation: vi.fn(async () => ({ data: { valid: true, campaignId: 'c1' }, requestId: 'q' })) })
    expect((await old.validateCampaign('x')).residence).toBeNull()
  })

  it('RQ-W-05 an approval sends only the residence fields set; a rejection sends none', async () => {
    const callOperation = vi.fn(async (_op, p) => ({ data: { requestId: p.requestId, status: p.decision === 'APPROVE' ? 'APPROVED' : 'REJECTED' }, requestId: 'q' }))
    const repo = createCoreRegistrationReviewRepository({ callOperation })
    await repo.review({ requestId: 'r1', decision: 'APPROVE', platePhotoVerified: true, residence: { residenceBuilding: 'B1', residenceRoom: '1102', quotaReason: 'ผบ. อนุญาต', junk: 1 } })
    expect(callOperation.mock.calls[0][1]).toEqual({ requestId: 'r1', decision: 'APPROVE', platePhotoVerified: true, photosLater: true, residenceBuilding: 'B1', residenceRoom: '1102', quotaReason: 'ผบ. อนุญาต' })
    await repo.review({ requestId: 'r1', decision: 'APPROVE', platePhotoVerified: true, residence: { residenceNone: true } })
    expect(callOperation.mock.calls[1][1]).toMatchObject({ residenceNone: true })
    await repo.review({ requestId: 'r1', decision: 'APPROVE', platePhotoVerified: true })
    expect(Object.keys(callOperation.mock.calls[2][1]).some((k) => k.startsWith('residence'))).toBe(false)
    await repo.review({ requestId: 'r1', decision: 'REJECT', reason: 'DUPLICATE', residence: { residenceNone: true } })
    expect(callOperation.mock.calls[3][1]).toEqual({ requestId: 'r1', decision: 'REJECT', reason: 'DUPLICATE' })
  })

  it('RQ-W-06 a vehicle move sends building + room (+ reason), or residenceNone', async () => {
    const callOperation = vi.fn(async (_op, p) => ({ data: { vehicleId: p.vehicleId, version: 3 }, requestId: 'q' }))
    const repo = createCoreVehicleMaintenanceRepository({ callOperation })
    await repo.updateVehicle({ vehicleId: 'v1', expectedVersion: 2, fields: { residenceBuilding: 'B1', residenceRoom: '1102', quotaReason: 'เหตุผล' } })
    expect(callOperation.mock.calls[0][1]).toEqual({ vehicleId: 'v1', expectedVersion: 2, residenceBuilding: 'B1', residenceRoom: '1102', quotaReason: 'เหตุผล' })
    await repo.updateVehicle({ vehicleId: 'v1', expectedVersion: 3, fields: { residenceNone: true } })
    expect(callOperation.mock.calls[1][1]).toEqual({ vehicleId: 'v1', expectedVersion: 3, residenceNone: true })
  })

  it('RQ-W-07 every code the core gives for building / room / the limit reads as plain Thai', () => {
    for (const code of ['ROOM_FULL', 'UNKNOWN_BUILDING', 'INVALID_ROOM', 'INVALID_RESIDENCE', 'RESIDENCE_DISABLED', 'INVALID_QUOTA_REASON']) {
      expect(residenceErrorText(code)).toMatch(/[ก-๙]/)
      expect(reviewFailureText(code)).toBe(residenceErrorText(code))
    }
    expect(residenceErrorText('OTHER')).toBe('')
  })

  it('RQ-W-08 the screens use the shared parts (one form part for intake, review and vehicle edit)', () => {
    expect(src('pages/RegistrationIntakePage.vue')).toMatch(/<ResidenceFields v-if="residenceAsked"/)
    expect(src('pages/RegistrationReviewPage.vue')).toMatch(/<ResidenceReviewCard v-if="residenceInfo"/)
    expect(src('pages/VehicleMaintenancePage.vue')).toMatch(/<VehicleResidenceEditor/)
    expect(src('features/registrations/components/ResidenceReviewCard.vue')).toContain('<ResidenceFields')
    expect(src('features/vehicle-maintenance/components/VehicleResidenceEditor.vue')).toContain('<ResidenceFields')
  })
})
