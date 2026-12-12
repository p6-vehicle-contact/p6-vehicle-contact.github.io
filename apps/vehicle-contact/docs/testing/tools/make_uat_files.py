"""Builds one UAT workbook per role into docs/testing/uat/ from the tester guide + P6VC_TEST_TRACKING.xlsx + uat_cases_extra.py.
Run:  python docs/testing/tools/make_uat_files.py        (from apps/vehicle-contact)
Rerunning overwrites the files, so run it before testers start, never after they have entered results."""
import json, re, sys
from pathlib import Path
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import FormulaRule

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from uat_names import NAMES, UC_NAMES
from uat_cases_extra import EXTRA, PRE, RISK, ROLE_FILES, TITLES

APP = HERE.parent.parent.parent
OUT = APP / 'docs' / 'testing' / 'uat'
OUT.mkdir(exist_ok=True)
catalog = {c['id']: c for c in json.loads((APP / 'docs/use-cases/catalog.json').read_text(encoding='utf-8'))['cases']}
master = load_workbook(APP / 'docs/testing/P6VC_TEST_TRACKING.xlsx')['UAT']

def pretty(s):
    return re.sub(r'`([^`]*)`', r'\1', re.sub(r'\*\*([^*]+)\*\*', r'「\1」', s or ''))

def steps_of(do):
    parts = [p.strip() for p in re.split(r' → |\sแล้ว\s|\sจากนั้น\s', pretty(do)) if p.strip()]
    return '\n'.join(f'{i}) {p}' for i, p in enumerate(parts, 1))

def title_of(do):
    first = re.split(r' → |\sแล้ว\s', pretty(do))[0]
    return first[:60]

def functions_of(ucs):
    names = []
    for uc in re.findall(r'UC-[A-Z]+-\d+', ucs):
        for op in catalog.get(uc, {}).get('ops', []):
            n = NAMES.get(op)
            if n and n not in names:
                names.append(n)
    return ', '.join(names)

guide = {}  # step id -> (do, see) as written in the tester guide, with the bold UI labels kept
for line in (APP / 'docs/TESTER_STEPS_TH.md').read_text(encoding='utf-8').splitlines():
    m = re.match(r'^\| (\d+\.\d+) \|(.*)\|\s*$', line)
    if m:
        cells = [c.strip() for c in m.group(2).split('|')]
        guide[m.group(1)] = (cells[-2], cells[-1])

cases = {}  # id -> dict
for row in master.iter_rows(min_row=2, values_only=True):
    if not row[0]:
        continue
    cid = row[0][2:]
    if cid in EXTRA:
        continue
    do, see = guide.get(cid, (row[3], row[4]))
    cases[cid] = dict(role=row[1], ucs=row[2], title=TITLES.get(cid) or title_of(do), steps=steps_of(do), expect=pretty(see),
                      pri=row[5], rehearse=row[6] or '', rnote=row[7] or '')
for cid, (role, ucs, pri, title, steps, expect) in EXTRA.items():
    prev = next((r for r in master.iter_rows(min_row=2, values_only=True) if r[0] == 'U-' + cid), None)
    cases[cid] = dict(role=role, ucs=ucs, title=title, expect=pretty(expect), pri=pri,
                      steps='\n'.join(f'{i}) {pretty(s)}' for i, s in enumerate(steps, 1)),
                      rehearse=(prev[6] if prev else 'ยังไม่ได้ซ้อม') or '', rnote=(prev[7] if prev else '') or '')
# guide rows that lose their 'tester 1' wording: keep as written, testers use their own row of the data table

HEAD = PatternFill('solid', fgColor='1F2A4A')
WHITE = Font(bold=True, color='FFFFFF')
THIN = Side(style='thin', color='BBBBBB')
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)

def style(ws, widths, center=(), height=None):
    for c in ws[1]:
        c.fill, c.font = HEAD, WHITE
    for i, w in enumerate(widths, 1):
        ws.column_dimensions[ws.cell(1, i).column_letter].width = w
    for row in ws.iter_rows():
        for c in row:
            c.border = BOX
            c.alignment = Alignment(wrap_text=True, vertical='top', horizontal='center' if c.column in center else None)
    ws.freeze_panes = 'C2'
    ws.auto_filter.ref = ws.dimensions

