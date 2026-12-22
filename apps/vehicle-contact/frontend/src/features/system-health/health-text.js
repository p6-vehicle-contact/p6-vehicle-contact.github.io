// The plain-Thai words of each health check: what was seen, and what to do when it is not OK.
export const LEVELS = Object.freeze({
  OK: { label: 'ปกติ', badge: 'badge-success', alert: 'alert-success', headline: 'ระบบทำงานปกติ' },
  WARN: { label: 'ควรดู', badge: 'badge-warning', alert: 'alert-warning', headline: 'มีเรื่องที่ควรดู' },
  FAIL: { label: 'มีปัญหา', badge: 'badge-error', alert: 'alert-error', headline: 'ระบบมีปัญหา' },
})
export const levelView = (level) => LEVELS[level] || LEVELS.FAIL

const seconds = (ms) => `${(ms / 1000).toFixed(1)} วินาที`
const onOff = (value) => (value ? 'เปิด' : 'ปิด')
const MAINTENANCE = { OFF: 'ไม่ได้ปิดปรับปรุง', SCHEDULED: 'ตั้งเวลาปิดปรับปรุงไว้', ACTIVE: 'กำลังปิดปรับปรุง' }
const UNREADABLE = { lines: ['ตรวจหัวข้อนี้ไม่ได้'], todo: 'กดตรวจอีกครั้ง ถ้ายังไม่ได้ ให้แจ้งผู้ดูแลเทคนิค' }

const DESCRIBE = {
  database: (c) => ({ lines: [`อ่านฐานข้อมูลได้ ใช้เวลา ${seconds(c.ms)}`], todo: c.level === 'OK' ? '' : 'ฐานข้อมูลตอบช้า ลองตรวจอีกครั้งในอีกสักครู่' }),
  photos: (c) => ({
    lines: [c.sampled ? `ติดต่อ Google Drive ได้ พบรูปล่าสุด ${c.found} จาก ${c.sampled} รูป` : 'ติดต่อตัวเชื่อมรูปได้ ยังไม่มีรูปในระบบให้ตรวจ'],
    todo: c.level === 'OK' ? '' : 'รูปรถล่าสุดเปิดจาก Google Drive ไม่ได้ ให้แจ้งผู้ดูแลเทคนิคตรวจสิทธิ์ของ Drive และดูว่ามีใครย้ายหรือลบรูป',
  }),
  backup: (c, at) => {
    if (!c.lastAt) return { lines: ['ยังไม่เคยมีการสำรองข้อมูลอัตโนมัติ'], todo: 'ให้แจ้งผู้ดูแลเทคนิค' }
    // VC-ADR-100: weekly by default; an admin may switch it off. The job itself runs every night
    if (c.backupFrequency === 'OFF' && !c.late) {
      return { lines: ['ปิดการสำรองอัตโนมัติอยู่', c.lastBackupAt ? `สำรองอัตโนมัติครั้งล่าสุด ${at(c.lastBackupAt)}` : 'ยังไม่เคยสำรองอัตโนมัติ',
        ...(c.status !== 'PASS' ? ['งานล้างข้อมูลกลางคืนทำไม่ครบ'] : [])],
      todo: 'ถ้าข้อมูลเสียหายจะกู้ได้แค่จากชุดที่มีอยู่ เปิดได้ที่ตั้งค่าระบบ แท็บ "ข้อมูลระบบ"' }
    }
    if (c.backupSkipped === 'OFF' && !c.late) return { lines: ['เปิดการสำรองอัตโนมัติแล้ว ยังไม่ถึงรอบแรก'], todo: 'รอรอบกลางคืนถัดไป หรือกดสำรองข้อมูลตอนนี้ที่หน้าตั้งค่าระบบ' }
    const lines = [`สำรองครั้งล่าสุด ${at((c.backupComplete && c.lastBackupAt) || c.lastAt)} ${c.backupComplete ? 'สำเร็จครบ' : 'ทำไม่ครบ'}`]
    if (c.backupFrequency === 'WEEKLY') lines.push('ตั้งไว้สัปดาห์ละครั้ง')
    // the night also does clean-up work: the data can be safe while that part failed
    if (c.backupComplete && c.status !== 'PASS') lines.push('งานล้างข้อมูลกลางคืนทำไม่ครบ')
    const todo = c.level === 'FAIL' ? 'งานกลางคืนหยุด ให้แจ้งผู้ดูแลเทคนิค'
      : c.level === 'OK' ? '' : c.backupComplete ? 'ข้อมูลสำรองครบแล้ว ให้แจ้งผู้ดูแลเทคนิคดูงานล้างข้อมูล'
        : 'สำรองข้อมูลตอนนี้ที่หน้าตั้งค่าระบบ และแจ้งผู้ดูแลเทคนิค คำเตือนนี้หายเมื่อรอบกลางคืนถัดไปสำเร็จ'
    return { lines, todo }
  },
  stuck: (c) => ({
    lines: [`รายการที่ทำค้างกลางทาง ${c.operations} รายการ`, `การลบข้อมูลที่ไม่สำเร็จ ${c.deletions} รายการ`],
    todo: c.level === 'OK' ? '' : 'ให้แจ้งผู้ดูแลเทคนิค ห้ามกดทำรายการเดิมซ้ำ',
  }),
  queue: (c) => ({
    lines: [`คำขอลงทะเบียนรออนุมัติ ${c.registrations} รายการ`, `คำขอแก้ไขรออนุมัติ ${c.changes} รายการ`, ...(c.registrations + c.changes ? [`เก่าที่สุดรอมาแล้ว ${c.oldestDays} วัน`] : [])],
    todo: c.level === 'OK' ? '' : 'มีคำขอรอนาน ให้แจ้งเจ้าหน้าที่ตรวจสอบ',
  }),
  switches: (c) => ({
    lines: [MAINTENANCE[c.maintenance] || c.maintenance, `สมัครด้วยตนเองผ่านลิงก์: ${onOff(c.publicRegistration)}`,
      `ตัวกันบอท (CAPTCHA): ${onOff(c.captcha)}`, `อายุสติกเกอร์: ${c.stickerDays ? `${c.stickerDays} วัน` : 'ไม่กำหนด'}`],
    todo: c.level === 'OK' ? '' : 'ช่วงปิดปรับปรุง คนที่ไม่ใช่ผู้ดูแลระบบจะใช้งานไม่ได้ ยกเลิกได้ที่หน้าตั้งค่าระบบ',
  }),
}

export const TITLES = Object.freeze({
  database: 'เซิร์ฟเวอร์และฐานข้อมูล', photos: 'รูปภาพ (Google Drive)', backup: 'สำรองข้อมูล',
  stuck: 'งานที่สะดุด', queue: 'งานที่รอคน', switches: 'สวิตช์สำคัญ',
})

export function describeCheck(check, formatTime = (value) => value) {
  const say = DESCRIBE[check.id]
  return { id: check.id, level: check.level, title: TITLES[check.id] || check.id, ...(check.unreadable || !say ? UNREADABLE : say(check, formatTime)) }
}
