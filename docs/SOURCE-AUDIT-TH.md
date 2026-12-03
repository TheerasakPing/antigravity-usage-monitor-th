# รายงานตรวจสอบ Source เบื้องต้น (TH)

วันที่ตรวจ: 2026-12-03  
Branch: `work/thai-foundation`  
ขอบเขต: Static source review จาก GitHub repository; ยังไม่ได้ Clone, Execute, Build หรือ Run test ในเครื่อง

## 1. โครงสร้างและเทคโนโลยีที่ยืนยันจาก Source

| ส่วน | ไฟล์/ตำแหน่ง | หลักฐาน |
|---|---|---|
| Panel UI | `sidecars/panel/src/` | แยก Components, Views, Core และ i18n |
| Backend | `sidecars/panel/backend/` | มี account, updater, standalone server และ host-i18n |
| Panel package | `sidecars/panel/package.json` | ESM, ไม่มี dependencies ใน package manifest, scripts: build / pack:release / standalone / test |
| Host translation | `host-i18n/scripts/build-packs.mjs` | Build/validate pack, ตรวจ schema, duplicate keys, regex anchoring และ nested quantifier |
| CI | `.github/workflows/ci.yml` | Node 22, test suite และ host-i18n pack check บน Ubuntu, macOS, Windows |

## 2. Repository identity / Upstream URL

- Fork: `TheerasakPing/antigravity-usage-monitor-th`
- Upstream: `yuhuan-dev/antigravity-usage-monitor`
- `sidecars/panel/backend/config.mjs` กำหนด `OFFICIAL_GITHUB_REPO` เป็น upstream และใช้ค่านี้สร้าง URL สำหรับราคา Release ZIP และ archive fallback
- ในไฟล์เดียวกันมี `detectCustomGitForkRepo()` สำหรับตรวจ custom Git remote; คำอธิบาย Source ระบุว่าการอัปเดต plugin และ version สามารถ anchor ไปยัง Fork ได้ ขณะที่ price catalog ยังคง sync จาก upstream
- ข้อสรุป: ยังไม่ควรเปลี่ยน `OFFICIAL_GITHUB_REPO` แบบ global เพราะอาจทำให้แหล่งราคา upstream เปลี่ยนโดยไม่ตั้งใจ ต้องตรวจ call sites และทดสอบ custom-fork detection ก่อน
- README ของ Fork ได้รับการแก้ badges/release links ให้ชี้ Fork และแจ้งชัดว่า Fork ยังไม่มี Binary Release ที่รับรองแล้ว

## 3. Localization — ข้อค้นพบและงานค้าง

### Panel UI
- `sidecars/panel/src/i18n/index.js` เป็น registry ของ dictionary และ fallback ไป English / Chinese
- `sidecars/panel/shared/settings-normalization.mjs` เป็น allowlist ของ locale ที่ UI และ backend ใช้ร่วมกัน ปัจจุบันยังไม่มี `th-TH`
- ต้องเพิ่ม dictionary, locale registry, settings selector labels และ tests พร้อมตรวจ key coverage เทียบ English dictionary

### Standalone login / page metadata
- `sidecars/panel/backend/standalone-server.mjs` มี `STANDALONE_LOCALE_COPY` แยกข้อความหน้า token login และ HTML metadata; ยังไม่มี `th-TH`
- ต้องเพิ่ม Thai copy และทดสอบ Accept-Language, explicit language setting และ fallback

### Antigravity Host translation
- `host-i18n/sources/<locale>/` มี source dictionaries แบบแยกหมวด และสร้าง output ผ่าน build script
- Test `sidecars/panel/test/host-i18n.test.mjs` กำหนด expected locale set และตรวจ coverage อย่างเข้มงวด (อย่างน้อย 5,000 exact entries และ 800 patterns ต่อ locale ในชุดที่ทดสอบ)
- จึงไม่ควรเพิ่ม Thai แบบมีเพียง manifest หรือ pack เปล่า ต้องจัดทำคำแปลให้ครบตาม catalog และผ่าน audit ก่อนเปิดให้เลือกใช้

