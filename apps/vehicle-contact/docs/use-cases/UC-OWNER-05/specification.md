# UC-OWNER-05 — The unit gives an owner who remembers nothing a one-time activation code
**Status:** BUILT; OFFLINE_VERIFIED; LIVE_PROOF_OPEN
**Actor:** Registration admin (issues the code after the ID check); vehicle owner (uses it in [UC-OWNER-02](../UC-OWNER-02/specification.md))

## 1. Authority and scope
- Decision: VC-ADR-092 PR 3 (owner 2026-12-05: "หาก เจ้าของรถ จำอะไรไม่ได้เลย จะทำไง"; brief `docs/briefs/BRIEF_OWNER_REQUESTS_20261207.md`; owner 2026-12-07 "Merge + PR 3").
- API operation: `owners.issueActivationCode` (session, permission `vehicle.change.approve` = REGISTRATION_ADMIN / SYSTEM_ADMIN; API v1 JSON envelope: POST to p6vc-core `/api/frontend`; core only). The code is used by the existing public `owners.activate` (its `receiptCode` field takes a receipt or a code).
- Implementation: `backend/core/src/use-cases/activation-code.mjs` (issue, code shape, digest); the code path in `backend/core/src/use-cases/owner-activate.mjs`.
- Diagram source: [sequence.mmd](sequence.mmd).
- Web (VC-ADR-092 PR 5c, FE 0.9.86): vehicle maintenance → tab "รหัสเปิดใช้" (registration admin): ID-check box, confirm, the code shown once and cleared when closed; the activation page field "เลขรับคำขอ หรือ รหัสเปิดใช้จากหน่วย" (`frontend/src/features/vehicle-maintenance/components/ActivationCodeIssuer.vue`, `frontend/src/domain/identity/activation-key.js`; tests `tests/activation-code.test.js`, `e2e/activation-code.e2e.js` ACT-E2E-01..02).

## 2. Preconditions
Issue: a signed-in registration admin; the vehicle is ACTIVE; the admin checked the owner's ID card and, if the phone changed, set the new phone first (`contacts.update`). Use: the code is unexpired and unused; the phone is the vehicle's ACTIVE primary contact; a new password of 12–128 characters.

## 3. Successful outcome / postconditions
- Issue — one commit: on the vehicle `activation_code_digest` (sha256 of the code, never the code), `activation_code_expires_at` (+24 hours), `activation_code_issued_by`; audit `ACTIVATION_CODE_ISSUED`. The answer `{vehicleId, code: 'XXXX-XXXX', expiresAt}` is the only place the code appears. A new code replaces the old one.
- Code: 8 characters from the receipt alphabet (no I, O, 0, 1), typed with or without the dash, any case.
- Use (`owners.activate` with the code) — one commit: the account of this phone created (OWNER) or its password set; the vehicle's owner = this account (it may move from another owner account: the unit checked the ID card); the code fields cleared; audit `ACTIVATION_CODE_USED` (+ `OWNER_VEHICLE_LINKED` when moved). Old sessions of an existing account are revoked, as for a receipt.

## 4. Failure and alternate paths
Issue: staff and owners → `FORBIDDEN`; missing / not ACTIVE vehicle → `VEHICLE_NOT_ACTIVE`; no vehicleId → `INVALID_REQUEST`; a race → `BUSY`. Use: unknown, expired or used code, wrong phone, staff account of that phone → the one answer `ACTIVATION_NOT_MATCHED`; guessing is limited per IP (10 / hour, 30 / day) and per code per hour.

## 5. Persistence / external side effects
- `vc_vehicles` (`activation_code_digest`, `activation_code_expires_at`, `activation_code_issued_by`; `owner_user_id` on use)
- `vc_users`, `vc_user_roles` (on use, as UC-OWNER-02)
- `vc_change_audit` (`ACTIVATION_CODE_ISSUED`, `ACTIVATION_CODE_USED`, `OWNER_VEHICLE_LINKED`)
- `vc_rate_limits` (per IP / per code)

## 6. Acceptance trace
- Test case IDs: `ACT-C-01` … `ACT-C-07` (`backend/core/tests/activation-code.test.mjs`); the receipt path unchanged: `OA-00` … `OA-10`.
- Live suite checks `OWNERS.ISSUE_ACTIVATION_CODE.FORBIDDEN`, `.OWNER_FORBIDDEN`, `.INVALID`, `OWNERS.ISSUE_ACTIVATION_CODE` (`backend/gas/scripts/live-owner-checks.mjs`; after the staff cancel, so it answers `VEHICLE_NOT_ACTIVE`; no live code is made).
- Live evidence: open.

## 7. Development notes / explicit gaps
- The code is sha256-hashed without the pepper: 40 bits, one use, 24 hours, rate limited.
- 24 hours is a constant (`ACTIVATION_CODE_HOURS`), not a setting yet.

## 8. Approval conditions
Traceability check PASS; the code never stored; one answer for every miss; the receipt path unchanged (OA-*).

## 9. GitHub Mermaid Preview

```mermaid
sequenceDiagram
  autonumber
  actor Owner as Vehicle owner (at the unit, then on his phone)
  actor Reg as Registration admin
  participant FE as Web app (Vue)
  participant Core as p6vc-core /api/frontend
  participant DB as Firestore
  Owner->>Reg: ลืมทุกอย่าง (no receipt, maybe a new phone) + ID card
  Reg->>Reg: check the ID card against the vehicle
  opt The phone changed
    Reg->>Core: contacts.update(vehicleId, contactPhone)
  end
  Reg->>Core: owners.issueActivationCode(vehicleId) — session, vehicle.change.approve
  alt Vehicle missing / not ACTIVE
    Core-->>Reg: VEHICLE_NOT_ACTIVE
  else ACTIVE
    Core->>DB: ONE commit: vehicle activation_code_digest + expires_at (24 h) + issued_by, audit ACTIVATION_CODE_ISSUED
    Core-->>Reg: {code XXXX-XXXX (shown once), expiresAt}
  end
  Reg->>Owner: the code (on paper / read out)
  Owner->>FE: เปิดใช้บัญชี: the code + the primary phone + a new password
  FE->>Core: owners.activate(receiptCode = the code, phone, newPassword) — public, rate limited
  Core->>DB: the vehicle of this code digest, its contacts, the account of this phone
  alt Unknown / expired / used code or wrong phone
    Core-->>FE: ACTIVATION_NOT_MATCHED (one answer for every miss)
  else Matches
    Core->>DB: ONE commit: account (+ OWNER role) or new password, the vehicle → this account, the code cleared, audit ACTIVATION_CODE_USED (+ OWNER_VEHICLE_LINKED)
    Core-->>FE: {username, created, linked}
  end
```
