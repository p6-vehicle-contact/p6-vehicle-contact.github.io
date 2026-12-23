// VC-ADR-092 PR 2: stickers.request — the owner asks for a new sticker (owner 2026-12-05; brief BRIEF_OWNER_REQUESTS_20261207).
// The request waits in the same queue as a change request (vc_change_requests, request_type STICKER; changes.listPending /
// changes.review). A LOST or STOLEN sticker is revoked AT ONCE when the owner asks (owner 2026-12-07 "ยกเลิกทันที"), so a
// found sticker on another vehicle no longer answers; DAMAGED / OTHER keep the old sticker until approval. Approval (in
// changes.review) = the new QR in the same commit as the decision: every ACTIVE QR revoked, one new ACTIVE QR issued (the
// store's print-state rule puts the vehicle back in the print queue); the owner picks the sticker up at the unit.
import {QR_REASONS} from '../lib/domain/policies/QrReasonPolicy.js';
import {vehicleRead, vehicleGuard, retrying} from './vehicle-guard.mjs';
import {STICKER_EXPIRY_KEY, readStickerExpiry, stickerPeriod, stickerState, renewedUntil} from '../lib/domain/policies/StickerExpiryPolicy.js';

export const STICKER_REQUEST = 'STICKER';
// RENEW (owner 2026-12-13): keep the same sticker, move its end date forward; no new photos
export const STICKER_REASONS = Object.freeze(['LOST', 'DAMAGED', 'STOLEN', 'OTHER', 'RENEW']);
const REVOKE_AT_ONCE = new Set(['LOST', 'STOLEN']);

const need = (v, name, max = 200) => {
  if (typeof v !== 'string' || !v.trim() || v.length > max || /^[=+@]/.test(v.trim())) throw new Error('INVALID_' + name);
  return v.trim();
};
function noteOf(reason, note) {
  const text = note === undefined || note === null ? '' : String(note).trim();
  if (text.length > 200 || /^[=+@]/.test(text)) throw new Error('INVALID_NOTE');
  if (reason === 'OTHER' && !text) throw new Error('INVALID_NOTE');
  return text;
}
const auditRow = (id, at, actorId, kind, entity, action) => ({op: 'insert', table: 'vc_change_audit', data: {audit_id: id(), actor_id: actorId,
  entity_type: kind, entity_id: entity, action, redacted_summary: action, correlation_id: id().slice(0, 16), created_at: at}});
const revokeWrites = (rows, at, by, reason, note) => rows.filter(q => q.status === 'ACTIVE').map(q => ({op: 'update', table: 'vc_qr_tokens',
  key: {qr_id: q.qr_id}, fields: {status: 'REVOKED', revoked_at: at, revoked_by: by, revoke_reason: reason, revoke_note: note}}));

