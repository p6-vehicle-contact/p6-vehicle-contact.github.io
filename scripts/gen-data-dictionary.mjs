// ER diagram + data dictionary in Thai (owner 2026-12-23 "ทำ ER diagram and data dict"), generated so they cannot go stale:
//   schema/database.schema.json      the tables and columns (the ONE owner of the structure)
//   schema/data-dictionary.th.json   the Thai words and the relations; every table / column must have words, or this fails
//   node scripts/gen-data-dictionary.mjs [--check]   writes (or checks, CI) docs/generated/ER_DIAGRAM.md + DATA_DICTIONARY.md
import fs from 'node:fs';
import path from 'node:path';

const app = path.join(import.meta.dirname, '../apps/vehicle-contact'), outDir = path.join(app, 'docs/generated');
const read = p => fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
const schema = JSON.parse(read(path.join(app, 'schema/database.schema.json'))).tables;
const words = JSON.parse(read(path.join(app, 'schema/data-dictionary.th.json')));

export function problems(tables, w) {
  const out = [];
  const cols = t => (tables[t] ? tables[t].columns.map(c => c.name) : []);
  for (const t of Object.keys(tables)) {
    if (!w.tables[t]) { out.push('no words for table ' + t); continue; }
    for (const c of cols(t)) if (!w.tables[t].fields[c] && !w.common[c]) out.push(`no words for ${t}.${c}`);
    for (const c of Object.keys(w.tables[t].fields)) if (!cols(t).includes(c)) out.push(`words for a column that is gone: ${t}.${c}`);
  }
  for (const t of Object.keys(w.tables)) if (!tables[t]) out.push('words for a table that is gone: ' + t);
  for (const r of w.relations) if (!cols(r.child).includes(r.column) || !tables[r.parent]) out.push(`relation ${r.parent} -> ${r.child}.${r.column}`);
  return out;
}
const bad = problems(schema, words);
if (bad.length) { console.log('DATA_DICTIONARY: FAILED\n  ' + bad.join('\n  ') + '\n  → schema/data-dictionary.th.json'); process.exit(1); }

const names = Object.keys(words.tables), groups = [...new Set(names.map(t => words.tables[t].group))];
const fk = t => new Set(words.relations.filter(r => r.child === t).map(r => r.column));
const pk = t => schema[t].columns.find(c => c.key === 'primary')?.name;
const line = r => `  ${r.parent} ${r.optional ? '|o' : '||'}--o${r.one ? '|' : '{'} ${r.child} : "${r.label}"`;
const entity = t => `  ${t} {\n` + schema[t].columns.filter(c => c.key === 'primary' || fk(t).has(c.name))
  .map(c => `    string ${c.name} ${c.key === 'primary' ? (fk(t).has(c.name) ? 'PK, FK' : 'PK') : 'FK'}`).join('\n') + '\n  }';
const head = title => `# ${title}\n\n> สร้างจาก \`schema/database.schema.json\` และ \`schema/data-dictionary.th.json\` ด้วย \`scripts/gen-data-dictionary.mjs\` **ห้ามแก้ด้วยมือ** CI ตรวจว่าตรงกับโครงสร้างจริง\n\n`;

let er = head('ER diagram: ความสัมพันธ์ของข้อมูล') + 'เส้นแต่ละเส้นคือการอ้างรหัสข้ามตาราง ฐานข้อมูล (Firestore) ไม่บังคับให้เอง โค้ดเป็นผู้ตรวจ บันทึกการแก้ไขและสมุดงานระบบอ้างได้หลายตารางผ่าน `entity_id` จึงไม่มีเส้น รายละเอียดทุกช่องอยู่ใน [DATA_DICTIONARY.md](DATA_DICTIONARY.md)\n\n';
er += '## ภาพรวม\n\n```mermaid\nerDiagram\n' + words.relations.filter(r => r.parent !== r.child).map(line).join('\n') + '\n```\n\n';
for (const g of groups) {
  const mine = names.filter(t => words.tables[t].group === g), rel = words.relations.filter(r => mine.includes(r.child));
  er += `## ${g}\n\n` + mine.map(t => `- \`${t}\` ${words.tables[t].title}`).join('\n') + '\n\n```mermaid\nerDiagram\n' + mine.map(entity).join('\n') + (rel.length ? '\n' + rel.map(line).join('\n') : '') + '\n```\n\n';
}
er += '## รูปใน Google Drive\n\nรูปไม่ได้อยู่ในฐานข้อมูล แถวใน `vc_photo_staging` และ `vc_vehicle_photos` เก็บรหัสไฟล์ (`storage_ref`) ส่วน `vc_vehicles.photo_folder_id` เก็บรหัสโฟลเดอร์ของรถ\n';

let dd = head('Data dictionary: พจนานุกรมข้อมูล') + '- PK = รหัสประจำแถว, FK = อ้างถึงตารางอื่น\n- "จำกัด" = ข้อมูลบุคคลหรือความลับ แสดงเฉพาะผู้มีสิทธิ์\n\n## สรุปทุกตาราง\n\n| ตาราง | คืออะไร | เมื่อลบรถถาวร |\n|---|---|---|\n';
dd += names.map(t => `| [\`${t}\`](#${t}) | ${words.tables[t].title} | ${words.tables[t].onVehicleDelete} |`).join('\n') + '\n\n';
for (const g of groups) {
  dd += `## ${g}\n\n`;
  for (const t of names.filter(x => words.tables[x].group === g)) {
    const w = words.tables[t], target = c => words.relations.filter(r => r.child === t && r.column === c).map(r => `FK → \`${r.parent}.${pk(r.parent)}\``).join(', ');
    dd += `### ${t}\n\n${w.title}: ${w.what}\n\n| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |\n|---|---|---|---|---|\n`;
    dd += schema[t].columns.map(c => `| \`${c.name}\` | ${(w.fields[c.name] || words.common[c.name]).replace(/\|/g, '\\|')} | ${c.type.replace('-iso8601', '')} | ${[c.key === 'primary' ? 'PK' : '', target(c.name)].filter(Boolean).join(', ')} | ${c.classification === 'internal' ? '' : 'จำกัด'} |`).join('\n') + '\n\n';
  }
}
const files = {'ER_DIAGRAM.md': er, 'DATA_DICTIONARY.md': dd};
if (process.argv.includes('--check')) {
  const stale = Object.keys(files).filter(f => !fs.existsSync(path.join(outDir, f)) || read(path.join(outDir, f)) !== files[f]);
  if (stale.length) { console.log('DATA_DICTIONARY: STALE ' + stale.join(', ') + ' — run: node scripts/gen-data-dictionary.mjs'); process.exit(1); }
} else for (const [f, s] of Object.entries(files)) fs.writeFileSync(path.join(outDir, f), s);
console.log(`DATA_DICTIONARY: ${process.argv.includes('--check') ? 'PASSED' : 'written'}; ${names.length} tables, ${Object.values(schema).reduce((n, t) => n + t.columns.length, 0)} columns, ${words.relations.length} relations`);
