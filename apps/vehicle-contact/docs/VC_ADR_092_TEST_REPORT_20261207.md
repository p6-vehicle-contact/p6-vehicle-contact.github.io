# VC-ADR-092 owner requests + applicant history — test report (2026-12-07)

Owner 2026-12-07: "บันทึกเอกสารการ test". Scope: VC-ADR-092 PR 1–4 of brief `docs/briefs/BRIEF_OWNER_REQUESTS_20261207.md`
(the owner's own requests and the applicant's history at approval). Tech lead: plan, run and record. Synthetic DEV data only.
Live suites wrote only synthetic rows, and the suite purge removed them (0 left each run). The read-backs only read data.

## Result

| PR | What | Version | Offline | Live | Status |
|---|---|---|---|---|---|
| 1 (#531) | `vehicles.retire` — the owner stops using his vehicle; "stolen" told to a scan / plate search | 0.9.135, GAS @190 | RET 6/6, core 398/398 | suite 143/143, DATA_PROOF 7/7 | **PASS — live** |
| 2 (#533) | `stickers.request` — the owner asks for a new sticker; LOST / STOLEN revoked at once | 0.9.136, GAS @191 | STK 7/7, core 405/405 | suite 147/147, DATA_PROOF 7/7 | **PASS — live** |
| 3 (#535) | `owners.issueActivationCode` — a one-time code from the unit; `owners.activate` takes it | 0.9.137, GAS @192 | ACT-C 7/7 + OA-* unchanged, core 412/412 | suite 151/151, DATA_PROOF 7/7 | **PASS — live** |
| 4 (#537) | `registrations.applicantHistory` — history + 13 warning badges; setting `applicant_watch` | 0.9.138, GAS @193 | AH 8/8, core 420/420 | suite 155/155, DATA_PROOF 7/7 | **PASS — live** |

Every PR also passed GAS `npm run check`, web unit tests (vitest 471/471), the use-case SSOT check, the generated maps
check, the file-size check, and CI ("SSOT, frontend, Worker and GAS contracts") before it was merged.

## How each level tests

| Level | What it proves | Where |
|---|---|---|
| Offline (core) | The use case on the in-memory store through the real facade, permissions and DTO: success, every refusal, one commit, nothing written on a refusal | `backend/core/tests/*.test.mjs` |
| Offline (bridge) | Contracts, the index rule (every ordered query has its index), the live-suite coverage (every operation has a live check) | `backend/gas` `npm run check` |
| Live suite | Every one of the operations through the deployed core `/api/frontend` with real sessions per role; synthetic rows purged after | `backend/gas/scripts/run-live-api-suite.mjs --require-authenticated --require-data-proof` |
| DATA_PROOF | A second client reads Firestore back: the suite's vehicle, request, contacts, 5 photos, cancel, QR history, no divergence | `test-results/p6vc-firestore-readback-proof.json` |
| Read-back | A read-only count on live Firestore of the fields / rows this PR writes (no ids, no personal data printed) | scratchpad scripts, counts below |

## PR 1 — `vehicles.retire` (UC-OWNER-03)

| ID | Case | Result |
|---|---|---|
| RET-01 | The owner stops using his vehicle: INACTIVE, every QR revoked, a retention job, the reason kept, audited | PASS |
| RET-02 | Not his vehicle, no such vehicle, staff → refused alike; nothing written | PASS |
| RET-03 | The reason is one of five; OTHER needs a note; a note is at most 200 characters, no formula | PASS |
| RET-04 | Once only: a stopped vehicle cannot be stopped again | PASS |
| RET-05 | Stolen: the sticker scan and the plate search tell the officer; both are logged | PASS |
| RET-06 | Unchanged: staff cancel, a revoked sticker without a stolen report, a plate never registered | PASS |
| VEHICLES.RETIRE.FORBIDDEN | live: staff → `FORBIDDEN` | PASS |
| VEHICLES.RETIRE.INVALID | live: reason `GONE` → `INVALID_REQUEST` | PASS |
| VEHICLES.RETIRE.NOT_OWNER | live: another id → `OWNERSHIP_NOT_VERIFIED` | PASS |
| VEHICLES.RETIRE | live: the owner's own (cancelled) vehicle → `VEHICLE_NOT_ACTIVE` | PASS |
| Read-back | 121 vehicles, 121 ACTIVE; 0 `retired_by_owner`, 0 `stolen_reported_at`, 0 `VEHICLE_RETIRED_BY_OWNER` rows | PASS (the refused checks wrote nothing) |

## PR 2 — `stickers.request` (UC-OWNER-04)

| ID | Case | Result |
|---|---|---|
| STK-01 | LOST: the old sticker stops answering at once; the request waits in the change queue | PASS |
| STK-02 | DAMAGED: the old sticker keeps working until approval; approval = one new ACTIVE QR in the print queue | PASS |
| STK-03 | STOLEN approved after the revoke: the new QR replaces the revoked one; nothing else on the vehicle changes | PASS |
| STK-04 | One pending sticker request per vehicle; a change request does not block it | PASS |
| STK-05 | Rejected: no new QR; a LOST sticker stays revoked (staff can issue one with `qr.issue`) | PASS |
| STK-06 | Refused alike: not his / no such vehicle; staff FORBIDDEN; not ACTIVE; bad reason or note; nothing written | PASS |
| STK-07 | Unchanged: a change request is approved exactly as before; the owner sees both kinds in his own list | PASS |
| STICKERS.REQUEST.FORBIDDEN / .INVALID / .NOT_OWNER / STICKERS.REQUEST | live: `FORBIDDEN` / `INVALID_REQUEST` / `OWNERSHIP_NOT_VERIFIED` / `VEHICLE_NOT_ACTIVE` | PASS ×4 |
| Read-back | 0 STICKER requests, 0 `STICKER_REQUESTED` rows; 121 ACTIVE QR for 121 ACTIVE vehicles | PASS |

## PR 3 — `owners.issueActivationCode` (UC-OWNER-05)

| ID | Case | Result |
|---|---|---|
| ACT-C-01 | The unit issues a code: XXXX-XXXX shown once, only its digest kept, 24 hours, audited | PASS |
| ACT-C-02 | The code + the primary phone open the account (no receipt); the code works once | PASS |
| ACT-C-03 | An expired code, a wrong phone, an unknown code → the same `ACTIVATION_NOT_MATCHED`; nothing written | PASS |
| ACT-C-04 | A new code replaces the old one | PASS |
| ACT-C-05 | The owner changed phone: staff fix the contact, the code moves the vehicle to the new phone's account | PASS |
| ACT-C-06 | Guessing codes hits the per-IP limit | PASS |
| ACT-C-07 | Who may issue: registration admin yes; staff and owner FORBIDDEN; a cancelled vehicle refused | PASS |
| OA-00 … OA-10 | The receipt path of `owners.activate` unchanged | PASS (all) |
| OWNERS.ISSUE_ACTIVATION_CODE.FORBIDDEN / .OWNER_FORBIDDEN / .INVALID / OWNERS.ISSUE_ACTIVATION_CODE | live: `FORBIDDEN` / `FORBIDDEN` / `INVALID_REQUEST` / `VEHICLE_NOT_ACTIVE` | PASS ×4 |
| OWNERS.ACTIVATE.SUCCESS | live: the receipt path still opens an account after the change | PASS |
| Read-back | 0 vehicles with a code, 0 `ACTIVATION_CODE_ISSUED` / `_USED` rows (no live code made) | PASS |

## PR 4 — `registrations.applicantHistory` (UC-ADMIN-14)

Goal (owner 2026-12-07): "ต้องการให้การพิจารณามีเหตุผลประกอบครบทุกด้านเท่าที่เป็นไปได้".

| ID | Case | Result |
|---|---|---|
| AH-01 | A first-time applicant: his request only, no badge; viewing is audited | PASS |
| AH-02 | The four parts: vehicles (held days, who ended it), requests (rejected + reason + reviewer), stickers, changes (field names only) | PASS |
| AH-03 | Badges: rejected often, many vehicles, changing vehicles, quick retire, stolen (red) | PASS |
| AH-04 | The plate: held by someone else (red), had someone else, ended under someone else lately | PASS |
| AH-05 | One phone, two names; a sticker request in the change queue shows the same history | PASS |
| AH-06 | The thresholds are a setting: the system admin changes them, audited; bad values refused | PASS |
| AH-07 | Who may read: registration admin yes; staff and owner FORBIDDEN; unknown request NOT_FOUND | PASS |
| AH-08 | The badge rule: a count reaches its threshold; every other badge stays off | PASS |
| T2-08 | Every ordered query has its index (the 2 new indexes declared) | PASS |
| REGISTRATIONS.APPLICANT_HISTORY.FORBIDDEN / .INVALID / .NOT_FOUND / REGISTRATIONS.APPLICANT_HISTORY | live: `FORBIDDEN` / `INVALID_REQUEST` / `NOT_FOUND` / a real read of the suite's own request (subject, badges, the request listed) | PASS ×4 |
| Indexes | the 2 new indexes created by the deploy and READY before the backend (declared 48, live 46 → 48) | PASS |
| Read-back | no `applicant_watch` row (defaults in force); 1 `APPLICANT_HISTORY_VIEWED` row = the suite's own view (audit rows are kept by design, like every suite run's audit) | PASS |

## Defects found and fixed while testing

| Where | What the test caught | Fix |
|---|---|---|
| PR 2 | T2-08: a two-field query on `vc_change_requests` had no index | Read by `vehicle_id` only (index exists), filter PENDING in code — no new index |
| PR 3 | T2-08: the code lookup was an ordered query with no index | Single-row lookup (`kind: one`) — no index |
| PR 3 | ACT-C-04: the code came from the start of the id, equal in the test store | Built from the last 8 random bytes |
| PR 4 | AH-04: a plate in use cannot be submitted again, so the red badge needed a hand-made request | Test builds that case directly; the badge stays for old / staff-intake requests |

## Not proven live (stated, not hidden)

- ~~A sticker request + approval, issuing and using a code~~ — **proven live 2026-12-08** (#544): STICKERS.REQUEST.SUCCESS,
  OWNERS.ISSUE_ACTIVATION_CODE.SUCCESS, VEHICLES.UPDATE.OWNER_BACK on the suite's synthetic vehicle before the cancel; live
  suite 158/158 through the core (Cloud Run, sourceCommit 22fea92, started 2026-12-08T01:01Z), DATA_PROOF 7/7 in the same run
  (RB-07: 4 QR rows REGISTRATION_APPROVED>STOLEN, NEW>DAMAGED, DAMAGED>LOST, LOST>VEHICLE_CANCELLED, both chains), purge 40
  rows, 0 left.
- The owner stopping a vehicle: no separate live success — it is the same commit as the staff cancel (proven live every run);
  the owner path is proven offline (RET-01..06).
- The web screens behind sign-in were not driven on the hosted site (no password is typed into the hosted app); they are proven
  by e2e (OWN / AH / AW / ACT-E2E) and the hosted public activation page (FE 0.9.86) was checked read only.
- The sticker pick-up at the unit is not recorded by the system, so it cannot be tested.

## Evidence locations

- Live suite reports (each run): `test-results/p6vc-live-api-suite.json`, `test-results/p6vc-live-owner-dev-regression.json`,
  `test-results/p6vc-firestore-readback-proof.json`, `test-results/p6vc-live-suite-purge.json` (local, not committed).
- Proof records: `docs/CURRENT_DELIVERY_STATUS.md`, `docs/DECISION_LOG.md` (VC-ADR-092), PRs #532, #534, #536.
- Use cases: `docs/use-cases/UC-OWNER-03`, `UC-OWNER-04`, `UC-OWNER-05`, `UC-ADMIN-14`; traceability rows in `docs/traceability-matrix.md`.
