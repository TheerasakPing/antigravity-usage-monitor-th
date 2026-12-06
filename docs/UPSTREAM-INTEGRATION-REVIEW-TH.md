# รายงานประเมินการรวม Upstream v1.6.0

วันที่ตรวจ: 2026-12-06
สถานะ: **Merged into `integration/upstream-v1.6.0` — ยังไม่ Merge เข้า `main`**

## 1. ขอบเขตและหลักฐาน

- Fork branch: `work/thai-foundation` (HEAD หลังเพิ่ม Upstream Monitor: `ad178ee`)
- Upstream stable: `upstream/main` = v1.5.9, `7527a527`
- Upstream release candidate: `upstream/release/v1.6.0` = `5e4966c`
- `release/v1.6.0` ระบุ package version `1.6.0` แต่ยังไม่พบ Git tag `v1.6.0` ใน refs ที่ Fetch มา จึงจัดเป็น Release Branch ที่ต้องตรวจ ไม่ถือว่าเป็น Stable Release โดยอัตโนมัติ
- Merge base: `41b69a14`
- เทียบกับ Fork ปัจจุบัน: main มี upstream-only 19 commits / 247 changed paths / 20 overlapping paths; release/v1.6.0 มี upstream-only 34 commits / 404 changed paths / 21 overlapping paths

## 2. สรุปการตัดสินใจ

**การรวมโค้ดบน Integration Branch ผ่าน Build และ Test gates แล้ว** แต่ยังไม่ควรนำ Integration นี้เข้า `work/thai-foundation` หรือ `main` จนกว่า Host Thai Pack, runtime acceptance และ native Keychain acceptance จะเสร็จ เพราะ Upstream v1.6.0 มี Backend refactor ขนาดใหญ่และต้องคง Security/Thai-first behavior ของ Fork ไว้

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

## 7. ขั้นตอน Integration ที่ดำเนินการแล้ว

1. สร้าง `integration/upstream-v1.6.0` จาก `work/thai-foundation` โดยไม่แตะ `main`
2. Merge `upstream/release/v1.6.0` ใน Integration Branch และแก้ rename/conflict จริง 13 จุด
3. ย้าย Security hardening ไปยังโมดูล Account/Vault/Updater ใหม่
4. Port Thai-first defaults, dictionary, CLI copy และ export locale
5. สร้าง `app.js` ใหม่จาก source modules ไม่แก้ generated bundle ด้วยมือ
6. รวม CI gates ของ Upstream และ Fork พร้อมปรับ backend module registry
7. รัน targeted security tests, Thai locale tests, updater tests, full panel suite และ bundle check
8. เก็บ Host Thai Pack และ runtime/native acceptance ไว้เป็น gates ก่อนเปิด PR สำหรับ Review

## 8. ผลการ Integration และการทดสอบ

- สาขา Integration: `integration/upstream-v1.6.0`
- รวม `upstream/release/v1.6.0` ในสาขานี้แล้ว โดยไม่แตะ `work/thai-foundation` และ `main`
- Backend modularization และ path migrations ถูกนำเข้าพร้อม port Security hardening และ Thai-first defaults
- Panel Thai dictionary: 1,470/1,470 keys แปลครบ; ไม่มี untranslated keys
- Bundle build: PASS (`app.js` 2,803,732 bytes; `styles.css` 316,932 bytes)
- Bundle integrity check: PASS
- Frontend governance: PASS — 147 modules, 16 stylesheets, 10 locales, 31 scoped exceptions
- Backend architecture: PASS — 144 modules, 107 VM modules, 33 Native modules, no legacy files/imports
- Full test suite: **716 passed, 0 failed, 6 skipped (722 tests)**
- GitHub Actions CI: **PASS on Ubuntu, macOS and Windows** — Run [#47672892738](https://github.com/TheerasakPing/antigravity-usage-monitor-th/actions/runs/47672892738); native Secret Service, macOS Keychain and Windows Credential Manager integration gates all passed
- Host Thai queue artifact: uploaded successfully (631,970 bytes)
- Release package: PASS — 1,565,045 bytes; below 1,560 KiB hard cap
- Host i18n existing pack validation: PASS; Thai Host Pack ยังไม่ถูกสร้าง

## 9. งานที่ยังไม่ปิด

1. Host Thai Pack: สร้าง Translation Queue แล้ว 6,581 tasks (5,562 exact + 1,019 patterns); ยังต้องเชื่อม Translation Provider, แปล, ตรวจ 424 safety-sensitive items และอนุมัติก่อนสร้าง pack
2. GitHub Actions schedule: `ci.yml` ทำงานบน `integration/**` แล้ว แต่ `upstream-monitor.yml` ยังอยู่ใน branch ที่ไม่ใช่ default branch; schedule จะเริ่มได้หลังผู้ใช้อนุมัติให้นำ monitor workflow เข้า default branch
3. Runtime acceptance บน Antigravity จริงและตรวจ native Keychain บนแต่ละ OS ยังไม่ถือว่าผ่านจาก unit tests เพียงอย่างเดียว
4. `release/v1.6.0` ยังไม่มี tag `v1.6.0`; ห้ามถือว่าเป็น production release โดยอัตโนมัติ
5. ยังไม่มีการเปิด PR หรือ Merge เข้า `main` จาก Integration Branch นี้

## 10. ห้ามทำในขั้นนี้

- ห้าม Merge เข้าสู่ `main`
- ห้าม Force Push
- ห้ามทิ้ง Security helper หรือ native keyring tests
- ห้ามรับ Thai fallback เป็นอังกฤษ/จีน
- ห้ามเปิด Host Thai Pack ก่อนแปล Catalog และ dynamic patterns ครบ
- ห้ามประกาศ v1.6.0 production-ready ก่อนผ่าน CI และ runtime acceptance


## Host Thai automation follow-up (2026-12-06)

- Added provider-neutral OpenAI-compatible draft runner, progress tracking, explicit approval tool, and scheduled workflow chaining after Upstream Monitor.
- Added strict duplicate placeholder, double-brace, named capture-group, positional capture-reference, and pattern-context provenance checks.
- Host Thai automation tests: 21 passed locally; no provider API was called.
- GitHub repository has no `TRANSLATION_API_KEY`, `TRANSLATION_API_BASE_URL`, or `TRANSLATION_MODEL` configured yet.
- Workflow files remain on `integration/upstream-v1.6.0`; they are not active on the default branch until an approved merge.
- Cross-platform GitHub Actions verification for this automation commit: [Run #47675992918](https://github.com/TheerasakPing/antigravity-usage-monitor-th/actions/runs/47675992918) — Ubuntu, macOS, Windows all passed; Panel 716 passed / 0 failed / 6 skipped; localization + upstream automation 22 passed.
