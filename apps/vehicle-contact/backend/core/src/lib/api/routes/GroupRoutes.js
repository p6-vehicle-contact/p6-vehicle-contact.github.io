// Explicit per-group v1 operation allowlist. Each group owns a bounded business capability.
const GROUPS=Object.freeze({
 system:Object.freeze(['health','config.get','config.update','reset.preview','reset.execute','mode','lifecycle.preview','lifecycle.requestCode',
  'lifecycle.start','lifecycle.status','ownerEmail.get','ownerEmail.requestChange','ownerEmail.confirmChange','backup.list','backup.compare','backup.restorePreview','backup.restoreRows','backup.now','backup.delete',
  'maintenance.status','maintenance.set','maintenance.clear','healthCheck']),
 auth:Object.freeze(['login','googleLogin','changePassword','logout','session','linkGoogle']),
 users:Object.freeze(['create','list','update','suspend','reactivate','resetPassword','assignRoles']),
 organizations:Object.freeze(['list','create','update','disable','enable']),
 campaigns:Object.freeze(['create','list','validate','revoke']),
 references:Object.freeze(['registration']),
 registrations:Object.freeze(['submit','listPending','detail','review','photo','status','applicantHistory']),
 vehicles:Object.freeze(['lookup','detail','update','cancel','retire','history','listMine','list','photo','report']),
 contacts:Object.freeze(['read','update']),
 changes:Object.freeze(['submit','listPending','review','listMine']),
 qr:Object.freeze(['resolve','issue','revoke','replace','history','export','markPrinted','renew']),
 photos:Object.freeze(['upload','list','replace']),
 retention:Object.freeze(['listDue','listExecutable','approve','execute','jobStatus']),
 audit:Object.freeze(['query','export','userActivity','userActivityReport','verifyActivityReport','vehicleAccessReport','phoneHistory']),
 owners:Object.freeze(['activate','issueActivationCode']), // VC-ADR-086 (UC-OWNER-02) public self-activation; VC-ADR-092 PR 3 the unit's code
 stickers:Object.freeze(['request']) // VC-ADR-092 PR 2: the owner asks for a new sticker
});
export const API_GROUPS=GROUPS;
export function isDeclaredRoute(group,action) {
 return Object.prototype.hasOwnProperty.call(GROUPS,group)&&GROUPS[group].includes(action);
}
