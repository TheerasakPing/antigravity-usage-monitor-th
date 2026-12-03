# แผนทดสอบ Security สำหรับ Antigravity Usage Monitor TH

สถานะ: Test specification — ยังไม่ได้ Execute  
Branch: `work/thai-foundation`

## A. ZIP Updater

| ID | Test | Expected |
|---|---|---|
| UPD-001 | Download ตอบกลับเกินขนาดสูงสุดที่กำหนด | Abort ก่อนอ่านเข้า memory ทั้งก้อน และไม่แตะ Plugin Root |
| UPD-002 | Response ไม่มี Content-Length / ใช้ chunked transfer | จำกัดจำนวน byte จาก stream จริง |
| UPD-003 | ZIP magic ถูกต้องแต่ checksum/signature ไม่ถูกต้อง | Reject และไม่ติดตั้ง |
| UPD-004 | ZIP มี `../`, absolute path หรือ drive prefix | Reject; ไม่มีไฟล์นอก staging directory |
| UPD-005 | ZIP มี symlink / hardlink / duplicate path | Reject หรือจัดการตาม policy ที่ชัดเจน |
| UPD-006 | ZIP bomb / expanded size เกิน limit / entries มากเกินไป | Abort ก่อนใช้ disk/memory เกิน budget |
| UPD-007 | Redirect จาก GitHub ไป host ที่ไม่อนุญาต | Reject redirect |
| UPD-008 | Manifest version ไม่ตรง release metadata | Reject |
| UPD-009 | Copy ล้มเหลวระหว่างอัปเดต | Rollback; `.data`, `.git` และข้อมูลผู้ใช้คงเดิม |
| UPD-010 | สอง updater process ทำงานพร้อมกัน | มี lock ป้องกัน staging/copy collision |
| UPD-011 | URL เป็น HTTP, host ปลอม, path คนละ repository | Reject |
| UPD-012 | Update branch เป็น feature branch / dirty worktree | Skip โดยไม่เปลี่ยนไฟล์ |

## B. Standalone HTTP

| ID | Test | Expected |
|---|---|---|
| HTTP-001 | Bind loopback โดยไม่ระบุ token | Allowed |
| HTTP-002 | Bind non-loopback โดยไม่มี token | Startup rejected |
| HTTP-003 | Token ไม่ถูกต้อง / cookie ปลอม | 401/403 และไม่มี mutation |
| HTTP-004 | POST จาก cross-site Sec-Fetch-Site | Reject |
| HTTP-005 | Origin host/port ไม่ตรง Host | Reject |
| HTTP-006 | ไม่มี Origin header | ยืนยันว่า mutation ยังถูกป้องกันด้วย auth + action nonce |
| HTTP-007 | JSON body เกิน 1 MiB | 413 |
| HTTP-008 | Query token login | Redirect ล้าง token จาก URL และไม่สะท้อน token ใน HTML/log |
| HTTP-009 | Cookie flags หลัง HTTP loopback และ HTTPS proxy | HttpOnly/SameSite และ Secure behavior ถูกต้องตาม transport |
| HTTP-010 | Host header มี IPv6/port/ตัวพิมพ์/ค่าผิดรูปแบบ | ไม่เกิด origin bypass |

## C. Vault / OS Keyring

| ID | Test | Expected |
|---|---|---|
| VAULT-001 | Credential tampering | AES-GCM authentication failure |
| VAULT-002 | สลับ ciphertext ระหว่าง account | AAD account binding ป้องกันการถอดรหัส |
| VAULT-003 | ใส่รหัสผิดซ้ำ | Cooldown เพิ่มตาม policy |
| VAULT-004 | Crash ระหว่าง atomic write | Vault เก่าหรือใหม่ต้อง parse ได้ ไม่มี partial file |
| VAULT-005 | Vault path เป็น symlink | Reject หรือปฏิบัติตาม policy ที่ปลอดภัย |
| VAULT-006 | Permission ของ directory/file | จำกัดเฉพาะเจ้าของบน POSIX; Windows ACL ตรวจตาม platform |
| VAULT-007 | Keyring unavailable / locked / denied | ไม่เขียน plaintext fallback |
| VAULT-008 | Keyring master key เปลี่ยน/หาย | Recovery path ไม่ทำลาย vault เดิม |
| VAULT-009 | Account switch ล้มเหลวกลาง flow | Restore credential เดิมและ client state |
| VAULT-010 | Buffer/key lifecycle | ล้าง buffer ที่ไม่จำเป็นเมื่อจบ operation |

## D. Fork Update Routing

| ID | Test | Expected |
|---|---|---|
| FORK-001 | Remote origin เป็น Fork นี้ | Release/ZIP URL ชี้ Fork |
| FORK-002 | Remote origin เป็น Upstream | ไม่เขียนทับ remote ของผู้ใช้ |
| FORK-003 | Upstream pricing catalog | Sync ได้ตาม policy โดยไม่เปลี่ยน release owner |
| FORK-004 | GitHub remote เป็น URL ปลอม/คล้ายชื่อ | ไม่ match custom fork |
| FORK-005 | GitHub SSH/HTTPS/.git variants | Normalize เฉพาะ repository ที่ตรงกัน |

## E. Thai locale regression

- `th-TH`, `th`, `th_TH` ต้อง normalize เป็น locale เดียวกัน
- Auto language ต้องตรวจ `Accept-Language: th-TH` ได้
- Standalone login, Panel, CLI และ notifications ต้องใช้คำแปลไทย
- Missing key ต้อง fallback ได้โดยไม่แสดง `undefined`
- วันเวลา ตัวเลข สกุลเงิน และ timezone ต้องไม่เปลี่ยนค่าเชิงข้อมูล

## เงื่อนไขก่อนเริ่มแก้ Runtime Security

1. สร้าง tests ให้ครอบคลุม behavior ปัจจุบันก่อน
2. ปรับโค้ดเป็นการเปลี่ยนแปลงขนาดเล็กและแยก commit
3. ทดสอบ macOS, Windows และ Linux โดยเฉพาะ extraction / keyring
4. ยืนยันว่าข้อมูลผู้ใช้และ credential ไม่เปลี่ยนเมื่อ update fail
5. เก็บผล CI และ artifact logs ที่ไม่มี secrets

## F. ZIP updater regression — รอบ implementation แรก

| ID | Test | ผลบน macOS/Node 22 |
|---|---|---|
| UPD-013 | Archive URL ต้องเป็น HTTPS และอยู่ใต้ repository path ที่กำหนด | PASS — unit test |
| UPD-014 | Final redirect URL ต้องเป็น HTTPS และอยู่ใน GitHub download host allowlist | PASS — unit test |
| UPD-015 | Content-Length เกิน 100 MiB ต้อง reject ก่อนอ่าน body | PASS — unit test |
| UPD-016 | Stream เกิน 100 MiB แม้ไม่มี Content-Length ต้อง cancel และ reject | PASS — unit test |
| UPD-017 | Stream ปกติภายในเพดานต้องได้ bytes ครบ | PASS — unit test |
| UPD-018 | Redirect ไปยัง untrusted host ต้อง reject ก่อน request ปลายทาง | PASS — unit test |
| UPD-019 | Redirect ไป GitHub release-assets ที่อนุญาตต้องตามต่อแบบ manual | PASS — unit test |

**ยังไม่ผ่านการตรวจรับเต็มรูปแบบ:** UPD-001 ถึง UPD-012 ยังต้องทำ adversarial extraction, ZIP bomb/expanded-size, integrity/signature, concurrent updater, rollback และทดสอบ Windows/macOS/Linux จริง
