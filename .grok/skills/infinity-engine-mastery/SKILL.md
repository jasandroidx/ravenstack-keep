---
name: infinity-engine-mastery
description: >
  Required playbook for Raven Workbench or any original Icewind-Dale-like game work.
  Forces use of the repo’s clean-room BAM/ACM/SPL decoders and the original-content rule.
---

# Infinity Engine Mastery

## Kill conditions
- Shipping any BG2/IWD2 reference art, text, or data
- Inventing BAM, SPL, or ACM offsets instead of using `src/formats/`
- Treating a patched `.spl` as a shippable asset

## Must-read before editing
- docs/research/IE-FORMATS.md
- docs/research/CRAFT-APPS.md
- src/formats/acm.ts
- docs/asset-sources.md

## Card APIs (when mounted)
- GET /api/library
- GET /api/frames
- GET /health

## Export rules
- BAM V1, GIF, sheet+JSON, and decoded WAV are allowed workbench outputs
- Nothing from the reference pack ships in the game
