// VC-ADR-092 PR 4: registrations.applicantHistory {requestId} — what the approver sees about the person behind a request
// (owner 2026-12-05: "ระบบจึงต้องแสดงประวัติที่จำเป็น เพื่อประกอบการพิจารณา"; 2026-12-07 "ข้อ 1 เพิ่มตามเสนอ").
// requestId = a registration request or a change / sticker request (the change queue). The applicant is found three ways:
// his phone (the request's contact phone), the vehicles that carry that phone, and the owner account of that phone.
// Read only, in four read rounds, capped (READ_CAP rows a list); one audit row APPLICANT_HISTORY_VIEWED.
// Answer: the subject, his vehicles, his requests, the stickers of his vehicles, his change requests, the warning badges
// (ApplicantWatchPolicy, thresholds = the applicant_watch setting) and the thresholds used. The badges only inform.
import {thaiPhone} from '../lib/domain/policies/PhonePolicy.js';
import {APPLICANT_WATCH_KEY, readApplicantWatch, badgesOf} from '../lib/domain/policies/ApplicantWatchPolicy.js';
import {residenceRead, readResidence} from '../lib/domain/policies/ResidencePolicy.js';
import {applicantFacts, vehicleView, stickerView, requestView, changeView, roomsOf, roomOf} from './applicant-history-parts.mjs';

export const READ_CAP = 200;
export const VEHICLE_CAP = 50;
const parse = text => { try { return JSON.parse(text || '{}') || {}; } catch { return {}; } };

export async function registrationsApplicantHistory(p, a, {store, now, id}) {
  const requestId = typeof p.requestId === 'string' ? p.requestId.trim() : '';
  if (!requestId || requestId.length > 200) throw new Error('INVALID_REQUEST_ID');
  // round 1: the request (either kind) + the thresholds
  const [registration, change, setting] = await store.readMany([
    {kind: 'one', name: 'vc_registration_requests', filter: {request_id: requestId}},
    {kind: 'one', name: 'vc_change_requests', filter: {change_id: requestId}},
    {kind: 'one', name: 'vc_settings', filter: {key: APPLICANT_WATCH_KEY}}]);
  if (!registration && !change) throw new Error('NOT_FOUND');
  const watch = readApplicantWatch(setting);
  let subject;
  if (registration) {
    const app = parse(registration.application_json);
    subject = {kind: 'REGISTRATION', requestId, vehicleId: String(registration.vehicle_id || ''), name: String(app.contactName || ''),
      phone: thaiPhone(registration.contact_phone || app.contactPhone) || '', plate: String(app.plate_normalized || ''), provinceCode: String(app.province_code || ''),
      residence: app.residence_building && app.residence_room ? {building_code: String(app.residence_building), room: String(app.residence_room)} : null}; // VC-ADR-095 PR 2
  } else {
    const [vehicle, contacts] = await store.readMany([
      {kind: 'one', name: 'vc_vehicles', filter: {vehicle_id: String(change.vehicle_id)}},
      {kind: 'list', name: 'vc_vehicle_contacts', filter: {vehicle_id: String(change.vehicle_id)}}]);
    const primary = (contacts || []).find(c => c.status === 'ACTIVE' && (c.is_primary === true || c.is_primary === 'true')) || {};
    subject = {kind: change.request_type === 'STICKER' ? 'STICKER' : 'CHANGE', requestId, vehicleId: String(change.vehicle_id || ''),
      name: String(primary.display_name || ''), phone: thaiPhone(primary.phone || primary.phone_e164) || '',
      plate: String(vehicle && vehicle.plate_normalized || ''), provinceCode: String(vehicle && vehicle.province_code || '')};
  }
  return historyOf(subject, watch, {store, now, id},
    {actor: a.userId, entityType: 'registration', entityId: requestId, action: 'APPLICANT_HISTORY_VIEWED'});
}

