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

## 5. Quality / CI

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
