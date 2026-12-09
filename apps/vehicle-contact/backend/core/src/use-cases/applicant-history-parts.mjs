// VC-ADR-092 PR 4: the pure parts of registrations.applicantHistory — the counts behind the badges and the rows shown.
// No reads, no writes: applicant-history.mjs reads, this file shapes.
const DAY = 86400000;
const parse = text => { try { return JSON.parse(text || '{}') || {}; } catch { return {}; } };
const ms = iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) ? t : NaN; };
const NEW_STICKER_REASONS = new Set(['LOST', 'DAMAGED', 'STOLEN', 'OTHER']); // a replacement, not the first sticker
const ENDED_BY = Object.freeze({VEHICLE_RETIRED_BY_OWNER: 'OWNER', VEHICLE_CANCELLED: 'STAFF'});
const nameKey = n => String(n || '').trim().replace(/\s+/g, ' ');

// when / by whom a vehicle that is no longer ACTIVE ended: its newest cancel / retire audit row, else its last update
function endOf(vehicle, audit) {
  if (vehicle.status === 'ACTIVE') return {endedAt: '', endedBy: ''};
  const row = (audit || []).find(r => ENDED_BY[r.action]);
  return {endedAt: String(row ? row.created_at : vehicle.updated_at || ''),
    endedBy: row ? ENDED_BY[row.action] : vehicle.retired_by_owner === true ? 'OWNER' : 'STAFF'};
}
const heldDays = (vehicle, end, nowMs) => {
  const from = ms(vehicle.created_at), to = end.endedAt ? ms(end.endedAt) : nowMs;
  return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, Math.floor((to - from) / DAY)) : null;
};

// VC-ADR-095 PR 2: a building + room → what a screen shows ({} when none); labels = building code → name
export const roomOf = (r, labels) => (r && r.building_code && r.room
  ? {buildingCode: String(r.building_code), room: String(r.room), buildingLabel: labels.get(String(r.building_code)) || String(r.building_code)}
  : {buildingCode: '', room: '', buildingLabel: ''});
// the rooms he is in: his ACTIVE vehicles grouped by room, plus the room this request asks for (asked: true)
export function roomsOf(mine, asked, labels) {
  const out = new Map();
  for (const {vehicle: v} of mine) {
    if (v.status !== 'ACTIVE' || !v.building_code || !v.room) continue;
    const k = v.building_code + '|' + v.room;
    if (!out.has(k)) out.set(k, {...roomOf(v, labels), plates: [], asked: false});
    out.get(k).plates.push(String(v.plate_normalized || ''));
  }
  if (asked) {
    const k = asked.building_code + '|' + asked.room;
    if (out.has(k)) out.get(k).asked = true; else out.set(k, {...roomOf(asked, labels), plates: [], asked: true});
  }
  return [...out.values()];
}

