# Host Thai translation workbench

This directory is deliberately separate from `host-i18n/sources/`. A Thai Host pack is not built or exposed until the complete exact-string and regex-pattern catalog has approved translations.

- `th-TH.memory.json`: approved translation memory only; preserve source hashes and review provenance when adding records.
- `th-TH.glossary.json`: stable product and engineering terminology.
- `generated/`: ignored, disposable pending-task reports produced from the current upstream catalog.

The queue scanner is offline and read-only. It does not invent translations, write source packs, or promote drafts to approved memory. Exact strings retain placeholders; regex tasks retain capture-group structure and replacement references.

## Provider-neutral draft generation

`host-i18n/scripts/translate-thai-queue.mjs` supports OpenAI-compatible Chat Completions endpoints. Configure these repository settings only after choosing a provider:

- GitHub Actions secret `TRANSLATION_API_KEY`
- Repository variable `TRANSLATION_API_BASE_URL` (for example, the provider's HTTPS `/v1` base URL)
- Repository variable `TRANSLATION_MODEL`

The workflow sends at most 50 new tasks per upstream monitor cycle, in batches of 10. It tracks generated task IDs in a separate 90-day progress artifact so subsequent runs can continue without translating the same items again. Provider output is stored as a 90-day draft artifact; no translation is automatically approved, committed, merged, or compiled into a Host Thai pack.

The runner refuses non-HTTPS remote endpoints, prevents redirects, does not print API response bodies, and rejects missing or altered placeholders and invalid regex capture references. Its confidence value is model self-assessment only, never an approval signal.

For a human-reviewed selection, use `approve-thai-drafts.mjs` with exact task IDs and the explicit `--approve` flag. It revalidates the selected draft subset and writes a new translation-memory file; it does not overwrite the source memory file.
