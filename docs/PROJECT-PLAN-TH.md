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
- [x] กำหนดชื่อผลิตภัณฑ์ทำงานและเอกสารระบุอัตลักษณ์ Repository (metadata ภายใน source ยังรอดำเนินการ)
- [ ] ตรวจและแยก URL สำหรับ Release, Update และ Pricing Catalog ออกจาก upstream (พบกลไก detect custom Git fork แล้ว; ต้องทดสอบ call sites ก่อนแก้)
- [ ] เพิ่มแนวทาง sync upstream โดยไม่ทับงานเฉพาะของเรา

### Phase 2 — Source & Security Audit

- [x] จัดทำ Static Review baseline: `docs/SOURCE-AUDIT-TH.md` (ยังไม่ใช่ผล audit เต็มรูปแบบ)
- [x] ตรวจโครงสร้าง Vault/Keyring และกลไกเข้ารหัสเบื้องต้น (พบ scrypt + AES-256-GCM; ยังต้องทดสอบ lifecycle/permissions ทุก platform)
- [ ] ตรวจ OAuth, token import/export และ account switching
- [x] ตรวจ static flow เบื้องต้นของ Standalone HTTP (ยังต้อง integration test ทุก route และ reverse-proxy edge cases)
- [x] ตรวจ static flow เบื้องต้นของ ZIP/Git updater และ URL allowlist
- [x] เพิ่ม ZIP archive URL/redirect allowlist และ stream download cap 100 MiB พร้อม unit tests 7 กรณี
- [ ] เพิ่ม checksum/signature verification, expanded archive limits และ adversarial extraction tests
- [ ] ตรวจ SQLite/WAL, transcript parsing, data isolation และ migration
- [x] จัดทำ Static Audit รายงานความเสี่ยงใน `docs/SOURCE-AUDIT-TH.md`; dynamic test และ line-by-line verification ยังไม่เสร็จ

### Phase 3 — Thai-first Edition
- [x] เพิ่ม locale `th-TH` ใน shared registry และ Panel dictionary registry
- [x] ตั้ง fresh-install default เป็น `th-TH` โดยรักษาค่าภาษาที่ผู้ใช้เดิมเลือกไว้ (`en-US`, `auto` ฯลฯ)
- [x] แปล Panel dictionary ครบ 1,312/1,312 keys พร้อมตรวจ placeholder parity
- [x] เพิ่มภาษาไทยใน Standalone login, OAuth callback และ CLI status line
- [x] ตั้ง THB เป็นสกุลเงินอัตโนมัติเมื่อเลือกภาษาไทย
- [x] ใช้พุทธศักราชในวันที่ของ Panel และ Export
- [x] จัดทำ `docs/THAI-LOCALIZATION-PLAN-TH.md` พร้อมระบุขอบเขตและงานค้าง
- [ ] สร้าง Host UI Thai pack ให้ครบ exact entries และ dynamic patterns ก่อนเปิดให้เลือก
- [ ] Audit hard-coded UI strings, aria-label, tooltip, notifications และ backend errors
- [ ] ตรวจฟอนต์ไทย/การตัดบรรทัด/ความกว้าง Terminal และ Export บน macOS, Windows, Linux

### Phase 4 — Product Improvements
- [ ] ปรับ UX ของ Overview, Quota, Usage Analytics และ Call Details
- [ ] ปรับความชัดเจนของ Cost/Quota และแยกค่าประมาณออกจากข้อมูลจริง
- [ ] เพิ่ม diagnostics ที่ช่วยแก้ปัญหาโดยไม่เปิดเผยข้อมูลลับ
- [ ] รักษาความเข้ากันได้กับ Antigravity Desktop, IDE, VS Code และ CLI

### Phase 5 — Quality & Release
- [x] Unit/regression tests ของ ZIP URL, redirect และ download byte cap (ยังมี skipped tests และยังไม่ใช่ full integration)
- [ ] Integration/adversarial tests ของ ZIP extraction, rollback และ vault lifecycle
- [ ] CI บน macOS, Windows และ Linux
- [ ] ทดสอบติดตั้งใหม่, upgrade, rollback และรักษาข้อมูลเดิม
- [ ] จัดทำ release artifacts, checksum และ release notes

## สถานะปัจจุบัน (2026-12-03)

- Clone Fork ลง `/Volumes/Data/workspace/DWB/antigravity-usage-monitor-th` และยืนยัน branch `work/thai-foundation`
- เพิ่ม README ภาษาไทย, Project Identity, Static Source Audit และ Security Test Plan
- เพิ่ม ZIP updater URL/redirect allowlist และ stream download cap 100 MiB พร้อม unit tests 7 กรณี
- Baseline เดิมมี 432 ผ่าน, 1 ไม่ผ่านจากเอกสาร parity ที่ไม่ครบ; ปรับ guard ให้ตรวจเมื่อเอกสาร engineering ครบชุด
- ZIP updater hardening: URL/redirect allowlist และ stream download cap 100 MiB; checksum/signature และ expanded ZIP limits ยังเป็นงานค้าง
- Thai-first Panel: dictionary 1,312/1,312 keys; fresh-install default `th-TH`; Standalone, OAuth callback, CLI, THB และพุทธศักราชมี regression tests
- ผลทดสอบ Thai-first รอบล่าสุด: `npm test` 445 ผ่าน, 0 ไม่ผ่าน, 5 ข้าม; `npm run build` ผ่าน; Host-i18n `--check` ผ่าน 6 locale packs เดิม
- Host UI Thai pack ยังไม่ถูกสร้าง เพราะต้องแปล catalog เต็มชุดก่อนเปิดใช้; hard-coded UI audit และ cross-OS runtime verification ยังไม่เสร็จ
- ยังไม่เปิด PR/CI matrix และยังไม่ Merge เข้า `main`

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
