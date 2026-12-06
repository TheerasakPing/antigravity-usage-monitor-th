# รายงานประเมินการรวม Upstream v1.6.0

วันที่ตรวจ: 2026-12-06
สถานะ: **REVIEW REQUIRED — ยังไม่ Merge**

## 1. ขอบเขตและหลักฐาน

- Fork branch: `work/thai-foundation` (HEAD หลังเพิ่ม Upstream Monitor: `ad178ee`)
- Upstream stable: `upstream/main` = v1.5.9, `7527a527`
- Upstream release candidate: `upstream/release/v1.6.0` = `5e4966c`
- `release/v1.6.0` ระบุ package version `1.6.0` แต่ยังไม่พบ Git tag `v1.6.0` ใน refs ที่ Fetch มา จึงจัดเป็น Release Branch ที่ต้องตรวจ ไม่ถือว่าเป็น Stable Release โดยอัตโนมัติ
- Merge base: `41b69a14`
- เทียบกับ Fork ปัจจุบัน: main มี upstream-only 19 commits / 247 changed paths / 20 overlapping paths; release/v1.6.0 มี upstream-only 34 commits / 404 changed paths / 21 overlapping paths

## 2. สรุปการตัดสินใจ

**ยังไม่ควร Merge ทันที** แม้ Release Branch จะมีฟีเจอร์ใหม่ที่มีประโยชน์ เพราะมีการย้ายโครงสร้าง Backend ครั้งใหญ่ และมีจุดที่ทำให้ Thai-first กับ Security hardening ของ Fork หายได้หากรับไฟล์ตาม Upstream ตรง ๆ

ให้ใช้ `upstream/main` เป็น Stable Tracking Channel และ `upstream/release/v*` เวอร์ชันสูงสุดเป็น Candidate Tracking Channel แยกกัน การเลือก Candidate มา Integration ต้องผ่านการ Review และ Test ก่อนเสมอ

## 3. Breaking changes / path migrations ที่ต้องจัดการ

| Fork path / customization | Upstream v1.6.0 path | ความเสี่ยง / งานที่ต้องทำ |
|---|---|---|
| `backend/account-keyring-store.mjs` | `backend/accounts/vault-store.mjs` และ `backend/accounts/keyring.mjs` | ย้าย hardening จำกัดขนาดไฟล์ 1 MiB และ safe-file checks เข้าโมดูลใหม่; ตรวจ call sites และ OS Keyring tests |
| `backend/account-vault-crypto.mjs` | `backend/accounts/credentials.mjs` | Port scrypt parameter bounds, salt length 16 bytes, metadata length limits และ regression tests |
| `backend/plugin-updater.mjs` | `backend/updater/plugin-updater.mjs` | Port trusted release asset digest, HTTPS/redirect allowlist, bounded download, SHA-256 verification, ZIP validation, update lock และ filesystem transaction; Upstream path ปัจจุบันยังใช้ ZIP extraction flow โดยตรง |
| `backend/standalone-server.mjs` | `backend/runtime/standalone-server.mjs` | ย้าย Thai-first login/callback และ security changes พร้อมตรวจ routing/permissions |
| `backend/settings-schema.mjs` | `backend/settings/schema.mjs` | Port Thai default และ schema fields ของ Fork โดยไม่ทำ settings เดิมสูญหาย |
| `backend/cli-statusline-config.mjs` | `backend/cli/terminal.mjs` | Port `CLI_STATUS_COPY['th-TH']`, Thai fallback และ default locale; upstream fallback ยังเป็น `en-US` |
| `src/core/reportExporter.js` | `src/reports/exportCommon.js`, `consumptionReport.js`, `stepsReport.js` | Port Thai export labels, พ.ศ., locale-aware dates, CSV safety และ tests ไปยังโมดูลใหม่ |
| `src/i18n/index.js` | ยังคง path เดิม | เพิ่ม Thai dictionary import/registry และ fallback ไทย; upstream ไม่มี `th-TH` |
| `shared/settings-normalization.mjs` | ยังคง path เดิม | Port Thai default, supported locale, language migration และ fallback โดยรักษาค่าเดิมของผู้ใช้ |
| `scripts/build-bundle.mjs` + `app.js` | เปลี่ยนอย่างมาก | ใช้ upstream modular build pipeline แล้ว rebuild bundle; ห้าม merge `app.js` ด้วยมือ |

## 4. Security items ที่ต้องรักษา

### 4.1 Account vault / keyring

Fork เพิ่ม file-size cap (`MAX_ACCOUNT_STORE_FILE_BYTES = 1 MiB`) และตรวจ regular-file / symlink / directory / size ผ่าน `lstat` ก่อนอ่านไฟล์ ขณะที่ upstream v1.6.0 ย้าย `assertSafeAccountFile` ไป `accounts/vault-store.mjs` แต่ยังไม่พบ size cap และ regular-file check ชุดนี้ ต้อง port และทดสอบใน path ใหม่

