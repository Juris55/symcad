# SymCad 0.13.70

## Jaunumi

- **SymCad vietne** — jauna poga rīkjoslā (Rīki) un komandu paletē. Tā parāda
  QR kodu uz https://symcad.id.lv, ko var noskenēt ar telefonu, nokopēt kā
  attēlu, saglabāt kā PNG un nokopēt saiti. Poga un dialogs iztulkoti visās
  8 saskarnes valodās.
- **Paziņot par problēmu — e-pasts tagad strādā** — ziņojumi iet caur SymCad
  vietnes (symcad.id.lv) pašu ziņojumu API uz **support@symcad.id.lv**, tāpēc
  vairs nav vajadzīga neviena servisa aktivizācija. Pēc nosūtīšanas programmā
  parādās vietnes piešķirtais atsauces numurs (piem. SC-C9B6A6).
- **Atjauninājumu poga** — Iestatījumi → Atjauninājumi pēc noklusējuma pārbauda
  publiskās lejupielādes `github:Juris55/symcad-downloads`, tāpēc poga darbojas
  uzreiz pēc instalācijas, bez adreses ierakstīšanas.
- **Tumšs teksts gaišajās pogās** — pogas “SymCad vietne” nosaukums un QR loga
  pogu uzraksti tagad ir ar pilnu kontrastu gan tumšajā, gan gaišajā tēmā.
- **Versija 0.13.70** — redzama virsrakstjoslā un Iestatījumi → Papildu.

## Pārbaudes

- `npm run typecheck` — tīrs.
- `npm test` — 226 testi 53 failos, visi izturēti.
- `node scripts/e2e/email-delivery-check.mjs` — lokālais relay saņem
  multipart ziņu ar pielikumu (sent), un SymCad vietnes API atgriež
  `{"ok":true,"reference":"SC-…"}` (sent).
- `node scripts/e2e/website-qr-check.mjs` — poga atver dialogu, QR audekls
  uzzīmēts, adrese un visas 4 darbības darbojas, saite nokopējas.

## Lejupielādes

Windows: `SymCad-0.13.70-portable-x64.exe`, `SymCad-0.13.70-win.zip`.
Linux un macOS būves veido GitHub Actions uz tagu `v0.13.70`.
