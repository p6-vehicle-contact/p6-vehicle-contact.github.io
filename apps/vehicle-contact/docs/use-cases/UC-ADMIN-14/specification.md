# UC-ADMIN-14 — The applicant's history and warning badges at approval
**Status:** BUILT; OFFLINE_VERIFIED; LIVE_PROOF_OPEN
**Actor:** Registration admin (REGISTRATION_ADMIN / SYSTEM_ADMIN) deciding a registration, change or sticker request

## 1. Authority and scope
- Decision: VC-ADR-092 PR 4 (owner 2026-12-05: "บางคนมีพฤติกรรม … ระบบจึงต้องแสดงประวัติที่จำเป็น เพื่อประกอบการพิจารณา"; 2026-12-07 "ข้อ 1 เพิ่มตามเสนอ", "Merge + PR 4"; brief `docs/briefs/BRIEF_OWNER_REQUESTS_20261207.md`).
- API operation: `registrations.applicantHistory` (session, permission `vehicle.registration.approve`; API v1 JSON envelope: POST to p6vc-core `/api/frontend`; core only). The thresholds: the `applicant_watch` setting through `system.config.get` / `system.config.update` (system admin).
- Implementation: `backend/core/src/use-cases/applicant-history.mjs` (reads), `backend/core/src/use-cases/applicant-history-parts.mjs` (facts and rows), `backend/core/src/lib/domain/policies/ApplicantWatchPolicy.js` (setting + badges), `applicantWatchSettings` in `SettingsRegistry.js`.
- VC-ADR-094 (owner 2026-12-08 "ให้ systemadmin มีสิทธิ์นี้เท่านั้น"): API operation `audit.phoneHistory` {phone} (session, permission `audit.read` = SYSTEM_ADMIN only; core only) — the same answer with a mobile number as the subject, no request and no plate (so no plate badge); audit `PHONE_HISTORY_VIEWED` naming the phone. Implementation `backend/core/src/use-cases/phone-history.mjs` (calls `historyOf` of applicant-history.mjs). Tests PH-01..PH-04 (`backend/core/tests/phone-history.test.mjs`). Web: the card "ค้นประวัติด้วยเบอร์มือถือ" on the audit page.
- Diagram source: [sequence.mmd](sequence.mmd).
- Web (VC-ADR-092 PR 5b, FE 0.9.84): the panel "ประวัติผู้ยื่น" on the registration review and the change queue — badges first (red before yellow), four tabs (รถ / คำขอลงทะเบียน / สติกเกอร์ / คำขอแก้ไข), numbers right-aligned, shown only with vehicle.registration.approve (`frontend/src/features/registrations/components/ApplicantHistoryPanel.vue`; tests `tests/applicant-history.test.js`, `e2e/applicant-history.e2e.js` AH-E2E-01..03). Settings (FE 0.9.85): the card "เกณฑ์ข้อสังเกตในการอนุมัติ" on settings → ทั่วไป sets the 11 thresholds (system admin; AW-E2E-01).

## 2. Preconditions
A signed-in registration admin; `requestId` is a registration request or a change / sticker request. The two indexes `vc_registration_requests (contact_phone, _seq DESC)` and `vc_vehicle_contacts (phone, _seq DESC)` are READY.

## 3. Successful outcome / postconditions
- The applicant = the request's contact phone (a change / sticker request: its vehicle's primary contact), found three ways: requests of that phone, vehicles carrying that phone, the owner account of that phone (its vehicles and its change requests).
- The answer `{subject, badges, vehicles, requests, stickers, changes, names, watch, truncated}`:
  - vehicles: plate, status, registered, ended (when, by OWNER / STAFF), days held, retire reason, stolen report, sticker count, print state;
  - requests: status, reviewed when / by whom (name), reject reason code;
  - stickers: every QR of his vehicles (issued / revoked, reasons, revoked by the owner);
  - changes: change and sticker requests (type, status, reviewer, reason; for a change only the field names, never the values);
  - names: the different names used with this phone (at most 10).
  - VC-ADR-095 PR 2 (backend 0.9.142, FE 0.9.91): each vehicle and request carries `buildingCode`, `room`, `buildingLabel` (a building turned off keeps its name); the subject carries the room this request asks for; `rooms` = his ACTIVE vehicles grouped by room + the room asked (`asked: true`). Badge `MANY_ROOMS` (YELLOW) from 2 rooms (fixed, not a setting): e.g. he moved and the old vehicle is still in the old room. The web panel shows a "ห้องพัก:" line and room columns only when someone has a room.
