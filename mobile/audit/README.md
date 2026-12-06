# SHUFFL visual audit inventory

`reference-manifest.json` is generated from the canonical screenshots in:

`shuffl-docs/shuffl-spec-main/Full Flow Understanding/Screens`

Run this from `mobile/` whenever a reference screenshot is added or renamed:

```bash
npm run audit:references
```

The PDF contains 234 logical screen occurrences but 215 unique image states.
Generate the authoritative occurrence-to-image mapping with:

```bash
python ../scripts/generate-logical-state-map.py
```

The output is `mobile/audit/logical-state-map.json`. Repeated PDF rows point to
the same canonical image through `duplicateOf`; no logical state is silently
dropped.

Each entry has a stable ID (`01.01`), flow number, state number, canonical file
path, and implementation/verification fields. The verification fields are
intentionally kept in the manifest so later visual-diff runs can update the
same inventory without losing manual notes.

## Fixed-device visual audit

Capture each screen at the reference device viewport (`450x1194` CSS pixels)
and save the 2x raster as `artifacts/visual-audit/captures/<screen-id>.png`.
Then run:

```bash
npm run audit:visual
```

Detail references are not forced into the portrait viewport. Generate the per-screen capture plan first:

```powershell
npm run audit:plan
npm run audit:contract
```

The plan uses `450x1194` for portrait screens and half-resolution native dimensions for the 13 landscape/detail references. Capture automation must use those per-screen `width` and `height` values before running `npm run audit:visual`.

`screen-contract.json` is the Phase 1 contract for every reference: route, feature mode, presentation type, fixture ID, viewport and future action assertions.

For a deterministic public Expo Go session that does not depend on the local
API tunnel, use `npm run start:sandbox -- --port 8084`. For deterministic
reference fixtures, use `npm run start:audit -- --web --port 8090` and append
`?audit=01.01` (or any manifest ID) to the Expo web URL. For a real staged API,
use `npm run start:public -- --api-url=https://<staging-api> --port 8084`.

The command writes `artifacts/visual-audit/report.json`, generates one diff per
captured screen, and exits non-zero until all 215 IDs have a capture and pass
the exact comparison.
