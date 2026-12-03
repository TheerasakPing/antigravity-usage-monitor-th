# Security & Release Integrity Audit — Thai Edition

อัปเดตล่าสุด: 2026-12-03

## 1. ZIP Bomb / Archive Validation

ตัวอัปเดตจะตรวจ ZIP ทั้งไฟล์ก่อนเขียนลง staging และก่อนเรียกตัว Extract ของระบบปฏิบัติการ

| ข้อจำกัด | ค่า |
|---|---:|
| ขนาด ZIP ที่ดาวน์โหลด | 100 MiB |
| ขนาดรวมหลังแตกไฟล์ | 300 MiB |
| ขนาดต่อ Entry | 100 MiB |
| จำนวน Entries | 5,000 |
| Compression Ratio ต่อ Entry | 100:1 |
| Compression method | Store / Deflate เท่านั้น |

ตัวตรวจยังปฏิเสธ ZIP64, multi-disk, encryption, data descriptor, extra fields, comment, invalid UTF-8, CRC32/size mismatch, local/central header mismatch, overlapping local records และชื่อไฟล์ที่กำกวมบน Windows

## 2. ZIP Slip / Symlink / Reparse Point

- ปฏิเสธ absolute path, drive path, UNC path, `..`, `.`, NTFS alternate data stream, NUL และ control characters
- ปฏิเสธ path ซ้ำหรือชนกันเมื่อไม่แยกตัวพิมพ์เล็ก/ใหญ่
- ปฏิเสธ Unix symbolic links และ special filesystem entries
- ปฏิเสธ Windows reparse-point attribute
- ปฏิเสธชื่ออุปกรณ์สงวนของ Windows และชื่อที่ลงท้ายด้วยจุดหรือช่องว่าง
- Release packager ปฏิเสธ symbolic link ใน runtime source แทนการติดตามไปอ่านไฟล์ปลายทาง

## 3. Release Checksum

การอัปเดต ZIP จะทำงานต่อเมื่อครบทุกข้อ:

1. อ่าน GitHub Latest Release metadata จาก `api.github.com` โดยไม่ตาม redirect
2. Release ต้องเป็น stable release ที่เผยแพร่แล้ว และ tag ต้องตรงกับเวอร์ชันเป้าหมาย
3. Asset ต้องชื่อ `usage-monitor.zip` และ URL ต้องอยู่ใน repository ทางการ
4. ขนาด byte ต้องตรงกับ metadata
5. SHA-256 ของ ZIP ต้องตรงกับ `digest` ที่ GitHub API เผยแพร่
6. หากไม่มี digest, tag ไม่ตรง หรือ checksum ไม่ตรง จะหยุดการอัปเดตทันที

**ขอบเขตและสถานะลายเซ็น:** เพิ่มตัวตรวจ Detached Ed25519 Signature (`verifyUpdateArchiveEd25519Signature`) พร้อมทดสอบลายเซ็นถูกต้อง, ไฟล์ถูกแก้, key ผิด, key ไม่ใช่ Ed25519 และ signature ผิดรูปแบบแล้ว แต่ยังไม่ได้ผูกเป็น gate ของตัวอัปเดตจริง เพราะ upstream Release `v1.5.8` เผยแพร่เพียง `usage-monitor.zip` และ `usage-monitor.zip.sha256` ไม่มี `.sig`/public-key trust anchor ที่ตรวจสอบได้ จึงยังคงบังคับ SHA-256 และไม่อ้างว่าตรวจลายเซ็น Release จริงแล้ว การเปิดใช้ signature gate ต้องมีผู้ลงนามและ public key ที่ pin ใน source ก่อน

## 4. Filesystem Update Transaction

- ใช้ exclusive lock file ที่ `DATA_DIR/.plugin-update.lock` เพื่อป้องกัน updater คนละ process ทำงานพร้อมกัน
- lock สร้างด้วย filesystem `open(..., 'wx')` และมี owner PID, timestamp และ nonce
- reclaim lock ได้เมื่อ process เจ้าของตายและ lock หมดอายุ
- ก่อนแทนที่ไฟล์จะสร้าง backup บน filesystem จริง
- ปฏิเสธ symlink ใน source/install tree ที่ไม่ใช่ protected data
- เมื่อ copy ล้มเหลว จะคืนไฟล์เดิมจาก backup และลบไฟล์ใหม่ที่ค้าง
- เก็บ `.git`, `.data`, `node_modules` และ `plan` ไว้ตามเดิม

## 5. Vault / Keychain

