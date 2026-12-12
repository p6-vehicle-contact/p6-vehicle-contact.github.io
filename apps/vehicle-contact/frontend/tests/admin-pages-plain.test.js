import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { TABLE_LABELS } from '../src/domain/settings/system-lifecycle.js'
import { menuCatalog } from '../src/domain/navigation/menu-catalog.js'

const src = (path) => readFileSync(new URL(`../src/${path}`, import.meta.url), 'utf8')

describe('ADMIN-PLAIN the admin pages explain themselves (UAT 2026-12-12, B-24, B-25, B-27)', () => {
  it('ADMIN-PLAIN-01 the create-account dialog says the new account is a search officer and roles are added', () => {
    const dialog = src('features/user-administration/components/UserCreateDialog.vue')
    expect(dialog).toContain('data-new-account-role')
    expect(dialog).toContain('เจ้าหน้าที่ค้นหาข้อมูล')
    expect(dialog).toContain('เพิ่มจากบทบาทเดิม')
  })
  it('ADMIN-PLAIN-02 every table the reset counts has a Thai name', () => {
    for (const table of ['vc_rate_limits', 'vc_room_guards', 'vc_photo_staging', 'vc_operation_journal']) expect(TABLE_LABELS[table]).toMatch(/[ก-๙]/)
    expect(TABLE_LABELS.vc_operation_journal).not.toMatch(/journal/i)
  })
  it('ADMIN-PLAIN-03 the organizations menu does not promise management to people who can only view', () => {
    const item = menuCatalog.find((x) => x.id === 'organizations')
    expect(item.description).toContain('ดู')
    expect(item.description).toContain('เฉพาะผู้ดูแลระบบ')
  })
})
