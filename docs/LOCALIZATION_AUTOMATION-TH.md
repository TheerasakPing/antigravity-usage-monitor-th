# สถาปัตยกรรมระบบแปลภาษาไทยอัตโนมัติ

## สถานะตั้งต้นที่ตรวจพบ

- Panel มี Dictionary `th-TH` อยู่แล้ว โดยไฟล์ `sidecars/panel/src/i18n/th-TH.js` ระบุความครอบคลุม 1,470 keys หลัง port Upstream v1.6.0
- `th-TH` เป็นค่าเริ่มต้นใน Panel และมี regression test เฉพาะ
- Host UI ใช้ระบบแยกที่ `host-i18n/` และมีแพ็กภาษาเยอรมัน ฝรั่งเศส ญี่ปุ่น เกาหลี จีนตัวย่อ และจีนตัวเต็ม
- Host source catalog ปัจจุบันมี 5,685 exact strings และ 1,059 template patterns; ยังไม่มี Host Thai Pack ที่ผ่านการแปลและตรวจสอบครบ จึงห้ามสร้างแพ็กไทยด้วยการคัดลอกภาษาอื่นหรือ fallback โดยอ้างว่าแปลเสร็จ

## Pipeline เป้าหมาย

1. **Extract** — อ่าน source catalog และค้นหา UI strings ที่เพิ่ม/เปลี่ยนจาก upstream diff
2. **Classify** — แยกข้อความ UI, technical identifiers, placeholders, dynamic patterns และข้อความที่ไม่ควรแปล
3. **Reuse** — ใช้ Translation Memory และ Glossary ที่ผ่านการตรวจแล้วก่อนส่งแปล
4. **Translate** — แปลเฉพาะข้อความใหม่/เปลี่ยน โดยส่งเฉพาะ string/context ที่จำเป็น ไม่ส่ง secrets หรือ source code ทั้งไฟล์
5. **Validate** — ตรวจ key parity, placeholder parity, ICU syntax, JSON schema, encoding และคำศัพท์
6. **Review** — ความมั่นใจต่ำ, Security warning, ambiguous context และ Host dynamic patterns ต้องให้มนุษย์ตรวจ
7. **Integrate** — สร้าง diff แยกภาษาไทย พร้อมรายงาน source key, source text, translated text และสถานะตรวจ

## Translation Memory record

แต่ละรายการควรมี `domain`, `key`, `sourceLocale`, `sourceText`, `sourceHash`, `targetLocale`, `targetText`, `context`, `status`, `reviewedBy`, `reviewedAt` และ `provider` เท่าที่มีข้อมูลจริง ห้ามสร้างผู้ตรวจหรือสถานะอนุมัติปลอม

## กฎบังคับ

- รักษา `{name}`, `{count}`, ICU plural/select, printf tokens และ HTML tags ให้ตรงต้นฉบับ
- ห้ามแปล identifiers, API names, command names, model names และ technical tokens ที่กำหนดใน glossary
- ห้ามเปลี่ยนความหมายของข้อความ Security, Privacy, consent หรือ destructive actions
- ห้ามใช้ภาษาอังกฤษ/จีนเป็นคำแปลไทยสำเร็จรูป
- ห้ามเขียนทับคำแปลที่ผ่านการ Review โดยไม่มี source change หรือเหตุผลที่ตรวจสอบได้
- เก็บ provenance ของทุกคำแปลเพื่อย้อนกลับไปยัง upstream commit และ source key ได้
- Provider ต้องเปลี่ยนได้ และต้องไม่ฝัง API key ใน repository หรือ workflow logs

## Quality gates

| Gate | เงื่อนไข |
|---|---|
| Structural | JSON parse, encoding, schema ผ่าน |
| Coverage | ไม่มี key ที่จำเป็นตกหล่น |
| Placeholder | tokens และ ICU structure ตรงต้นฉบับ |
| Terminology | ใช้ glossary สอดคล้องกัน |
| Semantic | ไม่มีการเปลี่ยนความหมาย โดยเฉพาะ Security/Privacy |
| Runtime | UI ไม่ล้น, aria-label/tooltip อ่านได้, regression ผ่าน |

