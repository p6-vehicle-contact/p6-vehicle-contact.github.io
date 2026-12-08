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

// stickers.request (VC-ADR-092 PR 2), after the same cancel: staff refused, bad reason refused, not-his refused like a
// missing vehicle, his own cancelled vehicle reaches VEHICLE_NOT_ACTIVE (the success paths are STK-01..07).
export async function ownerStickerChecks({test, request, denied, state}) {
  const vehicleId = state.approved && state.approved.vehicleId;
  await test('STICKERS.REQUEST.FORBIDDEN', 'stickers.request', async () =>
    denied(await request('stickers.request', {vehicleId, reason: 'LOST'}, state.tokens.staff), 'FORBIDDEN'));
  await test('STICKERS.REQUEST.INVALID', 'stickers.request', async () =>
    denied(await request('stickers.request', {vehicleId, reason: 'GONE'}, state.tokens.owner), 'INVALID_REQUEST'));
  await test('STICKERS.REQUEST.NOT_OWNER', 'stickers.request', async () =>
    denied(await request('stickers.request', {vehicleId: 'f'.repeat(64), reason: 'LOST'}, state.tokens.owner), 'OWNERSHIP_NOT_VERIFIED'));
  await test('STICKERS.REQUEST', 'stickers.request', async () =>
    denied(await request('stickers.request', {vehicleId, reason: 'DAMAGED'}, state.tokens.owner), 'VEHICLE_NOT_ACTIVE'));
}

// owners.issueActivationCode (VC-ADR-092 PR 3), after the same cancel: staff and the owner are refused, a missing vehicle id
// is refused, the cancelled vehicle answers VEHICLE_NOT_ACTIVE (issuing and using a code are ACT-C-01..07; no code is made live).
export async function activationCodeChecks({test, request, denied, state}) {
  const vehicleId = state.approved && state.approved.vehicleId;
  await test('OWNERS.ISSUE_ACTIVATION_CODE.FORBIDDEN', 'owners.issueActivationCode', async () =>
    denied(await request('owners.issueActivationCode', {vehicleId}, state.tokens.staff), 'FORBIDDEN'));
  await test('OWNERS.ISSUE_ACTIVATION_CODE.OWNER_FORBIDDEN', 'owners.issueActivationCode', async () =>
    denied(await request('owners.issueActivationCode', {vehicleId}, state.tokens.owner), 'FORBIDDEN'));
  await test('OWNERS.ISSUE_ACTIVATION_CODE.INVALID', 'owners.issueActivationCode', async () =>
    denied(await request('owners.issueActivationCode', {}, state.tokens.reg), 'INVALID_REQUEST'));
  await test('OWNERS.ISSUE_ACTIVATION_CODE', 'owners.issueActivationCode', async () =>
    denied(await request('owners.issueActivationCode', {vehicleId}, state.tokens.reg), 'VEHICLE_NOT_ACTIVE'));
}

// registrations.applicantHistory (VC-ADR-092 PR 4): staff refused, no id refused, an unknown request NOT_FOUND, and the
// registration admin reads the suite's own request (read only + one APPLICANT_HISTORY_VIEWED row, kept: the suite purge keeps audit tables).
export async function applicantHistoryChecks({test, request, denied, state}) {
  const requestId = state.registration && state.registration.requestId;
  await test('REGISTRATIONS.APPLICANT_HISTORY.FORBIDDEN', 'registrations.applicantHistory', async () =>
    denied(await request('registrations.applicantHistory', {requestId}, state.tokens.staff), 'FORBIDDEN'));
  await test('REGISTRATIONS.APPLICANT_HISTORY.INVALID', 'registrations.applicantHistory', async () =>
    denied(await request('registrations.applicantHistory', {}, state.tokens.reg), 'INVALID_REQUEST'));
  await test('REGISTRATIONS.APPLICANT_HISTORY.NOT_FOUND', 'registrations.applicantHistory', async () =>
    denied(await request('registrations.applicantHistory', {requestId: 'f'.repeat(64)}, state.tokens.reg), 'NOT_FOUND'));
  await test('REGISTRATIONS.APPLICANT_HISTORY', 'registrations.applicantHistory', async () => {
    const body = await request('registrations.applicantHistory', {requestId}, state.tokens.reg);
    const d = body && body.ok === true ? body.data : null;
    if (!d || d.subject.kind !== 'REGISTRATION' || !Array.isArray(d.badges) || !d.requests.some(r => r.requestId === requestId)) throw new Error('APPLICANT_HISTORY_SHAPE');
  });
}

// the four refusal groups above, in the order the runner calls them after the staff cancel
export async function ownerAfterCancelChecks(ctx) {
  await ownerRetireChecks(ctx); await ownerStickerChecks(ctx); await activationCodeChecks(ctx); await applicantHistoryChecks(ctx);
}
