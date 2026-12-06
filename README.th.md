<div align="center">

<img src="assets/logo.svg" alt="Antigravity Usage Monitor TH" width="84" />

# Antigravity Usage Monitor TH

เครื่องมือติดตามการใช้งาน ความเร็ว Context และโควตาของ Google Antigravity แบบ Local-first

[English](README.md) · [简体中文](README.zh-CN.md)

[ฟีเจอร์](#ฟีเจอร์หลัก) · [ภาพหน้าจอ](#ภาพหน้าจอ) · [การติดตั้ง](#การติดตั้ง) · [การพัฒนา](#การพัฒนา)

<img src="assets/preview.png" alt="ตัวอย่างหน้าจอ Antigravity Usage Monitor" width="100%" />

</div>

---

> **สถานะโปรเจกต์:** Repository นี้เป็น Fork สำหรับพัฒนารุ่นภาษาไทย โดยต่อยอดจาก [โครงการต้นฉบับ](https://github.com/yuhuan-dev/antigravity-usage-monitor) ยังไม่มีการประกาศ Binary Release ของรุ่น TH อย่างเป็นทางการในขณะนี้ โปรดอย่าใช้ไฟล์ Release ของต้นฉบับแทนไฟล์ที่ผ่านการตรวจสอบของ Fork นี้

## ฟีเจอร์หลัก

- **ติดตามการทำงานแบบเรียลไทม์:** ความเร็วสร้างข้อความ (tok/s), TTFT, ค่าเฉลี่ยความเร็ว, จำนวน Token, ค่าใช้จ่ายโดยประมาณ และ Cache hit rate
- **วิเคราะห์ Context:** แยกข้อมูลตาม Assistant, Tool, User, Subagent, System Prompt, MCP, Skills และ User Rules
- **ติดตามโควตา:** แสดงโควตารอบ 5 ชั่วโมงและรายสัปดาห์ เวลาที่จะรีเซ็ต และข้อมูลคงค้างเมื่อบริการต้นทางไม่พร้อมใช้งาน
- **Agent และ Swarm:** รวมกิจกรรม Main Agent, Subagents และ Native Swarm พร้อมแยกข้อมูลตามหน้าต่างและ SSH endpoint
- **ประวัติและ Analytics:** สรุป Token ตามช่วงเวลา Model, Project, Session และ Client พร้อมกราฟแนวโน้มและ Heatmap
- **ส่งออกข้อมูล:** รองรับ Excel (.xlsx), Markdown และสำรอง/นำเข้าการตั้งค่า JSON
- **หลาย Client:** รองรับ Antigravity Desktop, Antigravity IDE, VS Code Extension, Antigravity CLI และหน้าเว็บ Local
- **จัดเก็บในเครื่อง:** อ่านข้อมูลจาก SQLite/WAL, transcript และไฟล์ข้อมูลของ Client โดยไม่ต้องส่งประวัติการสนทนาไปยังบริการ Cloud ของโปรเจกต์นี้

## ภาพหน้าจอ

### หน้าจอหลักและการวิเคราะห์

| Overview | Analytics |
|---|---|
| ![Overview](assets/context.png) | ![Analytics](assets/analytics.png) |

![รายละเอียด Subagents](assets/subagents.png)

## การติดตั้ง

รุ่นภาษาไทยนี้ยังอยู่ระหว่างการตรวจสอบและพัฒนา จึงยังไม่มีแพ็กเกจติดตั้งที่รับรองสำหรับ Fork นี้

เมื่อมี Release อย่างเป็นทางการ จะเผยแพร่ที่:
[GitHub Releases — antigravity-usage-monitor-th](https://github.com/TheerasakPing/antigravity-usage-monitor-th/releases)

สำหรับการใช้งานจากต้นฉบับ โปรดอ่านคำแนะนำและดาวน์โหลดจาก [Upstream Repository](https://github.com/yuhuan-dev/antigravity-usage-monitor) โดยตรง และตรวจสอบว่าไฟล์มาจากโครงการต้นฉบับ ไม่ใช่ Release ของ Fork นี้

## การพัฒนา

ข้อกำหนดหลัก: Node.js 22 (แนะนำ 22.5 ขึ้นไป)

```bash
git clone https://github.com/TheerasakPing/antigravity-usage-monitor-th.git
cd antigravity-usage-monitor-th
git checkout work/thai-foundation

cd sidecars/panel
npm run build
npm test
```

ตรวจสอบ Host translation packs:

```bash
node host-i18n/scripts/build-packs.mjs --check
```

ก่อนส่ง Pull Request:
1. ทดสอบด้วยข้อมูลจำลองเฉพาะใน Test เท่านั้น ห้ามนำข้อมูลจำลองไปแสดงใน Production
2. ห้าม Commit OAuth Token, API Key, Credential, Transcript หรือฐานข้อมูลผู้ใช้
3. หากแก้ไข `sidecars/panel/src/` ต้อง Build ใหม่และรัน Test
4. ระบุผลทดสอบจริง ระบบปฏิบัติการ และเวอร์ชัน Node.js ให้ครบถ้วน

## ความเป็นส่วนตัวและความปลอดภัย

- ออกแบบให้ทำงานกับข้อมูลในเครื่องเป็นหลัก
- ข้อมูลบัญชีและประวัติการใช้งานเป็นข้อมูลส่วนบุคคล ห้ามเผยแพร่ใน Issue, Log หรือ Commit
- การตรวจสอบ Security ของ Fork ยังดำเนินอยู่ อย่าถือว่าการมี Localhost หรือ Credential Store หมายความว่าปลอดภัยโดยอัตโนมัติ
- รายงานช่องโหว่โดยไม่แนบ Token, Cookie, Transcript หรือข้อมูลระบุตัวตน

## เครดิตและสัญญาอนุญาต

โปรเจกต์นี้ต่อยอดจาก [yuhuan-dev/antigravity-usage-monitor](https://github.com/yuhuan-dev/antigravity-usage-monitor) และคงเครดิตผู้พัฒนาต้นฉบับไว้

เผยแพร่ภายใต้ GNU General Public License v3.0 ตาม [LICENSE](LICENSE) การเปลี่ยนแปลงและการเผยแพร่ต่อจะต้องปฏิบัติตามเงื่อนไขของ GPL-3.0
