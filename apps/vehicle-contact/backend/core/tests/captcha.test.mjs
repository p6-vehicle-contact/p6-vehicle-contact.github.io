// VC-ADR-093 PR 1: the CAPTCHA (Cloudflare Turnstile) on the three public operations, behind the system admin's switch.
// The harness attaches a fresh proof of work to every public call; these tests add {captchaToken} and a fake verifier.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {CAPTCHA_DEFAULTS, parseCaptcha, readCaptcha, captchaActionOf, captchaHostnamesOf} from '../src/lib/domain/policies/CaptchaPolicy.js';
import {createTurnstileVerifier} from '../src/adapters/outbound/gateways/turnstile.mjs';
import {invalidEnvelope} from '../../cloudrun/frontend-gateway.mjs';

const STATUS = {receiptCode: 'P6-AAAA-AA', phoneLast4: '0000'};
const HOST = 'p6-vehicle-contact.github.io';
const status = (h, captchaToken) => h.call('registrations.status', STATUS, null, {anonymous: true, ...(captchaToken ? {captchaToken} : {})});
// a fake Cloudflare: answers per token; records what it was asked
function fakeVerifier(answers = {}) {
  const asked = [];
  return {asked, verify: async token => { asked.push(token); if (answers[token] instanceof Error) throw answers[token];
    return answers[token] || {success: false, hostname: '', action: ''}; }};
}
const good = op => ({success: true, hostname: HOST, action: captchaActionOf(op)});
async function switchOn(h, enabled = true) {
  assertOk(assert, await h.as('sys', 'system.config.update', {values: {captcha: {enabled}}}), 'switch');
}

test('CAP-01 the setting is strict and OFF by default; the action and host names', () => {
  assert.deepEqual(readCaptcha(null), CAPTCHA_DEFAULTS); assert.equal(CAPTCHA_DEFAULTS.enabled, false);
  assert.deepEqual(parseCaptcha({enabled: true}), {enabled: true}); assert.deepEqual(parseCaptcha('{"enabled":false}'), {enabled: false});
  for (const bad of [null, [], {}, {enabled: 'yes'}, {enabled: true, siteKey: 'x'}, 'nope']) assert.throws(() => parseCaptcha(bad), /INVALID_SETTING_VALUE/);
  assert.deepEqual(readCaptcha({value: '{broken'}), CAPTCHA_DEFAULTS, 'an unreadable row = OFF');
  assert.equal(captchaActionOf('registrations.status'), 'registrations_status');
  assert.ok(['registrations_submit', 'registrations_status', 'owners_activate'].every(a => /^[a-z0-9_-]{1,32}$/.test(a)));
  assert.deepEqual(captchaHostnamesOf('https://p6-vehicle-contact.github.io, http://localhost:5173,bad'), [HOST, 'localhost']);
});

test('CAP-02 switch OFF (default): a public call goes through without a token; Cloudflare is never asked', async () => {
  const v = fakeVerifier(), h = createAcceptanceHarness({captcha: v});
  assertError(assert, await status(h), 'RECEIPT_NOT_FOUND', 'the operation ran');
  assert.equal(v.asked.length, 0);
});

test('CAP-03 switch ON: no / malformed / refused / other site / other operation token → BOT_CHECK_FAILED; a good one passes', async () => {
  const v = fakeVerifier({ok: good('registrations.status'), no: {success: false, hostname: HOST, action: 'registrations_status'},
    site: {...good('registrations.status'), hostname: 'evil.example'}, other: good('owners.activate')});
  const h = createAcceptanceHarness({captcha: v});
  await switchOn(h);
  for (const [why, token] of [['none', null], ['malformed', 'bad token!'], ['refused', 'no'], ['other site', 'site'], ['other op', 'other']])
    assertError(assert, await status(h, token), 'BOT_CHECK_FAILED', why);
  assert.deepEqual(v.asked, ['no', 'site', 'other'], 'a missing or malformed token is refused before Cloudflare is asked');
  assertError(assert, await status(h, 'ok'), 'RECEIPT_NOT_FOUND', 'a good token: the operation ran');
  // refused before the operation: the lookup itself was never counted
  assert.equal(h.read('vc_rate_limits').filter(r => !r.key.startsWith('bp:') && !r.key.startsWith('q:')).length, 0);
  await switchOn(h, false);
  assertError(assert, await status(h), 'RECEIPT_NOT_FOUND', 'OFF again: no token needed');
});

