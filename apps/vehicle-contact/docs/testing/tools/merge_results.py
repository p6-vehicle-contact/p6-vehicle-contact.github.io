"""Writes automated-run results (results.json files) into the rehearsal columns of docs/testing/P6VC_TEST_TRACKING.xlsx (sheet UAT).
Then rebuild the role workbooks:  make_uat_files.py  ->  add_accounts.py  (see README_TOOLS.md).
Usage: python merge_results.py <label like '12 ธ.ค. จำลอง'> <results.json> [<results.json> ...]"""
import json, os, sys
from pathlib import Path
from openpyxl import load_workbook

label = sys.argv[1]
results = {}
for f in sys.argv[2:]:
    for r in json.loads(Path(f).read_text(encoding='utf-8')):
        results['U-' + str(r['id'])] = r
path = Path(__file__).resolve().parent.parent / 'P6VC_TEST_TRACKING.xlsx'
wb = load_workbook(path)
ws = wb['UAT']
WORD = {'PASS': 'ผ่าน', 'FAIL': 'ไม่ผ่าน', 'BLOCKED': 'ทำไม่ได้'}
sys.path.insert(0, str(Path(__file__).resolve().parent))
from uat_cases_extra import EXTRA
known = {row[0].value for row in ws.iter_rows(min_row=2)}
for key in results:
    cid = key[2:]
    if key not in known and cid in EXTRA:   # a case added after the workbook was first built (e.g. U-W.*)
        role, ucs, pri, title, steps, expect = EXTRA[cid]
        ws.append([key, role, ucs, title, expect, pri, '', ''])
done = 0
for row in ws.iter_rows(min_row=2):
    r = results.get(row[0].value)
    if not r:
        continue
    prev = str(row[6].value or '')
    keep_live = prev.startswith('ผ่าน (เว็บจริง') and r['result'] != 'FAIL'
    row[6].value = prev if keep_live else f'{WORD[r["result"]]} ({label})'
    lines = [f'[{label}] {r.get("evidence", "")}']
    if r.get('usability'):
        lines.append('ใช้ยาก: ' + r['usability'])
    if r.get('scriptFix'):
        lines.append('แก้สคริปต์แล้ว: ' + r['scriptFix'])
    row[7].value = '\n'.join(lines)
    done += 1
tmp = path.with_suffix('.tmp')
wb.save(tmp)
os.replace(tmp, path)
print('updated', done, 'of', len(results))