def intro(ws, role, code, who, device, account, count):
    rows = [
        ('บทบาท', role), ('ใครทำ', who), ('อุปกรณ์', device), ('บัญชีที่ใช้', account),
        ('จำนวนข้อ', f'{count} ข้อ (ประมาณ {max(10, count * 4)} นาที)'),
        ('เว็บ', 'https://p6-vehicle-contact.github.io/'),
        ('กติกา', '1) ใช้ข้อมูลสมมติเท่านั้น ห้ามใช้ชื่อ เบอร์ ทะเบียน หรือรูปของคนจริง\n'
                  '2) รูปถ่ายใช้ของเล่นหรือกระดาษเขียนทะเบียน ห้ามถ่ายหน้าคน ต้องถ่ายแนวตั้ง\n'
                  '3) ทำตามลำดับรหัส ข้อที่มี "ก่อนเริ่มต้องมี" ต้องทำข้อนั้นก่อน\n'
                  '4) รหัสผ่านชั่วคราวผู้ดูแลจะแจกให้ทางไลน์ ห้ามเขียนลงไฟล์นี้'),
        ('วิธีบันทึกผล', 'แท็บ "สคริปต์และผล" กรอกคอลัมน์สีเหลือง: ผล (เลือกจากรายการ) ผู้ทดสอบ วันที่ เครื่อง และบันทึก\n'
                         'ผล: ผ่าน = ทำได้และเห็นตามที่เขียน / ไม่ผ่าน = เห็นต่างจากที่เขียน / ติดขัด = ทำไม่ได้หรืองง / ข้าม = ไม่ได้ทำ (บอกเหตุผล)'),
        ('ถ้าไม่ผ่าน', 'ถ่ายภาพหน้าจอ จดว่าทำถึงข้อไหน แล้วเพิ่มบรรทัดในแท็บ "ปัญหา" ใส่รหัสปัญหาในช่อง "รหัสปัญหา" ของข้อนั้น'),
        ('ปัญหาที่รู้อยู่แล้ว (ไม่ต้องแจ้งซ้ำ)', 'ทีมรู้แล้วและจะแก้ภายหลัง ไม่ถือว่า "ไม่ผ่าน":\n'
                  '- หน้า "เกี่ยวกับระบบ" มีคำเทคนิค (API, audit, เซสชัน)\n'
                  '- ข้อความรองบางจุดตัวเล็ก\n'
                  '- ข้อความภาษาอังกฤษของเบราว์เซอร์ตอนกรอกวันที่ในฟอร์มแคมเปญ (Value must be ...)\n'
                  '- ข้อความหลังขอสติกเกอร์/ขอแก้ไข มีเลขคำขอยาว 64 หลัก\n'
                  '- ตาราง Audit แสดงรหัสยาวและรหัสการกระทำเป็นภาษาอังกฤษ\n'
                  '- ค้นยี่ห้อด้วยภาษาไทยไม่ได้ ให้พิมพ์ภาษาอังกฤษ เช่น toyota\n'
                  '- แคมเปญแสดง "เปิดรับอยู่" แม้สวิตช์รับคำขอจากประชาชนปิดอยู่\n'
                  '- ผู้ที่ถูกระงับบัญชีเห็นข้อความ "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง" (ตั้งใจ)\n'
                  'ถ้าเจอเรื่องอื่น หรือเรื่องเหล่านี้ทำให้ทำต่อไม่ได้ ให้แจ้งในแท็บ "ปัญหา"'),
        ('ข้อควรรู้', 'ถ้าขึ้น "ลองหลายครั้งเกินไป" ไม่ใช่ระบบเสีย ให้รอ 1 ชั่วโมง หรือเปลี่ยนไปใช้เน็ตมือถือ'),
    ]
    if role == 'ผู้ดูแลระบบ':
        rows.append(('ห้ามทำ', 'ข้อ U-S.* (สำรอง กู้ ลบ เตรียมระบบ) ลบหรือเขียนทับข้อมูลทั้งระบบ ห้ามทำจนกว่าเจ้าของระบบสั่ง ทำเฉพาะก่อนเปิดใช้จริง'))
    for r in rows:
        ws.append(list(r))
    ws.column_dimensions['A'].width = 18
    ws.column_dimensions['B'].width = 95
    for row in ws.iter_rows():
        row[0].font = Font(bold=True)
        for c in row:
            c.alignment = Alignment(wrap_text=True, vertical='top')
    if role in ('ประชาชน', 'เจ้าของรถ', 'ผู้อนุมัติ', 'เจ้าหน้าที่ค้นหา'):
        ws.append([])
        ws.append(['ข้อมูลที่ใช้', 'ทุกคนใช้เลขของตัวเอง ห้ามซ้ำกัน (หนึ่งห้องมีรถได้ไม่เกิน 2 คัน)'])
        ws.append(['ผู้ทดสอบ', 'เบอร์โทร | ทะเบียนคันแรก | คันที่ใช้ข้อ 2.6 | คันที่ใช้ข้อ 7.1 | คันที่ใช้ข้อ A.10 | เลขห้อง'])
        for n in range(2, 8):
            ws.append([f'คนที่ {n}', f'08-0000-000{n} | ทส 900{n} | ทส 910{n} | ทส 920{n} | ทส 930{n} | 90{n}'])
        ws.append(['หมายเหตุ', 'คนที่ 1 ถูกใช้ไปแล้วโดยการซ้อม ให้เริ่มที่คนที่ 2 ยี่ห้อพิมพ์ภาษาอังกฤษ เช่น toyota แล้วแตะชื่อในรายการ'])
        for row in ws.iter_rows(min_row=11):
            for c in row:
                c.alignment = Alignment(wrap_text=True, vertical='top')

