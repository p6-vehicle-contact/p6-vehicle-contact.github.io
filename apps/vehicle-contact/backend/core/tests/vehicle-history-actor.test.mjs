// UAT B-28 (owner 2026-12-12): the vehicle history says who did it; B-29: an organization's parent can be cleared.
import test from 'node:test';
import assert from 'node:assert/strict';
import {validateOperationPayload} from '../src/lib/api/dto/OperationPayloadValidator.js';
import {vehicleHistoryFlow} from '../src/lib/application/flows/VehicleReadFlows.js';

// run a flow the way the facade does: answer every {reads} with the given rows
function run(flow, answer) {
  let step = flow.next();
  const asked = [];
  while (!step.done) { asked.push(step.value); step = flow.next(answer(step.value)); }
  return {result: step.value, asked};
}

test('VHA-01 each history row carries the display name of the person; unknown stays empty; one read per person', () => {
  const rows = [
    {audit_id: 'a1', action: 'VEHICLE_UPDATED', actor_id: 'u1', created_at: '1'},
    {audit_id: 'a2', action: 'PHOTO_REPLACED', actor_id: 'u2', created_at: '2'},
    {audit_id: 'a3', action: 'VEHICLE_UPDATED', actor_id: 'u1', created_at: '3'},
    {audit_id: 'a4', action: 'X', actor_id: '', created_at: '4'},
  ];
  const users = {u1: {display_name: 'สมชาย ผู้อนุมัติ'}};
  const {result, asked} = run(vehicleHistoryFlow({vehicleId: 'v1'}), (step) =>
    step.reads[0].name === 'vc_change_audit' ? [rows] : step.reads.map(r => users[r.filter.user_id] || null));
  assert.deepEqual(result.map(r => r.actor_name), ['สมชาย ผู้อนุมัติ', '', 'สมชาย ผู้อนุมัติ', '']);
  assert.equal(result[0].audit_id, 'a1');
  assert.equal(asked.length, 2);
  assert.deepEqual(asked[1].reads.map(r => r.filter.user_id), ['u1', 'u2']);
});

test('VHA-02 a vehicle with no history asks for no user rows', () => {
  const {result, asked} = run(vehicleHistoryFlow({vehicleId: 'v1'}), () => [[]]);
  assert.deepEqual(result, []);
  assert.equal(asked.length, 1);
});

test('VHA-03 organizations.update accepts an empty parentId (clear it); create and other fields still refuse an empty string', () => {
  assert.doesNotThrow(() => validateOperationPayload('organizations.update', {organizationId: 'o1', parentId: ''}));
  assert.throws(() => validateOperationPayload('organizations.update', {organizationId: 'o1', name: ''}), /INVALID_REQUEST/);
  assert.throws(() => validateOperationPayload('organizations.create', {name: 'n', type: 'POLICE', parentId: ''}), /INVALID_REQUEST/);
  assert.throws(() => validateOperationPayload('organizations.update', {organizationId: 'o1', parentId: 5}), /INVALID_REQUEST/);
});
