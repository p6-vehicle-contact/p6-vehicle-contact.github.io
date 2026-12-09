// Read-only Firestore read-back (independent of the API) for the live room-quota test (VC-ADR-095): for one building,
// the ACTIVE vehicles per room (vc_vehicles building_code / room), its room guard rows (vc_room_guards) and the
// ROOM_QUOTA_OVERRIDDEN audit rows of the given vehicles. Prints one line: READBACK {...}.
//   node scripts/residence-readback.mjs <buildingCode> [vehicleId ...]
import './load-env.mjs';
import fs from 'node:fs';
import {GoogleAuth} from 'google-auth-library';

const [building, ...vehicleIds] = process.argv.slice(2);
const SAFE = /^[A-Za-z0-9_-]{1,100}$/;
if (!SAFE.test(building || '') || !vehicleIds.every(id => SAFE.test(id))) throw new Error('usage: node scripts/residence-readback.mjs <buildingCode> [vehicleId ...]');
const key = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
const http = await new GoogleAuth({credentials: key, scopes: ['https://www.googleapis.com/auth/datastore']}).getClient();
const base = `https://firestore.googleapis.com/v1/projects/${process.env.FIRESTORE_PROJECT_ID || key.project_id}/databases/(default)/documents`;
const eq = (field, value) => ({fieldFilter: {field: {fieldPath: field}, op: 'EQUAL', value: {stringValue: value}}});
const query = async (coll, filters) => (await http.request({url: base + ':runQuery', method: 'POST', data: {structuredQuery: {from: [{collectionId: coll}],
  where: filters.length > 1 ? {compositeFilter: {op: 'AND', filters}} : filters[0]}}})).data.filter(x => x.document).map(x => x.document.fields);
const s = f => f?.stringValue ?? null;
const rooms = {};
for (const v of await query('vc_vehicles', [eq('building_code', building)])) {
  const room = s(v.room) || '(none)';
  (rooms[room] ||= []).push({vehicleId: s(v.vehicle_id), plate: s(v.plate_normalized), status: s(v.status)});
}
const guards = (await query('vc_room_guards', [eq('building_code', building)]))
  .map(g => ({key: s(g.guard_key), room: s(g.room), lastVehicle: s(g.last_vehicle_id), at: s(g.updated_at)}));
const audits = [];
for (const id of vehicleIds) {
  for (const a of await query('vc_change_audit', [eq('entity_id', id)])) {
    if (s(a.action) === 'ROOM_QUOTA_OVERRIDDEN') audits.push({vehicleId: id, summary: s(a.redacted_summary), at: s(a.created_at)});
  }
}
console.log('READBACK ' + JSON.stringify({building, rooms, guards, overrideAudits: audits}));
