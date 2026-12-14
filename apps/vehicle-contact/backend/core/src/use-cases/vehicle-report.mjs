// vehicles.report (owner 2026-12-13 "แต่ละห้องมีรถกี่คัน อะไรบ้าง / แต่ละคนมีรถกี่คัน อะไรบ้าง"): ACTIVE vehicles grouped by
// room, or by the primary contact's phone. The same rows answer the screen, the Excel file (built in the browser) and the
// PDF. Every time it is opened or downloaded one audit row is written. The whole-table reads are kept for a short while (free
// tier: a tab change or a download must not read every vehicle again), so a report can be up to DATA_KEEP_MS old; it says
// when its data was read (`dataAt`).
//   ROOM    one row per building + room that has a vehicle; `over` = more than N; `reason` = the last recorded override
//   EXPIRY  one row per vehicle whose sticker has expired or ends within 30 days, the soonest first (to phone them)
//   PERSON  one row per primary contact phone ("a person" = the phone, owner brief 2026-12-13); `manyNames` when the same
//           phone was given with different names; a vehicle without a phone is its own row
import {readResidence, residenceRead} from '../lib/domain/policies/ResidencePolicy.js';
import {MAX_LIMIT} from '../lib/infrastructure/persistence/firestore/FirestoreRules.js';
import {recordReport, reportIdOf} from './report-reading.mjs';
import {phoneText} from '../lib/domain/policies/PhonePolicy.js';
import {STICKER_EXPIRY_KEY, RENEW_WINDOW_DAYS, readStickerExpiry, stickerState, addDays, thaiDate} from '../lib/domain/policies/StickerExpiryPolicy.js';
import {PROVINCE_LIST} from './vehicle-search.mjs';

export const REPORT_KINDS = Object.freeze(['ROOM', 'PERSON', 'EXPIRY']);
export const REPORT_FORMATS = Object.freeze(['VIEW', 'EXCEL', 'PDF']);
export const KIND_TITLE = Object.freeze({ROOM: 'รายงานรถตามห้องพัก', PERSON: 'รายงานรถตามคนที่ให้ติดต่อ',
  EXPIRY: 'รายงานสติกเกอร์หมดอายุและใกล้หมดอายุ'});
const ID_PREFIX = {ROOM: 'VRR', PERSON: 'VRP', EXPIRY: 'VRE'};

export const DATA_KEEP_MS = 120000;
// per store object (one per server instance); a failed read is not kept
const kept = new WeakMap();
async function reading(store, name, at, read) {
  const mine = kept.get(store) || kept.set(store, new Map()).get(store);
  const hit = mine.get(name), age = hit ? Date.parse(at) - Date.parse(hit.at) : -1;
  if (age >= 0 && age < DATA_KEEP_MS) return hit;
  const fresh = {at, value: await read()};
  mine.set(name, fresh);
  return fresh;
}

const PROVINCES = new Map(PROVINCE_LIST);
const text = v => String(v == null ? '' : v);
const byThai = (a, b) => text(a).localeCompare(text(b), 'th', {numeric: true});

function filtersOf(p) {
  if (!REPORT_KINDS.includes(p.kind) || !REPORT_FORMATS.includes(p.format)) throw new Error('INVALID_REPORT');
  const q = text(p.q).trim().toLowerCase();
  if (q.length > 80) throw new Error('INVALID_REPORT');
  return {kind: p.kind, format: p.format, q, buildingCode: text(p.buildingCode), organizationId: text(p.organizationId),
    minCount: Number.isSafeInteger(p.minCount) && p.minCount > 1 ? p.minCount : 0, overOnly: p.overOnly === true};
}

// the last override reason per vehicle: "… reason=<text>" (room-quota.mjs overrideAudit)
function overrideReasons(rows) {
  const out = new Map();
  for (const r of rows || []) {
    const m = /reason=(.*)$/s.exec(text(r.redacted_summary));
    if (m) out.set(text(r.entity_id), m[1]);
  }
  return out;
}

function roomRows(vehicles, {buildings, perRoom, reasons}) {
  const rooms = new Map(), order = new Map(buildings.map((b, i) => [b.code, i])), label = new Map(buildings.map(b => [b.code, b.label]));
  for (const v of vehicles) {
    if (!v.buildingCode || !v.room) continue;
    const key = v.buildingCode + '|' + v.room;
    if (!rooms.has(key)) rooms.set(key, {buildingCode: v.buildingCode, building: label.get(v.buildingCode) || v.buildingCode, room: v.room, vehicles: []});
    rooms.get(key).vehicles.push(v);
  }
  return [...rooms.values()].map(r => {
    const over = r.vehicles.length > perRoom;
    const reason = over ? r.vehicles.map(v => reasons.get(v.vehicleId)).filter(Boolean).pop() || '' : '';
    return {...r, count: r.vehicles.length, limit: perRoom, over, reason};
  }).sort((a, b) => (order.get(a.buildingCode) ?? 999) - (order.get(b.buildingCode) ?? 999) || byThai(a.buildingCode, b.buildingCode) || byThai(a.room, b.room));
}

