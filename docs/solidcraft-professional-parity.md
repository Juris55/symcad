# SolidCraft profesionālo funkciju pārnešana uz SymCad

Salīdzinājuma avoti: `https://docs.solidcraft.io` (lietotāja rokasgrāmata un funkciju saraksts), `https://app.solidcraft.io` un YouTube video `qqAvSALQjHM` (video lapā nav publiska transkripta, tāpēc funkcijas ņemtas no dokumentācijas un lietotnes).

## Kas SolidCraft ir un SymCad trūka

| Joma | SolidCraft | SymCad pirms šīs kārtas | Šajā kārtā ieviests |
| --- | --- | --- | --- |
| Parametri | Nosaukti lietotāja parametri, izteiksmes ar atsaucēm, funkcijām un mērvienībām, CSV/JSON imports/eksports, parametru pārlūks (sweep) | Skicē bija tikai vienkāršs kalkulators bez mainīgajiem | **Parametri** — jauna cilne Papildu rīkos: nosaukti parametri, izteiksmju dzinējs (`+ - * / % ^`, salīdzinājumi, `sqrt`, `sin`, `cos`, `if`, `min`, `max`, `round`, u.c.), mērvienības (`mm`, `cm`, `m`, `in`, `ft`, `deg`, `rad`), ciklu/nezināmu atsauču diagnostika, CSV/JSON imports un eksports, vērtību pielietošana ģeneratoriem un operāciju kokiem, parametru pārlūks ar tilpumu, izmēriem un trijstūriem |
| Skati | Nosaukti skati (`view.save`, `view.apply`) | Bija tikai standarta skati | **Nosauktie skati** — jauna cilne Papildu rīkos: saglabāt pašreizējo kameru, pielietot, dzēst, standarta skati; skati saglabājas `.symcad` dokumentā |
| Iestatījumu profili | Vairāki profili ar eksportu/importu | Bija tikai izkārtojuma JSON | **Iestatījumu profili** sadaļā Vispārīgi: saglabāt/pielietot/dzēst, eksportēt/importēt `symcad-profile` JSON (saskarne, izkārtojums, tēma, navigācija, valoda) |
| Navigācija | Peles preseti (Fusion, SolidWorks, Onshape, Blender u.c.) | Bija tikai atsevišķa orbītas/pārvietošanas pogu izvēle | **Navigācijas preseti** + pielāgots režīms |
| Grafika | Redzes lauks, krāsu redzes režīmi, mēroga josla, skata leņķu nolasījums | Trūka | **Redzes lauks 15–90°**, **Protan/Deutan/Tritan krāsu redze**, **mēroga josla**, **skata leņķu nolasījums** (yaw/pitch/roll) skatā |
| Šķēlums | Šķēluma plakne ar asi un puses apgriešanu | Bija tikai horizontāla plakne ar nobīdi | **Šķēluma ass X/Y/Z**, **puses apgriešana**, nobīde −300…300 mm |
| Detaļu izskats | Caurspīdīgs „stikla” izskats ar necaurredzamību | Bija krāsa/materiāls un skata režīmi | **Necaurredzamības slīdnis** īpašību panelī; vērtība saglabājas dokumentā |
| Dokumenta formāts | Parametri, skati un izskats saglabājas failā | — | `.symcad` formāts papildināts ar `parameters`, `namedViews` un `meshes[].opacity`; vecie faili atveras kā agrāk |

## Kur tas atrodas programmā

- **Papildu rīki → Parametri** — parametru tabula, imports/eksports, „Pielietot dizainam”, parametru pārlūks.
- **Papildu rīki → Nosauktie skati** — kameras saglabāšana un atgriešanās, standarta skati.
- **Iestatījumi → Vispārīgi → Iestatījumu profili** — profilu pārvaldība un apmaiņa.
- **Iestatījumi → Skats** — redzes lauks, krāsu redze, mēroga josla, skata leņķi, šķēluma ass/puse, navigācijas preseti.
- **Īpašības → Izskats** — necaurredzamība atlasītajam ķermenim.
- **Skats** — mēroga josla (apakšējā kreisajā stūrī) un leņķu nolasījums (apakšējā labajā stūrī), kad tie ieslēgti iestatījumos.

## Tulkojumi

Visi jaunie teksti ir pievienoti `src/renderer/i18n/proTools.ts` astoņās valodās: latviešu, krievu, angļu, vācu, ukraiņu, lietuviešu, igauņu un kazahu. To pārbauda esošie `i18n-coverage`, `i18n-renderer-coverage`, `i18n-script` un `i18n-parity` testi.

## Otrā kārta — papildu SolidCraft funkcijas

