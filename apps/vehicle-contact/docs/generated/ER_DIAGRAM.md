# ER diagram: ความสัมพันธ์ของข้อมูล

> สร้างจาก `schema/database.schema.json` และ `schema/data-dictionary.th.json` ด้วย `scripts/gen-data-dictionary.mjs` **ห้ามแก้ด้วยมือ** CI ตรวจว่าตรงกับโครงสร้างจริง

เส้นแต่ละเส้นคือการอ้างรหัสข้ามตาราง ฐานข้อมูล (Firestore) ไม่บังคับให้เอง โค้ดเป็นผู้ตรวจ บันทึกการแก้ไขและสมุดงานระบบอ้างได้หลายตารางผ่าน `entity_id` จึงไม่มีเส้น รายละเอียดทุกช่องอยู่ใน [DATA_DICTIONARY.md](DATA_DICTIONARY.md)

## ภาพรวม

```mermaid
erDiagram
  vc_organizations |o--o{ vc_users : "มีผู้ใช้"
  vc_organizations |o--o{ vc_vehicles : "มีรถ"
  vc_users ||--o{ vc_user_roles : "มีบทบาท"
  vc_users ||--o{ vc_user_permissions : "มีสิทธิ์เพิ่ม"
  vc_users ||--o{ vc_user_identities : "ผูก Google"
  vc_users ||--o{ vc_sessions : "เข้าใช้"
  vc_users |o--o{ vc_vehicles : "เป็นเจ้าของ"
  vc_users ||--o{ vc_change_requests : "ส่งคำขอ"
  vc_users |o--o{ vc_security_events : "เข้าสู่ระบบ"
  vc_campaigns ||--o{ vc_photo_staging : "รับรูป"
  vc_campaigns ||--o{ vc_registration_requests : "รับคำขอ"
  vc_vehicles ||--o{ vc_registration_requests : "เกิดจากคำขอ"
  vc_photo_staging ||--o| vc_vehicle_photos : "กลายเป็นรูปรถ"
  vc_vehicles ||--o{ vc_vehicle_contacts : "มีผู้ติดต่อ"
  vc_vehicles ||--o{ vc_vehicle_photos : "มีรูป 5 ด้าน"
  vc_vehicles ||--o{ vc_qr_tokens : "มีสติกเกอร์"
  vc_vehicles ||--o{ vc_change_requests : "มีคำขอแก้"
  vc_vehicles ||--o{ vc_retention_jobs : "มีงานลบ"
  vc_vehicles ||--o{ vc_lookup_audit : "ถูกค้น"
  vc_vehicles |o--o{ vc_room_guards : "เข้าห้องล่าสุด"
```

## รถ

- `vc_vehicles` รถ
- `vc_vehicle_contacts` ผู้ติดต่อของรถ
- `vc_qr_tokens` สติกเกอร์ QR
- `vc_vehicle_photos` รูปรถ
- `vc_room_guards` ตัวกันจำนวนรถต่อห้อง

```mermaid
erDiagram
  vc_vehicles {
    string vehicle_id PK
    string organization_id FK
    string owner_user_id FK
  }
  vc_vehicle_contacts {
    string contact_id PK
    string vehicle_id FK
  }
  vc_qr_tokens {
    string qr_id PK
    string vehicle_id FK
    string replaces_qr_id FK
  }
  vc_vehicle_photos {
    string photo_id PK, FK
    string vehicle_id FK
  }
  vc_room_guards {
    string guard_key PK
    string last_vehicle_id FK
  }
  vc_organizations |o--o{ vc_vehicles : "มีรถ"
  vc_users |o--o{ vc_vehicles : "เป็นเจ้าของ"
  vc_photo_staging ||--o| vc_vehicle_photos : "กลายเป็นรูปรถ"
  vc_vehicles ||--o{ vc_vehicle_contacts : "มีผู้ติดต่อ"
  vc_vehicles ||--o{ vc_vehicle_photos : "มีรูป 5 ด้าน"
  vc_vehicles ||--o{ vc_qr_tokens : "มีสติกเกอร์"
  vc_qr_tokens |o--o{ vc_qr_tokens : "แทนดวงเดิม"
  vc_vehicles |o--o{ vc_room_guards : "เข้าห้องล่าสุด"
```

## ลงทะเบียน

