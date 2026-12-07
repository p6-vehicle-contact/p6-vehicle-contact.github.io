// VC-ADR-092 PR 3: owners.issueActivationCode — an owner who remembers nothing (no receipt, maybe a new phone) goes to the
// unit; the registration admin checks his ID card, fixes the phone first if it changed (contacts.update), then issues a
// one-time activation code for the vehicle. The owner opens (or re-opens) his account with owners.activate: the code in
// place of the receipt + the primary contact's phone + a new password. Staff never learn the owner's password.
//   - 8 characters from the receipt alphabet (no I, O, 0, 1), shown once as XXXX-XXXX; only its digest is kept, on the vehicle
//   - valid ACTIVATION_CODE_HOURS; a new code replaces the old one; used once (owners.activate clears it)
//   - with a code the vehicle may move to the account of the (new) phone — the unit checked the ID card
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32 = the receipt alphabet, so 256 % 32 = 0: every character equally likely
export const ACTIVATION_CODE = /^[A-HJ-NP-Z2-9]{4}-?[A-HJ-NP-Z2-9]{4}$/;
export const ACTIVATION_CODE_HOURS = 24;

// a typed code → its canonical 8 characters (spaces / one dash / lower case accepted); anything else → ''
export function activationCodeOf(value) {
  const text = typeof value === 'string' ? value.trim().toUpperCase().replace(/\s+/g, '') : '';
  return ACTIVATION_CODE.test(text) ? text.replace('-', '') : '';
}
export const activationCodeDigest = (code, sha256) => sha256('activation-code:' + code);

function newCode(id) {
  const hex = id().slice(-16); // id() = 64 hex of 32 random bytes; the last 8 bytes
  let code = '';
  for (let i = 0; i < 8; i++) code += ALPHABET[parseInt(hex.slice(i * 2, i * 2 + 2), 16) % 32];
  return code;
}

// owners.issueActivationCode {vehicleId} — registration admin (vehicle.change.approve); the vehicle must be ACTIVE
export async function ownersIssueActivationCode(p, a, {store, now, id, sha256}) {
  const vehicleId = typeof p.vehicleId === 'string' ? p.vehicleId.trim() : '';
  if (!vehicleId || vehicleId.length > 200) throw new Error('INVALID_VEHICLE_ID');
  const [read] = await store.readMany([{kind: 'versioned', name: 'vc_vehicles', filter: {vehicle_id: vehicleId}}]);
  const v = read && read.row;
  if (!v || v.status !== 'ACTIVE') throw new Error('VEHICLE_NOT_ACTIVE');
  const at = now(), code = newCode(id), expiresAt = new Date(Date.parse(at) + ACTIVATION_CODE_HOURS * 3600000).toISOString();
  try {
    await store.writeMany([
      {op: 'update', table: 'vc_vehicles', key: {vehicle_id: vehicleId}, fields: {activation_code_digest: activationCodeDigest(code, sha256),
        activation_code_expires_at: expiresAt, activation_code_issued_by: a.userId, version: Number(v.version || 0) + 1, updated_at: at,
        updated_by: a.userId}, ...(read.version ? {ifVersion: read.version} : {})},
      {op: 'insert', table: 'vc_change_audit', data: {audit_id: id(), actor_id: a.userId, entity_type: 'vehicle', entity_id: vehicleId,
        action: 'ACTIVATION_CODE_ISSUED', redacted_summary: 'ACTIVATION_CODE_ISSUED', correlation_id: id().slice(0, 16), created_at: at}}]);
  } catch (e) { if (e && e.message === 'WRITE_CONFLICT') throw new Error('BUSY'); throw e; }
  return {vehicleId, code: code.slice(0, 4) + '-' + code.slice(4), expiresAt};
}
