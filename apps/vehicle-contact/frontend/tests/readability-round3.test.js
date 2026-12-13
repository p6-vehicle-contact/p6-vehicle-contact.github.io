import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { roleHint } from '../src/domain/identity/role-presentation.js'
import { applyReadableText, wantsReadableText } from '../src/application/ui/readable-text.js'

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('RD3 readability round 3 (UAT B-30..B-35, owner 2026-12-12)', () => {
  it('RD3-01 About: the owner does not see the technical versions; no audit / Google Drive / session jargon', () => {
    const about = read('src/pages/AboutPage.vue')
    expect(about).toContain("roles.value.every((role) => role === 'OWNER')")
    expect(about).toContain('...(isOwnerOnly.value ? [] : [')
    for (const jargon of ['(audit)', 'Google Drive', 'รุ่น API', 'ตรวจเซสชัน']) expect(about).not.toContain(jargon)
  })
  it('RD3-02 the retention worker gets one plain line; role codes are not printed', () => {
    expect(roleHint(['RETENTION_WORKER'])).toContain('ลบข้อมูลที่ผ่านการอนุมัติแล้ว')
    expect(roleHint(['STAFF'])).toBe('')
    expect(roleHint(['RETENTION_WORKER', 'STAFF'])).toBe('')
    expect(read('src/components/page/OperationalContextStrip.vue')).not.toContain('รหัสบทบาท')
    expect(read('src/views/DashboardView.vue')).not.toContain(':title="roles[index]"')
  })
  it('RD3-03 the campaign form shows only Thai messages (novalidate + its own checks)', () => {
    const form = read('src/features/campaigns/components/CampaignCreateForm.vue')
    expect(form).toContain('<form class="grid gap-4" novalidate')
    expect(form).toContain('เวลาเริ่มต้นต้องไม่เป็นเวลาที่ผ่านมาแล้ว')
    expect(form).toContain('จำนวนคำขอสูงสุดต้องเป็นเลขตั้งแต่ 1 ถึง 100,000')
  })
  it('RD3-04 public pages and an owner-only account get the 16px class; staff do not', () => {
    expect(wantsReadableText({ meta: { public: true } }, [])).toBe(true)
    expect(wantsReadableText({ meta: {} }, ['OWNER'])).toBe(true)
    expect(wantsReadableText({ meta: {} }, ['OWNER', 'STAFF'])).toBe(false)
    expect(wantsReadableText({ meta: {} }, ['SYSTEM_ADMIN'])).toBe(false)
    const root = { classList: { on: false, toggle(name, on) { this.on = on; this.name = name } } }
    applyReadableText(true, root)
    expect([root.classList.name, root.classList.on]).toEqual(['p6-readable', true])
    expect(read('src/styles-touch.css')).toContain('.p6-readable .text-sm')
  })
  it('RD3-05 the owner never reads the 64-digit request number', () => {
    const page = read('src/pages/MyVehiclesPage.vue')
    expect(page).toContain('ส่งคำขอแล้ว รอผู้ตรวจสอบอนุมัติ')
    expect(page).toContain('ส่งคำขอสติกเกอร์ใหม่แล้ว รอหน่วยตรวจสอบ')
    expect(page).not.toContain('ส่งคำขอแล้ว เลขที่')
    expect(page).not.toContain('ส่งคำขอสติกเกอร์ใหม่แล้ว เลขที่')
  })
})

describe('RD3-06 the campaign link says why it does not work (B-26 / B-33)', () => {
  it('each reason has its own Thai sentence, and the intake page uses them', () => {
    const page = read('src/pages/RegistrationIntakePage.vue')
    expect(page).toContain('publicFormErrors')
    const errors = read('src/domain/registrations/campaign-link-errors.js')
    for (const code of ['CAMPAIGN_REVOKED', 'CAMPAIGN_NOT_STARTED', 'CAMPAIGN_ENDED', 'CAMPAIGN_FULL', 'CAMPAIGN_INVALID']) expect(errors).toContain(code)
    expect(errors).toContain('ถูกยกเลิกแล้ว')
  })
  it('RD3-07 the vehicle history has a Thai label for every action and a "by" column', () => {
    const tabs = read('src/features/vehicle-search/components/VehicleDetailTabs.vue')
    expect(tabs).toContain('<th>โดย</th>')
    expect(tabs).toContain('entry.actorName')
    const labels = read('src/domain/vehicles/history-labels.js')
    for (const code of ['QR_REPLACED', 'RESIDENCE_UPDATED', 'VEHICLE_RETIRED_BY_OWNER', 'DELETION_APPROVED']) expect(labels).toContain(code)
    expect(labels).not.toContain("'บันทึกการเปลี่ยนแปลง'")
  })
})

describe('RD3-08 the 16px class follows every change of page or account, not only the first', () => {
  it('the watcher hands applyReadableText one argument (its second one is the document element, not the old value)', async () => {
    const { nextTick, ref, watch } = await import('vue')
    expect(read('src/App.vue')).toContain('(on) => applyReadableText(on), { immediate: true }')
    const root = { classList: { on: null, toggle(name, on) { this.on = on } } }
    const wanted = ref(true)
    watch(wanted, (on) => applyReadableText(on, root), { immediate: true })
    wanted.value = false
    await nextTick()
    expect(root.classList.on).toBe(false)
  })
})

describe('RD3-09 the public request form says how many cars a room may register (owner 2026-12-13)', () => {
  it('shows the rule only, on the public form only', () => {
    const fields = read('src/features/registrations/components/ResidenceFields.vue')
    expect(fields).toContain('ห้องหนึ่งลงได้ {{ quota }} คัน หากเกิน เจ้าหน้าที่จะพิจารณาเป็นกรณี')
    expect(fields).toContain('v-if="quota > 0"')
    expect(read('src/pages/RegistrationIntakePage.vue')).toContain(':quota="isPublic ? residenceSetting.perRoom : 0"')
  })
})
