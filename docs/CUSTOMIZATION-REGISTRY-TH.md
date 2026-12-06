# ทะเบียนงานเฉพาะของ Thai Fork

เอกสารนี้ใช้เป็นทะเบียนป้องกันงานของ Fork ระหว่าง Sync กับ Upstream ต้องอัปเดตเมื่อมีการเพิ่ม/ย้าย/ยกเลิก customization

## Thai-owned

- `sidecars/panel/src/i18n/th-TH.js`
- `README.th.md`
- `docs/THAI-LOCALIZATION-PLAN-TH.md`
- `docs/LOCALIZATION_AUTOMATION-TH.md`
- `sidecars/panel/test/thai-first-locale.test.mjs`

กฎ: คงค่าเริ่มต้นไทยและคำแปลที่ตรวจแล้ว ห้ามแทนที่ด้วยภาษาอื่นหรือ fallback ที่ทำให้ดูเหมือนแปลครบ

## Security-owned / security-sensitive

- `sidecars/panel/backend/updater/update-archive-security.mjs`
- `sidecars/panel/backend/updater/update-filesystem-transaction.mjs`
- `sidecars/panel/backend/updater/update-zip-validator.mjs`
- `sidecars/panel/test/update-archive-security.test.mjs`
- `sidecars/panel/test/update-filesystem-transaction.test.mjs`
- `sidecars/panel/test/os-keyring-integration.test.mjs`
- `sidecars/panel/test/account-vault-filesystem.test.mjs`
- `docs/SECURITY-RELEASE-INTEGRITY-TH.md`

กฎ: ต้องตรวจ security diff และผลทดสอบที่เกี่ยวข้องก่อนรับ upstream changes ทุกครั้ง ห้าม auto-resolve หรือปิด test gate

## Shared / conflict-prone (พบจาก baseline)

- `.github/workflows/ci.yml`
- `sidecars/panel/app.js`
- `sidecars/panel/index.html`
- `sidecars/panel/backend/account-keyring-store.mjs`
- `sidecars/panel/backend/account-vault-crypto.mjs`
- `sidecars/panel/backend/cli-statusline-config.mjs`
- `sidecars/panel/backend/plugin-updater.mjs`
- `sidecars/panel/backend/settings-schema.mjs`
- `sidecars/panel/backend/standalone-server.mjs`
- `sidecars/panel/scripts/build-bundle.mjs`
- `sidecars/panel/shared/settings-normalization.mjs`
- `sidecars/panel/src/core/formatters.js`
- `sidecars/panel/src/core/reportExporter.js`
- `sidecars/panel/src/i18n/index.js`
- `sidecars/panel/src/views/settings/SettingsGeneralTab.js`
- `sidecars/panel/test/backend.test.mjs`
- `sidecars/panel/test/modern-ui.test.mjs`
- `sidecars/panel/test/practical-enhancements.test.mjs`
- `sidecars/panel/test/release-pack.test.mjs`
- `sidecars/panel/test/window-bridge.test.mjs`

กฎ: ทั้งสองฝั่งมีการแก้ไฟล์เดียวกัน ณ baseline จึงต้องตรวจ diff รายไฟล์ ไม่ถือว่าไฟล์เหล่านี้เป็นของฝ่ายใดฝ่ายหนึ่งทั้งหมด

## Upstream-owned

ไฟล์อื่นที่ไม่มี local delta ณ baseline อาจรับการเปลี่ยนแปลงจาก upstream ได้ แต่ยังต้องผ่าน tests, security review และ localization audit ตามประเภทของการเปลี่ยนแปลง

## Initial baseline

- Fork HEAD: `b4237c718d47fbd04ec483eda0db321736b46580`
- Upstream main: `7527a52776257a0eb419535c57862b0cbed9c3c7`
- Merge base: `41b69a14d12dd53c2790d638d0f1ca80ed41ca2b`
- Divergence: Fork ahead 20 commits; Upstream ahead 19 commits
- Shared changed paths: 20

ทะเบียนนี้เป็น baseline จากการตรวจจริง และต้อง regenerate/ทบทวนก่อน integration รอบถัดไป


## Upstream v1.6.0 path migration map

| Fork customization | Upstream destination | Required action |
|---|---|---|
| `backend/account-keyring-store.mjs` | `backend/accounts/vault-store.mjs` / `backend/accounts/keyring.mjs` | Port file-size and regular-file checks |
| `backend/account-vault-crypto.mjs` | `backend/accounts/credentials.mjs` | Port scrypt and metadata bounds |
| `backend/plugin-updater.mjs` | `backend/updater/plugin-updater.mjs` | Port trusted digest, ZIP validation and transactional update helpers |
| `backend/standalone-server.mjs` | `backend/runtime/standalone-server.mjs` | Preserve Thai login/callback and security behavior |
| `backend/settings-schema.mjs` | `backend/settings/schema.mjs` | Preserve Thai defaults and settings compatibility |
| `backend/cli-statusline-config.mjs` | `backend/cli/terminal.mjs` | Port Thai CLI strings and defaults |
| `src/core/reportExporter.js` | `src/reports/*.js` | Port Thai export formatting and tests |

See `docs/UPSTREAM-INTEGRATION-REVIEW-TH.md` for the detailed risk assessment and acceptance gates.

## Host Thai localization workbench

- `host-i18n/translation-work/th-TH.memory.json` — approved translation memory only
- `host-i18n/translation-work/th-TH.glossary.json` — approved terminology baseline
- `host-i18n/scripts/scan-thai-translation-work.mjs` — deterministic pending task scanner
- `host-i18n/scripts/validate-thai-translation-batch.mjs` — placeholder/regex validation for provider output
- `host-i18n/scripts/apply-reviewed-thai-batch.mjs` — persists only explicitly approved translations

Generated queue reports are ignored under `host-i18n/translation-work/generated/`. Do not add a partial `sources/th-TH` pack or compile it before full coverage and review.

## Host Thai translation automation

- `host-i18n/scripts/translate-thai-queue.mjs` — provider-neutral OpenAI-compatible translation draft runner
- `host-i18n/scripts/translation-progress.mjs` — bounded batch selection and progress tracking across scheduled runs
- `host-i18n/scripts/approve-thai-drafts.mjs` — explicit human approval for selected task IDs; writes a new memory file only
- `.github/workflows/host-thai-translation.yml` — runs after a successful upstream monitor cycle and stores queue/draft/progress artifacts
- Required GitHub configuration: secret `TRANSLATION_API_KEY`; variables `TRANSLATION_API_BASE_URL` and `TRANSLATION_MODEL`