// rounds 2–4 + the answer, for a subject {kind, requestId, vehicleId, name, phone, plate, provinceCode}; also used by
// audit.phoneHistory (VC-ADR-094: the system admin starts from a phone, no request, no plate). One audit row per call.
export async function historyOf(subject, watch, {store, now, id}, audit) {
  const requestId = subject.requestId;
  // round 2: by phone (requests, contacts, the owner account) and by plate (every vehicle of this plate); the building names
  const ph = subject.phone;
  const [requests, phoneContacts, account, samePlate, residenceRow] = await store.readMany([
    ph ? {kind: 'newest', name: 'vc_registration_requests', filter: {contact_phone: ph}, limit: READ_CAP} : {kind: 'none'},
    ph ? {kind: 'newest', name: 'vc_vehicle_contacts', filter: {phone: ph}, limit: READ_CAP} : {kind: 'none'},
    ph ? {kind: 'one', name: 'vc_users', filter: {username_normalized: ph}} : {kind: 'none'},
    subject.plate ? {kind: 'list', name: 'vc_vehicles', filter: {plate_normalized: subject.plate, province_code: subject.provinceCode}, limit: VEHICLE_CAP} : {kind: 'none'}, residenceRead]
    .map(q => q.kind === 'none' ? {kind: 'one', name: 'vc_settings', filter: {key: '__none__'}} : q));
  const reqs = ph ? requests || [] : [], contactsOfPhone = ph ? phoneContacts || [] : [];
  const ownerId = ph && account && account.status === 'ACTIVE' ? String(account.user_id) : '';

  // round 3: his vehicles (by phone, by his requests, by his account), each with its QR rows, requests and audit
  const [ownActive, ownInactive, ownChanges] = ownerId ? await store.readMany([
    {kind: 'list', name: 'vc_vehicles', filter: {owner_user_id: ownerId, status: 'ACTIVE'}, limit: VEHICLE_CAP},
    {kind: 'list', name: 'vc_vehicles', filter: {owner_user_id: ownerId, status: 'INACTIVE'}, limit: VEHICLE_CAP},
    {kind: 'list', name: 'vc_change_requests', filter: {submitted_by: ownerId}, limit: READ_CAP}]) : [[], [], []];
  const ids = [...new Set([subject.vehicleId, ...contactsOfPhone.map(c => c.vehicle_id), ...reqs.map(r => r.vehicle_id),
    ...(ownActive || []).map(v => v.vehicle_id), ...(ownInactive || []).map(v => v.vehicle_id)].map(x => String(x || '')).filter(Boolean))].slice(0, VEHICLE_CAP);
  const per = ids.length ? await store.readMany(ids.flatMap(vehicle_id => [
    {kind: 'one', name: 'vc_vehicles', filter: {vehicle_id}},
    {kind: 'list', name: 'vc_qr_tokens', filter: {vehicle_id}, limit: READ_CAP},
    {kind: 'list', name: 'vc_change_requests', filter: {vehicle_id}, limit: READ_CAP},
    {kind: 'newest', name: 'vc_change_audit', filter: {entity_id: vehicle_id}, limit: READ_CAP}])) : [];
  const mine = ids.map((_vid, i) => ({vehicle: per[4 * i], qrs: per[4 * i + 1] || [], changes: per[4 * i + 2] || [], audit: per[4 * i + 3] || []}))
    .filter(x => x.vehicle);

  // round 4: the names of the staff who decided (a reviewer id → a display name)
  const changeRows = [...new Map([...(ownChanges || []), ...mine.flatMap(x => x.changes)].map(c => [c.change_id, c])).values()];
  const reviewerIds = [...new Set([...reqs, ...changeRows].map(r => String(r.reviewed_by || '')).filter(Boolean))].slice(0, 20);
  const reviewers = reviewerIds.length ? await store.readMany(reviewerIds.map(user_id => ({kind: 'one', name: 'vc_users', filter: {user_id}}))) : [];
  const nameOf = new Map(reviewerIds.map((rid, i) => [rid, String(reviewers[i] && reviewers[i].display_name || '')]));

  const at = now(), nowMs = Date.parse(at);
  // VC-ADR-095 PR 2: the room of each vehicle / request (a building turned off keeps its name) and the rooms he is in
  const labels = new Map(readResidence(residenceRow).buildings.map(b => [b.code, b.label]));
  const rooms = roomsOf(mine, subject.residence || null, labels);
  const facts = applicantFacts({subject, mine, samePlate: samePlate || [], reqs, contactsOfPhone, changeRows, ownerId, watch, nowMs, rooms});
  await store.writeMany([{op: 'insert', table: 'vc_change_audit', data: {audit_id: id(), actor_id: audit.actor, entity_type: audit.entityType,
    entity_id: audit.entityId, action: audit.action, redacted_summary: audit.action, correlation_id: id().slice(0, 16), created_at: at}}]);
  const byVehicle = new Map(mine.map(x => [String(x.vehicle.vehicle_id), x.vehicle]));
  return {
    subject: {kind: subject.kind, requestId, vehicleId: subject.vehicleId, name: subject.name, phone: subject.phone, plate: subject.plate, provinceCode: subject.provinceCode,
      ...roomOf(subject.residence, labels)},
    badges: badgesOf(facts, watch),
    vehicles: mine.map(x => vehicleView(x, nowMs, labels)),
    requests: reqs.map(r => requestView(r, nameOf, labels)),
    rooms,
    stickers: mine.flatMap(x => x.qrs.map(q => stickerView(q, x.vehicle))),
    changes: changeRows.map(c => changeView(c, byVehicle.get(String(c.vehicle_id)), nameOf)),
    names: facts.nameList,
    watch,
    truncated: reqs.length >= READ_CAP || contactsOfPhone.length >= READ_CAP || ids.length >= VEHICLE_CAP,
  };
}
