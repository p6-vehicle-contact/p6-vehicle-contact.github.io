// VC-ADR-100: how often the nightly job backs up — the words on the settings page, the dashboard and the health page.
import { describe, expect, it, vi } from 'vitest'
import { nightlyRunNotice, toNightlyRun } from '../src/domain/settings/nightly-run.js'
import { toBackupSchedule } from '../src/domain/settings/backup-schedule.js'
import { describeCheck } from '../src/features/system-health/health-text.js'
import { createCoreSystemSettingsRepository } from '../src/infrastructure/settings/core-system-settings-repository.js'

const NIGHT = '2026-12-24T20:30:00.000Z', BACKUP = '2026-12-22T02:20:00.000Z'
const run = (more) => ({ lastAt: NIGHT, status: 'PASS', backupComplete: true, backupCode: '', late: false, backupFrequency: 'WEEKLY', backupSkipped: 'NOT_DUE', lastBackupAt: BACKUP, ...more })
const notice = (more) => nightlyRunNotice(toNightlyRun(run(more)))

describe('backup schedule', () => {
  it('BSW-01 weekly between two backups is fine and shows the real backup time; off and just-switched-on are warnings', () => {
    expect(notice()).toMatchObject({ level: 'ok' })
    expect(notice().detail).toContain('สัปดาห์ละครั้ง')
    expect(notice().detail).toContain(new Date(BACKUP).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }))
    expect(notice({ backupFrequency: 'OFF', backupSkipped: 'OFF', backupComplete: false }).title).toContain('ปิดการสำรอง')
    expect(notice({ backupSkipped: 'OFF', backupComplete: false })).toMatchObject({ level: 'warning', title: 'เปิดการสำรองข้อมูลอัตโนมัติแล้ว' })
    expect(notice({ backupFrequency: 'OFF', late: true }).level).toBe('error')
    expect(notice({ backupSkipped: '', backupComplete: false, backupCode: 'BACKUP_READ_CAP', status: 'PARTIAL' }).detail).toContain('BACKUP_READ_CAP')
  })
  it('BSW-02 the health page: the time of the backup, not of the night; off is said plainly; a stopped job wins', () => {
    const lines = (more, level = 'OK') => describeCheck({ id: 'backup', level, ...run(more) }, (v) => v)
    expect(lines().lines).toEqual([`สำรองครั้งล่าสุด ${BACKUP} สำเร็จครบ`, 'ตั้งไว้สัปดาห์ละครั้ง'])
    expect(lines({ backupFrequency: 'OFF' }, 'WARN').lines[0]).toBe('ปิดการสำรองอัตโนมัติอยู่')
    expect(lines({ backupFrequency: 'OFF', late: true }, 'FAIL').todo).toContain('งานกลางคืนหยุด')
  })
  it('BSW-03 an older backend hides the card; saving sends only the frequency', async () => {
    expect(toBackupSchedule(undefined)).toBeNull()
    expect(toBackupSchedule({ frequency: 'MONTHLY' })).toBeNull()
    const callOperation = vi.fn(async () => ({ data: { idle_timeout_minutes: 30, retention_days: null, backup_schedule: { frequency: 'OFF' } }, requestId: 'r' }))
    const { settings } = await createCoreSystemSettingsRepository({ callOperation }).updateBackupSchedule({ value: { frequency: 'OFF', extra: 1 } })
    expect(settings.backupSchedule).toEqual({ frequency: 'OFF' })
    expect(callOperation.mock.calls[0][1]).toEqual({ values: { backup_schedule: { frequency: 'OFF' } } })
  })
})