test('CAP-04 switch ON but no secret configured, or Cloudflare down → BOT_CHECK_FAILED (fail closed) and a coded log line', async () => {
  const logs = [];
  const h = createAcceptanceHarness();
  await switchOn(h);
  const orig = console.log; console.log = line => logs.push(String(line));
  try {
    assertError(assert, await status(h, 'tok'), 'BOT_CHECK_FAILED', 'no verifier');
    const down = createAcceptanceHarness({captcha: fakeVerifier({tok: Object.assign(new Error('UPSTREAM_TIMEOUT'), {code: 'UPSTREAM_TIMEOUT'})})});
    await switchOn(down);
    assertError(assert, await status(down, 'tok'), 'BOT_CHECK_FAILED', 'Cloudflare down');
  } finally { console.log = orig; }
  const events = logs.filter(l => l.includes('captcha-refused')).map(l => JSON.parse(l));
  assert.deepEqual(events.map(e => e.cause), ['CAPTCHA_NOT_CONFIGURED', 'UPSTREAM_TIMEOUT']);
  assert.ok(!logs.join('\n').includes('tok"'), 'the token is never logged');
});

test('CAP-05 staff intake (a checked session) skips it even when ON; the switch is a system admin setting, audited', async () => {
  const v = fakeVerifier(), h = createAcceptanceHarness({captcha: v});
  await switchOn(h);
  const audit = h.read('vc_change_audit').filter(r => r.action === 'CAPTCHA_UPDATED');
  assert.equal(audit.length, 1); assert.match(audit[0].redacted_summary, /enabled=false -> enabled=true/);
  assert.equal((await h.as('sys', 'system.config.get', {})).data.captcha.enabled, true);
  assert.equal((await h.as('sys', 'system.config.update', {values: {captcha: {enabled: 'on'}}})).ok, false, 'bad value refused');
  const org = await h.createOrganization(), c = await h.createCampaign();
  const staff = await h.call('registrations.submit', h.registrationPayload(c.campaignToken, org, await h.stagePhotos(c.campaignToken), {idempotencyKey: 'cap05'}));
  assertOk(assert, staff, 'staff intake without a token');
  assert.equal(v.asked.length, 0);
});

test('CAP-06 the Turnstile adapter: no secret = none; posts secret + token (no IP) to siteverify; reads the answer; 5xx throws', async () => {
  assert.equal(createTurnstileVerifier({secret: ''}), null); assert.equal(createTurnstileVerifier({}), null);
  const sent = [];
  const fetchImpl = async (url, init) => { sent.push({url, init}); return {status: 200, text: async () => JSON.stringify({success: true, hostname: HOST, action: 'owners_activate'})}; };
  const v = createTurnstileVerifier({secret: 'test-secret', fetchImpl});
  const orig = console.log; console.log = () => {};
  try {
    assert.deepEqual(await v.verify('tok-1'), {success: true, hostname: HOST, action: 'owners_activate'});
    assert.equal(sent[0].url, 'https://challenges.cloudflare.com/turnstile/v0/siteverify'); assert.equal(sent[0].init.method, 'POST');
    const form = new URLSearchParams(sent[0].init.body);
    assert.deepEqual([...form.keys()].sort(), ['response', 'secret']); assert.equal(form.get('response'), 'tok-1');
    const down = createTurnstileVerifier({secret: 's', fetchImpl: async () => ({status: 503, text: async () => ''})});
    await assert.rejects(() => down.verify('t'), e => e.code === 'UPSTREAM_UNAVAILABLE');
  } finally { console.log = orig; }
});

test('CAP-07 the gateway lets the token through only on the 3 public operations and only in its shape; the core caps its size', async () => {
  const env = (group, action, payload, extra) => ({apiVersion: 'v1', group, action, payload, requestId: 'cap07-req', ...extra});
  assert.equal(invalidEnvelope(env('registrations', 'status', STATUS, {captchaToken: '0.AbC-_x'})), null);
  assert.equal(invalidEnvelope(env('auth', 'login', {username: 'a', password: 'b'}, {captchaToken: 'abc'})), 'FIELDS_NOT_ALLOWED');
  for (const captchaToken of ['bad token', 'x'.repeat(2049), 5, ''])
    assert.equal(invalidEnvelope(env('registrations', 'status', STATUS, {captchaToken})), 'FIELDS_NOT_ALLOWED', String(captchaToken).slice(0, 8));
  const h = createAcceptanceHarness();
  const r = await h.core.dispatch(env('registrations', 'status', STATUS, {captchaToken: 'x'.repeat(2049)}), 'POST');
  assertError(assert, r, 'BAD_REQUEST', 'oversize token');
});