export function applicantFacts({subject, mine, samePlate, reqs, contactsOfPhone, changeRows, ownerId, watch, nowMs, rooms = []}) {
  const since = nowMs - watch.windowMonths * 30 * DAY, inWindow = iso => ms(iso) >= since;
  const mineIds = new Set(mine.map(x => String(x.vehicle.vehicle_id)));
  const others = samePlate.filter(v => !mineIds.has(String(v.vehicle_id)));
  const ends = mine.map(x => ({x, end: endOf(x.vehicle, x.audit)}));
  const names = [...new Set([subject.name, ...reqs.map(r => parse(r.application_json).contactName), ...contactsOfPhone.map(c => c.display_name)]
    .map(nameKey).filter(Boolean))];
  const subjectQrs = (mine.find(x => String(x.vehicle.vehicle_id) === subject.vehicleId) || {qrs: []}).qrs;
  const phoneChanges = mine.reduce((n, x) => n + x.audit.filter(r => r.action === 'CONTACT_UPDATED' && inWindow(r.created_at)).length, 0)
    + changeRows.filter(c => c.status === 'APPROVED' && inWindow(c.reviewed_at) && parse(c.proposed_delta).contactPhone !== undefined).length;
  return {
    stolen: [...mine.map(x => x.vehicle), ...samePlate].filter(v => v.stolen_reported_at).length,
    plateHeldByOther: others.filter(v => v.status === 'ACTIVE').length,
    plateByOther: others.length,
    plateReusedSoon: others.filter(v => v.status !== 'ACTIVE' && ms(v.updated_at) >= nowMs - watch.plateReuseDays * DAY).length,
    stickerRepeat: mine.reduce((n, x) => n + x.qrs.filter(q => NEW_STICKER_REASONS.has(q.reason) && inWindow(q.issued_at)).length, 0)
      + changeRows.filter(c => c.request_type === 'STICKER' && c.status !== 'APPROVED' && inWindow(c.submitted_at)).length,
    endedInWindow: ends.filter(e => e.end.endedAt && inWindow(e.end.endedAt)).length,
    rejectedInWindow: reqs.filter(r => r.status === 'REJECTED' && inWindow(r.reviewed_at || r.submitted_at)).length,
    active: mine.filter(x => x.vehicle.status === 'ACTIVE').length,
    names: names.length, nameList: names.slice(0, 10),
    accounts: new Set([ownerId, ...mine.map(x => x.vehicle.owner_user_id)].map(x => String(x || '')).filter(Boolean)).size,
    phoneChanges,
    quickRetire: ends.filter(e => e.end.endedAt && heldDays(e.x.vehicle, e.end, nowMs) !== null && heldDays(e.x.vehicle, e.end, nowMs) < watch.quickRetireDays).length,
    stickerNumber: subjectQrs.length,
    rooms: rooms.length,
  };
}

export function vehicleView({vehicle: v, qrs, audit}, nowMs, labels = new Map()) {
  const end = endOf(v, audit);
  return {vehicleId: String(v.vehicle_id), plate: String(v.plate_normalized || ''), provinceCode: String(v.province_code || ''),
    status: String(v.status || ''), registeredAt: String(v.created_at || ''), endedAt: end.endedAt, endedBy: end.endedBy,
    heldDays: heldDays(v, end, nowMs), retireReason: String(v.retire_reason || ''), stolenReportedAt: String(v.stolen_reported_at || ''),
    stickers: qrs.length, printState: String(v.qr_print_state || ''), ...roomOf(v, labels)};
}
export const stickerView = (q, v) => ({vehicleId: String(q.vehicle_id), plate: String(v.plate_normalized || ''), status: String(q.status || ''),
  issuedAt: String(q.issued_at || ''), reason: String(q.reason || ''), revokedAt: String(q.revoked_at || ''), revokeReason: String(q.revoke_reason || ''),
  revokedByOwner: q.status === 'REVOKED' && String(q.revoked_by || '') === String(v.owner_user_id || '\u0000')});
export function requestView(r, nameOf, labels = new Map()) {
  const app = parse(r.application_json);
  const asked = app.residence_building && app.residence_room ? {building_code: app.residence_building, room: app.residence_room} : null;
  return {requestId: String(r.request_id), submittedAt: String(r.submitted_at || ''), status: String(r.status || ''),
    reviewedAt: String(r.reviewed_at || ''), reviewedBy: nameOf.get(String(r.reviewed_by || '')) || '', reviewReason: String(r.review_reason || ''),
    plate: String(app.plate_normalized || ''), provinceCode: String(app.province_code || ''), vehicleId: String(r.vehicle_id || ''), ...roomOf(asked, labels)};
}
export function changeView(c, v, nameOf) {
  const delta = parse(c.proposed_delta), sticker = c.request_type === 'STICKER';
  return {requestId: String(c.change_id), type: sticker ? 'STICKER' : 'CHANGE', vehicleId: String(c.vehicle_id || ''),
    plate: String(v && v.plate_normalized || ''), submittedAt: String(c.submitted_at || ''), status: String(c.status || ''),
    reviewedAt: String(c.reviewed_at || ''), reviewedBy: nameOf.get(String(c.reviewed_by || '')) || '', reviewReason: String(c.review_reason || ''),
    reason: sticker ? String(delta.reason || '') : '', fields: sticker ? [] : Object.keys(delta)};
}