def build(role, code, who, device, account):
    ids = [i for i, c in cases.items() if c['role'] == role]
    order = lambda i: [int(x) if x.isdigit() else x for x in re.split(r'[.]', i)]
    ids.sort(key=lambda i: (i[0].isalpha(), [int(p) if p.isdigit() else 0 for p in i.split('.')], i[0]))
    wb = Workbook()
    ws0 = wb.active
    ws0.title = 'อ่านก่อน'
    intro(ws0, role, code, who, device, account, len(ids))
    ws = wb.create_sheet('สคริปต์และผล')
    head = ['รหัส', 'ความสำคัญ', 'เรื่องที่ทดสอบ', 'ก่อนเริ่มต้องมี', 'ขั้นตอนละเอียด', 'ผลที่ต้องเห็น', 'ความเสี่ยง',
            'Use case', 'ฟังก์ชันที่เกี่ยวข้อง', 'ผล UAT', 'ผู้ทดสอบ', 'วันที่', 'เครื่อง / เบราว์เซอร์', 'รหัสปัญหา', 'บันทึก / ภาพหน้าจอ',
            'ผลซ้อมอัตโนมัติ', 'หมายเหตุจากการซ้อม']
    ws.append(head)
    for i in ids:
        c = cases[i]
        ws.append(['U-' + i, c['pri'], c['title'], PRE.get(i, ''), c['steps'], c['expect'], RISK.get(i, ''),
                   c['ucs'], functions_of(c['ucs']), 'ยังไม่ทำ', '', '', '', '', '', c['rehearse'], c['rnote']])
    style(ws, [9, 9, 30, 26, 62, 38, 16, 16, 30, 12, 12, 11, 16, 11, 24, 18, 40], center=(1, 2))
    n = ws.max_row
    dv = DataValidation(type='list', formula1='"ยังไม่ทำ,ผ่าน,ไม่ผ่าน,ติดขัด,ข้าม"', allow_blank=False)
    ws.add_data_validation(dv)
    dv.add(f'J2:J{n}')
    for col in 'JKLMNO':
        for r in range(2, n + 1):
            ws[f'{col}{r}'].fill = PatternFill('solid', fgColor='FFF9DB')
    for word, color in (('ผ่าน', 'C6EFCE'), ('ไม่ผ่าน', 'FFC7CE'), ('ติดขัด', 'FFEB9C')):
        ws.conditional_formatting.add(f'J2:J{n}', FormulaRule(formula=[f'$J2="{word}"'], fill=PatternFill('solid', bgColor=color)))
    prefix = {'ประชาชน': 'PUB', 'เจ้าของรถ': 'OWN', 'เจ้าหน้าที่ค้นหา': 'STF', 'ผู้อนุมัติ': 'REG', 'ผู้ดูแลระบบ': 'ADM', 'งานลบข้อมูล': 'WRK'}[role]
    bug = wb.create_sheet('ปัญหา')
    bug.append(['รหัสปัญหา', 'ข้อ UAT', 'ทำอะไรแล้วเห็นอะไร', 'ควรเป็นอย่างไร', 'ความรุนแรง', 'ผู้แจ้ง', 'วันที่'])
    for k in range(1, 16):
        bug.append([f'{prefix}-{k:02d}', '', '', '', '', '', ''])
    for r in bug.iter_rows():
        for c in r:
            c.border = BOX
            c.alignment = Alignment(wrap_text=True, vertical='top')
    for c in bug[1]:
        c.fill, c.font = HEAD, WHITE
    for col, w in zip('ABCDEFG', (11, 10, 50, 40, 12, 14, 11)):
        bug.column_dimensions[col].width = w
    dv2 = DataValidation(type='list', formula1='"สูง (ใช้งานไม่ได้),กลาง (ใช้ได้แต่ยาก),ต่ำ (ข้อความหรือหน้าตา)"', allow_blank=True)
    bug.add_data_validation(dv2)
    dv2.add('E2:E16')
    for w in wb:
        w.page_setup.orientation = 'landscape'
        w.sheet_properties.pageSetUpPr.fitToPage = True
        w.page_setup.fitToHeight = 0
    path = OUT / f'UAT_{code}.xlsx'
    wb.save(path)
    return path.name, len(ids)

for role, code, who, device, account in ROLE_FILES:
    print(build(role, code, who, device, account))
print('cases', len(cases))