function personRows(vehicles) {
  const people = new Map();
  for (const v of vehicles) {
    const key = v.phone || 'vehicle:' + v.vehicleId;
    if (!people.has(key)) people.set(key, {phone: v.phone, names: new Set(), units: new Set(), vehicles: []});
    const p = people.get(key);
    if (v.contactName) p.names.add(v.contactName);
    if (v.organization) p.units.add(v.organization);
    p.vehicles.push(v);
  }
  return [...people.values()].map(p => ({phone: p.phone, name: [...p.names].sort(byThai)[0] || '', manyNames: p.names.size > 1,
    otherNames: [...p.names].sort(byThai).slice(1), organization: [...p.units].sort(byThai).join(', '), count: p.vehicles.length, vehicles: p.vehicles}))
    .sort((a, b) => b.count - a.count || byThai(a.name, b.name) || byThai(a.phone, b.phone));
}

// expired or ending within the renewal window, the soonest first
async function expiryRows(store, vehicles, at) {
  const [[settingRow], stickers] = await Promise.all([
    store.readMany([{kind: 'one', name: 'vc_settings', filter: {key: STICKER_EXPIRY_KEY}}]),
    reading(store, 'stickers', at, () => store.readMany([{kind: 'list', name: 'vc_qr_tokens'}]))]); // all, ACTIVE filtered here: no new index
  const [qrs] = stickers.value;
  const setting = readStickerExpiry(settingRow), active = new Map((qrs || []).filter(q => q.status === 'ACTIVE').map(q => [text(q.vehicle_id), q]));
  const limit = addDays(thaiDate(at), RENEW_WINDOW_DAYS);
  const truncated = (qrs || []).length >= MAX_LIMIT;
  const rows = vehicles.map(v => ({...stickerState(active.get(v.vehicleId), setting, at), v}))
    .filter(x => x.validUntil && x.validUntil <= limit)
    .map(({v, validUntil, expired}) => ({validUntil, expired, name: v.contactName, phone: v.phone, organization: v.organization,
      buildingCode: v.buildingCode, room: v.room, count: 1, vehicles: [v]}))
    .sort((a, b) => a.validUntil.localeCompare(b.validUntil) || byThai(a.vehicles[0].plate, b.vehicles[0].plate));
  return {rows, truncated, dataAt: stickers.at};
}

// one typed word matches the room, the plate, the contact's name or the phone of any vehicle in the row
const matches = (row, q) => [row.room, row.name, row.phone, ...row.vehicles.flatMap(v => [v.plate, v.contactName, v.phone])]
  .some(x => text(x).toLowerCase().replace(/[\s-]/g, '').includes(q.replace(/[\s-]/g, '')));