ระบบจะยังไม่สร้าง Host Thai Pack สำหรับ Release จนกว่าจะมี exact translations และ dynamic patterns ครบตาม catalog และผ่านการตรวจจริง

## สถานะหลัง Integration v1.6.0

- Panel Thai: 1,470/1,470 keys ผ่าน coverage และ placeholder checks
- Host i18n: ยังเป็นงานค้าง ต้องสร้าง Thai source modules ให้ครบ exact + pattern rules ก่อน build pack
- การตรวจ upstream ต้องส่ง source diff ไป translation task queue โดยไม่เขียนทับ translation ที่ผ่าน Review

## Host Thai queue ปัจจุบัน

- Exact strings ที่ต้องแปล: 5,562 รายการ (หลัง ignore 123 รายการที่ไม่ใช่ UI)
- Regex/template patterns ที่ต้องแปล: 1,019 รายการ (หลัง ignore 40 รูปแบบ)
- รวมคิวที่ยังไม่มีคำแปล: 6,581 รายการ
- รายการที่ต้องตรวจด้าน Security/Permission/Destructive Action เป็นพิเศษ: 424 รายการ
- `scan-thai-translation-work.mjs` สร้างคิวแบบ Offline จาก Upstream catalog ล่าสุด และแนบ Glossary/Placeholder/Capture metadata
- `validate-thai-translation-batch.mjs` ตรวจ placeholder และ regex capture references; ทุกผลลัพธ์ยังเป็น Draft/Review และต้องได้รับ Human Approval
- ยังไม่ได้เชื่อม Translation Provider/API Secret จึงยังไม่สร้างคำแปลอัตโนมัติหรือ Host Thai Pack

## CI Artifact

- GitHub Actions Run #47672892738 และ #47675992918 ผ่าน Ubuntu/macOS/Windows
- สร้างและอัปโหลด artifact `host-thai-translation-queue` สำเร็จ ขนาด 631,970 bytes
- Artifact เป็นคิวงานแปลเท่านั้น ไม่ใช่คำแปลที่อนุมัติแล้ว และไม่ใช่ Host Thai Pack

## Provider-neutral automatic draft pipeline

- `translate-thai-queue.mjs` เรียก OpenAI-compatible Chat Completions endpoint โดยใช้ `TRANSLATION_API_KEY`, `TRANSLATION_API_BASE_URL` และ `TRANSLATION_MODEL`
- `.github/workflows/host-thai-translation.yml` ทำงานหลัง Upstream Monitor สำเร็จ หรือสั่งด้วย `workflow_dispatch`; จำกัด 50 งานต่อรอบ แบ่ง API batch ละ 10 งาน
- ใช้ Artifact `host-thai-translation-progress` เก็บ ID ของงานที่สร้าง Draft แล้ว เพื่อให้รอบถัดไปทำงานต่อโดยไม่แปลซ้ำ และ Artifact `host-thai-translation-<run-id>` เก็บคิว/Draft 90 วัน
- หากยังไม่มี Secret/Variables ครบ Workflow จะอัปโหลดคิวและไม่เรียก API ใด ๆ
- `approve-thai-drafts.mjs` อนุมัติได้เฉพาะ task IDs ที่ระบุชัดเจน ต้องมี `--approve` และ reviewer identity; ตรวจ placeholder/regex ซ้ำก่อนสร้างไฟล์ Translation Memory ใหม่
- Draft/Review ไม่ใช่ Approved และไม่สร้าง Host Thai Pack, commit หรือ merge อัตโนมัติ
- ณ วันที่ 2026-12-06 ตรวจ GitHub Repository แล้ว ยังไม่มี `TRANSLATION_API_KEY`, `TRANSLATION_API_BASE_URL` หรือ `TRANSLATION_MODEL` ตั้งค่าไว้

- Automation implementation commit: `90be3efb2f3cf879cc6cadb5c2345cb1127dae30` (branch `integration/upstream-v1.6.0`); CI Run #47675992918 ผ่านครบสามระบบ
