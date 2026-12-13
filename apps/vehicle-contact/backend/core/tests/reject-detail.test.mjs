// Owner 2026-12-13: a few words with a rejection, read by the applicant on the status page; never in the audit log.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError, PHOTO_SLOTS} from './support/core-harness.mjs';
import {parseRejectDetail} from '../src/lib/domain/policies/RejectReasons.js';

test('RD-01 the words are trimmed to one line, optional, at most 200 characters', () => {
  assert.equal(parseRejectDetail(undefined), '');
  assert.equal(parseRejectDetail('  รูปหลัง \n ไม่ชัด  '), 'รูปหลัง ไม่ชัด');
  assert.throws(() => parseRejectDetail('ก'.repeat(201)), /INVALID_REJECT_REASON/);
});

test('RD-02 a rejection keeps the words on the request, never in the audit log', async () => {
  const h = createAcceptanceHarness();
  const org = await h.createOrganization();
  const c = assertOk(assert, await h.as('sys', 'campaigns.create', {name: 'ทดสอบ', startsAt: '2026-11-17T00:00:00.000Z', endsAt: '2026-11-20T00:00:00.000Z', maxSubmissions: 5, publicIntake: false}), 'campaign');
  const photos = [];
  for (const slot of PHOTO_SLOTS) photos.push({slot, photoId: assertOk(assert, await h.as('reg', 'photos.upload', {campaignToken: c.campaignToken, slot, base64Image: 'AAAA-binary-fake', mimeType: 'image/png'}), 'photo').photoId});
  const sent = assertOk(assert, await h.as('reg', 'registrations.submit', h.registrationPayload(c.campaignToken, org, photos, {})), 'submit');
  assertError(assert, await h.as('reg', 'registrations.review', {requestId: sent.requestId, decision: 'REJECT', reason: 'PHOTO_UNCLEAR', reasonDetail: 'ก'.repeat(201)}), 'INVALID_REQUEST', 'too long');
  assertOk(assert, await h.as('reg', 'registrations.review', {requestId: sent.requestId, decision: 'REJECT', reason: 'PHOTO_UNCLEAR', reasonDetail: 'รูปหลังเห็นป้ายไม่ชัด'}), 'reject');
  const row = h.read('vc_registration_requests').find(r => r.request_id === sent.requestId);
  assert.equal(row.review_note, 'รูปหลังเห็นป้ายไม่ชัด');
  assert.ok(!JSON.stringify(h.read('vc_change_audit')).includes('รูปหลัง'), 'never in the audit log');
});
