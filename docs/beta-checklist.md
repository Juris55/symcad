# SymCad — Beta checklist

Status of the work that separates the current build (late alpha) from a paid
**public beta**. A checked item is implemented and tested. "Round" means one
focused development session like the ones that produced 0.13.69.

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
- [x] Heavy generator rebuilds show a “Rebuilding…” overlay and coalesce rapid parameter edits
- [x] Autosave, backup history and recovery are local and survive restarts
- [x] Round-trip test across every covered feature (holes, fillet, threads, draft, shell, hinge, sketch)

## 2. Stability

- [x] 226 unit tests, typecheck and build are green
- [x] Red modelling-error panel (sketch, solids, booleans, import)
- [x] Renderer crash boundary with reload, copy-report and log folder
- [x] Stress: 55 holes in one apply (10 s, 91k vertices), nested cut → union → intersect
- [x] 30-minute soak: 210 iterations (box → 3 holes → apply → new document + periodic boolean cuts), 0 failures, 0 JS errors, heap flat at ~20 MB, DOM stable
- [x] 30-minute large-part soak: 64 iterations (55 holes + 3 threads each, ~3,520 holes / 192 threads), 0 failures, 0 JS errors, heap 31 MB (+13 MB), DOM stable
- [x] Every ribbon command clicked: 144 commands, 0 dead, 0 stuck dialogs
- [x] Every settings section exercised: 12 sections, switches/selects/buttons, 0 issues
- [x] Chromium background throttling disabled for the main window (long model builds no longer freeze when the window is covered)
- [ ] No known data-loss or "part disappears" bugs left open (none found by the current suites)
- [x] Memory does not grow without bound (30-minute soaks stayed flat)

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

## 4. Updates and support

- [x] Update check (JSON manifest or `github:owner/repo`), notes and download link
- [x] Manifest generator and release workflow
- [ ] In-app download with progress and "show in folder"
- [x] Diagnostics report (version, platform, screen, browser, timezone) with copy button
- [x] Public support channel: WhatsApp group (built into the report dialog, editable in Settings → Reports)
- [ ] E-mail relay: FormSubmit needs a one-time mailbox activation, and TLS interception on the development machine blocks it (`UNABLE_TO_VERIFY_LEAF_SIGNATURE`); kept only as a fallback

## 5. Legal and payments

- [x] `THIRD_PARTY_NOTICES.txt` generated from the dependency tree (all permissive)
- [ ] EULA finalised (draft in `docs/EULA-draft.md`)
- [ ] Privacy policy finalised (draft in `docs/PRIVACY-draft.md`)
- [ ] Confirm rights for the bundled sample model (`assets/models/truck`) and icons
- [ ] Payment provider, VAT/receipts, refund policy
- [ ] Licence keys or account activation (if selling downloads rather than donations)

## Suggested route to a paid beta

| Step | Work | Estimate |
| --- | --- | --- |
| 1 | This beta foundation: format, crash screen, notices, checklist | done |
| 2 | Stability hardening: e2e save/reopen, stress tests, fix what they find | 2–3 rounds |
| 3 | Release engineering: NSIS on a normal PC, Linux/mac builds on CI, `0.14.0-beta.1` tag | 1–2 rounds + CI runs |
| 4 | Support and legal: diagnostics, EULA/privacy, payment + licence keys | 1 round + provider setup |
| 5 | Private beta with a handful of users, then public paid beta | 2–4 weeks of feedback |

A "professional 1.0" (B-Rep kernel, STEP/IGES, signed installers, SLA) is a
multi-month project, not a polish pass.
