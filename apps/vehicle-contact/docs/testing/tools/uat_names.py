# Thai names of the 91 API operations
N = """system.health|ตรวจว่าระบบทำงาน
system.config.get|ดูการตั้งค่าระบบ
system.config.update|แก้การตั้งค่าระบบ
system.reset.preview|ดูตัวอย่างก่อนล้างข้อมูลทดสอบ
system.reset.execute|ล้างข้อมูลทดสอบ
auth.login|เข้าสู่ระบบ
auth.googleLogin|เข้าสู่ระบบด้วย Google
auth.changePassword|เปลี่ยนรหัสผ่าน
auth.logout|ออกจากระบบ
auth.session|ตรวจสถานะการเข้าสู่ระบบ
auth.linkGoogle|ผูกบัญชี Google
users.create|สร้างบัญชีผู้ใช้
users.list|ดูรายชื่อผู้ใช้
users.update|แก้ข้อมูลผู้ใช้
users.suspend|ระงับบัญชี
users.reactivate|เปิดใช้บัญชีที่ระงับ
users.resetPassword|ตั้งรหัสผ่านชั่วคราวใหม่
users.assignRoles|เปลี่ยนบทบาท
organizations.list|ดูรายการหน่วยงาน
organizations.create|เพิ่มหน่วยงาน
organizations.update|แก้หน่วยงาน
organizations.disable|ปิดใช้หน่วยงาน
organizations.enable|เปิดใช้หน่วยงาน
campaigns.create|สร้างแคมเปญ
campaigns.list|ดูรายการแคมเปญ
campaigns.validate|ตรวจลิงก์แคมเปญ
campaigns.revoke|เพิกถอนแคมเปญ
references.registration|โหลดตัวเลือกในแบบฟอร์ม
registrations.submit|ส่งคำขอลงทะเบียน
registrations.listPending|ดูคำขอที่รอตรวจ
registrations.detail|ดูรายละเอียดคำขอ
registrations.review|อนุมัติหรือปฏิเสธคำขอ
registrations.photo|ดูรูปในคำขอ
vehicles.lookup|ค้นหารถ
vehicles.detail|ดูรายละเอียดรถ
vehicles.update|แก้ข้อมูลรถ
vehicles.cancel|ยกเลิกทะเบียนรถ
vehicles.history|ดูประวัติการเปลี่ยนแปลงรถ
vehicles.listMine|เจ้าของดูรถของตัวเอง
vehicles.list|ดูทะเบียนรถทั้งหมด
vehicles.photo|ดูรูปรถ
vehicles.retire|เจ้าของแจ้งเลิกใช้รถ
contacts.read|ดูผู้ติดต่อ
contacts.update|แก้ผู้ติดต่อ
changes.submit|เจ้าของส่งคำขอแก้ข้อมูล
changes.listPending|ดูคำขอแก้ข้อมูลที่รอตรวจ
changes.review|อนุมัติหรือปฏิเสธคำขอแก้ข้อมูล
changes.listMine|เจ้าของดูคำขอของตัวเอง
qr.resolve|สแกน QR ดูข้อมูลรถ
qr.issue|ออก QR
qr.revoke|เพิกถอน QR
qr.replace|เปลี่ยน QR ใหม่
qr.history|ดูประวัติ QR
qr.export|ส่งออก QR ไปพิมพ์
qr.markPrinted|บันทึกว่าพิมพ์แล้ว
photos.upload|อัปโหลดรูป
photos.list|ดูรายการรูป
photos.replace|แทนที่รูปรถ
retention.listDue|ดูข้อมูลที่ครบกำหนดลบ
retention.approve|อนุมัติการลบ
retention.execute|ดำเนินการลบ
retention.jobStatus|ดูสถานะงานลบ
retention.listExecutable|ดูงานลบที่พร้อมทำ
audit.query|ค้นประวัติการใช้งานระบบ
audit.export|ส่งออกประวัติ (JSON)
audit.userActivity|ดูประวัติรายบุคคล
audit.userActivityReport|ออกรายงาน PDF รายบุคคล
audit.verifyActivityReport|ตรวจว่าไฟล์รายงานเป็นของจริง
audit.vehicleAccessReport|รายงานว่าใครเปิดดูรถ
audit.phoneHistory|ค้นประวัติด้วยเบอร์มือถือ
system.mode|ดูโหมดของระบบ
system.lifecycle.preview|ดูตัวอย่างก่อนเตรียมระบบใหม่
system.lifecycle.requestCode|ขอรหัสยืนยันการเตรียมระบบ
system.lifecycle.start|เริ่มเตรียมระบบ (สาธิต/ใช้จริง)
system.lifecycle.status|ดูความคืบหน้าการเตรียมระบบ
system.ownerEmail.get|ดูอีเมลเจ้าของระบบ
system.ownerEmail.requestChange|ขอเปลี่ยนอีเมลเจ้าของระบบ
system.ownerEmail.confirmChange|ยืนยันเปลี่ยนอีเมลเจ้าของระบบ
system.backup.list|ดูชุดสำรองข้อมูล
system.backup.compare|เทียบข้อมูลสำรองกับปัจจุบัน
system.backup.restorePreview|ดูตัวอย่างก่อนกู้ข้อมูล
system.backup.restoreRows|กู้ข้อมูลบางรายการ
system.backup.now|สำรองข้อมูลเดี๋ยวนี้
system.backup.delete|ลบชุดสำรองข้อมูล
system.maintenance.status|ดูสถานะปิดปรับปรุง
system.maintenance.set|ตั้งช่วงปิดปรับปรุง
system.maintenance.clear|ยกเลิกปิดปรับปรุง
registrations.status|ผู้ยื่นตรวจสถานะคำขอ
owners.activate|เจ้าของรถเปิดใช้บัญชี
stickers.request|เจ้าของขอสติกเกอร์ใหม่
registrations.applicantHistory|ดูประวัติผู้ยื่นตอนอนุมัติ
owners.issueActivationCode|ออกรหัสเปิดใช้บัญชีให้เจ้าของ"""
NAMES = dict(line.split('|') for line in N.splitlines())

