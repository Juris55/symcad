# SymCad 0.13.71

## Jaunumi

- **Paziņot par problēmu — nosūtīšana bez aizlieguma limitiem** — programmas
  ziņojumi tagad izmanto atsevišķu limitu (50 stundā no vienas IP), kamēr
  publiskā vietnes forma paliek 6 stundā. Kopējais drošības ierobežojums ir
  80 stundā. Tāpēc vairāki testa ziņojumi pēc kārtas vairs nebeidzas ar
  `HTTP 429`. Arī vecākās 0.13.70 būves tiek atpazītas pēc versijas un OS
  laukiem, tāpēc tām augstākais limits darbojas jau pirms atjaunināšanas.
- **Skaidrs paziņojums, ja limits tomēr sasniegts** — programma vairs nerāda
  vispārīgu “servera kļūda”, bet “Pārāk daudz ziņojumu; uzgaidi dažas minūtes
  un mēģini vēlreiz”. Ziņojums paliek saglabāts mapē.
- **E-pasts ar pielikumiem uz support@symcad.id.lv** — ekrānuzņēmums (JPEG),
  projekta `.symcad` fails, pēdējā kļūda un `symcad-app.log` tiek pievienoti
  īstam e-pastam. Ja pasts neizdodas, programma rāda “Nav nosūtīts” un
  piedāvā mēģināt vēlreiz, nevis apgalvo, ka ziņa ir piegādāta.
- **Automātiskā atjaunošana** — startā un ik pēc 6 stundām pārbauda
  `github:Juris55/symcad-downloads`, lejupielādē platformai atbilstošo failu
  ar procentiem un piedāvā “Restartēt un instalēt”. Iestatījumos ir ieslēgts/
  izslēgts slēdzis.
- **Vietnes lejupielādes** — admin panelī (Lejupielādes) versija un visas
  Windows, Linux un macOS saites nomainītas uz `v0.13.71`.
- **Versija 0.13.71** — redzama virsrakstjoslā un Iestatījumi → Papildu.

## Labojumi

- Ziņojuma API pieprasījums tagad satur `client: "symcad-app"`; serveris pēc
  tā izvēlas augstāko limitu.
- 429 atbilde vairs netiek automātiski atkārtota divas reizes (tas tikai
  aizkavēja kļūdas parādīšanu); 5xx joprojām tiek mēģināts atkārtot.
- Apraksts tiek saglabāts zem vietnes 12 000 rakstzīmju limita.
- Ekrānuzņēmums tiek samazināts līdz 1600 px JPEG pirms nosūtīšanas.
- Failu nosaukumi ar latviešu burtiem e-pastā tiek kodēti UTF-8
  (`filename*`), tāpēc “Jauna detaļa.symcad” saglabā nosaukumu.

## Pārbaudes

- `npm run typecheck` — tīrs.
- `npm test` — visi testi izturēti.
- `node scripts/e2e/site-report-check.mjs` — dialogs nosūta vietnes API JSON
  ar JPEG ekrānuzņēmumu un base64 pielikumiem.
- `node scripts/e2e/update-check.mjs` — fona atjaunināšana un īstais
  `github:Juris55/symcad-downloads` avots strādā.
- `node scripts/e2e/real-report-send.mjs` — reāls ziņojums ar pielikumiem
  nonāca support@symcad.id.lv (pārbaudīts ar IMAP).
- Limita pārbaude: 12 ziņojumi pēc kārtas atgriež `400` (validācija), nevis
  `429`, un nākamais pilnais ziņojums atgriež `200` ar atsauci.
- `node scripts/e2e/report-rate-check.mjs` — mākslīgs `429` parāda skaidru
  “Pārāk daudz ziņojumu” paziņojumu un saglabā ziņojumu mapē.
- Liels pielikums (3 MB) izgāja caur nginx un nonāca e-pastā.

## Lejupielādes

Release `v0.13.71` satur septiņus failus:

- Windows: `SymCad-0.13.71-portable-x64.exe`, `SymCad-0.13.71-win.zip`
- Linux: `SymCad-0.13.71-x86_64.AppImage`, `SymCad-0.13.71-amd64.deb`,
  `SymCad-0.13.71-linux-x64-portable.tar.gz`
- macOS: `SymCad-0.13.71-arm64.dmg`, `SymCad-0.13.71-x64.dmg`

Fails nosaukumi saglabā 0.13.69 shēmu, tāpēc vietnes saites var nomainīt,
nemainot failu nosaukumus. Iestatījumi → Atjauninājumi pēc noklusējuma lasa
`github:Juris55/symcad-downloads`.
