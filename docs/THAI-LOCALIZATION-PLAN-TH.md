# แผนภาษาไทยเป็นค่าเริ่มต้นทั้งระบบ (Thai-first Localization)

## เป้าหมาย

ภาษาไทย (`th-TH`) เป็นภาษาเริ่มต้นของการติดตั้งใหม่ และข้อความที่ผู้ใช้มองเห็นทุกจุดต้องรองรับภาษาไทยอย่างครบถ้วน โดยไม่เขียนทับภาษาที่ผู้ใช้เดิมเลือกไว้ และยังคงเลือกภาษาอื่นได้

## ขอบเขตและสถานะ

| พื้นที่ | สถานะ | หลักฐาน / งานคงเหลือ |
|---|---|---|
| Panel UI dictionary | เสร็จในระดับ key coverage | 1,312/1,312 keys มีคำแปลไทย; ตรวจ key parity, placeholder และ emoji ด้วย regression test |
| Navigation, Dashboard, Live Activity, Steps, Consumption, Reports | เสร็จในระดับ dictionary | รวมคำศัพท์การทำงาน, สถานะ, ตาราง, กราฟ, การส่งออก และรายงาน |
| Settings: General / Structure / Sessions / Account / Other | เสร็จในระดับ dictionary | รวมการจัดการเซสชัน, Migration, OAuth, Vault, Keychain, CLI, Bridge และข้อความเตือน |
| First-run default / settings migration | ทำแล้ว | ค่าเริ่มต้นใหม่เป็น `th-TH`; ค่า `en-US`, `auto` หรือภาษาอื่นที่ผู้ใช้บันทึกไว้เดิมยังคงเดิม |
| Standalone login page | ทำแล้ว | เพิ่มข้อความยืนยัน Token ภาษาไทยและ default locale ภาษาไทย |
| OAuth login callback | ทำแล้ว | เพิ่มหน้า callback ภาษาไทยและ default language ภาษาไทย |
| CLI status line | ทำแล้วในระดับ copy/default | เพิ่ม `CLI_STATUS_COPY['th-TH']`; default ที่ไม่ได้ระบุภาษาคือไทย |
| Currency / number / date | ทำแล้วบางส่วน | `th-TH` ใช้ THB; ป้ายวันที่ใน Panel และ Export ใช้พุทธศักราช; ต้องตรวจการจัดรูปแบบตัวเลข/วันที่ในทุก export เพิ่มเติม |
| Antigravity Host UI translation pack | ยังไม่เริ่มแปลชุดเต็ม | ต้องแปล Catalog จริงทั้ง exact entries และ dynamic patterns ก่อนเปิดให้เลือกเป็น Host Language; ห้ามนำ Chinese pack มาแสดงแทนภาษาไทย |
| Hard-coded UI strings / accessibility / notifications | ต้องทำ audit เพิ่ม | ตรวจข้อความที่ไม่ได้เรียก `t()` รวมถึง aria-label, tooltip, error จาก backend และข้อความที่สร้างแบบ dynamic |
| macOS / Windows / Linux runtime verification | ยังไม่ตรวจรับ | ต้องทดสอบการแสดงผลฟอนต์ไทย, line wrap, terminal width, file export และการติดตั้งจริงแยก OS |

## เกณฑ์ตรวจรับ

1. Fresh install ต้องเริ่มด้วย `th-TH` โดยไม่ขึ้นกับภาษาของ OS
2. การอัปเกรดจาก settings เดิมต้องรักษาภาษาที่ผู้ใช้เลือกไว้ หากเดิมเป็น `auto` ต้องยังเป็น `auto`
3. Panel dictionary ต้องมี key ครบเท่ากับ `en-US` และ placeholder ต้องตรงกันทุก key
4. ห้ามใช้ค่าอังกฤษจาก fallback เป็นคำแปลไทย และห้ามใช้ Mock Translation
5. หน้า Login, Standalone, CLI, Notification, Dialog, Tooltip, aria-label และรายงานต้องผ่านการตรวจภาษา
6. Host UI pack ต้องมี exact translations และ dynamic patterns ครบตาม catalog; ห้ามเปิดใช้ pack ที่ยังแปลไม่ครบ
7. ทดสอบ Build และ Full Test Suite บน macOS, Windows และ Linux ก่อน Release

## หมายเหตุ

การที่ Panel dictionary ครบ 1,312 keys ไม่ได้หมายความว่า Antigravity Host UI ถูกแปลครบแล้ว เพราะ Host UI ใช้ระบบ `host-i18n` และ Catalog แยกต่างหาก จึงยังไม่ถือว่า Thai-first ทั้งผลิตภัณฑ์เสร็จสมบูรณ์จนกว่าจะปิดงานส่วนนั้นและตรวจ hard-coded strings ครบ
