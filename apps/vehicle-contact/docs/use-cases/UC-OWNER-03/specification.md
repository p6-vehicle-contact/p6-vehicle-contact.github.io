# UC-OWNER-03 — Vehicle owner stops using his own vehicle
**Status:** BUILT; OFFLINE_VERIFIED; LIVE_PROOF_OPEN
**Actor:** Vehicle owner (signed in, OWNER role, linked to the vehicle by [UC-OWNER-02](../UC-OWNER-02/specification.md)); officers see the stolen report

## 1. Authority and scope
- Decision: VC-ADR-092 PR 1 (owner 2026-12-05: "ถ้าผู้ใช้รถแจ้งว่า รถคันนี้ไม่ใช้แล้วนะ ระบบเรารองรับอย่างไร"; brief `docs/briefs/BRIEF_OWNER_REQUESTS_20261207.md` approved 2026-12-07 "Approve, start PR 1").
- API operation: `vehicles.retire` (session, permission `vehicle.change.submit` = the OWNER role; API v1 JSON envelope: POST to p6vc-core `/api/frontend`; core only).
- Implementation: `backend/core/src/use-cases/vehicle-retire.mjs` (the reason, the owner check) over the one cancel commit `cancelVehicle` in `backend/core/src/use-cases/vehicle-admin.mjs` (shared with the staff `vehicles.cancel`); the stolen answer in `backend/core/src/lib/application/flows/VehicleReadFlows.js` (`qrResolveFlow`, `vehicleLookupFlow`).
- Diagram source: [sequence.mmd](sequence.mmd).
- Web (VC-ADR-092 PR 5a, FE 0.9.83): "แจ้งเลิกใช้รถคันนี้" on ยานพาหนะของฉัน — reason + note, a warning, then a confirm dialog; the vehicle leaves the list (`frontend/src/features/vehicle-changes/components/MyVehicleActions.vue`; tests `tests/my-vehicle-actions.test.js`, `e2e/owner-actions.e2e.js` OWN-E2E-03/04).

## 2. Preconditions
A signed-in OWNER; the vehicle's `owner_user_id` is this account; the vehicle is ACTIVE; `retention_days` is set (as for the staff cancel). Reason one of `SOLD`, `NOT_USED`, `STOLEN`, `MOVED`, `OTHER`; `OTHER` needs a note; a note is at most 200 characters.

## 3. Successful outcome / postconditions
- At once, no approval (it only takes a right away). One commit: the vehicle INACTIVE (version + 1) with `retire_reason`, `retire_note`, `retired_by_owner = true` and, for `STOLEN`, `stolen_reported_at`; every ACTIVE QR REVOKED with reason `VEHICLE_SOLD` (SOLD), `STOLEN` (STOLEN) or `VEHICLE_CANCELLED` (the rest); a retention job; audit `VEHICLE_RETIRED_BY_OWNER` (actor = the owner).
- The answer: `{vehicleId, status: 'INACTIVE', reason}`. The vehicle leaves "my vehicles".
- A vehicle reported stolen: a scan of its sticker (`qr.resolve`) or a full plate search (`vehicles.lookup`) answers `VEHICLE_REPORTED_STOLEN` and logs `REPORTED_STOLEN` in `vc_lookup_audit`; only on that path is one more row read.

## 4. Failure and alternate paths
Not his vehicle or no such vehicle → `OWNERSHIP_NOT_VERIFIED` (the same, so nothing about another owner's vehicle is told); not ACTIVE → `VEHICLE_NOT_ACTIVE`; bad reason / note → `INVALID_REQUEST`; staff and admins → `FORBIDDEN` (they use `vehicles.cancel`); a race → `BUSY`.

## 5. Persistence / external side effects
- `vc_vehicles` (status, version, `retire_reason`, `retire_note`, `retired_by_owner`, `stolen_reported_at`)
- `vc_qr_tokens` (REVOKED + reason)
- `vc_retention_jobs` (the retention job)
- `vc_change_audit` (`VEHICLE_RETIRED_BY_OWNER`)
- `vc_lookup_audit` (`REPORTED_STOLEN` on a scan / search of a stolen vehicle)
- `vc_settings` (read `retention_days`)

## 6. Acceptance trace
- Test case IDs: `RET-01` … `RET-06` (`backend/core/tests/vehicle-retire.test.mjs`).
- Live suite checks `VEHICLES.RETIRE.FORBIDDEN`, `VEHICLES.RETIRE.INVALID`, `VEHICLES.RETIRE.NOT_OWNER`, `VEHICLES.RETIRE` (`backend/gas/scripts/live-owner-checks.mjs`; after the staff cancel, so the owner's own vehicle answers `VEHICLE_NOT_ACTIVE` — the success commit is the cancel commit, proven live).
- Live evidence: open.

## 7. Development notes / explicit gaps
- The partial search (`vehicles.lookup` with a query) does not yet show the stolen report; the full plate search and the sticker scan do.
- The staff `vehicles.cancel` does not take a reason yet (not needed for this PR; the brief's optional extra).
- Undo: none — the owner registers again (a new request). A wrong "stolen" report is cleared by staff (later PR).

## 8. Approval conditions
Traceability check PASS; another owner's vehicle reads the same as a missing one; the staff cancel unchanged (RET-06); one commit.

## 9. GitHub Mermaid Preview

```mermaid
sequenceDiagram
  autonumber
  actor Owner as Vehicle owner (signed in, OWNER role)
  participant FE as Web app (Vue) รถของฉัน
  participant Core as p6vc-core /api/frontend
  participant DB as Firestore
  actor Officer as Officer (STAFF / admin)
  Owner->>FE: แจ้งเลิกใช้รถคันนี้ + reason (SOLD / NOT_USED / STOLEN / MOVED / OTHER + note)
  FE->>Core: vehicles.retire(vehicleId, reason, note?) — session
  Core->>DB: One round: the vehicle (versioned), retention_days, its QR tokens
  alt Not his vehicle or no such vehicle
    Core-->>FE: OWNERSHIP_NOT_VERIFIED (nothing written)
  else Not ACTIVE any more
    Core-->>FE: VEHICLE_NOT_ACTIVE
  else His ACTIVE vehicle
    Core->>DB: ONE commit: vehicle INACTIVE + retire_reason / retire_note / retired_by_owner (+ stolen_reported_at), every ACTIVE QR REVOKED (VEHICLE_SOLD / STOLEN / VEHICLE_CANCELLED), a retention job, audit VEHICLE_RETIRED_BY_OWNER
    Core-->>FE: {vehicleId, status INACTIVE, reason}
  end
  Officer->>Core: qr.resolve(sticker token) or vehicles.lookup(plate, province)
  alt The vehicle was reported stolen by its owner
    Core->>DB: lookup audit REPORTED_STOLEN
    Core-->>Officer: VEHICLE_REPORTED_STOLEN
  else Otherwise
    Core-->>Officer: as before (QR_REVOKED / not found / the vehicle)
  end
```
