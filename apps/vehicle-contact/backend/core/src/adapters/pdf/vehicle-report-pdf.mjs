// The PDF of vehicles.report (owner 2026-12-13): A4 landscape in the shared report layout. One line per vehicle; the room /
// person columns are filled on the first line of each group.
import {thaiDateTime} from '../../lib/domain/policies/ActivityLabels.js';
import {finish, heading, openReport, pairs, paragraph, signatureSpace, table} from './report-layout.mjs';

const COLS = {
  ROOM: [['อาคาร / ห้อง', 40, 120], ['คัน', 166, 30, 'right'], ['ทะเบียน', 208, 130], ['ยี่ห้อ รุ่น สี', 342, 180], ['ผู้ที่ให้ติดต่อ', 526, 150],
    ['เบอร์โทร', 680, 80]],
  PERSON: [['ผู้ที่ให้ติดต่อ', 40, 150], ['เบอร์โทร', 194, 80], ['คัน', 278, 30, 'right'], ['ทะเบียน', 320, 130], ['ยี่ห้อ รุ่น สี', 454, 180],
    ['หน่วยงาน', 638, 164]],
};
const plateOf = v => `${v.plate} ${v.provinceName || v.province}`;
const carOf = v => [v.brand, v.model, v.color].filter(Boolean).join(' ');

function lines(m) {
  return m.rows.flatMap(r => r.vehicles.map((v, i) => (m.kind === 'ROOM'
    ? [i ? '' : `${r.building} ห้อง ${r.room}${r.over ? ' (เกิน)' : ''}`, i ? '' : String(r.count), plateOf(v), carOf(v), v.contactName, v.phone]
    : [i ? '' : r.name + (r.manyNames ? ' (หลายชื่อ)' : ''), i ? '' : r.phone || '-', i ? '' : String(r.count), plateOf(v), carOf(v), v.organization])));
}

// model: the vehicles.report answer + rows + maker → {bytes, pages}
export async function renderVehicleReport(m) {
  const report = openReport({title: `${m.title} ${m.reportId}`, subject: m.title, generatedAt: m.generatedAt}), {doc} = report;
  heading(doc, m.title);
  pairs(doc, [['เลขที่รายงาน', m.reportId], ['ผู้ออกรายงาน', `${m.maker.username}  (${m.maker.displayName || '-'})`],
    ['ออกรายงานเมื่อ', thaiDateTime(m.generatedAt)],
    ['จำนวน', `${m.rowCount.toLocaleString('en-US')} ${m.kind === 'ROOM' ? 'ห้อง' : 'คน'} · รถ ${m.vehicleCount.toLocaleString('en-US')} คัน`],
    ...(m.kind === 'ROOM' ? [['โควตา', `ห้องละไม่เกิน ${m.perRoom} คัน`]] : [])]);
  paragraph(doc, m.kind === 'ROOM' ? 'นับเฉพาะรถที่ใช้งานอยู่และระบุห้องพัก' : 'นับเฉพาะรถที่ใช้งานอยู่ "คน" หมายถึงเบอร์โทรของผู้ที่ให้ติดต่อหลัก ซึ่งอาจไม่ใช่เจ้าของรถ');
  await table(doc, COLS[m.kind], lines(m), line => line);
  const reasons = m.kind === 'ROOM' ? m.rows.filter(r => r.reason) : [];
  if (reasons.length) paragraph(doc, 'เหตุผลที่อนุมัติเกินจำนวน: ' + reasons.map(r => `${r.building} ห้อง ${r.room} — ${r.reason}`).join('; '));
  signatureSpace(doc);
  return finish(report, {json: {reportId: m.reportId, title: m.title, rows: m.rows}, jsonName: `${m.reportId}.json`, footer: `เลขที่รายงาน ${m.reportId}`});
}
