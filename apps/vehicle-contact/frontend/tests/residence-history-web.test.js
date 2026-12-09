// VC-ADR-095 PR 2 (web side): the room in the applicant / phone history and the MANY_ROOMS badge. The core decides the
// badge; the web app reads the room fields safely and shows them in plain Thai.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BADGES } from '../../backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js'
import { badgeText, roomLabel } from '../src/domain/review/applicant-history.js'
import { mapApplicantHistory } from '../src/infrastructure/registrations/core-applicant-history-repository.js'

const src = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8')
const B1 = (room) => ({ buildingCode: 'B1', room, buildingLabel: 'อาคาร 1' })
const base = { subject: { kind: 'REGISTRATION', name: 'ก', phone: '0812345678', ...B1('1102') }, badges: [], vehicles: [], requests: [], stickers: [], changes: [], names: [], watch: {} }

describe('VC-ADR-095 PR 2 rooms in the history', () => {
  it('RQ-W-09 the answer keeps the room fields and the rooms list, drops what is not a room', () => {
    const h = mapApplicantHistory({ ...base,
      vehicles: [{ vehicleId: 'v1', plate: 'กก1', status: 'ACTIVE', ...B1('1101'), extra: 'x' }],
      requests: [{ requestId: 'r1', status: 'PENDING_APPROVAL', ...B1('1102') }],
      rooms: [{ ...B1('1101'), plates: ['กก1', 3], asked: false }, { ...B1('1102'), plates: [], asked: true }, { buildingCode: 'B1', room: '' }, 'bad'] })
    expect([h.subject.buildingCode, h.subject.room, h.subject.buildingLabel]).toEqual(['B1', '1102', 'อาคาร 1'])
    expect(h.vehicles[0]).toMatchObject(B1('1101'))
    expect(h.vehicles[0].extra).toBeUndefined()
    expect(h.requests[0].room).toBe('1102')
    expect(h.rooms).toEqual([{ ...B1('1101'), plates: ['กก1'], asked: false }, { ...B1('1102'), plates: [], asked: true }])
  })

  it('RQ-W-10 an older answer without rooms still reads (empty rooms, empty room fields)', () => {
    const h = mapApplicantHistory({ ...base, subject: { kind: 'PHONE', phone: '0812345678' } })
    expect(h.rooms).toEqual([])
    expect([h.subject.buildingCode, h.subject.room]).toEqual(['', ''])
  })

  it('RQ-W-11 plain Thai: the room label and the MANY_ROOMS badge; every core badge has a text', () => {
    expect(roomLabel(B1('1101'))).toBe('อาคาร 1 ห้อง 1101')
    expect(roomLabel({ buildingCode: 'B9', room: '5', buildingLabel: '' })).toBe('B9 ห้อง 5')
    expect(roomLabel({ room: '' })).toBe('')
    expect(badgeText({ code: 'MANY_ROOMS', count: 2 })).toContain('มีรถอยู่ 2 ห้องพัก')
    for (const [code] of BADGES) expect(badgeText({ code, count: 1 }, {})).not.toBe(code)
  })

  it('RQ-W-12 the panel: rooms line, room columns only when someone has a room, no " · —" without a name', () => {
    const panel = src('features/registrations/components/ApplicantHistoryPanel.vue')
    expect(panel).toContain('data-applicant-rooms')
    expect(panel).toMatch(/<th v-if="withRooms">ห้องพัก<\/th>/)
    expect(panel).toMatch(/<th v-if="withRooms">ห้องที่ขอ<\/th>/)
    expect(panel).not.toContain("h.subject.name || '—'")
  })
})