| Joma | SolidCraft | SymCad tagad |
| --- | --- | --- |
| Vienādojumu līknes skicē | `sketch.equation_curve`: x(t), y(t) vai y = f(x), parametri, radiāni, paraugu skaits | Skices galvenē poga **Σ Vienādojuma līkne**: parametriskā x(t), y(t) vai funkcija y = f(x), diapazons ar izteiksmēm (`2*pi`, parametru vārdi), paraugi 2–2000, aizvēršana, palīgģeometrija; līkne tiek ievietota kā polilīnija ar saglabātu formulu |
| Skices eksports | `sketch.export_dxf`, `sketch.export_svg` | Skices galvenē pogas **DXF** un **SVG** eksportam; DXF satur īstas LINE/CIRCLE/ARC/POLYLINE/TEXT entītijas, palīgģeometrija netiek eksportēta |
| Lokālā materiālu bibliotēka | Appearance → Local library, eksports/imports ar krāsu, opacitāti, PBR | **Iestatījumi → Izskats → Lokālā materiālu bibliotēka**: savi materiāli (krāsa, metāliskums, raupjums, necaurredzamība), JSON eksports/imports; tie parādās īpašību paneļa materiālu sarakstā un saglabājas dokumentā (`customMaterialId`, `metalness`, `roughness`) |
| Pielāgojami tastatūras īsceļi | Preferences → Keyboard Shortcuts ar pārdefinēšanu | **Tastatūras īsceļu dialogs** ļauj noklikšķināt uz īsceļa un ierakstīt jaunu kombināciju; konflikts tiek samainīts, ir „Atiestatīt uz noklusējumu”; iestatījumi saglabājas |

Jaunie teksti otrās kārtas funkcijām ir `src/renderer/i18n/proTools2.ts` (8 valodas), testi — `tests/pro-features.test.ts`.

## Trešā kārta — vēl viena SolidCraft funkciju pakete

| Joma | SolidCraft | SymCad tagad |
| --- | --- | --- |
| Skices imports | DXF, SVG un aerodinamisko profilu (`.dat`) ievietošana skicē | Skices galvenē poga **Importēt ģeometriju**: DXF (`LINE`, `CIRCLE`, `ARC`, `LWPOLYLINE`, `POLYLINE`, `POINT`, `TEXT`), SVG (`line`, `circle`, `ellipse`, `rect`, `polygon`, `polyline`, taisnu līniju `path`, `text`) un Selig/Lednicer aerodinamiskie profili (horda 100 mm, pivots 0,25, splains + aizvēršanas līnija) |
| Dizaina īpašības | Design properties: part number, revision, author, organization, description, license | **Iestatījumi → Faili → Dizaina īpašības**; saglabājas `.symcad` dokumentā (`metadata`), aizpilda rasējuma galveno uzrakstu (nosaukums, numurs, autors, organizācija, revīzija) |
| Eksporta faila nosaukuma veidne | Export file name template ar `{design}`, `{body}`, `{part_number}`, `{revision}` u.c. | **Iestatījumi → Faili → Eksporta faila nosaukums**: veidne ar vietturiem, droša faila vārda tīrīšana (aizliegtās rakstzīmes, Windows rezervētie nosaukumi, 200 rakstzīmes), pielietota STL/3MF/OBJ/GLB/PLY eksportam |
| Materiālu blīvums un masa | Physical material density un masas aprēķins | Materiālu preseti ar blīvumu (g/cm³), lokālās bibliotēkas materiāliem blīvuma lauks; īpašībās jauna sadaļa **Mērījumi** ar reālo tilpumu, virsmas laukumu, trijstūriem un aptuveno masu |
| Parametru varianti | Compare Parameter Variants | Parametru cilnē sadaļa **Salīdzināt variantus**: rindas `Nosaukums: parametrs=vērtība, …`, katra varianta pārbūve ar tilpuma izmaiņu % pret pašreizējo dizainu |

Jaunie teksti trešajai kārtai ir `src/renderer/i18n/proTools3.ts` (8 valodas), testi — `tests/round3-features.test.ts`.

## Pārbaudes

- `npm run typecheck` — tīrs.
- `npm run build` — renderer uzbūvēts bez kļūdām.
- `npx vitest run` — 786 testi iziet (4 izlaisti), tostarp `tests/parameters.test.ts` (10 testi), `tests/pro-features.test.ts` (8 testi) un `tests/round3-features.test.ts` (12 testi).

## Pamācība (0.13.76)

- `src/shared/tutorial/whatsNew1376.json` — jauna nodaļa “Kas jauns 0.13.76” visās 8 valodās (16 soļi, 10 lokalizēti ekrānattēli).
- `src/shared/tutorial/firstTutorial.json` — Pirmā pamācība paplašināta no 25 līdz 37 soļiem; beigās 12 jauni soļi par 0.13.76 funkcijām.
- Lokalizētie ekrānattēli `assets/tutorial/loc-<valoda>-pro-*.png` (10 atslēgas × 8 valodas) un angļu valodas `pro-*.png`; tos ģenerē `scripts/e2e/localized-pro-tutorial-shots.mjs`.
- Tīmekļa vietnē `symcad.id.lv/<valoda>/tutorial/` pievienota nodaļa `whats-new-01376` un 10 jauni lokalizēti attēli; sinhronizāciju veic `tools/patch-tutorial-01376.mjs`, pārbaudi — `tools/verify-tutorial-parity.mjs` un `scripts/e2e/verify-tutorial-parity.mjs`.
- Pārbaudes: `tests/tutorial-content.test.ts` un `scripts/e2e/browser-tutorial-audit.mjs` (visas 8 valodas; Pirmajā pamācībā 37 soļi/24 attēli, jaunajā nodaļā 16 soļi/10 attēli). `npx vitest run`: 803 izgājuši, 4 izlaisti.
