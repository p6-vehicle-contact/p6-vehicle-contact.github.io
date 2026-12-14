// สุขภาพระบบ (owner 2026-12-13): the words of each check, the repository's envelope guard.
import { describe, it, expect, vi } from 'vitest'
import { describeCheck, levelView } from '../src/features/system-health/health-text.js'
import { createCoreSystemHealthRepository } from '../src/infrastructure/settings/core-system-health-repository.js'

describe('system health words', () => {
  it('SHW-01 an OK check asks nothing; a bad one says what to do', () => {
    expect(describeCheck({ id: 'database', level: 'OK', ms: 420 })).toMatchObject({ title: 'เซิร์ฟเวอร์และฐานข้อมูล', todo: '', lines: ['อ่านฐานข้อมูลได้ ใช้เวลา 0.4 วินาที'] })
    expect(describeCheck({ id: 'backup', level: 'FAIL', lastAt: '', status: 'NEVER' }).todo).toContain('แจ้งผู้ดูแลเทคนิค')
    expect(describeCheck({ id: 'stuck', level: 'WARN', operations: 1, deletions: 0 }).todo).toContain('ห้ามกด')
    expect(describeCheck({ id: 'queue', level: 'OK', registrations: 0, changes: 0, oldestDays: 0 }).lines).toHaveLength(2)
  })
  it('SHW-04 a safe backup with failed clean-up is not told as a failed backup', () => {
    const card = describeCheck({ id: 'backup', level: 'WARN', lastAt: 'x', status: 'PARTIAL', backupComplete: true })
    expect(card.lines[0]).toContain('สำเร็จครบ')
    expect(card.todo).toContain('ข้อมูลสำรองครบแล้ว')
  })
  it('SHW-02 an unreadable or unknown part is told, never shown as fine', () => {
    expect(describeCheck({ id: 'photos', level: 'FAIL', unreadable: true }).lines).toEqual(['ตรวจหัวข้อนี้ไม่ได้'])
    expect(levelView('???').label).toBe('มีปัญหา')
  })
  it('SHW-03 the repository refuses an answer without checks', async () => {
    const callOperation = vi.fn().mockResolvedValue({ data: {} })
    await expect(createCoreSystemHealthRepository({ callOperation }).check()).rejects.toMatchObject({ code: 'INVALID_ENVELOPE' })
    expect(callOperation).toHaveBeenCalledWith('system.healthCheck', {}, { timeoutMs: 60_000 })
  })
})
