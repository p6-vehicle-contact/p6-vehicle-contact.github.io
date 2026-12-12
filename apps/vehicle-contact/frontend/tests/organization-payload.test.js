import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { organizationPayload } from '../src/features/organizations/organization-payload.js'

describe('ORG-PAYLOAD renaming an organization does not send an empty parent', () => {
  const root = { organizationId: 'o1', name: 'หน่วยงาน', parentId: '' }
  const child = { organizationId: 'o2', name: 'หน่วยย่อย', parentId: 'o1' }
  it('ORG-PAYLOAD-01 a rename of a unit with no parent sends no parentId', () => {
    expect(organizationPayload({ name: ' ชื่อใหม่ ', parentId: '' }, root)).toEqual({ organizationId: 'o1', name: 'ชื่อใหม่' })
  })
  it('ORG-PAYLOAD-02 a rename of a unit with a parent keeps the parent out of the request', () => {
    expect(organizationPayload({ name: 'ชื่อใหม่', parentId: 'o1' }, child)).toEqual({ organizationId: 'o2', name: 'ชื่อใหม่' })
  })
  it('ORG-PAYLOAD-03 choosing another parent sends it', () => {
    expect(organizationPayload({ name: 'หน่วยย่อย', parentId: 'o9' }, child).parentId).toBe('o9')
  })
  it('ORG-PAYLOAD-04 a new unit sends its name and parent as typed', () => {
    expect(organizationPayload({ name: 'ใหม่', parentId: '' }, null)).toEqual({ name: 'ใหม่', parentId: '' })
  })
  it('ORG-PAYLOAD-05 the form uses it', () => {
    const vue = readFileSync(new URL('../src/features/organizations/components/OrganizationForm.vue', import.meta.url), 'utf8')
    expect(vue).toContain('organizationPayload(form, props.organization)')
  })
})