**สถานะ:** ยังไม่มีการเพิ่ม locale ภาษาไทยใน runtime; README ภาษาไทยเป็นเอกสารแยก ไม่ได้หมายความว่า UI แปลไทยเสร็จแล้ว

## 4. Security review — สิ่งที่เห็นจาก Source (ยังไม่ใช่ผลรับรอง)

| พื้นที่ | Source evidence | สถานะตรวจ |
|---|---|---|
| Standalone HTTP | `standalone-server.mjs` ระบุ default loopback, token requirement สำหรับ non-loopback, constant-time comparison ผ่าน hash + `timingSafeEqual`, no-store และ nosniff headers | ต้องตรวจทุก route, Host/Origin, cookie flags, CSRF และ bind edge cases ด้วย tests |
| Credential vault | `account-vault-crypto.mjs` ใช้ scrypt + AES-256-GCM, random salt/IV และ AAD; มี action nonce และ unlock cooldown state | ต้องตรวจ lifecycle, memory clearing, brute-force policy, migration และ error paths |
| OS keyring | `account-keyring-store.mjs` ใช้ macOS Keychain ผ่าน stdin, Linux Secret Service และ Windows Credential Manager/WSL bridge | ต้องตรวจ command invocation, permissions, fallback, symlink/path handling และ platform tests |
| OAuth | `account-oauth.mjs` มี allowlist/hash checks สำหรับ official OAuth client และจำกัด host ปลายทางบางรายการ | ต้องไล่ flow ทั้งหมด รวม redirect, token refresh, userinfo, logging และ SSRF boundary |
| Updater | `plugin-updater.mjs` ระบุ dirty-worktree gate, branch gate, fast-forward ancestry check และ ZIP staging/rollback | ต้องตรวจ implementation จริงของ archive extraction, path traversal, download integrity/signature, symlink และ race conditions |

ไม่พบหลักฐานเพียงพอที่จะประกาศว่า Security ผ่านหรือไม่พบช่องโหว่จากการอ่านบางส่วนนี้ และยังไม่มี dynamic test / penetration test

## 5. ผลตรวจเชิงลึกเพิ่มเติม (Static Review)

### Updater — ZIP Channel

Source: `sidecars/panel/backend/plugin-updater.mjs`

สิ่งที่ยืนยันได้:
- จำกัดเวลา fetch 25 วินาที และตรวจ HTTP status
- ตรวจ ZIP magic bytes `PK` และขนาดขั้นต่ำ 1 KiB
- ตรวจ core files และ SemVer หลังแตกไฟล์
- ทำ JS syntax preflight ก่อนเขียนทับ
- สำรองไฟล์ก่อน copy และมี rollback/prune path
- ใช้ `sanitizeTrustedGithubUrl()` จำกัด URL เป็น HTTPS และ host GitHub ที่ระบุ พร้อม repository path prefix

ความเสี่ยง/ช่องว่างที่ต้องทดสอบ:
- **Medium — ไม่มี package authenticity verification ที่เห็นใน flow นี้:** ไม่พบการตรวจ checksum จาก release metadata หรือ signature ก่อนติดตั้ง; HTTPS/GitHub host allowlist ไม่ป้องกันกรณีบัญชีหรือ Release ถูกยึด
- **Medium — ไม่มีเพดานขนาด response ที่เห็นใน flow นี้:** `res.arrayBuffer()` อ่าน ZIP ทั้งก้อนเข้า memory ก่อนตรวจขนาดขั้นต่ำ จึงควรเพิ่มเพดาน download bytes และทดสอบ Content-Length ที่ผิด/ไม่มีค่า
- **Medium — Archive resource exhaustion:** ยังไม่เห็นเพดานจำนวน entries, expanded size หรือ compression ratio ก่อนแตกไฟล์; ควรทดสอบ ZIP bomb และ archive ที่มีไฟล์จำนวนมาก
- **Needs validation — ZIP extraction:** ใช้ .NET `ZipFile.ExtractToDirectory` บน Windows และ `unzip` บน Unix; ต้องมี adversarial tests สำหรับ `../`, absolute paths, symlink และ duplicate entries แยกตาม OS ก่อนสรุปว่าปลอดภัย
- **Needs validation — staging cleanup:** ตรวจว่า staging path ไม่ชนกันเมื่อมีหลาย process และ cleanup ไม่ลบไฟล์นอก DATA_DIR