- 13 badges (`ApplicantWatchPolicy.js`), RED: stolen reported, plate held by someone else; YELLOW: plate had someone else, plate ended under someone else lately, new stickers often, vehicles ended often, rejected often, many vehicles in use, one phone many names, many owner accounts, phone changes, a vehicle ended soon after registration, this vehicle's n-th sticker. Thresholds = `applicant_watch` (defaults: 12 months; 2; 2; 2; 3; 2; 2; 90 days; 30 days; 3; 2). A badge informs; nothing is blocked.
- One audit row `APPLICANT_HISTORY_VIEWED` (actor = the admin, entity = the request). A threshold change: audit `APPLICANT_WATCH_UPDATED` before → after.

## 4. Failure and alternate paths
Unknown request → `NOT_FOUND`; no requestId → `INVALID_REQUEST`; staff / owner → `FORBIDDEN`; a bad threshold → `INVALID_SETTING_VALUE` (nothing saved). More than 200 rows a list or 50 vehicles → the newest are shown and `truncated: true`.

## 5. Persistence / external side effects
- Read: `vc_registration_requests`, `vc_change_requests`, `vc_vehicle_contacts`, `vc_vehicles`, `vc_qr_tokens`, `vc_change_audit`, `vc_users`, `vc_settings`.
- Written: `vc_change_audit` (`APPLICANT_HISTORY_VIEWED`); `vc_settings` `applicant_watch` (by `system.config.update`).

## 6. Acceptance trace
- Test case IDs: `AH-01` … `AH-08` (`backend/core/tests/applicant-history.test.mjs`); rooms `RQ-11` … `RQ-15` (`backend/core/tests/residence-history.test.mjs`), web `RQ-W-09` … `RQ-W-12`, e2e `RQ-E2E-05`, `RQ-E2E-06`.
- Live suite checks `REGISTRATIONS.APPLICANT_HISTORY.FORBIDDEN`, `.INVALID`, `.NOT_FOUND`, `REGISTRATIONS.APPLICANT_HISTORY` (the suite's own request; `backend/gas/scripts/live-owner-checks.mjs`).
- Live evidence: open.

## 7. Development notes / explicit gaps
- The sticker pick-up at the unit is not recorded, so "picked up" is not shown; the print state is.
- Rejections keep a reason code only (no free-text note exists).
- Same name with a different phone is not searched (names are not unique; exact phone only).

## 8. Approval conditions
Traceability check PASS; read only apart from the audit row; field values of a change never shown; every list capped.

## 9. GitHub Mermaid Preview

```mermaid
sequenceDiagram
  autonumber
  actor Reg as Registration admin
  participant FE as Web app (Vue) approval screen
  participant Core as p6vc-core /api/frontend
  participant DB as Firestore
  Reg->>FE: open a registration / change / sticker request
  FE->>Core: registrations.applicantHistory(requestId) — session, vehicle.registration.approve
  Core->>DB: round 1: the request (registration or change), the applicant_watch thresholds
  alt No such request
    Core-->>FE: NOT_FOUND
  else Found
    Core->>DB: round 2: requests of this phone (newest 200), contacts of this phone (newest 200), the owner account of this phone, every vehicle of this plate
    Core->>DB: round 3: his vehicles (by phone, requests, account) — each with its QR rows, change requests, audit (newest)
    Core->>DB: round 4: the reviewers' names
    Core->>Core: facts → 13 badges (RED / YELLOW) against the thresholds
    Core->>DB: audit APPLICANT_HISTORY_VIEWED
    Core-->>FE: {subject, badges, vehicles, requests, stickers, changes, names, watch, truncated}
  end
  FE-->>Reg: badges on top, four tabs below — the approver decides
  opt VC-ADR-094: the system admin starts from a mobile number (audit page)
    Reg->>FE: type a mobile number (any Thai form)
    FE->>Core: audit.phoneHistory(phone) — session, audit.read (SYSTEM_ADMIN only)
    Core->>DB: the applicant_watch thresholds; then rounds 2–4 with the phone as the subject (no plate)
    Core->>DB: audit PHONE_HISTORY_VIEWED (who, which phone)
    Core-->>FE: the same answer (subject kind PHONE)
  end
```
