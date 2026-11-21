# SymCad 0.13.70

## Jaunumi

- **SymCad vietne** — jauna poga rīkjoslā (Rīki) un komandu paletē. Tā parāda
  QR kodu uz https://symcad.id.lv, ko var noskenēt ar telefonu, nokopēt kā
  attēlu, saglabāt kā PNG un nokopēt saiti. Poga un dialogs iztulkoti visās
  8 saskarnes valodās.
- **Paziņot par problēmu — e-pasts tagad strādā pilnībā** — ziņojums iet caur
  SymCad vietnes (symcad.id.lv) pašu API uz **support@symcad.id.lv**. Kopā ar
  ziņojumu tagad tiek nosūtīti arī īsti pielikumi: ekrānuzņēmums, projekta
  `.symcad` fails, pēdējā kļūda un `symcad-app.log`. Vietnes mailers tos
  pievieno e-pastam; programmā parādās vietnes atsauces numurs (piem.
  SC-C149B1A). Ja pasts neizdodas, API vairs neatgriež „ok” — programma rāda
  „Nav nosūtīts” un piedāvā mēģināt vēlreiz.
- **Automātiska atjaunošana** — Iestatījumi → Atjauninājumi pēc noklusējuma
  pārbauda publisko lejupielādi `github:Juris55/symcad-downloads` startā un ik
  pēc 6 stundām. Jauna versija tiek lejupielādēta fonā (ar procentiem), un
  parādās paziņojums „Restartēt un instalēt”. Neko neinstalē bez lietotāja
  klikšķa; izvēlnē ir arī „Vēlāk”. Manuālā poga joprojām darbojas.
- **Tumšs teksts gaišajās pogās** — pogas “SymCad vietne” nosaukums un QR loga
  pogu uzraksti tagad ir ar pilnu kontrastu gan tumšajā, gan gaišajā tēmā.
- **Versija 0.13.70** — redzama virsrakstjoslā un Iestatījumi → Papildu.

## Labojumi

- Ziņojuma apraksts tiek saglabāts zem vietnes 12 000 rakstzīmju limita, lai
  mašīnas informācija un pēdējā kļūda netiktu nogriezta.
- Ekrānuzņēmums tiek samazināts līdz 1600 px JPEG pirms nosūtīšanas, tāpēc
  liels logs vairs neizraisa `screenshot-invalid` atteikumu.
- HTTP 429/5xx atbildes tiek mēģinātas vēlreiz; vietnes pieprasījumam tagad ir
  60 sekunžu noildze, jo pasts tiek nosūtīts sinhroni.
- Lejupielādes failu nosaukumi paliek tie paši kā 0.13.69
  (`SymCad-0.13.70-portable-x64.exe`, `-win.zip`, `-x86_64.AppImage`,
  `-amd64.deb`, `-arm64.dmg`, `-x64.dmg`), tāpēc vietnes saites nav jāmaina.
- `SymCad-0.13.70-linux-x64-portable.tar.gz` ir pievienots tāpat kā 0.13.69,
  lai vecā portatīvā Linux saite turpina darboties.

## Pārbaudes

- `npm run typecheck` — tīrs.
- `npm test` — 233 testi 54 failos, visi izturēti.
- `node scripts/e2e/site-report-check.mjs` — dialogs nosūta vietnes API
  JSON ar `description`, JPEG `screenshotData` un base64 pielikumiem
  (`.symcad`, `symcad-app.log`); API atbild `{"ok":true,"reference":"SC-…"}`.
- `node scripts/e2e/update-check.mjs` — fona pārbaude atrod 9.9.9, lejupielādē
  Windows EXE ar progresu un parāda „Restartēt un instalēt”; īstais
  `github:Juris55/symcad-downloads` avots atgriež 0.13.70 ar visiem sešiem
  failiem.
- `node scripts/e2e/email-delivery-check.mjs` — lokālais relay saņem
  multipart ziņu ar pielikumu (sent).
- Reālā pārbaude: ziņojums ar pielikumiem nosūtīts uz support@symcad.id.lv un
  pārbaudīts pastkastē (IMAP) — atsauce, ekrānuzņēmums un abi pielikumi ir
  e-pastā.

## Lejupielādes

Release `v0.13.70` satur visas sešas būves:

- Windows: `SymCad-0.13.70-portable-x64.exe`, `SymCad-0.13.70-win.zip`
- Linux: `SymCad-0.13.70-x86_64.AppImage`, `SymCad-0.13.70-amd64.deb`
- macOS: `SymCad-0.13.70-arm64.dmg`, `SymCad-0.13.70-x64.dmg`

Papildus (saderība ar 0.13.69):
`SymCad-0.13.70-linux-x64-portable.tar.gz`.

Linux un macOS būves uzbūvēja GitHub Actions uz tagu `v0.13.70`.
Iestatījumi → Atjauninājumi pēc noklusējuma lasa tieši šo release.
