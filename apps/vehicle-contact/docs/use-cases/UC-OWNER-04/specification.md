# UC-OWNER-04 — Vehicle owner asks for a new sticker
**Status:** BUILT; OFFLINE_VERIFIED; LIVE_PROOF_OPEN
**Actor:** Vehicle owner (signed in, OWNER role, linked to the vehicle by [UC-OWNER-02](../UC-OWNER-02/specification.md)); the registration admin approves

## 1. Authority and scope
- Decision: VC-ADR-092 PR 2 (owner 2026-12-05: "แจ้งขอยกเลิก qrcode และ ขอใหม่"; brief `docs/briefs/BRIEF_OWNER_REQUESTS_20261207.md`; owner 2026-12-07 "ยกเลิกทันที" for a lost or stolen sticker, then "Merge + เริ่ม PR 2").
- API operation: `stickers.request` (session, permission `vehicle.change.submit` = the OWNER role; API v1 JSON envelope: POST to p6vc-core `/api/frontend`; core only). Approval: the existing `changes.listPending` / `changes.review`.
- Implementation: `backend/core/src/use-cases/sticker-request.mjs` (the request, the at-once revoke, the approval writes); `changesReview` / `changesListPending` / `changesListMine` in `backend/core/src/use-cases/vehicle-admin.mjs`.
- Diagram source: [sequence.mmd](sequence.mmd).
- Web (VC-ADR-092 PR 5a, FE 0.9.83): "ขอสติกเกอร์ใหม่" on ยานพาหนะของฉัน — reason + note, the at-once revoke told before the confirm; the request shows in "คำขอของฉัน" with a สติกเกอร์ badge; a second one is blocked while one is pending (OWN-E2E-01/02). Staff side (PR 5b, FE 0.9.84): the change queue marks it สติกเกอร์, shows the reason + the owner note, and approves with its own text (AH-E2E-03).

## 2. Preconditions
A signed-in OWNER; the vehicle's `owner_user_id` is this account; the vehicle is ACTIVE; no sticker request of this vehicle is PENDING. Reason one of `LOST`, `DAMAGED`, `STOLEN`, `OTHER`; `OTHER` needs a note; a note is at most 200 characters, no leading = + @.

## 3. Successful outcome / postconditions
- One commit: a `vc_change_requests` row PENDING with `request_type = STICKER` and `proposed_delta = {reason, note}`; audit `STICKER_REQUESTED`. For `LOST` / `STOLEN` also every ACTIVE QR REVOKED at once (reason = the owner's, revoked_by = the owner) + audit `QR_REVOKED`: a found sticker no longer answers a scan. `DAMAGED` / `OTHER` keep the old sticker until approval.
- The answer: `{requestId, status: 'PENDING', revoked}`.
- The queue and the owner's own list show `requestType` (`STICKER` or `CHANGE`).
- `changes.review` APPROVE: one commit — any ACTIVE QR REVOKED, one new ACTIVE QR (the reason, `replaces_qr_id` = the last one), the vehicle back to NOT_PRINTED (the print-state store rule), the request APPROVED, audit `QR_REPLACED` + `CHANGE_APPROVE`. The owner picks the sticker up at the unit. No other field of the vehicle changes.
- REJECT: as for a change request; no new QR; a LOST / STOLEN sticker stays revoked (staff may `qr.issue`).

## 4. Failure and alternate paths
Not his vehicle or no such vehicle → `OWNERSHIP_NOT_VERIFIED` (alike); not ACTIVE → `VEHICLE_NOT_ACTIVE`; a sticker request pending → `STICKER_REQUEST_PENDING` (a change request does not block it); bad reason / note → `INVALID_REQUEST`; staff and admins → `FORBIDDEN` (they use `qr.replace`); approval of a vehicle no longer ACTIVE → `VEHICLE_NOT_ACTIVE`.

## 5. Persistence / external side effects
- `vc_change_requests` (`request_type`, `proposed_delta`, status)
- `vc_qr_tokens` (REVOKED at once for LOST / STOLEN; the new ACTIVE QR at approval)
- `vc_vehicles` (read; `qr_print_state` NOT_PRINTED by the store rule at approval)
- `vc_change_audit` (`STICKER_REQUESTED`, `QR_REVOKED`, `QR_REPLACED`, `CHANGE_APPROVE` / `CHANGE_REJECT`)

## 6. Acceptance trace
- Test case IDs: `STK-01` … `STK-07` (`backend/core/tests/sticker-request.test.mjs`).
- Live suite checks `STICKERS.REQUEST.FORBIDDEN`, `STICKERS.REQUEST.INVALID`, `STICKERS.REQUEST.NOT_OWNER`, `STICKERS.REQUEST` (`backend/gas/scripts/live-owner-checks.mjs`; after the staff cancel, so the owner's own vehicle answers `VEHICLE_NOT_ACTIVE`).
- Live evidence: open.

## 7. Development notes / explicit gaps
- Sticker expiry (`sticker_valid_days`, reason `EXPIRED`) is VC-ADR-092 PR 6.
- The pick-up at the unit is not recorded yet.

## 8. Approval conditions
Traceability check PASS; another owner's vehicle reads the same as a missing one; a change request approved exactly as before (STK-07); one commit per step.

## 9. GitHub Mermaid Preview

```mermaid
sequenceDiagram
  autonumber
  actor Owner as Vehicle owner (signed in, OWNER role)
  participant FE as Web app (Vue) รถของฉัน
  participant Core as p6vc-core /api/frontend
  participant DB as Firestore
  actor Reg as Registration admin
  Owner->>FE: ขอสติกเกอร์ใหม่ + reason (LOST / DAMAGED / STOLEN / OTHER + note)
  FE->>Core: stickers.request(vehicleId, reason, note?) — session
  Core->>DB: One round: the vehicle, its PENDING requests, its QR tokens
  alt Not his vehicle or no such vehicle
    Core-->>FE: OWNERSHIP_NOT_VERIFIED (nothing written)
  else Not ACTIVE / a sticker request already pending
    Core-->>FE: VEHICLE_NOT_ACTIVE / STICKER_REQUEST_PENDING
  else His ACTIVE vehicle
    Core->>DB: ONE commit: vc_change_requests PENDING (request_type STICKER), LOST / STOLEN: every ACTIVE QR REVOKED at once + audit QR_REVOKED, audit STICKER_REQUESTED
    Core-->>FE: {requestId, status PENDING, revoked}
  end
  Reg->>Core: changes.listPending → the request (requestType STICKER), then changes.review(requestId, APPROVE / REJECT)
  alt APPROVE
    Core->>DB: ONE commit: any ACTIVE QR REVOKED, one new ACTIVE QR (the reason, replaces the last), the vehicle back to NOT_PRINTED, request APPROVED, audit QR_REPLACED + CHANGE_APPROVE
    Core-->>Reg: {requestId, status APPROVE} — the sticker is printed and picked up at the unit
  else REJECT
    Core->>DB: request REJECTED (+ reason code), no new QR; a LOST / STOLEN sticker stays revoked
  end
```
