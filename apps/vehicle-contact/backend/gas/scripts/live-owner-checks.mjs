// VC-ADR-092 live checks of the owner's own requests, run by run-live-owner-dev-regression.mjs AFTER the staff cancel of the
// suite's vehicle (the cancel and its DATA_PROOF stay as they are). vehicles.retire: staff are refused, a bad reason is
// refused, a vehicle that is not the owner's is refused like a missing one, and the owner's own (already cancelled) vehicle
// gets past the ownership check to VEHICLE_NOT_ACTIVE — the success path is the same commit as the cancel (RET-01..06).
export async function ownerRetireChecks({test, request, denied, state}) {
  const vehicleId = state.approved && state.approved.vehicleId;
  await test('VEHICLES.RETIRE.FORBIDDEN', 'vehicles.retire', async () =>
    denied(await request('vehicles.retire', {vehicleId, reason: 'SOLD'}, state.tokens.staff), 'FORBIDDEN'));
  await test('VEHICLES.RETIRE.INVALID', 'vehicles.retire', async () =>
    denied(await request('vehicles.retire', {vehicleId, reason: 'GONE'}, state.tokens.owner), 'INVALID_REQUEST'));
  await test('VEHICLES.RETIRE.NOT_OWNER', 'vehicles.retire', async () =>
    denied(await request('vehicles.retire', {vehicleId: 'f'.repeat(64), reason: 'SOLD'}, state.tokens.owner), 'OWNERSHIP_NOT_VERIFIED'));
  await test('VEHICLES.RETIRE', 'vehicles.retire', async () =>
    denied(await request('vehicles.retire', {vehicleId, reason: 'NOT_USED'}, state.tokens.owner), 'VEHICLE_NOT_ACTIVE'));
}
