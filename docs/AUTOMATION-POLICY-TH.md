# นโยบาย Automation สำหรับ Upstream และภาษาไทย

1. การตรวจ Upstream ทำได้อัตโนมัติทุก 6 ชั่วโมงและแบบ Manual Dispatch
2. Phase Monitor เป็น read-only: ห้ามแก้ working tree, merge, rebase, cherry-pick, push หรือเปิด PR
3. การ Sync ต้องทำบน Integration Branch ที่แยกจาก `main`
4. Bot ห้าม force-push และห้าม auto-merge เข้า `main`
5. Conflict ใน Security, Keychain, Vault, Updater, Authentication, Permissions หรือ CI ต้องหยุดรอ Review
6. Translation Memory/Glossary ที่ผ่าน Review ต้องคงเดิม เว้นแต่ source เปลี่ยนหรือมีการอนุมัติแก้คำแปล
7. ห้ามส่ง secrets, tokens, user data หรือ source code ทั้งไฟล์ไป Translation Provider
8. Translation Provider ต้องเก็บ API key ใน GitHub Secrets และห้ามพิมพ์ค่า secret ลง log
9. คำแปลที่ขาด context, confidence ต่ำ หรือกระทบ Security/Privacy/Consent ต้อง `NEEDS_REVIEW`
10. PR ต้องมี upstream SHA, source diff, translation diff, security impact และ test evidence
11. Release ต้องผ่าน CI ทุก OS ที่กำหนดและมี Human Approval
12. หาก workflow หรือ provider ล้มเหลว ให้หยุดอย่างปลอดภัยและเก็บรายงาน ห้าม fallback เป็นการแปลปลอม

13. Upstream Monitor สร้าง Translation Queue ได้ แต่ห้ามสร้างคำแปลหรือ Host Thai Pack จนกว่าจะเชื่อม Provider, ตรวจ Placeholder/Regex และผ่าน Human Approval