export async function vehiclesReport(p, actor, {store, id, now, reports}) {
  const f = filtersOf(p);
  if (f.format === 'PDF' && !reports) throw new Error('REPORTS_NOT_CONFIGURED');
  // only declared indexes (no new composite index): contacts are filtered here, colours are read one by one, the override
  // reasons only for the vehicles of over-full rooms (vc_change_audit by entity_id, as the vehicle history does)
  const [tables, [settingRow, maker]] = await Promise.all([
    reading(store, 'vehicles', now(), () => store.readMany([
      {kind: 'list', name: 'vc_vehicles', filter: {status: 'ACTIVE'}},
      {kind: 'list', name: 'vc_vehicle_contacts'},
      {kind: 'list', name: 'vc_organizations'}])),
    store.readMany([residenceRead, {kind: 'one', name: 'vc_users', filter: {user_id: actor.userId}}])]);
  const [vehicleRows, contactRows, orgRows] = tables.value;
  const setting = readResidence(settingRow);
  const orgs = new Map((orgRows || []).map(o => [text(o.organization_id), text(o.name)]));
  const colorCodes = [...new Set((vehicleRows || []).map(v => text(v.color)).filter(c => /^[A-Z0-9_]{1,40}$/.test(c)))];
  const colorRows = colorCodes.length ? await store.readMany(colorCodes.map(c => ({kind: 'one', name: 'vc_reference_values', filter: {reference_id: 'REF-COLOR-' + c}}))) : [];
  const colors = new Map(colorCodes.map((c, i) => [c, text(colorRows[i] && colorRows[i].label_th)]).filter(([, label]) => label));
  const primary = new Map();
  for (const c of contactRows || []) if (c.status === 'ACTIVE' && (c.is_primary === true || c.is_primary === 'true')) primary.set(text(c.vehicle_id), c);
  let vehicles = (vehicleRows || []).map(v => {
    const c = primary.get(text(v.vehicle_id)) || {};
    return {vehicleId: text(v.vehicle_id), plate: text(v.plate_normalized), province: text(v.province_code), provinceName: PROVINCES.get(text(v.province_code)) || text(v.province_code), brand: text(v.make), model: text(v.model),
      color: colors.get(text(v.color)) || text(v.color), organizationId: text(v.organization_id), organization: orgs.get(text(v.organization_id)) || '',
      buildingCode: text(v.building_code), room: text(v.room), contactName: text(c.display_name), phone: phoneText(c.phone_e164) || text(c.phone_e164)};
  });
  if (f.organizationId) vehicles = vehicles.filter(v => v.organizationId === f.organizationId);
  vehicles.sort((a, b) => byThai(a.plate, b.plate) || byThai(a.province, b.province));
  let reasons = new Map();
  if (f.kind === 'ROOM') {
    const inRoom = new Map();
    for (const v of vehicles) if (v.buildingCode && v.room) inRoom.set(v.buildingCode + '|' + v.room, [...(inRoom.get(v.buildingCode + '|' + v.room) || []), v.vehicleId]);
    const crowded = [...inRoom.values()].filter(ids => ids.length > setting.perRoom).flat().slice(0, 200);
    const trails = crowded.length ? await store.readMany(crowded.map(entity_id => ({kind: 'list', name: 'vc_change_audit', filter: {entity_id}}))) : [];
    reasons = overrideReasons(trails.flat().filter(r => r && r.action === 'ROOM_QUOTA_OVERRIDDEN'));
  }
  let rows = f.kind === 'ROOM' ? roomRows(vehicles, {buildings: setting.buildings, perRoom: setting.perRoom, reasons})
    : f.kind === 'PERSON' ? personRows(vehicles) : [];
  const expiring = f.kind === 'EXPIRY' ? await expiryRows(store, vehicles, now()) : null;
  if (expiring) rows = expiring.rows;
  if (f.kind === 'ROOM' && f.buildingCode) rows = rows.filter(r => r.buildingCode === f.buildingCode);
  if (f.kind === 'ROOM' && f.overOnly) rows = rows.filter(r => r.over);
  if (f.minCount) rows = rows.filter(r => r.count >= f.minCount);
  if (f.q) rows = rows.filter(r => matches(r, f.q));

  const generatedAt = now(), reportId = reportIdOf(ID_PREFIX[f.kind], generatedAt, id);
  const dataAt = expiring && expiring.dataAt < tables.at ? expiring.dataAt : tables.at;
  const result = {kind: f.kind, title: KIND_TITLE[f.kind], reportId, generatedAt, dataAt, rowCount: rows.length,
    vehicleCount: rows.reduce((n, r) => n + r.count, 0), truncated: (vehicleRows || []).length >= MAX_LIMIT || (contactRows || []).length >= MAX_LIMIT || Boolean(expiring && expiring.truncated), perRoom: setting.perRoom,
    buildings: setting.buildings.map(({code, label}) => ({code, label})),
    organizations: [...orgs].map(([organizationId, name]) => ({organizationId, name})).sort((a, b) => byThai(a.name, b.name))};
  const details = {reportId, title: result.title, kind: f.kind, format: f.format, rows: result.rowCount, vehicles: result.vehicleCount,
    buildingCode: f.buildingCode, organizationId: f.organizationId, overOnly: f.overOnly, minCount: f.minCount, searched: Boolean(f.q)};
  if (f.format === 'PDF') {
    const pdf = await reports.vehicleReport({...result, rows,
      maker: {username: text(maker && maker.username_normalized) || actor.userId, displayName: text(maker && maker.display_name)}});
    await recordReport(store, {action: 'VEHICLE_REPORT_EXPORTED', entityType: 'vehicle_report', actor, pdf, details: {...details, pages: pdf.pages}, id, at: generatedAt});
    return {...result, rows: [], sha256: pdf.sha256, pages: pdf.pages, size: pdf.size, fileName: `${reportId}.pdf`, contentType: 'application/pdf', pdfBase64: pdf.base64};
  }
  await store.writeMany([{op: 'insert', table: 'vc_change_audit', data: {audit_id: id(), actor_id: actor.userId, entity_type: 'vehicle_report',
    entity_id: f.kind, action: f.format === 'EXCEL' ? 'VEHICLE_REPORT_EXPORTED' : 'VEHICLE_REPORT_VIEWED', redacted_summary: JSON.stringify(details),
    correlation_id: id().slice(0, 16), created_at: generatedAt}}]);
  return {...result, rows};
}