ข้อสังเกต: URL allowlist ตรวจ host และ repository path prefix แต่ต้องตรวจ redirect behavior ของ fetch ด้วย; การตรวจ URL ก่อน fetch อย่างเดียวไม่ยืนยันว่า redirect ปลายทางยังอยู่ใน allowlist

### Vault / Keyring

Source: `account-vault-crypto.mjs`, `account-keyring-store.mjs`

- Vault ใช้ scrypt (`N=16384, r=8, p=1`) และ AES-256-GCM พร้อม random 96-bit IV, 128-bit tag และ AAD แยกตาม entry/account
- มี unlock cooldown หลังใส่รหัสผิดครบ 5 ครั้ง โดยเริ่ม 5 วินาทีและเพิ่มได้ถึง 60 วินาที
- Password minimum ปัจจุบันคือ **4 ตัวอักษร**; แม้มี scrypt และ cooldown แต่เกณฑ์นี้ต่ำสำหรับการปกป้อง Credential ที่มีมูลค่าสูง ควรออกแบบ migration/UX เพื่อยกระดับ passphrase และทดสอบการกู้คืนก่อนเปลี่ยน
- ยังต้องตรวจ permission ของ vault directory/file, atomic write, lock file, process crash, key buffer lifecycle และการย้ายข้อมูลเก่าในทุก OS

### Standalone HTTP

Source: `standalone-server.mjs`

- ค่าเริ่มต้น bind `127.0.0.1`; non-loopback bind ต้องมี token
- มี constant-time secret comparison, จำกัด JSON body 1 MiB, no-store และ nosniff headers
- POST ตรวจ `Sec-Fetch-Site` และ Origin/Host เมื่อมี Origin; เมื่อไม่มี Origin จะยอมให้ผ่านเงื่อนไข same-origin helper จึงต้องตรวจว่าทุก mutation route ยังบังคับ token และ action nonce อย่างถูกต้อง
- Auth cookie ตั้ง `HttpOnly; SameSite=Strict` แต่ในจุดที่ตรวจไม่เห็น `Secure` attribute; ต้องกำหนด behavior ให้ถูกต้องเมื่อใช้งานหลัง TLS reverse proxy โดยไม่ทำให้ HTTP loopback ใช้งานไม่ได้
- ต้องตรวจ token query handling, log/referrer exposure, brute-force/rate limiting และ host-header edge cases ด้วย integration tests

### Test Coverage Gap

จาก repository tree ปัจจุบันพบ test files สำหรับ account login/switch และ Host-i18n แต่ยังไม่พบไฟล์ทดสอบที่ระบุชัดว่าเป็น dedicated updater security test suite สำหรับ ZIP/Git update flow. ต้องตรวจว่ามี coverage ทางอ้อมใน test อื่นหรือไม่ก่อนสรุป coverage ทั้งหมด

## 6. Quality / CI

- CI workflow ใช้ Node.js 22 และรันทดสอบ Panel บน Ubuntu/macOS/Windows
- Workflow trigger สำหรับ push จำกัด `main` และ `release/**`; branch งานนี้จะไม่ถูกทดสอบจาก push โดย workflow ปัจจุบันโดยตรง
- ต้องเปิด PR เข้า `main` หลังผ่าน local validation เพื่อให้ pull_request CI ทำงาน
- ขณะจัดทำรายงานนี้ยังไม่มีผล Build/Test ของ branch จากเครื่อง local หรือ CI run จึงไม่รายงานว่า PASS

## 6. ลำดับงานถัดไป

1. Clone Fork และยืนยัน branch/remote ใน workspace จริง
2. ไล่ call sites ของ updater/config และสร้าง regression tests สำหรับ custom Fork URL selection
3. ทำ security audit แบบ function-by-function พร้อม threat model และ tests
4. เพิ่ม Thai UI dictionary และ runtime locale registry พร้อม key-coverage test
5. เพิ่ม Thai standalone login copy และทดสอบ fallback
6. วางแผน Host-i18n Thai translation แยกงาน เนื่องจากต้องครอบคลุม catalog เต็มรูปแบบ
7. Build + full test บน macOS ก่อน จากนั้นเปิด PR เพื่อให้ matrix CI ทำงานครบสาม OS

