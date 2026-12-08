// VC-ADR-094: audit.phoneHistory {phone} — the system admin types a mobile number and sees its vehicles, requests, stickers
// and change / sticker requests (owner 2026-12-08 "ให้ systemadmin มีสิทธิ์นี้เท่านั้น": permission audit.read, SYSTEM_ADMIN
// only). The same reads and answer as registrations.applicantHistory (applicant-history.mjs historyOf), with the phone as the
// subject: no request, no plate (so no plate badge). Read only; one audit row PHONE_HISTORY_VIEWED naming the phone searched.
import {needThaiPhone} from '../lib/domain/policies/PhonePolicy.js';
import {APPLICANT_WATCH_KEY, readApplicantWatch} from '../lib/domain/policies/ApplicantWatchPolicy.js';
import {historyOf} from './applicant-history.mjs';

export async function auditPhoneHistory(p, a, deps) {
  if (typeof p.phone !== 'string' || p.phone.length > 30) throw new Error('INVALID_PHONE');
  const phone = needThaiPhone(p.phone); // any Thai form → the stored form (0812345678)
  const [setting] = await deps.store.readMany([{kind: 'one', name: 'vc_settings', filter: {key: APPLICANT_WATCH_KEY}}]);
  const subject = {kind: 'PHONE', requestId: '', vehicleId: '', name: '', phone, plate: '', provinceCode: ''};
  return historyOf(subject, readApplicantWatch(setting), deps,
    {actor: a.userId, entityType: 'phone', entityId: phone, action: 'PHONE_HISTORY_VIEWED'});
}
