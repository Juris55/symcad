# SymCad — Beta checklist

Status of the work that separates the current **beta** build from a paid
**public beta**. A checked item is implemented and tested. "Round" means one
focused development session like the ones that produced 0.13.75.

## 1. Data safety — the first promise of a CAD program

- [x] Versioned save format (`symcad` v2) with `savedAt`/`appVersion`
- [x] Format-1 designs open and are migrated on read (unit-tested)
- [x] Files from a newer build are refused with a translated "update first" message
- [x] Corrupt/invalid JSON is reported in the red error panel, never a silent reset
- [x] End-to-end check: a format-1 design opens; a newer-format file is refused in Latvian
- [x] Save → new document → reopen test with a box, two distinct holes, a fillet and a sketch (identical vertices and feature data)
- [x] New document/new assembly clears sketches as well as solids (found by that test)
- [x] Hinge assembly: save → reopen keeps the generator, type and screw edits working (65k-vertex union)
- [x] Threads, draft and shell: save → reopen keeps 2 threaded holes, the draft and the shell feature with identical vertices
- [x] Thread feature and mesh recognition data survive save → reopen (fixed in the document sanitizer; regression test in `tests/symcad-document-roundtrip.test.ts`)
- [x] Visible “Kas jauns 0.13.75” button on the start screen, side navigation, title bar and context menu in all eight languages; opens the 24-step/15-image chapter directly
- [x] Heavy generator rebuilds show a “Rebuilding…” overlay and coalesce rapid parameter edits
- [x] Autosave, backup history and recovery are local and survive restarts
- [x] Round-trip test across every covered feature (holes, fillet, threads, draft, shell, hinge, sketch)

## 2. Stability

- [x] 718 unit tests (714 pass, 4 skipped), typecheck and build are green
- [x] Interface and manual checked in all eight languages; no raw keys or missing strings
- [x] Red modelling-error panel (sketch, solids, booleans, import)
- [x] Renderer crash boundary with reload, copy-report and log folder
- [x] Stress: 55 holes in one apply (10 s, 91k vertices), nested cut → union → intersect
- [x] 30-minute soak: 210 iterations (box → 3 holes → apply → new document + periodic boolean cuts), 0 failures, 0 JS errors, heap flat at ~20 MB, DOM stable
- [x] 30-minute large-part soak: 64 iterations (55 holes + 3 threads each, ~3,520 holes / 192 threads), 0 failures, 0 JS errors, heap 31 MB (+13 MB), DOM stable
- [x] Every ribbon command clicked: 144 commands, 0 dead, 0 stuck dialogs
- [x] Solid → Skeleton view rendered in all five modes on a demo part; distinct frames, compact chooser, no leaked overlays and orbit stability checked by `npm run test:skeleton-visual`
- [x] Solid part colours: all 20 swatches verified in single-colour and per-body modes, including the selected body's live material and zero selection emissive for dark swatches; `npm run test:solid-colors`
- [x] First tutorial expanded to 25 steps/14 images and a new 24-step/15-image “What's new in 0.13.75” chapter published in all eight languages; browser tutorial audit and live-site parity checks green
- [x] Quick menu stays inside the window with four recent designs; Settings and Exit are reachable by scrolling at desktop and 640 px window heights; `npm run test:quick-menu`
- [x] 3D-print box keeps the original 59 × 56 × 24 mm silhouette: lower rounded probe cradle (44 mm main body + side wings) unioned with the full-height rounded main body, 3 mm rims and vertical corners, 3 mm lid top, 2 mm lid underside, 12-segment arcs, thicker walls/floor, hairline seat; old ragged ogee cuts removed; lid, cap body, thread and support are single closed shells; both demos rebuilt and exported STL verified clean (`tests/printed-models.test.ts`)
- [x] Every settings section exercised: 12 sections, switches/selects/buttons, 0 issues
- [x] Chromium background throttling disabled for the main window (long model builds no longer freeze when the window is covered)
- [ ] No known data-loss or "part disappears" bugs left open (none found by the current suites)
- [x] Memory does not grow without bound (30-minute soaks stayed flat)
- [x] Nested assembly tree (rename, drag move, drag nesting) and tutorial model download (progress counter, Retry button) covered by browser e2e `npm run test:assembly-tree-model`
- [x] Browser renderer build (`npm run build:web`) checked in Chrome against `out/web/`: real file chooser open, Ctrl+S download with clean file names, base64 export, library category persisted in localStorage and shown after reload, autosave round-trip and restore after reload; STEP/IGES added to the browser mesh picker; Electron bridge untouched
- [x] Precise AutoTrace detects lines, circles, key points and main dimensions from an attached sketch/drawing; summary and messages translated in all eight languages; unit tests green

## 3. Packaging and platforms

- [x] Windows portable exe + ZIP with logo, file integrity fixed automatically
- [x] Local installer with Desktop/Start-menu shortcuts (`npm run install:local`)
- [x] Linux AppImage/deb config, application-menu entry and icon
- [x] macOS dmg/zip config and `/Applications` install script
- [x] CI workflow builds all three systems on a version tag
- [ ] NSIS installer built and tested on a normal Windows machine
- [ ] Linux AppImage/.deb built and started on a real Linux desktop
- [ ] macOS app built and started on a real Mac
- [ ] Code signing certificates (Windows Authenticode, Apple Developer ID)
- [ ] Verify the published GitHub release download of tutorial model parts on a clean machine (needs published assets)

## 4. Updates and support

- [x] Update check (JSON manifest or `github:owner/repo`), notes and download link
- [x] Manifest generator and release workflow
- [x] In-app download with progress (`downloadUpdate` in `src/main/index.ts`)
- [x] Diagnostics report (version, platform, screen, browser, timezone) with copy button
- [x] Public support channel: WhatsApp group (built into the report dialog, editable in Settings → Reports)
- [ ] E-mail relay: FormSubmit needs a one-time mailbox activation, and TLS interception on the development machine blocks it (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`); kept only as a fallback

## 5. Legal and payments

- [x] `THIRD_PARTY_NOTICES.txt` generated from the dependency tree (all permissive)
- [x] GNU GPL v3.0 licence added (`LICENSE`); proprietary EULA draft superseded
- [x] Privacy policy finalised in `docs/PRIVACY.md` (publisher must still add its legal name and e-mail before paid distribution)
- [ ] Confirm rights for the downloadable sample model (`content/models/truck`) and icons
- [ ] Payment provider, VAT/receipts, refund policy
- [x] No licence keys or account activation: SymCad is free software under GPL-3.0

## Suggested route to a paid beta

| Step | Work | Estimate |
| --- | --- | --- |
| 1 | This beta foundation: format, crash screen, notices, checklist | done |
| 2 | Stability hardening: e2e save/reopen, stress tests, fix what they find | 2–3 rounds |
| 3 | Release engineering: NSIS on a normal PC, Linux/mac builds on CI, `0.14.0-beta.1` tag | 1–2 rounds + CI runs |
| 4 | Support and legal: diagnostics, privacy policy, GPL-3.0 compliance | 1 round |
| 5 | Private beta with a handful of users, then public paid beta | 2–4 weeks of feedback |

A "professional 1.0" (B-Rep kernel, STEP/IGES, signed installers, SLA) is a
multi-month project, not a polish pass.
- [x] Original Kastīte exact user geometry restored as demo and as the default `buildPrintedBox` shape (`printedEnclosureOriginal.ts`); default parts are closed/export-clean (Korpuss 8836 triangles, 1 shell; Vāciņš 4272 triangles, 2 closed shells). Automatic extra edge filleting on the original mesh was rejected because it opened seams; original edge geometry left intact.