---
เอกสารนี้เป็นผล Static Review เบื้องต้น ไม่ใช่ Security Certification และไม่ใช่ผลทดสอบการทำงานจริง

## 7. ZIP updater hardening — implementation รอบแรก (2026-12-03)

ไฟล์ที่เปลี่ยน:
- `sidecars/panel/backend/update-archive-security.mjs` — เพิ่ม URL policy สำหรับ archive URL, manual redirect destination allowlist และ bounded response reader
- `sidecars/panel/backend/plugin-updater.mjs` — ตรวจ archive URL ก่อน fetch, เดิน redirect แบบ manual เพื่อไม่ยิง request ไปยัง host ที่ไม่อนุญาต, ตรวจ final response URL และอ่าน response แบบ stream โดยจำกัดขนาด compressed archive ไม่เกิน 100 MiB
- `sidecars/panel/test/update-archive-security.test.mjs` — เพิ่ม unit tests 7 กรณี: URL allowlist, redirect host, Content-Length เกินเพดาน, stream เกินเพดานโดยไม่มี Content-Length และ stream ปกติ
- `sidecars/panel/test/practical-enhancements.test.mjs` — ให้เอกสาร parity test ทำงานเมื่อเอกสาร engineering ทั้ง 3 ไฟล์มีครบเท่านั้น เพื่อไม่ให้โฟลเดอร์ `docs/` ของ Fork ที่มีเอกสารคนละชุดทำให้ baseline test ล้มเหลว

ผลทดสอบจริงบน macOS / Node 22:
- `node --test test/update-archive-security.test.mjs`: 7 passed, 0 failed
- `node --test test/cloud-sync-and-update.test.mjs`: 12 passed, 0 failed
- `node --test test/practical-enhancements.test.mjs`: 21 passed, 0 failed
- `npm test`: 438 passed, 0 failed, 5 skipped
- `npm run build`: PASS; สร้าง `styles.css` และ `app.js`
- `node host-i18n/scripts/build-packs.mjs --check`: PASS สำหรับ 6 locale packs ที่มีอยู่

ข้อจำกัดที่ยังไม่ปิด:
- 100 MiB จำกัดเฉพาะ compressed download; ยังไม่มี expanded-size, entry-count หรือ compression-ratio cap ก่อนแตก ZIP
- ยังไม่มี checksum/signature verification ที่ผูกกับ trusted release metadata
- ยังไม่ได้ทดสอบ malicious ZIP extraction บน Windows/.NET และ Unix/macOS แยกแพลตฟอร์ม
- ยังไม่มี end-to-end ZIP update test ที่จำลอง backup/copy/rollback ด้วย filesystem จริง
- ยังไม่ใช่ Security Certification หรือผล Pentest

## 8. Thai-first localization implementation — 2026-12-03

- เพิ่ม locale `th-TH` ใน shared locale registry และ Panel dictionary registry
- ตั้งค่า fresh install เป็น `th-TH`; ค่า language ที่มีอยู่เดิม เช่น `en-US` และ `auto` ยังคงถูกเคารพ
- เพิ่ม Panel dictionary ภาษาไทยครบ 1,312/1,312 keys โดยคง placeholders ให้ตรงกับ `en-US`; regression guard ยืนยันว่าไม่มี key ที่ตกหล่น
- เพิ่ม Thai copy สำหรับ Standalone token login, OAuth callback และ CLI status line
- เพิ่ม default currency mapping `th-TH` → `THB`
- เพิ่มการจัดรูปแบบวันที่ภาษาไทยด้วยพุทธศักราชใน Panel และ Export
- เพิ่ม regression tests ครอบคลุม first-run default, locale aliases, dictionary parity, login, Standalone, CLI, THB และปี พ.ศ.
- **ยังไม่ถือว่าทั้งผลิตภัณฑ์แปลครบ:** Host UI ใช้ `host-i18n` catalog แยกต่างหากและยังไม่มี Thai pack เต็มชุด; ยังต้องตรวจ hard-coded strings, accessibility copy, notification และ runtime แยก OS