- Credential ใน Vault เข้ารหัสด้วย AES-256-GCM; master key ใช้แยกจาก credential และเก็บใน OS Keychain เมื่อระบบรองรับ
- macOS Keychain write ใช้ `security -i` ส่ง payload ผ่าน stdin แบบ hex ไม่ส่ง secret ผ่าน process arguments
- Linux ใช้ Secret Service เมื่อพร้อมใช้งาน; หากไม่มี keyring จะใช้ passphrase-only และไม่บันทึก credential แบบ plaintext
- WSL2 เชื่อมต่อ Windows Credential Manager
- Vault/fallback file เขียนแบบ temporary file + atomic rename และกำหนด permission `0600`; directory ใช้ `0700` เมื่อระบบรองรับ
- ปฏิเสธ symlink, directory, special file และไฟล์ store ที่ใหญ่กว่า 1 MiB
- เพิ่ม `os-keyring-integration.test.mjs`: ทดสอบ macOS Keychain และ Linux Secret Service ด้วย service/account ชั่วคราว; ทดสอบ Windows Credential Manager ผ่าน application credential-switch path และ target เฉพาะ CI
- Linux CI ติดตั้ง D-Bus + GNOME Keyring และบังคับ `AGY_REQUIRE_NATIVE_KEYRING=1`; Windows CI สร้าง/อ่าน/ลบ Credential Manager entry ชั่วคราว โดยไม่แตะ credential จริงของผู้ใช้
- จำกัด KDF metadata ให้ใช้ salt 16 bytes และพารามิเตอร์ scrypt ที่รองรับ เพื่อป้องกันการ downgrade และ resource exhaustion

## 6. Standalone HTTP

- Default bind เป็น loopback; non-loopback ต้องมี token
- ตรวจ Host/Origin และป้องกัน DNS rebinding / cross-origin POST
- รองรับ token cookie แบบ HttpOnly + SameSite=Strict และ Bearer authentication
- จำกัด JSON request body ที่ 1 MiB และหน้า login ที่ 16 KiB
- Query token ใช้ได้เฉพาะ GET หน้า `/` หรือ `/index.html`; API และ static assets ไม่รับ token ผ่าน URL
- กำหนด header timeout 15 วินาที, request timeout 30 วินาที, keep-alive 5 วินาที และสูงสุด 100 requests ต่อ socket
- เพิ่ม `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Cross-Origin-Resource-Policy` และ `Permissions-Policy`
- ทุก response สำคัญใช้ no-store cache policy

## 7. Test Evidence / Platform Status

ตรวจ Release จริงจาก upstream ณ วันที่ตรวจ:

- Tag: `v1.5.8`; asset: `usage-monitor.zip`; compressed size: `1,290,087` bytes
- SHA-256 จาก GitHub Release API และค่า `shasum -a 256` ตรงกัน: `9d78b9238377843ac6d8317b7c632cbcd24233f4cd337b04499e1af2fbe7b8c8`
- ZIP validator ผ่าน: 81 entries, expanded size 5,217,153 bytes, maximum compression ratio 11.50:1
- System extractor `unzip -tq` ผ่าน: `No errors detected in compressed data`

ชุดทดสอบที่เพิ่มครอบคลุม ZIP limits, ZIP Slip, symlink/reparse metadata, SHA-256 mismatch, Ed25519 signature verification/tampering/wrong-key, GitHub metadata binding, real-filesystem lock contention across two OS processes, stale lock recovery, successful install/pruning, file/directory replacement, partial-copy rollback, preservation of user data, Vault symlink/oversize rejection, OS Keyring integration coverage (macOS/Linux/Windows), Ed25519 verification และ Standalone HTTP headers/auth/CSRF/query-token restriction/body limit

CI matrix ถูกตั้งค่าเป็น ubuntu-latest, macos-latest และ windows-latest และเพิ่ม push filter work/** แล้ว ตรวจสอบ PR #1 พบว่า default branch (main) มี workflow ที่รองรับ pull_request อยู่แล้ว แต่ GitHub Actions API รายงาน 0 workflow runs และ 0 check runs สำหรับ repository/commit นี้ เนื่องจาก repository นี้เป็น fork และ GitHub ไม่รัน workflow ใน fork โดยอัตโนมัติจนกว่าเจ้าของจะเปิด Actions ในแท็บ Actions สาเหตุหลักจึงเป็นการเปิดใช้งาน Actions ของ fork (หรือ approval policy สำหรับ PR) ซึ่งต้องยืนยันในหน้า GitHub เพราะ API ที่ใช้อ่านสถานะนี้ไม่เปิดให้ตรวจผ่าน connector

ผลทดสอบจริงล่าสุดบนเครื่อง macOS: 463 passed, 0 failed, 6 skipped จากทั้งหมด 469 tests; `os-keyring-integration.test.mjs` ทดสอบ Login Keychain จริงผ่าน และ Windows Credential Manager test ถูก skip ตาม OS บนเครื่องนี้; Panel Build และ Host-i18n pack check ผ่าน

เพิ่ม CI native integration matrix: macOS Keychain, Linux Secret Service (D-Bus + GNOME Keyring) และ Windows Credential Manager ผ่าน application switch path โดยบังคับให้ keyring ใช้งานได้ใน CI ไม่อนุญาตให้ skip แบบเงียบ; PR #1 ยังเปิดอยู่และยังไม่มี workflow run/check run จาก GitHub จึงต้องเปิดใช้งาน workflow ที่แท็บ Actions ของ fork ก่อน จากนั้นสั่ง Run workflow สำหรับ `Cross-Platform CI` โดยเลือก branch `work/thai-foundation`; ผล Windows/Linux ยัง pending จนกว่าจะมี runner จริง