- `vc_campaigns` แคมเปญ
- `vc_photo_staging` รูปที่อัปโหลดรอใช้
- `vc_registration_requests` คำขอลงทะเบียน
- `vc_change_requests` คำขอแก้ไขและคำขอสติกเกอร์

```mermaid
erDiagram
  vc_campaigns {
    string campaign_id PK
  }
  vc_photo_staging {
    string photo_id PK
    string campaign_id FK
  }
  vc_registration_requests {
    string request_id PK
    string vehicle_id FK
    string campaign_id FK
  }
  vc_change_requests {
    string change_id PK
    string vehicle_id FK
    string submitted_by FK
  }
  vc_users ||--o{ vc_change_requests : "ส่งคำขอ"
  vc_campaigns ||--o{ vc_photo_staging : "รับรูป"
  vc_campaigns ||--o{ vc_registration_requests : "รับคำขอ"
  vc_vehicles ||--o{ vc_registration_requests : "เกิดจากคำขอ"
  vc_vehicles ||--o{ vc_change_requests : "มีคำขอแก้"
```

## ผู้ใช้และหน่วยงาน

- `vc_organizations` หน่วยงาน
- `vc_users` บัญชีผู้ใช้
- `vc_user_identities` บัญชี Google ที่ผูกไว้
- `vc_user_roles` บทบาทของผู้ใช้
- `vc_user_permissions` สิทธิ์เพิ่มรายคน
- `vc_sessions` การเข้าใช้

```mermaid
erDiagram
  vc_organizations {
    string organization_id PK
    string parent_id FK
  }
  vc_users {
    string user_id PK
    string org_id FK
  }
  vc_user_identities {
    string identity_id PK
    string user_id FK
  }
  vc_user_roles {
    string assignment_id PK
    string user_id FK
  }
  vc_user_permissions {
    string assignment_id PK
    string user_id FK
  }
  vc_sessions {
    string session_id PK
    string user_id FK
  }
  vc_organizations |o--o{ vc_organizations : "สังกัด"
  vc_organizations |o--o{ vc_users : "มีผู้ใช้"
  vc_users ||--o{ vc_user_roles : "มีบทบาท"
  vc_users ||--o{ vc_user_permissions : "มีสิทธิ์เพิ่ม"
  vc_users ||--o{ vc_user_identities : "ผูก Google"
  vc_users ||--o{ vc_sessions : "เข้าใช้"
```

## การลบและบันทึก

- `vc_retention_jobs` งานลบถาวร
- `vc_change_audit` บันทึกการแก้ไข
- `vc_lookup_audit` บันทึกการค้นและสแกน
- `vc_security_events` บันทึกการเข้าสู่ระบบ
- `vc_operation_journal` สมุดงานระบบ
- `vc_idempotency` กันส่งซ้ำ
- `vc_rate_limits` ตัวนับกันยิงถี่

```mermaid
erDiagram
  vc_retention_jobs {
    string job_id PK
    string vehicle_id FK
  }
  vc_change_audit {
    string audit_id PK
  }
  vc_lookup_audit {
    string audit_id PK
    string vehicle_id FK
  }
  vc_security_events {
    string event_id PK
    string user_id FK
  }
  vc_operation_journal {
    string event_id PK
  }
  vc_idempotency {
    string key PK
  }
  vc_rate_limits {
    string key PK
  }
  vc_users |o--o{ vc_security_events : "เข้าสู่ระบบ"
  vc_vehicles ||--o{ vc_retention_jobs : "มีงานลบ"
  vc_vehicles ||--o{ vc_lookup_audit : "ถูกค้น"
```

## ตั้งค่า

- `vc_settings` ค่าตั้งของระบบ
- `vc_reference_values` รายการอ้างอิง

```mermaid
erDiagram
  vc_settings {
    string key PK
  }
  vc_reference_values {
    string reference_id PK
    string parent_code FK
  }
  vc_reference_values |o--o{ vc_reference_values : "อยู่ใต้"
```

## รูปใน Google Drive

รูปไม่ได้อยู่ในฐานข้อมูล แถวใน `vc_photo_staging` และ `vc_vehicle_photos` เก็บรหัสไฟล์ (`storage_ref`) ส่วน `vc_vehicles.photo_folder_id` เก็บรหัสโฟลเดอร์ของรถ
