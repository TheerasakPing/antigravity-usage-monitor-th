# Host Thai translation workbench

This directory is deliberately separate from `host-i18n/sources/`. A Thai Host pack is not built or exposed until the complete exact-string and regex-pattern catalog has approved translations.

- `th-TH.memory.json`: approved translation memory only; preserve source hashes and review provenance when adding records.
- `th-TH.glossary.json`: stable product and engineering terminology.
- `generated/`: ignored, disposable pending-task reports produced from the current upstream catalog.

The queue scanner is offline and read-only. It does not invent translations, write source packs, or promote drafts to approved memory. Exact strings retain placeholders; regex tasks retain capture-group structure and replacement references.
