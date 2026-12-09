// Live proof of VC-ADR-095 PR 2 (the room in the phone / applicant history + badge MANY_ROOMS) against the live DEV core.
// Finds (Firestore, read only) a synthetic phone with 2 ACTIVE vehicles without a room, puts them in 2 rooms of the test
// building UATRQ (turned on for the run), reads audit.phoneHistory, then moves them back and turns UATRQ off again — the
// switch and N stay as they were. Prints PASS/FAIL lines and RESIDENCE_HISTORY_PROBE {...}; ids are shortened.
//   node scripts/run-live-residence-history-probe.mjs
import './load-env.mjs';
import {coreFrontendEndpoint} from './core-frontend-endpoint.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {GoogleAuth} from 'google-auth-library';

assert.ok(process.env.P6VC_TEST_USERNAME && process.env.P6VC_TEST_PASSWORD, 'P6VC_TEST_USERNAME and P6VC_TEST_PASSWORD are required');
assert.equal(process.env.P6VC_ALLOW_OWNER_DEV_WRITES, 'RUN_SYNTHETIC_OWNER_DEV', 'owner-dev synthetic write guard is required');
const endpoint = coreFrontendEndpoint(), origin = process.env.P6VC_FRONTEND_ORIGIN || 'https://p6-vehicle-contact.github.io';
const TEST = {code: 'UATRQ', label: 'อาคารทดสอบระบบ (UAT)'};
const short = id => String(id).slice(0, 10) + '…';

// Firestore (read only): a phone whose contacts point at 2+ ACTIVE vehicles that have no room
const key = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
const http = await new GoogleAuth({credentials: key, scopes: ['https://www.googleapis.com/auth/datastore']}).getClient();
const base = `https://firestore.googleapis.com/v1/projects/${process.env.FIRESTORE_PROJECT_ID || key.project_id}/databases/(default)/documents`;
const all = async coll => (await http.request({url: base + ':runQuery', method: 'POST', data: {structuredQuery: {from: [{collectionId: coll}], limit: 2000}}}))
  .data.filter(x => x.document).map(x => x.document.fields);
const s = f => f?.stringValue ?? '';
const vehicles = new Map((await all('vc_vehicles')).map(v => [s(v.vehicle_id), v]));
const byPhone = new Map();
for (const c of await all('vc_vehicle_contacts')) {
  const v = vehicles.get(s(c.vehicle_id));
  if (s(c.status) !== 'ACTIVE' || !s(c.phone) || !v || s(v.status) !== 'ACTIVE' || s(v.building_code)) continue;
  byPhone.set(s(c.phone), [...new Set([...(byPhone.get(s(c.phone)) || []), s(c.vehicle_id)])]);
}
const [phone, ids] = [...byPhone.entries()].find(([, list]) => list.length >= 2) || [];
assert.ok(phone, 'need a synthetic phone with 2 ACTIVE vehicles without a room');

let sessionToken = null;
async function call(operation, payload = {}) {
  const [group, ...rest] = operation.split('.');
  const res = await fetch(endpoint, {method: 'POST', headers: {'content-type': 'application/json', origin, accept: 'application/json'},
    body: JSON.stringify({apiVersion: 'v1', group, action: rest.join('.'), payload, requestId: randomUUID(), ...(sessionToken ? {sessionToken} : {})}),
    signal: AbortSignal.timeout(90000)});
  return res.json();
}
const ok = (j, label) => { if (!j.ok) throw new Error(label + ' -> ' + JSON.stringify(j.error)); return j.data; };
const results = [];
const check = (name, pass, detail = {}) => { results.push({name, pass}); console.log((pass ? 'PASS ' : 'FAIL ') + name, JSON.stringify(detail)); };
const move = async (vehicleId, fields) => {
  const d = ok(await call('vehicles.detail', {vehicleId}), 'detail');
  return call('vehicles.update', {vehicleId, expectedVersion: d.version, ...fields});
};
const withTest = (setting, active) => ({enabled: setting.enabled, perRoom: setting.perRoom,
  buildings: [...setting.buildings.filter(b => b.code !== TEST.code), {...TEST, active}]});

let original = null;
const two = ids.slice(0, 2);
try {
  sessionToken = ok(await call('auth.login', {username: process.env.P6VC_TEST_USERNAME, password: process.env.P6VC_TEST_PASSWORD}), 'login').sessionToken;
  original = ok(await call('system.config.get'), 'config.get').residence;
  assert.equal(original.enabled, true, 'the switch is expected ON (owner 2026-12-09)');
  ok(await call('system.config.update', {values: {residence: withTest(original, true)}}), 'UATRQ on');
  for (const [i, id] of two.entries()) {
    const r = await move(id, {residenceBuilding: TEST.code, residenceRoom: String(9901 + i)});
    check(`RQ-LIVE-11.MOVED_${i + 1}`, r.ok === true, {vehicle: short(id), code: r.error?.code});
  }
  const h = ok(await call('audit.phoneHistory', {phone}), 'phoneHistory');
  const rooms = (h.rooms || []).filter(x => x.buildingCode === TEST.code).map(x => x.room).sort();
  check('RQ-LIVE-12.ROOMS_LISTED', JSON.stringify(rooms) === '["9901","9902"]', {rooms, label: (h.rooms || [])[0]?.buildingLabel});
  check('RQ-LIVE-13.VEHICLE_ROWS_ROOM', two.every(id => (h.vehicles || []).find(v => v.vehicleId === id)?.buildingCode === TEST.code));
  const b = (h.badges || []).find(x => x.code === 'MANY_ROOMS');
  check('RQ-LIVE-14.MANY_ROOMS', Boolean(b) && b.level === 'YELLOW' && b.threshold === 2 && b.count >= 2, {badge: b});
  check('RQ-LIVE-15.TITLE_FIELDS', h.subject?.kind === 'PHONE' && h.subject?.room === '', {kind: h.subject?.kind});
} finally {
  if (sessionToken) {
    for (const id of two) {
      const r = await move(id, {residenceNone: true}).catch(e => ({error: {code: e.message}}));
      check('RQ-LIVE-16.MOVED_BACK', r.ok === true, {vehicle: short(id), code: r.error?.code});
    }
    if (original) {
      ok(await call('system.config.update', {values: {residence: withTest(original, false)}}), 'UATRQ off');
      const now = ok(await call('system.config.get'), 'config.get').residence;
      check('RQ-LIVE-17.SETTING_AS_BEFORE', now.enabled === original.enabled && now.perRoom === original.perRoom
        && !now.buildings.find(x => x.code === TEST.code)?.active, {enabled: now.enabled, perRoom: now.perRoom});
    }
    await call('auth.logout').catch(() => null);
  }
}
const pass = results.length >= 9 && results.every(r => r.pass);
console.log('RESIDENCE_HISTORY_PROBE ' + JSON.stringify({status: pass ? 'PASS' : 'FAIL', passed: results.filter(r => r.pass).length, failed: results.filter(r => !r.pass).length}));
process.exitCode = pass ? 0 : 1;