UC_NAMES = {
 'UC-AUTH-01': 'เข้าสู่ระบบ / ออกจากระบบ', 'UC-AUTH-02': 'เปลี่ยนรหัสผ่านครั้งแรก และรีเซ็ตรหัส',
 'UC-AUTH-03': 'เข้าสู่ระบบด้วย Google', 'UC-ADMIN-01': 'จัดการผู้ใช้และบทบาท', 'UC-ADMIN-02': 'จัดการหน่วยงาน',
 'UC-ADMIN-03': 'ตั้งค่าระบบ', 'UC-ADMIN-04': 'ล้างข้อมูลทดสอบ', 'UC-ADMIN-05': 'เตรียมระบบก่อนใช้จริง (งานครั้งเดียว)',
 'UC-CAMP-01': 'จัดการแคมเปญ', 'UC-CAMP-02': 'ตรวจลิงก์แคมเปญ', 'UC-PHOTO-01': 'อัปโหลดรูป 5 รูป',
 'UC-REG-01': 'ยื่นคำขอลงทะเบียนรถ', 'UC-REG-02': 'ตรวจและอนุมัติคำขอ', 'UC-VEH-01': 'ค้นหาและดูข้อมูลรถ',
 'UC-VEH-02': 'แก้ข้อมูลรถโดยผู้อนุมัติ', 'UC-OWNER-01': 'เจ้าของขอแก้ข้อมูล', 'UC-QR-01': 'สแกน QR',
 'UC-QR-02': 'ออก / เพิกถอน / เปลี่ยน / พิมพ์ QR', 'UC-PHOTO-02': 'เปลี่ยนรูปรถ', 'UC-RET-01': 'ยกเลิกรถและดูรายการครบกำหนด',
 'UC-RET-02': 'อนุมัติและลบข้อมูลตามกำหนด', 'UC-AUD-01': 'ตรวจประวัติการใช้งาน', 'UC-ADMIN-06': 'เตรียมข้อมูลสาธิต',
 'UC-ADMIN-07': 'ล้างระบบเพื่อใช้จริง', 'UC-ADMIN-08': 'ตรวจชุดสำรองข้อมูล', 'UC-ADMIN-09': 'กู้ข้อมูลบางรายการ',
 'UC-ADMIN-10': 'กู้ทั้งระบบ', 'UC-ADMIN-11': 'สำรองข้อมูลเดี๋ยวนี้', 'UC-ADMIN-12': 'ปิดปรับปรุงระบบ',
 'UC-ADMIN-13': 'ประวัติการใช้งานรายบุคคล', 'UC-ADMIN-14': 'ประวัติผู้ยื่นและข้อสังเกต', 'UC-REG-04': 'ผู้ยื่นตรวจสถานะ',
 'UC-OWNER-02': 'เจ้าของรถเปิดบัญชี', 'UC-OWNER-03': 'เจ้าของแจ้งเลิกใช้รถ', 'UC-OWNER-04': 'เจ้าของขอสติกเกอร์ใหม่',
 'UC-OWNER-05': 'ออกรหัสเปิดใช้ให้เจ้าของ'}