// stickers.request {vehicleId, reason, note?}: the owner's own ACTIVE vehicle only; one pending sticker request per vehicle
// (VC-ADR-103: guarded by the vehicle row; a change at the same moment = read again)
export const stickersRequest = (p, a, deps) => retrying(3, () => requestOnce(p, a, deps));
async function requestOnce(p, a, {store, now, id}) {
  const vehicleId = need(p.vehicleId, 'VEHICLE_ID');
  if (!STICKER_REASONS.includes(p.reason)) throw new Error('INVALID_REASON');
  const note = noteOf(p.reason, p.note);
  const [read, pending, qrs, expiry] = await store.readMany([
    vehicleRead(vehicleId),
    {kind: 'list', name: 'vc_change_requests', filter: {vehicle_id: vehicleId}}, // one field: no new index (a vehicle has few)
    {kind: 'list', name: 'vc_qr_tokens', filter: {vehicle_id: vehicleId}},
    {kind: 'one', name: 'vc_settings', filter: {key: STICKER_EXPIRY_KEY}}]);
  const vehicle = read && read.row;
  if (!vehicle || !a || vehicle.owner_user_id !== a.userId) throw new Error('OWNERSHIP_NOT_VERIFIED'); // not his = not there
  if (vehicle.status !== 'ACTIVE') throw new Error('VEHICLE_NOT_ACTIVE');
  // a waiting RENEW never stands in the way of a new sticker (lost / stolen must be revoked now): that request becomes this one
  const waiting = (pending || []).find(r => r.request_type === STICKER_REQUEST && r.status === 'PENDING');
  const renewal = waiting && JSON.parse(waiting.proposed_delta).reason === 'RENEW' && p.reason !== 'RENEW' ? waiting : null;
  if (waiting && !renewal) throw new Error('STICKER_REQUEST_PENDING');
  const at = now(), requestId = renewal ? renewal.change_id : id();
  if (p.reason === 'RENEW') renewedUntil((qrs || []).find(q => q.status === 'ACTIVE'), readStickerExpiry(expiry), at); // refuses when not due
  const revoked = REVOKE_AT_ONCE.has(p.reason) ? revokeWrites(qrs || [], at, a.userId, p.reason, note) : [];
  await store.writeMany([vehicleGuard(read, at, a.userId),
    renewal ? {op: 'update', table: 'vc_change_requests', key: {change_id: requestId}, fields: {proposed_delta: JSON.stringify({reason: p.reason, note}), submitted_at: at}}
      : {op: 'insert', table: 'vc_change_requests', data: {change_id: requestId, vehicle_id: vehicleId, request_type: STICKER_REQUEST,
        proposed_delta: JSON.stringify({reason: p.reason, note}), status: 'PENDING', submitted_by: a.userId, submitted_at: at, reviewed_by: '', reviewed_at: ''}},
    ...revoked,
    ...(revoked.length ? [auditRow(id, at, a.userId, 'qr', vehicleId, 'QR_REVOKED')] : []),
    auditRow(id, at, a.userId, 'change', requestId, 'STICKER_REQUESTED')]);
  return {requestId, status: 'PENDING', revoked: revoked.length > 0};
}

// changes.review APPROVE of a sticker request: the writes that go into the decision's one commit (the caller adds the request
// update + its own audit row). The vehicle must still be ACTIVE; the new QR carries the owner's reason.
export async function stickerApprovalWrites(r, a, {store, id, sha256}, at) {
  const {reason, note} = JSON.parse(r.proposed_delta);
  if (reason !== 'RENEW' && !QR_REASONS.issue.includes(reason)) throw new Error('INVALID_REQUEST_STATE');
  const [read, qrs, expiry] = await store.readMany([
    vehicleRead(r.vehicle_id),
    {kind: 'list', name: 'vc_qr_tokens', filter: {vehicle_id: r.vehicle_id}},
    {kind: 'one', name: 'vc_settings', filter: {key: STICKER_EXPIRY_KEY}}]);
  if (!read || !read.row || read.row.status !== 'ACTIVE') throw new Error('VEHICLE_NOT_ACTIVE');
  const guard = vehicleGuard(read, at, a.userId); // VC-ADR-103; the caller retries on a conflict
  const all = qrs || [], active = all.filter(q => q.status === 'ACTIVE');
  const last = active[0] || [...all].sort((x, y) => String(y.issued_at || '').localeCompare(String(x.issued_at || '')))[0];
  const setting = readStickerExpiry(expiry);
  if (reason === 'RENEW') {
    if (!active[0]) throw new Error('INVALID_REQUEST_STATE');
    // already renewed or replaced at the desk, or expiry switched off since: approving closes the request, nothing to move
    if (!stickerState(active[0], setting, at).renewable) return [];
    return [guard, {op: 'update', table: 'vc_qr_tokens', key: {qr_id: active[0].qr_id}, fields: {valid_until: renewedUntil(active[0], setting, at)}},
      auditRow(id, at, a.userId, 'qr', r.vehicle_id, 'STICKER_RENEWED')];
  }
  // a new sticker was already issued at the desk after the request: approving closes the request, that sticker stays
  if (active.some(q => String(q.issued_at || '') > String(r.submitted_at || ''))) return [];
  const token = id();
  return [guard, ...revokeWrites(active, at, a.userId, reason, note || ''),
    {op: 'insert', table: 'vc_qr_tokens', data: {qr_id: id(), vehicle_id: r.vehicle_id, token_digest: sha256(token), qr_token: token,
      issued_at: at, revoked_at: '', issued_by: a.userId, reason, issue_note: note || '', replaces_qr_id: last ? last.qr_id : '', status: 'ACTIVE', ...stickerPeriod(setting, at)}},
    auditRow(id, at, a.userId, 'qr', r.vehicle_id, 'QR_REPLACED')];
}
