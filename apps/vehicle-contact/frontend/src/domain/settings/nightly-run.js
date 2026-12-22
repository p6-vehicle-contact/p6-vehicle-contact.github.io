// VC-ADR-089 M2 (owner 2026-12-04 "ระบบควร maintenance less เพราะระบบราชการมักไม่มีคนที่เชี่ยวชาญด้านระบบ"): when the
// nightly job (backup + cleanups) last ran. The server decides "late" (its clock, its rule); the screen only words it.
import { isBackupFrequency } from './backup-schedule.js'

const STATUSES = new Set(['NEVER', 'PASS', 'PARTIAL'])

// server value → view; anything else (older backend) → null, so nothing is shown
export function toNightlyRun(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !STATUSES.has(value.status)) return null
  return Object.freeze({
    lastAt: typeof value.lastAt === 'string' ? value.lastAt : '',
    status: value.status,
    backupComplete: value.backupComplete === true,
    backupCode: typeof value.backupCode === 'string' ? value.backupCode.slice(0, 60) : '',
    late: value.late === true,
    // VC-ADR-100 (backend >= 0.9.153; '' before that = the job backed up every night)
    backupFrequency: isBackupFrequency(value.backupFrequency) ? value.backupFrequency : '',
    backupSkipped: value.backupSkipped === 'OFF' || value.backupSkipped === 'NOT_DUE' ? value.backupSkipped : '',
    lastBackupAt: typeof value.lastBackupAt === 'string' ? value.lastBackupAt : '',
  })
}

// view → {level, title, detail}: 'error' = the job stopped, 'warning' = it ran but something failed, 'ok'
export function nightlyRunNotice(run) {
  if (!run) return null
  const thai = (at) => (at ? new Date(at).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '')
  const when = thai(run.lastAt), backupWhen = thai(run.lastBackupAt)
  if (run.late) {
    return {
      level: 'error',
      title: run.lastAt ? 'งานสำรองข้อมูลกลางคืนหยุดทำงาน' : 'ยังไม่พบการทำงานของงานสำรองข้อมูลกลางคืน',
      detail: (run.lastAt ? `ทำงานครั้งล่าสุดเมื่อ ${when} (เกิน 2 วัน)` : 'ระบบยังไม่เคยบันทึกการทำงานกลางคืน')
        + ' — แจ้งผู้ดูแลเทคนิคตามคู่มือ "เมื่องานกลางคืนหยุด"',
    }
  }
  if (run.backupFrequency === 'OFF') {
    return {
      level: 'warning',
      title: 'ปิดการสำรองข้อมูลอัตโนมัติอยู่',
      detail: `${backupWhen ? `สำรองอัตโนมัติครั้งล่าสุดเมื่อ ${backupWhen}` : 'ยังไม่เคยสำรองอัตโนมัติ'} — ถ้าข้อมูลเสียหายจะกู้ได้แค่จากชุดที่มีอยู่ เปิดได้ที่ตั้งค่าระบบ แท็บ "ข้อมูลระบบ"`
        + (run.status !== 'PASS' ? ' และงานล้างข้อมูลครั้งล่าสุดทำไม่ครบ' : ''),
    }
  }
  if (run.backupSkipped === 'OFF') {
    return { level: 'warning', title: 'เปิดการสำรองข้อมูลอัตโนมัติแล้ว', detail: 'ระบบจะเริ่มสำรองในรอบกลางคืนถัดไป' }
  }
  if (run.status !== 'PASS' || !run.backupComplete) {
    return {
      level: 'warning',
      title: 'งานกลางคืนครั้งล่าสุดทำไม่ครบ',
      detail: `ทำงานเมื่อ ${when}${run.backupComplete ? '' : ' — สำรองข้อมูลไม่สมบูรณ์'}${run.backupCode ? ` (รหัส ${run.backupCode})` : ''}; ระบบจะลองใหม่คืนนี้`,
    }
  }
  if (run.backupFrequency === 'WEEKLY') {
    return { level: 'ok', title: 'งานกลางคืนทำงานปกติ', detail: `ทำงานครั้งล่าสุดเมื่อ ${when} · สำรองข้อมูลสัปดาห์ละครั้ง ครั้งล่าสุดเมื่อ ${backupWhen}` }
  }
  return { level: 'ok', title: 'งานกลางคืนทำงานปกติ', detail: `สำรองข้อมูลและล้างข้อมูลครั้งล่าสุดเมื่อ ${when}` }
}
