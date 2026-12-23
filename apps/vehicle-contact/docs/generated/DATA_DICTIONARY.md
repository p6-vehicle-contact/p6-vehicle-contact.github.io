# Data dictionary: พจนานุกรมข้อมูล

> สร้างจาก `schema/database.schema.json` และ `schema/data-dictionary.th.json` ด้วย `scripts/gen-data-dictionary.mjs` **ห้ามแก้ด้วยมือ** CI ตรวจว่าตรงกับโครงสร้างจริง

- PK = รหัสประจำแถว, FK = อ้างถึงตารางอื่น
- "จำกัด" = ข้อมูลบุคคลหรือความลับ แสดงเฉพาะผู้มีสิทธิ์

## สรุปทุกตาราง

| ตาราง | คืออะไร | เมื่อลบรถถาวร |
|---|---|---|
| [`vc_vehicles`](#vc_vehicles) | รถ | ลบ |
| [`vc_vehicle_contacts`](#vc_vehicle_contacts) | ผู้ติดต่อของรถ | ลบ |
| [`vc_qr_tokens`](#vc_qr_tokens) | สติกเกอร์ QR | ลบ |
| [`vc_vehicle_photos`](#vc_vehicle_photos) | รูปรถ | ลบแถว และย้ายไฟล์ไปถังขยะ Drive |
| [`vc_campaigns`](#vc_campaigns) | แคมเปญ | เก็บ |
| [`vc_photo_staging`](#vc_photo_staging) | รูปที่อัปโหลดรอใช้ | เก็บ ไม่มีข้อมูลบุคคล |
| [`vc_registration_requests`](#vc_registration_requests) | คำขอลงทะเบียน | ลบ |
| [`vc_change_requests`](#vc_change_requests) | คำขอแก้ไขและคำขอสติกเกอร์ | ลบ |
| [`vc_room_guards`](#vc_room_guards) | ตัวกันจำนวนรถต่อห้อง | เก็บ ไม่มีข้อมูลบุคคล |
| [`vc_organizations`](#vc_organizations) | หน่วยงาน | เก็บ |
| [`vc_users`](#vc_users) | บัญชีผู้ใช้ | เก็บ |
| [`vc_user_identities`](#vc_user_identities) | บัญชี Google ที่ผูกไว้ | เก็บ |
| [`vc_user_roles`](#vc_user_roles) | บทบาทของผู้ใช้ | เก็บ |
| [`vc_user_permissions`](#vc_user_permissions) | สิทธิ์เพิ่มรายคน | เก็บ |
| [`vc_sessions`](#vc_sessions) | การเข้าใช้ | เก็บ |
| [`vc_retention_jobs`](#vc_retention_jobs) | งานลบถาวร | เก็บเป็นหลักฐานการลบ |
| [`vc_change_audit`](#vc_change_audit) | บันทึกการแก้ไข | เก็บตามอายุที่ตั้ง |
| [`vc_lookup_audit`](#vc_lookup_audit) | บันทึกการค้นและสแกน | เก็บตามอายุที่ตั้ง |
| [`vc_security_events`](#vc_security_events) | บันทึกการเข้าสู่ระบบ | เก็บ |
| [`vc_operation_journal`](#vc_operation_journal) | สมุดงานระบบ | เก็บ |
| [`vc_idempotency`](#vc_idempotency) | กันส่งซ้ำ | เก็บ ลบเองใน 30 วัน |
| [`vc_rate_limits`](#vc_rate_limits) | ตัวนับกันยิงถี่ | เก็บ ลบเองใน 2 วัน |
| [`vc_settings`](#vc_settings) | ค่าตั้งของระบบ | เก็บ |
| [`vc_reference_values`](#vc_reference_values) | รายการอ้างอิง | เก็บ |

## รถ

### vc_vehicles

รถ: รถที่อนุมัติแล้ว หนึ่งแถวต่อหนึ่งการลงทะเบียน

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `vehicle_id` | รหัสรถ | string | PK |  |
| `plate_normalized` | ป้ายทะเบียนแบบตัดช่องว่าง เช่น 1กท1234 | string |  |  |
| `province_code` | รหัสจังหวัดของป้าย | string |  |  |
| `vehicle_type` | ประเภทรถ | string |  |  |
| `make` | ยี่ห้อ | string |  |  |
| `model` | รุ่น | string |  |  |
| `color` | สี | string |  |  |
| `status` | ACTIVE ใช้งาน / SUSPENDED พัก / INACTIVE ยกเลิกแล้ว | string |  |  |
| `version` | เลขรุ่นของแถว ใช้กันสองคนแก้ทับกัน | integer |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |
| `created_by` | ผู้สร้าง | string |  |  |
| `updated_by` | ผู้แก้ล่าสุด | string |  |  |
| `plate_type` | ประเภทป้าย | string |  |  |
| `organization_id` | หน่วยงานของผู้ลงทะเบียน | string | FK → `vc_organizations.organization_id` |  |
| `owner_user_id` | บัญชีเจ้าของรถ ว่างจนกว่าเจ้าของเปิดบัญชี | string | FK → `vc_users.user_id` | จำกัด |
| `sticker_category` | ประเภทบุคคล กำหนดสีสติกเกอร์ | string |  |  |
| `qr_print_state` | พิมพ์สติกเกอร์แล้วหรือยัง | string |  |  |
| `qr_printed_at` | เวลาที่พิมพ์ล่าสุด | string |  |  |
| `plate_series` | หมวดของป้าย เช่น 1กท ใช้ค้นบางส่วน | string |  |  |
| `plate_letters` | ตัวอักษรของป้าย เช่น กท | string |  |  |
| `plate_number` | ตัวเลขของป้าย เช่น 1234 | string |  |  |
| `photo_folder_id` | รหัสโฟลเดอร์รูปของรถใน Google Drive | string |  |  |
| `photo_folder_path` | ที่อยู่ของโฟลเดอร์รูป เช่น รถ/พิษณุโลก/กข 1234 พิษณุโลก ว่างหรือไม่ตรงกับป้าย = งานกลางคืนจัดให้ | string |  |  |
| `retire_reason` | เหตุผลที่เลิกใช้: SOLD / NOT_USED / STOLEN / MOVED / OTHER | string |  |  |
| `retire_note` | คำอธิบายของเจ้าของตอนแจ้งเลิกใช้ | string |  | จำกัด |
| `retired_by_owner` | จริง = เจ้าของแจ้งเลิกใช้เอง | boolean |  |  |
| `stolen_reported_at` | เวลาที่เจ้าของแจ้งว่ารถหาย | string |  |  |
| `activation_code_digest` | ค่าแฮชของรหัสเปิดบัญชีที่หน่วยออกให้ | string |  | จำกัด |
| `activation_code_expires_at` | รหัสเปิดบัญชีหมดอายุเมื่อใด | string |  |  |
| `activation_code_issued_by` | ผู้ออกรหัสเปิดบัญชี | string |  |  |
| `building_code` | รหัสอาคารบ้านพัก ว่าง = ไม่ได้พักอาศัย | string |  |  |
| `room` | เลขห้อง ว่าง = ไม่ได้พักอาศัย | string |  |  |

### vc_vehicle_contacts

ผู้ติดต่อของรถ: ชื่อและเบอร์โทรของผู้ที่ให้ติดต่อ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `contact_id` | รหัสผู้ติดต่อ | string | PK |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `display_name` | ชื่อผู้ติดต่อ | string |  | จำกัด |
| `phone_e164` | เบอร์โทรแบบสากล +66… | string |  | จำกัด |
| `phone` | เบอร์โทรแบบไทย 0… | string |  | จำกัด |
| `relationship` | ความสัมพันธ์กับรถ | string |  |  |
| `is_primary` | เป็นผู้ติดต่อหลัก | boolean |  |  |
| `status` | สถานะ | string |  |  |
| `verified_at` | เวลาที่ยืนยันข้อมูล | datetime |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

### vc_qr_tokens

สติกเกอร์ QR: รหัส QR ของสติกเกอร์แต่ละดวง รถหนึ่งคันมีดวงที่ใช้ได้ดวงเดียว

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `qr_id` | รหัสสติกเกอร์ | string | PK |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `token_digest` | ค่าแฮชของรหัส QR ใช้ค้นตอนสแกน | string |  | จำกัด |
| `issued_at` | เวลาที่ออก | datetime |  |  |
| `revoked_at` | เวลาที่เพิกถอน | datetime |  |  |
| `issued_by` | ผู้ออก | string |  |  |
| `reason` | เหตุผลที่ออก | string |  |  |
| `status` | ACTIVE ใช้ได้ / REVOKED เพิกถอนแล้ว | string |  |  |
| `issue_note` | หมายเหตุการออก | string |  |  |
| `replaces_qr_id` | แทนสติกเกอร์ดวงใด | string | FK → `vc_qr_tokens.qr_id` |  |
| `revoked_by` | ผู้เพิกถอน | string |  |  |
| `revoke_reason` | เหตุผลที่เพิกถอน | string |  |  |
| `revoke_note` | หมายเหตุการเพิกถอน | string |  |  |
| `qr_token` | รหัส QR ตัวจริง ใช้พิมพ์ซ้ำ | string |  | จำกัด |
| `valid_from` | วันเริ่มใช้ | string |  |  |
| `valid_until` | วันสุดท้ายที่ใช้ได้ | string |  |  |

### vc_vehicle_photos

รูปรถ: รูปที่อนุมัติแล้ว 5 ด้านต่อคัน ตัวไฟล์อยู่ใน Google Drive

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `photo_id` | รหัสรูป ใช้ค่าเดิมจากตอนอัปโหลด | string | PK, FK → `vc_photo_staging.photo_id` |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `slot` | ด้านของรถ: FRONT หน้า, REAR หลัง, LEFT ซ้าย, RIGHT ขวา, FRONT_ANGLE หน้าเฉียง | string |  |  |
| `storage_ref` | รหัสไฟล์รูปใน Google Drive | string |  | จำกัด |
| `mime_type` | ชนิดไฟล์รูป | string |  |  |
| `size_bytes` | ขนาดไฟล์ (ไบต์) | integer |  |  |
| `status` | สถานะ | string |  |  |
| `version` | เลขรุ่น เพิ่มเมื่อเปลี่ยนรูป | integer |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |

### vc_room_guards

ตัวกันจำนวนรถต่อห้อง: หนึ่งแถวต่อห้อง กันสองคนอนุมัติเกินโควตาพร้อมกัน

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `guard_key` | อาคาร\|ห้อง | string | PK |  |
| `building_code` | รหัสอาคารบ้านพัก | string |  |  |
| `room` | เลขห้อง | string |  |  |
| `last_vehicle_id` | รถคันล่าสุดที่เข้าห้องนี้ | string | FK → `vc_vehicles.vehicle_id` |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |
| `updated_by` | ผู้แก้ล่าสุด | string |  |  |

## ลงทะเบียน

### vc_campaigns

แคมเปญ: ช่วงรับลงทะเบียน พร้อมรหัสและลิงก์สำหรับกรอก

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `campaign_id` | รหัสแคมเปญ | string | PK |  |
| `token_digest` | ค่าแฮชของรหัสแคมเปญ | string |  | จำกัด |
| `starts_at` | วันเริ่มรับ | datetime |  |  |
| `ends_at` | วันสิ้นสุด | datetime |  |  |
| `max_submissions` | รับได้สูงสุดกี่คำขอ | integer |  |  |
| `submitted_count` | รับไปแล้วกี่คำขอ | integer |  |  |
| `revoked_at` | เวลาที่ปิดก่อนกำหนด | datetime |  |  |
| `status` | สถานะ | string |  |  |
| `created_by` | ผู้สร้าง | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `campaign_name` | ชื่อแคมเปญ | string |  |  |
| `campaign_token` | รหัสแคมเปญที่ส่งต่อได้ | string |  |  |
| `public_intake` | จริง = ประชาชนกรอกเองได้ | boolean |  |  |

### vc_photo_staging

รูปที่อัปโหลดรอใช้: รูปที่อัปโหลดระหว่างกรอกคำขอ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `photo_id` | รหัสรูป | string | PK |  |
| `campaign_id` | รหัสแคมเปญ | string | FK → `vc_campaigns.campaign_id` |  |
| `slot` | ด้านของรถ: FRONT หน้า, REAR หลัง, LEFT ซ้าย, RIGHT ขวา, FRONT_ANGLE หน้าเฉียง | string |  |  |
| `storage_ref` | รหัสไฟล์รูปใน Google Drive | string |  | จำกัด |
| `mime_type` | ชนิดไฟล์รูป | string |  |  |
| `size_bytes` | ขนาดไฟล์ (ไบต์) | integer |  |  |
| `status` | STAGED รอส่ง / CLAIMED ใช้ในคำขอแล้ว / EXPIRED หมดเวลา | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `used_at` | เวลาที่คำขอนำไปใช้ | datetime |  |  |

### vc_registration_requests

คำขอลงทะเบียน: คำขอหนึ่งใบ มีข้อมูลที่กรอกทั้งหมด

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `request_id` | รหัสคำขอ | string | PK |  |
| `vehicle_id` | รหัสรถ จองไว้ตั้งแต่ตอนส่งคำขอ | string | FK → `vc_vehicles.vehicle_id` |  |
| `campaign_id` | รหัสแคมเปญ | string | FK → `vc_campaigns.campaign_id` |  |
| `status` | PENDING_APPROVAL รอพิจารณา / APPROVED / REJECTED / EXPIRED | string |  |  |
| `submitted_at` | เวลาที่ส่ง | datetime |  |  |
| `reviewed_by` | ผู้พิจารณา | string |  |  |
| `reviewed_at` | เวลาที่พิจารณา | datetime |  |  |
| `review_reason` | รหัสเหตุผลที่ปฏิเสธ | string |  |  |
| `review_note` | ข้อความถึงผู้ยื่นเมื่อปฏิเสธ | string |  | จำกัด |
| `application_json` | ข้อมูลที่กรอกทั้งหมด รวมรายการรูป | string |  | จำกัด |
| `contact_phone` | เบอร์โทรผู้ยื่น ใช้ค้นประวัติ | string |  | จำกัด |
| `idempotency_key` | รหัสกันส่งซ้ำ | string |  |  |
| `source` | STAFF เจ้าหน้าที่กรอก / PUBLIC ผู้ยื่นกรอกเอง | string |  |  |
| `receipt_code` | เลขใบรับ P6-XXXX-XX | string |  |  |
| `possible_duplicate` | จริง = อาจซ้ำกับรถหรือคำขอที่มีอยู่ | boolean |  |  |
| `photo_folder_id` | รหัสโฟลเดอร์รูปของคำขอที่รอพิจารณาหรือไม่อนุมัติ ว่าง = งานกลางคืนยังไม่ได้จัด | string |  |  |
| `photo_folder_path` | ที่อยู่ของโฟลเดอร์นั้น เช่น รอพิจารณา/กข 1234 พิษณุโลก ไม่ตรงกับสถานะ = งานกลางคืนย้ายให้ | string |  |  |

### vc_change_requests

คำขอแก้ไขและคำขอสติกเกอร์: คำขอของเจ้าของรถที่รอผู้อนุมัติ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `change_id` | รหัสคำขอ | string | PK |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `proposed_delta` | สิ่งที่ขอแก้ | string |  | จำกัด |
| `status` | PENDING / APPROVED / REJECTED | string |  |  |
| `submitted_by` | ผู้ส่งคำขอ | string | FK → `vc_users.user_id` |  |
| `submitted_at` | เวลาที่ส่ง | datetime |  |  |
| `reviewed_by` | ผู้พิจารณา | string |  |  |
| `reviewed_at` | เวลาที่พิจารณา | datetime |  |  |
| `review_reason` | รหัสเหตุผลที่ปฏิเสธ | string |  |  |
| `request_type` | STICKER = ขอสติกเกอร์ ว่าง = ขอแก้ข้อมูล | string |  |  |

## ผู้ใช้และหน่วยงาน

### vc_organizations

หน่วยงาน: หน่วยงานแบบมีลำดับชั้น

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `organization_id` | รหัสหน่วยงาน | string | PK |  |
| `name` | ชื่อหน่วยงาน | string |  |  |
| `org_type` | ประเภทหน่วยงาน | string |  |  |
| `parent_id` | หน่วยงานที่สังกัด | string | FK → `vc_organizations.organization_id` |  |
| `status` | สถานะ | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

### vc_users

บัญชีผู้ใช้: บัญชีเจ้าหน้าที่และเจ้าของรถ บัญชีเจ้าของรถใช้เบอร์โทรเป็นชื่อผู้ใช้

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `user_id` | รหัสผู้ใช้ | string | PK |  |
| `username_normalized` | ชื่อผู้ใช้ | string |  |  |
| `display_name` | ชื่อที่แสดง | string |  |  |
| `password_hash` | ค่าแฮชของรหัสผ่าน | string |  | จำกัด |
| `password_salt` | ค่าผสมของแฮชแบบเก่า | string |  | จำกัด |
| `password_change_required` | จริง = ต้องตั้งรหัสใหม่ก่อนใช้ | boolean |  |  |
| `status` | ACTIVE ใช้งาน / SUSPENDED ระงับ | string |  |  |
| `org_id` | หน่วยงานที่สังกัด | string | FK → `vc_organizations.organization_id` |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

### vc_user_identities

บัญชี Google ที่ผูกไว้: ใช้เข้าสู่ระบบด้วย Google

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `identity_id` | รหัสการผูก | string | PK |  |
| `user_id` | รหัสผู้ใช้ | string | FK → `vc_users.user_id` |  |
| `provider` | ผู้ให้บริการ | string |  |  |
| `provider_sub` | รหัสผู้ใช้ฝั่งผู้ให้บริการ | string |  |  |
| `linked_at` | เวลาที่ผูก | datetime |  |  |

### vc_user_roles

บทบาทของผู้ใช้: หนึ่งแถวต่อหนึ่งบทบาท สิทธิ์ของแต่ละบทบาทอยู่ในโค้ด

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `assignment_id` | รหัสการมอบบทบาท | string | PK |  |
| `user_id` | รหัสผู้ใช้ | string | FK → `vc_users.user_id` |  |
| `role_id` | ชื่อบทบาท เช่น SYSTEM_ADMIN | string |  |  |
| `status` | สถานะ | string |  |  |

### vc_user_permissions

สิทธิ์เพิ่มรายคน: สิทธิ์ที่ให้เพิ่มนอกจากบทบาท

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `assignment_id` | รหัสการให้สิทธิ์ | string | PK |  |
| `user_id` | รหัสผู้ใช้ | string | FK → `vc_users.user_id` |  |
| `permission` | ชื่อสิทธิ์ | string |  |  |
| `status` | สถานะ | string |  |  |

### vc_sessions

การเข้าใช้: การเข้าสู่ระบบแต่ละครั้ง

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `session_id` | รหัสการเข้าใช้ | string | PK |  |
| `user_id` | รหัสผู้ใช้ | string | FK → `vc_users.user_id` |  |
| `token_digest` | ค่าแฮชของกุญแจเข้าใช้ | string |  | จำกัด |
| `status` | สถานะ | string |  |  |
| `issued_at` | เวลาเข้า | datetime |  |  |
| `expires_at` | หมดอายุเมื่อใด | datetime |  |  |
| `idle_timeout_minutes` | ไม่ใช้งานกี่นาทีจึงหลุด | integer |  |  |
| `last_seen_at` | ใช้งานล่าสุด | datetime |  |  |
| `revoked_at` | เวลาที่ถูกตัด | datetime |  |  |
| `access_json` | บทบาทและสิทธิ์ ณ เวลาที่เข้า | string |  |  |

## การลบและบันทึก

### vc_retention_jobs

งานลบถาวร: เกิดเมื่อยกเลิกรถ รอครบกำหนดและมีผู้อนุมัติ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `job_id` | รหัสงาน | string | PK |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `due_at` | ครบกำหนดลบเมื่อใด | datetime |  |  |
| `status` | WAITING_RETENTION รอ / DELETION_APPROVED อนุมัติแล้ว / DELETION_IN_PROGRESS กำลังลบ / DELETION_FAILED / DELETION_COMPLETED | string |  |  |
| `approved_by` | ผู้อนุมัติลบ | string |  |  |
| `approved_at` | เวลาที่อนุมัติ | datetime |  |  |
| `attempts` | ลองไปกี่ครั้ง | integer |  |  |
| `last_error` | ข้อผิดพลาดล่าสุด | string |  |  |
| `legal_hold` | จริง = พักการลบ | boolean |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

### vc_change_audit

บันทึกการแก้ไข: ใครทำอะไรกับข้อมูลใด เมื่อใด

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `audit_id` | รหัสบันทึก | string | PK |  |
| `actor_id` | ผู้ทำรายการ | string |  |  |
| `entity_type` | ชนิดของสิ่งที่ถูกแก้ | string |  |  |
| `entity_id` | รหัสของสิ่งที่ถูกแก้ | string |  |  |
| `action` | การกระทำ | string |  |  |
| `redacted_summary` | สรุปโดยไม่มีข้อมูลบุคคล | string |  | จำกัด |
| `correlation_id` | รหัสโยงรายการที่เกิดพร้อมกัน | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `client_ip` | หมายเลข IP ต้นทาง | string |  | จำกัด |

### vc_lookup_audit

บันทึกการค้นและสแกน: ใครค้นหรือสแกนรถคันใด

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `audit_id` | รหัสบันทึก | string | PK |  |
| `actor_id` | ผู้ทำรายการ | string |  |  |
| `vehicle_id` | รหัสรถ | string | FK → `vc_vehicles.vehicle_id` |  |
| `lookup_source` | มาจากการค้นป้าย สแกน QR หรือเปิดรายละเอียด | string |  |  |
| `result` | ผลลัพธ์ | string |  |  |
| `correlation_id` | รหัสโยงรายการที่เกิดพร้อมกัน | string |  |  |
| `query_text` | คำที่ใช้ค้นบางส่วน อาจมีเลขป้าย | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `client_ip` | หมายเลข IP ต้นทาง | string |  | จำกัด |

### vc_security_events

บันทึกการเข้าสู่ระบบ: สำเร็จและไม่สำเร็จ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `event_id` | รหัสเหตุการณ์ | string | PK |  |
| `username_digest` | ค่าแฮชของชื่อผู้ใช้ | string |  | จำกัด |
| `status` | SUCCESS / FAILED | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `client_ip` | หมายเลข IP ต้นทาง | string |  | จำกัด |
| `user_id` | ผู้ใช้ เฉพาะครั้งที่สำเร็จ | string | FK → `vc_users.user_id` |  |

### vc_operation_journal

สมุดงานระบบ: งานหลายขั้นที่ต้องทำต่อให้จบ เช่น ไฟล์รูปเก่าที่รอลบ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `event_id` | รหัสงาน | string | PK |  |
| `operation` | คำสั่งที่ทำ | string |  |  |
| `entity_id` | รหัสของสิ่งที่เกี่ยวข้อง | string |  |  |
| `actor_id` | ผู้ทำรายการ | string |  |  |
| `status` | สถานะ | string |  |  |
| `detail_json` | รายละเอียดสำหรับทำต่อ | string |  | จำกัด |
| `created_at` | เวลาที่สร้าง | datetime |  |  |

### vc_idempotency

กันส่งซ้ำ: กดส่งซ้ำได้คำตอบเดิม ไม่เกิดคำขอซ้ำ

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `key` | ค่าแฮชของรหัสกันส่งซ้ำ | string | PK |  |
| `operation` | คำสั่งที่ทำ | string |  |  |
| `actor_id` | ผู้ทำรายการ | string |  |  |
| `request_digest` | ค่าแฮชของคำขอ | string |  |  |
| `result_json` | คำตอบเดิม | string |  | จำกัด |
| `status` | สถานะ | string |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |

### vc_rate_limits

ตัวนับกันยิงถี่: จำนวนครั้งต่อ IP ต่อช่วงเวลา

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `key` | ชนิด:ช่วงเวลา:แฮช IP | string | PK |  |
| `count` | จำนวนครั้ง | integer |  |  |
| `created_at` | เวลาที่สร้าง | datetime |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |
| `expire_at` | ลบเมื่อใด | datetime |  |  |

## ตั้งค่า

### vc_settings

ค่าตั้งของระบบ: หนึ่งแถวต่อหนึ่งเรื่อง

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `key` | ชื่อค่าตั้ง | string | PK |  |
| `value` | ค่า | string |  | จำกัด |
| `updated_by` | ผู้แก้ล่าสุด | string |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

### vc_reference_values

รายการอ้างอิง: จังหวัด ประเภทป้าย ยี่ห้อ รุ่น สี

| ช่อง | ความหมาย | ชนิด | กุญแจ | ระดับ |
|---|---|---|---|---|
| `reference_id` | รหัสรายการ | string | PK |  |
| `catalog` | หมวด | string |  |  |
| `code` | รหัสในหมวด | string |  |  |
| `label_th` | ชื่อภาษาไทย | string |  |  |
| `parent_code` | รหัสแม่ เช่น รุ่นอยู่ใต้ยี่ห้อ | string | FK → `vc_reference_values.reference_id` |  |
| `sort_order` | ลำดับที่แสดง | integer |  |  |
| `status` | สถานะ | string |  |  |
| `updated_by` | ผู้แก้ล่าสุด | string |  |  |
| `updated_at` | เวลาที่แก้ล่าสุด | datetime |  |  |

