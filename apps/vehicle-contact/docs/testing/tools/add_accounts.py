"""Adds the sheet "บัญชีทดสอบ" (test usernames + the shared test password) to the per-role UAT workbooks in docs/testing/uat/.
The password is NOT in this repo: pass it in the environment, e.g.
    P6VC_UAT_PASSWORD='...' python docs/testing/tools/add_accounts.py        (from apps/vehicle-contact)
The repo is public, so the workbooks that hold the password are git-ignored (see .gitignore: docs/testing/uat/*.xlsx)."""
import os, sys
from pathlib import Path
from openpyxl import load_workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side

pw = os.environ.get('P6VC_UAT_PASSWORD')
if not pw:
    sys.exit('set P6VC_UAT_PASSWORD first')
UAT = Path(__file__).resolve().parent.parent / 'uat'

# file prefix -> (note, [(username, role in the system, status, how to get it)])
ACCOUNTS = {
 'UAT_01': ('ประชาชนไม่ต้องมีบัญชี ใช้ลิงก์หรือ QR ของแคมเปญ', []),
 'UAT_02': ('เจ้าของรถไม่มีบัญชีล่วงหน้า ต้องยื่นคำขอและให้ผู้อนุมัติอนุมัติก่อน แล้วเปิดใช้บัญชีเอง (ข้อ U-3.2)',
            [('เบอร์มือถือที่กรอกในคำขอ เช่น 0800000002', 'เจ้าของรถ', 'ตั้งเองตอนเปิดใช้บัญชี', 'ใช้รหัสผ่านทดสอบข้างล่างได้ (อย่างน้อย 12 ตัว) พิมพ์ชื่อผู้ใช้มีขีดหรือไม่มีก็ได้')]),
 'UAT_03': ('ผู้ดูแลระบบสร้างบัญชีเหล่านี้ให้ที่เมนู ผู้ใช้และสิทธิ์ (บัญชีใหม่เป็นเจ้าหน้าที่ค้นหาข้อมูลอยู่แล้ว)',
            [('uat_staff1', 'เจ้าหน้าที่ค้นหา', 'ต้องสร้าง', 'ผู้ดูแลสร้าง'), ('uat_staff2', 'เจ้าหน้าที่ค้นหา', 'ต้องสร้าง', 'ผู้ดูแลสร้าง'),
             ('tester1', 'เจ้าหน้าที่ค้นหา + ผู้ตรวจสอบการลงทะเบียน', 'มีแล้วบนเว็บจริง', 'ใช้ทดสอบเมนูของเจ้าหน้าที่ได้เช่นกัน')]),
 'UAT_04': ('ผู้ดูแลระบบสร้างบัญชีและให้สิทธิ์ ผู้ตรวจสอบการลงทะเบียน (ข้อ ก5, ก6 ในคู่มือ)',
            [('tester1', 'เจ้าหน้าที่ค้นหา + ผู้ตรวจสอบการลงทะเบียน', 'มีแล้วบนเว็บจริง', 'เข้าครั้งแรกระบบบังคับเปลี่ยนรหัสผ่าน'),
             ('uat_reg2', 'ผู้ตรวจสอบการลงทะเบียน', 'ต้องสร้าง', 'ผู้ดูแลสร้างและให้สิทธิ์')]),
 'UAT_05': ('ใช้บัญชีผู้ดูแลระบบของหน่วยเอง รหัสผ่านของบัญชีผู้ดูแลไม่บันทึกในไฟล์นี้ (ข้อ U-S.* ทำเมื่อเจ้าของระบบสั่งเท่านั้น)',
            [('บัญชีผู้ดูแลระบบของท่าน', 'ผู้ดูแลระบบ', 'มีแล้ว', 'ขอจากเจ้าของระบบ')]),
 'UAT_06': ('ผู้ดูแลระบบสร้างบัญชีนี้และให้เฉพาะบทบาท ผู้ปฏิบัติงานด้านการเก็บรักษาข้อมูล',
            [('uat_worker1', 'ผู้ปฏิบัติงานด้านการเก็บรักษาข้อมูล', 'ต้องสร้าง', 'ผู้ดูแลสร้างและเปลี่ยนบทบาท')]),
}
HEAD = PatternFill('solid', fgColor='1F2A4A')
BOX = Border(*(Side(style='thin', color='BBBBBB'),) * 4)
OLD = '4) รหัสผ่านชั่วคราวผู้ดูแลจะแจกให้ทางไลน์ ห้ามเขียนลงไฟล์นี้'
NEW = '4) ชื่อผู้ใช้และรหัสผ่านทดสอบอยู่ในแท็บ "บัญชีทดสอบ" ใช้เฉพาะช่วงทดสอบ ห้ามส่งต่อ ห้ามนำไปใช้ที่อื่น'

for path in sorted(UAT.glob('UAT_0*.xlsx')):
    note, rows = ACCOUNTS[path.name[:6]]
    wb = load_workbook(path)
    if 'บัญชีทดสอบ' in wb.sheetnames:
        del wb['บัญชีทดสอบ']
    for row in wb['อ่านก่อน'].iter_rows():
        for c in row:
            if isinstance(c.value, str) and OLD in c.value:
                c.value = c.value.replace(OLD, NEW)
    ws = wb.create_sheet('บัญชีทดสอบ', 1)
    ws.append(['ชื่อผู้ใช้', 'บทบาท', 'รหัสผ่านทดสอบ', 'สถานะ', 'หมายเหตุ'])
    for user, role, status, how in rows:
        ws.append([user, role, pw, status, how])
    if not rows:
        ws.append(['—', '—', '—', '—', note])
    else:
        ws.append([])
        ws.append(['หมายเหตุ', note])
    ws.append(['ข้อควรระวัง', 'ใช้เฉพาะช่วงทดสอบ เว็บเปิดอยู่บนอินเทอร์เน็ต เมื่อทดสอบจบผู้ดูแลต้องระงับหรือเปลี่ยนรหัสบัญชีเหล่านี้ทันที'])
    for c in ws[1]:
        c.fill, c.font = HEAD, Font(bold=True, color='FFFFFF')
    for col, w in zip('ABCDE', (34, 38, 26, 22, 60)):
        ws.column_dimensions[col].width = w
    for r in ws.iter_rows():
        for c in r:
            c.alignment = Alignment(wrap_text=True, vertical='top')
            if c.value is not None:
                c.border = BOX
    tmp = path.with_suffix('.tmp')
    wb.save(tmp)
    os.replace(tmp, path)
    print(path.name, len(rows), 'accounts')
