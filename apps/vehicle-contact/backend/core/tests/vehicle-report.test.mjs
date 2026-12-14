// vehicles.report (owner 2026-12-13): vehicles by room and by person, on the screen, as Excel rows and as a PDF.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAcceptanceHarness, assertOk, assertError} from './support/core-harness.mjs';
import {vehiclesReport} from '../src/use-cases/vehicle-report.mjs';

function seed(h) {
  const car = (id, plate, room, building = 'B1', status = 'ACTIVE') => h.store.insert('vc_vehicles', {vehicle_id: id, plate_normalized: plate, province_code: '65',
    status, make: 'TOYOTA', model: 'Vios', color: 'ขาว', organization_id: '', building_code: room ? building : '', room, version: 1});
  const who = (id, vehicle, name, phone) => h.store.insert('vc_vehicle_contacts', {contact_id: id, vehicle_id: vehicle, display_name: name, phone_e164: phone,
    relationship: 'OWNER', is_primary: true, status: 'ACTIVE'});
  car('v1', 'กข1', '101'); car('v2', 'กข2', '101'); car('v3', 'กข3', '101'); car('v4', 'กข4', '9'); car('v5', 'กข5', ''); car('v6', 'กข6', '101', 'B1', 'INACTIVE');
  who('c1', 'v1', 'สมชาย', '0800000001'); who('c2', 'v2', 'สมชาย ใจดี', '0800000001'); who('c3', 'v3', 'มานี', '0800000002');
  who('c4', 'v4', 'ปิติ', '0800000003'); who('c5', 'v5', 'ชูใจ', ''); who('c6', 'v6', 'เก่า', '0800000001');
}
async function world() {
  const h = createAcceptanceHarness();
  assertOk(assert, await h.as('sys', 'system.config.update', {values: {residence: {enabled: true, perRoom: 2, buildings: [{code: 'B1', label: 'อาคาร 1', active: true}]}}}), 'setting');
  seed(h);
  return h;
}
const ask = (h, who, extra) => h.as(who, 'vehicles.report', {kind: 'ROOM', format: 'VIEW', ...extra});

test('VR-01 by room: active vehicles only, rooms in number order, over N marked', async () => {
  const h = await world();
  const d = assertOk(assert, await ask(h, 'reg'), 'rooms');
  assert.deepEqual(d.rows.map(r => [r.building, r.room, r.count, r.over]), [['อาคาร 1', '9', 1, false], ['อาคาร 1', '101', 3, true]]);
  assert.equal(d.vehicleCount, 4);
  assert.equal(d.rows[1].vehicles.length, 3);
  assert.deepEqual(assertOk(assert, await ask(h, 'reg', {overOnly: true}), 'over').rows.map(r => r.room), ['101']);
  assert.deepEqual(assertOk(assert, await ask(h, 'sys', {q: 'กข4'}), 'search').rows.map(r => r.room), ['9']);
});

test('VR-02 by person: one row per primary phone, two names flagged, no phone = its own row, most vehicles first', async () => {
  const h = await world();
  const d = assertOk(assert, await h.as('sys', 'vehicles.report', {kind: 'PERSON', format: 'VIEW'}), 'people');
  assert.deepEqual(d.rows[0].vehicles.map(v => v.plate), ['กข1', 'กข2']);
  assert.equal(d.rows[0].manyNames, true);
  assert.match(d.rows[0].phone, /^0[\d-]+$/, 'the phone as people read it');
  assert.equal(d.rows.length, 4);
  assert.equal(d.vehicleCount, 5);
  assert.equal(assertOk(assert, await h.as('sys', 'vehicles.report', {kind: 'PERSON', format: 'VIEW', minCount: 2}), 'two or more').rows.length, 1);
});

test('VR-03 every opening and download is audited; search words are not written; only the report roles may ask', async () => {
  const h = await world();
  assertOk(assert, await ask(h, 'reg', {q: 'สมชาย'}), 'view');
  assertOk(assert, await h.as('reg', 'vehicles.report', {kind: 'PERSON', format: 'EXCEL'}), 'excel');
  const rows = h.read('vc_change_audit').filter(r => r.entity_type === 'vehicle_report');
  assert.deepEqual(rows.map(r => r.action), ['VEHICLE_REPORT_VIEWED', 'VEHICLE_REPORT_EXPORTED']);
  assert.ok(!JSON.stringify(rows).includes('สมชาย'));
  assertError(assert, await ask(h, 'staff'), 'FORBIDDEN', 'the search officer does not see it');
  assertError(assert, await h.as('reg', 'vehicles.report', {kind: 'CAR', format: 'VIEW'}), 'INVALID_REQUEST', 'unknown report');
});

test('VR-04 the PDF is issued with its hash and recorded', async () => {
  const h = await world();
  for (const kind of ['ROOM', 'PERSON']) {
    const d = assertOk(assert, await h.as('reg', 'vehicles.report', {kind, format: 'PDF'}), kind);
    assert.equal(Buffer.from(d.pdfBase64, 'base64').subarray(0, 4).toString(), '%PDF');
    assert.match(d.sha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(d.rows, []);
  }
});

test('VR-05 the whole tables are read once for 2 minutes; every opening is still audited', async () => {
  const rows = {vc_vehicles: [{vehicle_id: 'v1', plate_normalized: 'กข1', status: 'ACTIVE'}], vc_vehicle_contacts: [], vc_organizations: []};
  let whole = 0, audits = 0, at = '2026-12-13T05:00:00.000Z';
  const store = {readMany: async reqs => reqs.map(r => { if (r.kind === 'list' && rows[r.name]) { if (r.name === 'vc_vehicles') whole++; return rows[r.name]; } return r.kind === 'list' ? [] : null; }),
    writeMany: async () => { audits++; }};
  const ctx = {store, id: () => 'a'.repeat(64), now: () => at};
  const open = (kind, format = 'VIEW') => vehiclesReport({kind, format}, {userId: 'u'}, ctx);
  const first = await open('ROOM');
  at = '2026-12-13T05:01:00.000Z';
  const second = await open('PERSON', 'EXCEL');
  assert.deepEqual([whole, audits, second.dataAt], [1, 2, first.dataAt]);
  at = '2026-12-13T05:02:30.000Z';
  assert.deepEqual([(await open('PERSON')).dataAt, whole], [at, 2]);
});
