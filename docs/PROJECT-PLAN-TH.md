# แผนพัฒนา Antigravity Usage Monitor TH

> ชื่อทำงานของโครงการ: **Antigravity Usage Monitor TH**
>
> Repository: https://github.com/TheerasakPing/antigravity-usage-monitor-th
>
> Upstream: https://github.com/yuhuan-dev/antigravity-usage-monitor

## เป้าหมาย

พัฒนาสายผลิตภัณฑ์ของเราเองจาก upstream โดยคงความสามารถหลักของระบบตรวจวัด Antigravity และเพิ่มความพร้อมใช้งานสำหรับผู้ใช้ภาษาไทย การดูแลรักษาระยะยาว ความปลอดภัย และการทดสอบข้ามแพลตฟอร์ม

## หลักการ

1. พัฒนาและส่งการเปลี่ยนแปลงใน repository นี้เท่านั้น
2. เก็บ upstream เป็นแหล่งอ้างอิงและติดตามการเปลี่ยนแปลงแยกจากงานพัฒนาเฉพาะของเรา
3. ไม่ลบหรือแก้ไขเครดิต ลิขสิทธิ์ หรือเงื่อนไข GNU GPL-3.0 ของ upstream
4. ห้ามอ้างว่าฟีเจอร์หรือการทดสอบผ่าน หากไม่มีหลักฐานจากโค้ดหรือผลทดสอบจริง
5. ไม่ส่งข้อมูลการใช้งาน, transcript, token, credential หรือฐานข้อมูลส่วนตัวออกจากเครื่องโดยไม่มีการตั้งใจและการแจ้งผู้ใช้
6. การเปลี่ยนแปลงที่กระทบข้อมูลเดิมต้องมีแผนสำรอง/ย้อนกลับและทดสอบ migration
7. ไม่ใช้ข้อมูลจำลองในเส้นทาง production

## Roadmap

### Phase 1 — Foundation & Repository Identity
- [x] ยืนยันว่า repository เป็น Fork ของ upstream ที่ถูกต้อง
- [x] ยืนยัน owner, default branch, visibility และ license
- [x] สร้าง branch แยกสำหรับการพัฒนา
- [ ] กำหนดชื่อผลิตภัณฑ์/เวอร์ชันและ metadata ภายใน source
- [ ] แยก URL สำหรับ Release, Update และ Pricing Catalog ออกจาก upstream
- [ ] เพิ่มแนวทาง sync upstream โดยไม่ทับงานเฉพาะของเรา

### Phase 2 — Source & Security Audit
- [ ] ตรวจ credential lifecycle และ secure storage ทุก platform
- [ ] ตรวจ OAuth, token import/export และ account switching
- [ ] ตรวจ localhost HTTP, Origin, CSRF, auth token และ remote binding
- [ ] ตรวจ SSRF, path traversal, archive extraction และ updater integrity
- [ ] ตรวจ SQLite/WAL, transcript parsing, data isolation และ migration
- [ ] จัดทำรายงานความเสี่ยงพร้อมไฟล์/บรรทัดและหลักฐานทดสอบ

### Phase 3 — Thai Edition
- [ ] สำรวจข้อความ UI และ locale fallback ทั้งหมด
- [ ] เพิ่มภาษาไทยให้ Panel, Standalone Web, CLI และข้อความแจ้งเตือน
- [ ] ตรวจรูปแบบวันที่ เวลา ตัวเลข สกุลเงิน และ timezone
- [ ] เพิ่มเอกสารติดตั้ง/ใช้งานภาษาไทย

### Phase 4 — Product Improvements
- [ ] ปรับ UX ของ Overview, Quota, Usage Analytics และ Call Details
- [ ] ปรับความชัดเจนของ Cost/Quota และแยกค่าประมาณออกจากข้อมูลจริง
- [ ] เพิ่ม diagnostics ที่ช่วยแก้ปัญหาโดยไม่เปิดเผยข้อมูลลับ
- [ ] รักษาความเข้ากันได้กับ Antigravity Desktop, IDE, VS Code และ CLI

### Phase 5 — Quality & Release
- [ ] Unit, integration และ regression tests
- [ ] CI บน macOS, Windows และ Linux
- [ ] ทดสอบติดตั้งใหม่, upgrade, rollback และรักษาข้อมูลเดิม
- [ ] จัดทำ release artifacts, checksum และ release notes

## เกณฑ์รับงาน

แต่ละ phase ต้องมี:
- รายการไฟล์และการเปลี่ยนแปลง
- คำสั่งทดสอบและผลลัพธ์จริง
- ข้อจำกัด/งานค้างที่ระบุชัดเจน
- หลักฐาน commit หรือ CI run
- การตรวจทานก่อน merge เข้า main

## Upstream & License

ต้นทาง: `yuhuan-dev/antigravity-usage-monitor`

โครงการต้นทางระบุ GNU General Public License v3.0 (GPL-3.0) ต้องคงไฟล์ LICENSE และปฏิบัติตามข้อกำหนดของใบอนุญาต รวมถึงการเก็บประกาศลิขสิทธิ์และการระบุการเปลี่ยนแปลงตามที่กำหนด

การเปลี่ยนแปลงเฉพาะของ Antigravity Usage Monitor TH จะถูกบันทึกใน Git history ของ repository นี้
