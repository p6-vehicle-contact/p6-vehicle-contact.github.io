import { describe, expect, it } from 'vitest'
import { columnName, xlsx, zip } from '../src/domain/export/xlsx.js'
import { reportSheet } from '../src/features/vehicle-reports/report-sheet.js'
import { thaiDay, toExpiry } from '../src/domain/vehicles/sticker-expiry.js'
import { createCoreVehicleReportRepository } from '../src/infrastructure/vehicles/core-vehicle-report-repository.js'

const car = (plate) => ({ vehicleId: plate, plate, province: '30', brand: 'TOYOTA', model: 'Vios', color: 'ขาว', contactName: '=HYPERLINK("x")', phone: '0812345678', organization: 'สภ.' })
const report = { kind: 'ROOM', title: 'รายงานรถตามห้องพัก', reportId: 'VRR-1', rowCount: 1, vehicleCount: 2,
  rows: [{ building: 'อาคาร 1', room: '101', count: 2, over: false, reason: '', vehicles: [car('กข1'), car('กข2')] }] }

describe('VRW vehicle report files (owner 2026-12-13)', () => {
  it('VRW-01 one Excel line per vehicle, the room repeated, the count a number', () => {
    const sheet = reportSheet(report, '13 ธ.ค.')
    expect(sheet.rows).toHaveLength(5)
    expect(sheet.rows[3].slice(0, 3)).toEqual(['อาคาร 1', '101', 2])
    expect(sheet.rows[4][1]).toBe('101')
  })
  it('VRW-02 the file is a ZIP; text stays text (a leading = is never a formula)', () => {
    const bytes = xlsx(reportSheet(report, '13 ธ.ค.'))
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 3, 4])
    const content = new TextDecoder().decode(bytes)
    expect(content).toContain('t="inlineStr"')
    expect(content).toContain('=HYPERLINK(&quot;x&quot;)')
    expect(content).not.toContain('<f>')
    expect([columnName(0), columnName(25), columnName(26), columnName(27)]).toEqual(['A', 'Z', 'AA', 'AB'])
    expect(zip([['a.txt', 'x']]).length).toBeGreaterThan(30)
  })
  it('VRW-03 only the filters in use are sent (the core refuses empty strings)', async () => {
    const sent = []
    const repo = createCoreVehicleReportRepository({ callOperation: async (op, payload) => { sent.push([op, payload]); return { data: { kind: payload.kind, rows: [] } } } })
    await repo.fetch({ kind: 'ROOM', q: '', buildingCode: '', organizationId: '', overOnly: false, minCount: 0 })
    await repo.fetch({ kind: 'PERSON', format: 'EXCEL', q: 'กข', organizationId: 'o1', minCount: 2 })
    expect(sent).toEqual([['vehicles.report', { kind: 'ROOM', format: 'VIEW' }], ['vehicles.report', { kind: 'PERSON', format: 'EXCEL', q: 'กข', organizationId: 'o1', minCount: 2 }]])
  })
})

describe('VRW sticker expiry (owner 2026-12-13)', () => {
  it('VRW-04 one line per vehicle with the end date and who to phone; a bad date is ignored', () => {
    const sheet = reportSheet({ kind: 'EXPIRY', title: 'x', reportId: 'VRE-1', rowCount: 1, rows: [{ validUntil: '2026-12-20', expired: false, name: 'ก', phone: '0812345678', organization: 'สภ.', vehicles: [car('กข9')] }] }, 'วันนี้')
    expect(sheet.rows[3].slice(0, 2)).toEqual(['2026-12-20', ''])
    expect(toExpiry({ validUntil: 'soon' })).toBeNull()
    expect(toExpiry({ validUntil: '2026-12-20', expired: true })).toEqual({ validUntil: '2026-12-20', expired: true, renewable: false })
    expect(thaiDay('2026-12-20')).toContain('2569')
  })
})