Fork จำกัด scrypt `N` ให้อยู่ในช่วง 16,384–32,768, บังคับ `r` ให้เท่าค่าที่กำหนด, จำกัด `p` ไม่เกิน 2, จำกัดความยาว salt/verifier และบังคับ salt decoded length เท่ากับ 16 bytes ขณะที่ upstream `accounts/credentials.mjs` ยังยอมรับพารามิเตอร์กว้างกว่า ต้อง port พร้อมทดสอบความเข้ากันได้กับ vault เก่า

### 4.2 Plugin updater

Fork เพิ่ม trusted GitHub release metadata digest, exact archive size, SHA-256, trusted HTTPS URL/redirect validation, bounded response reading, ZIP entry validation, exclusive temp file creation, update lock และ transactional filesystem apply/rollback ผ่าน helper modules ใหม่ ซึ่งไม่มีใน Upstream v1.6.0

ต้อง port logic ไป `backend/updater/plugin-updater.mjs` และตรวจว่า updater ไม่สามารถติดตั้ง ZIP ที่ไม่มี digest ที่เชื่อถือได้หรือเขียนทับ symlink/ไฟล์นอกขอบเขตได้ ห้ามยอมรับการลดระดับกลับไปใช้ archive fallback ที่ไม่มี digest

### 4.3 CI

Upstream เพิ่ม Frontend/Backend ownership checks และ committed bundle verification ส่วน Fork เพิ่ม native OS Keyring integration tests บน macOS/Windows/Linux ทั้งสองชุดต้องอยู่ร่วมกัน โดยต้องไม่ทำให้ `AGY_REQUIRE_NATIVE_KEYRING=1` ถูกถอดออกหรือกลายเป็น optional บน CI

## 5. Thai-first regression ที่ตรวจพบใน Upstream

- Upstream `settings-normalization.mjs` ใช้ locale default `en-US` และ fallback `en-US`
- Upstream `src/i18n/index.js` ไม่มี import/registry ของ `th-TH`, default เป็น `auto` และ fallback อาจเป็น `zh-CN`
- Upstream `backend/cli/terminal.mjs` ไม่มี `th-TH` ใน `CLI_STATUS_COPY` และ fallback เป็น `en-US`
- Upstream `build-bundle.mjs` ต้องตรวจ `SUPPORTED_LOCALES` และเพิ่ม `th-TH` เข้า build order
- Host i18n catalog/pack upstream ยังไม่มี Thai Pack

เกณฑ์: ห้ามรับ upstream bundle หรือ defaults โดยไม่ port Thai-first behavior กลับเข้า source ก่อน build ใหม่

## 6. ฟีเจอร์ Upstream ที่ควรรักษาไว้

- Backend modularization แยก accounts, API, bridge, sessions, telemetry, updater และ runtime
- Session scan streaming / worker offload / list virtualization
- Remote-WSL capsule mounting และ telemetry
- Auto-match local CLI sessions by workspace
- Symlink/junction-safe path resolution
- Quota SWR fallback สำหรับ headless standalone
- Safety monitor error-model alias guard และ ACP log discovery
- Structure customization และ stage color rules
- Frontend/backend boundary checks และ bundle verification

## 7. ลำดับ Integration ที่ปลอดภัย

1. สร้าง `integration/upstream-v1.6.0` จาก `work/thai-foundation` โดยไม่แตะ `main`
2. Merge `upstream/release/v1.6.0` เข้าสาขา Integration เพื่อให้ Git แสดง rename/conflict จริง
3. แก้ path migrations ทีละชุด โดยเริ่ม account vault/keyring และ updater
4. Port Thai-first defaults, dictionary, CLI copy, export locale และ Host i18n strategy
5. สร้าง bundle ใหม่จาก source modules ห้ามแก้ generated `app.js` แยกจาก source
6. รวม CI gates ของ Upstream และ Fork
7. รัน targeted security tests, Thai locale tests, updater tests, full panel suite และ bundle check
8. ตรวจ diff, runtime smoke tests และข้อมูลเดิมก่อนเปิด PR สำหรับ Review

## 8. ห้ามทำในขั้นนี้

- ห้าม Merge เข้าสู่ `main`
- ห้าม Force Push
- ห้ามทิ้ง Security helper หรือ native keyring tests
- ห้ามรับ Thai fallback เป็นอังกฤษ/จีน
- ห้ามเปิด Host Thai Pack ก่อนแปล Catalog และ dynamic patterns ครบ
- ห้ามประกาศ v1.6.0 production-ready ก่อนผ่าน CI และ runtime acceptance
