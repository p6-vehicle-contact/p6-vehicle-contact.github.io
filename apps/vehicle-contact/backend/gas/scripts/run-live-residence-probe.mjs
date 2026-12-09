// Live proof of VC-ADR-095 (building + room, at most N vehicles per room) against the live DEV core (/api/frontend).
// Two phases so a Firestore read-back (scripts/residence-readback.mjs) can run in between:
//   node scripts/run-live-residence-probe.mjs apply    — switch the setting ON with a test building (UATRQ), move 3 synthetic
//       ACTIVE vehicles into one room (N=2): 2 fit, the 3rd is refused ROOM_FULL, then saved with a reason; a bad room is refused
//   node scripts/run-live-residence-probe.mjs restore  — move the vehicles back to where they were, put the setting back
//       (the test building stays, turned off: a building is never deleted)
// The state between phases is kept in test-results/p6vc-live-residence-probe.json (ids and codes only, no personal data).
// Credentials env-only (P6VC_TEST_USERNAME / P6VC_TEST_PASSWORD, the live-suite account); needs the owner-dev write guard like the other live runners.
import './load-env.mjs';
import {coreFrontendEndpoint} from './core-frontend-endpoint.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';

const phase = process.argv[2];
assert.ok(phase === 'apply' || phase === 'restore', 'usage: node scripts/run-live-residence-probe.mjs apply|restore');
assert.ok(process.env.P6VC_TEST_USERNAME && process.env.P6VC_TEST_PASSWORD, 'P6VC_TEST_USERNAME and P6VC_TEST_PASSWORD are required');
assert.equal(process.env.P6VC_ALLOW_OWNER_DEV_WRITES, 'RUN_SYNTHETIC_OWNER_DEV', 'owner-dev synthetic write guard is required');
const endpoint = coreFrontendEndpoint();
const origin = process.env.P6VC_FRONTEND_ORIGIN || 'https://p6-vehicle-contact.github.io';
const FILE = 'test-results/p6vc-live-residence-probe.json';
const TEST = {code: 'UATRQ', label: 'อาคารทดสอบระบบ (UAT)'};

let sessionToken = null;
async function call(operation, payload = {}) {
  const [group, ...rest] = operation.split('.');
  const body = {apiVersion: 'v1', group, action: rest.join('.'), payload, requestId: randomUUID(), ...(sessionToken ? {sessionToken} : {})};
  const res = await fetch(endpoint, {method: 'POST', headers: {'content-type': 'application/json', origin, accept: 'application/json'},
    body: JSON.stringify(body), signal: AbortSignal.timeout(90000)});
  return res.json();
}
const ok = (j, label) => { if (!j.ok) throw new Error(label + ' -> ' + JSON.stringify(j.error)); return j.data; };
const results = [];
const check = (name, pass, detail = {}) => { results.push({name, pass, ...detail}); console.log((pass ? 'PASS ' : 'FAIL ') + name, JSON.stringify(detail)); };
const residenceOf = async (config) => config.residence || config.values?.residence;
const detail = async (vehicleId) => ok(await call('vehicles.detail', {vehicleId}), 'detail');
const move = async (vehicleId, fields) => {
  const d = await detail(vehicleId);
  return call('vehicles.update', {vehicleId, expectedVersion: d.version, ...fields});
};

try {
  sessionToken = ok(await call('auth.login', {username: process.env.P6VC_TEST_USERNAME, password: process.env.P6VC_TEST_PASSWORD}), 'login').sessionToken;
  const health = await (async () => { const t = sessionToken; sessionToken = null; try { return ok(await call('system.health'), 'health'); } finally { sessionToken = t; } })();
  if (phase === 'apply') {
    const original = await residenceOf(ok(await call('system.config.get'), 'config.get'));
    const others = (original.buildings || []).filter(b => b.code !== TEST.code);
    const on = {enabled: true, perRoom: 2, buildings: [...others, {...TEST, active: true}]};
    ok(await call('system.config.update', {values: {residence: on}}), 'config.update ON');
    const list = ok(await call('vehicles.list', {page: 1, pageSize: 50}), 'list');
    const picked = [];
    for (const v of list.items || []) {
      if (picked.length === 3) break;
      if (v.status !== 'ACTIVE') continue;
      const d = await detail(v.vehicleId);
      if (!d.residence?.buildingCode) picked.push({vehicleId: v.vehicleId, plate: d.plate || v.plate, before: {buildingCode: '', room: ''}});
    }
    assert.equal(picked.length, 3, 'need 3 ACTIVE synthetic vehicles without a room');
    fs.mkdirSync('test-results', {recursive: true});
    fs.writeFileSync(FILE, JSON.stringify({startedAt: new Date().toISOString(), backendVersion: health.backendVersion, original, picked}, null, 2) + '\n');
    const room = {residenceBuilding: TEST.code, residenceRoom: 'ห้อง ๙๐๑'};
    const bad = await move(picked[0].vehicleId, {residenceBuilding: TEST.code, residenceRoom: '=1'});
    check('RQ-LIVE-01.BAD_ROOM_REFUSED', bad.error?.code === 'INVALID_ROOM', {code: bad.error?.code});
    for (const [i, p] of picked.slice(0, 2).entries()) {
      const r = await move(p.vehicleId, room);
      check(`RQ-LIVE-02.FITS_${i + 1}_OF_2`, r.ok === true, {code: r.error?.code});
    }
    const full = await move(picked[2].vehicleId, room);
    check('RQ-LIVE-03.THIRD_REFUSED_ROOM_FULL', full.error?.code === 'ROOM_FULL', {code: full.error?.code});
    const over = await move(picked[2].vehicleId, {...room, quotaReason: 'ทดสอบระบบ UAT เกินจำนวนต่อห้อง'});
    check('RQ-LIVE-04.THIRD_SAVED_WITH_REASON', over.ok === true, {code: over.error?.code});
    const d3 = await detail(picked[2].vehicleId);
    check('RQ-LIVE-05.DETAIL_SHOWS_ROOM', d3.residence?.buildingCode === TEST.code && d3.residence?.room === '901',
      {buildingCode: d3.residence?.buildingCode, room: d3.residence?.room, label: d3.residence?.buildingLabel});
  } else {
    const state = JSON.parse(fs.readFileSync(FILE, 'utf8'));
    for (const p of state.picked) {
      const r = await move(p.vehicleId, {residenceNone: true});
      const d = await detail(p.vehicleId);
      check('RQ-LIVE-06.MOVED_BACK', r.ok === true && !d.residence?.buildingCode, {code: r.error?.code});
    }
    const back = {enabled: state.original.enabled, perRoom: state.original.perRoom,
      buildings: [...(state.original.buildings || []).filter(b => b.code !== TEST.code), {...TEST, active: false}]};
    ok(await call('system.config.update', {values: {residence: back}}), 'config.update restore');
    const now = await residenceOf(ok(await call('system.config.get'), 'config.get'));
    check('RQ-LIVE-07.SETTING_RESTORED', now.enabled === state.original.enabled && now.perRoom === state.original.perRoom,
      {enabled: now.enabled, perRoom: now.perRoom, buildings: (now.buildings || []).map(b => `${b.code}:${b.active}`)});
  }
  const pass = results.every(r => r.pass);
  console.log('RESIDENCE_PROBE ' + JSON.stringify({phase, status: pass ? 'PASS' : 'FAIL', backendVersion: health.backendVersion,
    passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length}));
  process.exitCode = pass ? 0 : 1;
} finally {
  if (sessionToken) { await call('auth.logout').catch(() => null); sessionToken = null; }
}
