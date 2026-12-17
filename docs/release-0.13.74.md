# SymCad 0.13.74 — drošība, iesaldēšanas atkopšana un sākuma augstums

## 1. Sākuma augstums izspiešanai

Skices panelī ir jauns lauks **“Sākuma augstums”**:

- Izspiešana var sākties virs skices plaknes, nevis tikai uz tās. Otrais
  ķermenis tagad var stāvēt uz pirmā.
- Piemērs no `Skice.png`: pamatne 110 × 40 × 10 mm ar sākuma augstumu 0 un
  otra detaļa 80 × 40 × 20 mm ar sākuma augstumu 10. Kopējais augstums ir
  30 mm, un abas detaļas saplūst vienā cietvielā.
- Vērtība saglabājas detaļā un atjaunojas, kad skici rediģē no operāciju koka.
- Jauna skice vienmēr sākas ar 0, tāpēc iepriekšējās detaļas augstums klusi
  nepaceļ nākamo ķermeni.
- Divi profili vienā skicē joprojām veido caurumu, kā tas ir paredzēts CAD
  programmā. Otrai detaļai vajag savu skici un savu izspiešanu.

## 2. Logs vairs nepaliek balts

`src/main/index.ts` tagad uzrauga katru logu:

- Ja rendereris pārstāj atbildēt (skice, detaļa, montāža, mēbele vai CNC
  ligzdošana ar lielu ģeometriju), pēc **6 sekundēm** parādās maziņš panelis
  “SymCad strādā”. Windows logs tāpēc neizskatās miris.
- Ja pēc **45 sekundēm** logs joprojām neatbild, parādās jautājums ar divām
  pogām: **Gaidīt vēl** un **Pārlādēt logu (dizains paliek)**. Pārlāde nezaudē
  darbu, jo automātiskā kopija jau ir saglabāta.
- Kad rendereris atkal atbild, panelis aizveras pats un žurnālā ieraksta
  `Renderer responds again` ar iesaldēšanas ilgumu (`frozenMs`).
- Panelis tiek rādīts tikai `hardware` grafikas režīmā (tāpat kā splash logs),
  jo citos režīmos caurspīdīgs virslogs ir zināms Chromium avārijas cēlonis.

## 3. Antivīruss

- `npm run build:win` tagad veido arī **NSIS instalatoru vienam lietotājam**
  (`perMachine: false`, `allowElevation: false`, `requestedExecutionLevel:
  asInvoker`). Instalators raksta tikai profila mapē, tāpēc tas neprasa
  administratora tiesības un izskatās pēc parastas programmas. Portable EXE un
  ZIP paliek pieejami.
- Jauns skripts `scripts/windows-allow-symcad.ps1` pievieno Defender
  izņēmumiem SymCad mapes un procesus `electron.exe`, `SymCad.exe`. To palaiž
  vienu reizi PowerShell kā administrators.
- `docs/security-lv.md` apraksta, ko programma dara pati (tieša `electron.exe`
  palaišana bez skriptu hosta, būve projekta `.tmp` mapē, rakstīšanas atkāpes,
  integritātes līmenis `Medium`) un ko jāizdara lietotājam (Avast un Windows
  Controlled folder access izņēmumi).

## 4. Detaļas un importi stāv uz galda

- 3D skatā redzamais režģis ir printera galds. Visas jaunās daļas, skices un
  importētie tīkli tagad balstās tieši uz tā, nevis peld 10 mm virs vai zem tā.
- Importēts STL/OBJ/PLY/GLB/3MF/STEP/IGES tīkls tiek novietots ar apakšu uz
  galda un centrēts X/Z virzienā, tāpat kā to dara sagatavošanas programmas.
  Ja failā ģeometrija atrodas tālu no koordinātu sākuma, tā joprojām nonāk
  galda vidū.
- Jauna skice ar nobīdi 0 sākas uz galda; paceļot plakni, ķermenis sākas
  attiecīgi augstāk. Jaunai daļai bez atlases sākuma augstums ir 0.
- Komanda **Fiksēt** (Insert tab) noliek atlasīto ķermeni uz galda un centrē to
  X/Z virzienā arī tad, ja tas tika pārvietots ar roku.
- Projektu grupas un montāžas, kurām ir kopīgs izcelsmes punkts, joprojām
  saglabā savstarpējo izvietojumu; centrēšana attiecas tikai uz atsevišķi
  importētu modeli.

## 5. Pārbaudes

- `npm run typecheck` — tīrs.
- `npx electron-vite build` — uzbūvēts bez kļūdām.
- Skices ģeometrija pārbaudīta: pamatne 0–10 mm, otrā detaļa 10–30 mm,
  savienojums 110 × 40 × 30 mm.
- Galda novietojums pārbaudīts vienību testos (`tests/import-placement.test.ts`,
  `tests/sketch-plane.test.ts`, `tests/ground-placement.test.ts`) un īstajā
  lietotnē: imports ar apakšu Y=0 stāv uz −10 mm, imports ar apakšu Y=100
  atkal nonāk uz galda, un Fiksēt atgriež ķermeni uz režģa.
- PowerShell skripta sintakse pārbaudīta ar PowerShell parseri.
- Dzīvā pārlādēšana pēc iesaldēšanas šajā vidē netika iedarbināta; to pārbauda
  ar ļoti lielu detaļu (piem., 300 caurumu plāksni).
