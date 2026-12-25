<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Lokāla parametriskā CAD darbvide**

Skices, cietķermeņi, tīkli un lokšņu metāls, ilustrēta pamācība un astoņas
saskarnes valodas — viena datorprogramma bez mākoņa un bez abonementa.

[English](README.md) | **Latviešu** | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="800" alt="SymCad ar importētu Oshkosh M-ATV modeli">

<a href="https://www.youtube.com/watch?v=xlqm5sjsy74"><img src="docs/screenshots/demo.gif" width="800" alt="SymCad demonstrācijas video: no skices līdz precīzam 3D modelim, parametri, kas pārbūvē modeli, un gatava detaļa eksportam"></a>

</div>

## Kas tas ir

SymCad ir galddatora CAD darbvide mehānisku detaļu un ikdienas konstruēšanas
darbam: Fusion stila lente, detaļu koks, 3D skats un īpašību panelis, pilna
iestatījumu sadaļa, krāsainas komandu ikonas un ilustrēta pamācība katrā
atbalstītajā valodā.

Programma darbojas **lokāli**. Dizaini, iestatījumi, ikonu pakotnes un
atjaunošanas vēsture paliek tavā datorā. Vienīgais tīkla pieprasījums ir tavs
konfigurētais AI pieprasījums, un tikai tad, kad lieto AI komandu.

## Statuss

SymCad tagad ir beta versijā. To var lietot reālam darbam, bet tā joprojām ir beta:

- Ģeometrija ir parametriska un balstīta uz tīkliem. Īsts B-Rep kodols,
  STEP/IGES apmaiņa un PDF rasējumi **vēl nav ieviesti**.
- Dokumenta formāts starp versijām var mainīties; svarīgiem `.symcad` failiem
  veido rezerves kopijas.
- Būvējumi nav parakstīti. Windows var rādīt SmartScreen, un macOS pirmajā
  palaišanā prasa right-click → **Open**.

## Iespējas

- **Darbvieta** — Design, Solid, Surface, Mesh, Sheet Metal, Tools, Inspect un
  Insert; pārvietojami paneļi; izkārtojuma preseti; komandu palete (`Ctrl+K`).
- **Skicēšana** — līnijas, loki, riņķi, elipses, splaini, daudzstūri, slots,
  teksts, ierobežojumi, izmēri un konstrukcijas ģeometrija.
- **Cietķermeņu rīki** — extrude, revolve, sweep, loft, fillet, chamfer, shell,
  caurumi, masīvi, spoguļošana, Būla operācijas un pamata primitīvi.
- **Tīkli** — STL/OBJ imports un eksports, pozīcijas, rotācijas un mēroga
  rediģēšana.
- **Pārbaude** — attāluma un trīs punktu leņķa mērīšana, shaded, wireframe un
  ghost režīmi, ekrānuzņēmumi.
- **Saskarne** — gaišas un tumšas tēmas, pielāgotas paletes, ikonu pakotnes,
  saskarnes mērogs, konfigurējami paneļi un peles pogu kartēšana.
- **Atjaunošana** — automātiskās saglabāšanas vēsture, nesenās konstrukcijas un
  atjaunošana no iestatījumiem.
- **AI (pēc izvēles)** — attēla/rasējuma analīze un text-to-CAD ar jebkuru
  OpenAI savietojamu galapunktu, ko pats konfigurē.
- **Valodas** — latviešu, krievu, angļu, ukraiņu, vācu, lietuviešu, igauņu un
  kazahu.

## Kas jauns versijā 0.13.77

- **Rust/WASM FEA kodols.** Detaļas izturības aprēķins tagad notiek Rust kodolā, kas darbojas kā WebAssembly modulis: vokselizācija, stinguma matricas montāža un sistēmas risināšana. TypeScript risinātājs paliek kā rezerves ceļš, un abi ceļi dod vienus un tos pašus skaitļus.
- **Rust/WASM tīkla kodols.** `rust/mesh-core` modulis veic virsotņu metināšanu, T-junction sadalīšanu, trijstūru orientāciju, tīrības pārbaudi `isClean`, dublēto skaldņu dzēšanu `cancelDuplicateFaces`, caurumu aizpildīšanu `fillSmallHoles` un divu malu šķēlumu aizvēršanu `closeTwoEdgeSlits` eksporta remontā. `isClean` ir 10–13,5× ātrāka, un rezultāts ir identisks. Pilns `repairForExport` ir 2–4× ātrāks.
- **Ātrāks aprēķins.** Uz demo detaļām ar augstāko izšķirtspēju 16 Rust/WASM FEA ir 3–4× ātrāks par TypeScript (piemēram, kastes korpuss 66,7 ms → 16,8 ms).
- **Pārbaudes.** Jauni testi salīdzina abus ceļus un pārbauda, vai ģenerētie WASM faili atbilst Rust avotam. CI vairs neignorē typecheck un testu kļūdas.
- **Montāžas koka panelis.** Kreisā paneļa augšā redzams montāžas koks ar sakni, komponentiem un ligzdotām apakšmontāžām. Apakšmontāžas var sakļaut, pārdēvēt ar zīmuļa pogu un pārvietot ar vilkšanu: komponentu uz citu grupu vai sakni, grupu uz citu grupu vai sakni.
- **Mazāka pakotne un lejupielāde.** Mācību modeļa STL faili (~37 MB) vairs nav iekļauti pakotnē. Tos lejupielādē pēc pieprasījuma pa vienai daļai ielādes logā ar progresa joslu un procentiem, un saglabā vietējā kešā. Ja lejupielāde neizdodas, logā ir poga “Mēģināt vēlreiz”.
- **Precīzā AutoTrace.** Pievienojot skices vai rasējuma attēlu, AutoTrace automātiski atpazīst taisnes (arī slīpas), apaļus caurumus, stūru krustpunktus, galapunktus un riņķu centrus, izveido skices ģeometriju, svarīgos punktus un galvenos izmērus. Panelī redzams atrasto punktu, līniju un riņķu kopsavilkums. Jaunie teksti ir visās 8 valodās.
- **STEP/IGES un pārlūka būvējums.** STEP un IGES eksportam/importam ir testi. `npm run build:web` būvē pārlūka versiju uz `out/web/` ar vietējo failu izvēli, lejupielādi un `localStorage` krātuvi. Pārbaudīts Chrome pret `out/web/`: `.symcad` atvēršana ar īstu failu izvēli, `Ctrl+S` lejupielāde, bibliotēkas saglabāšana un autosaglabāšanas atjaunošana pēc pārlādes.

Pilns saraksts ir failā `docs/release-0.13.77.md`.

## Lejupielāde

Kad būvējumi būs publicēti, tie būs pieejami **[GitHub Releases](https://github.com/Juris55/symcad/releases)**.

| Sistēma | Pakotne |
| --- | --- |
| Windows 10/11 x64 | portable EXE vai ZIP |
| Linux x64 (glibc 2.35+) | AppImage vai DEB |
| macOS 12+ | DMG Apple Silicon vai Intel |

Windows portable EXE nav jāinstalē. Linux pakotnes ir viens AppImage vai parasts
DEB. macOS būvējumi nav parakstīti, tāpēc pirmajā palaišanā izmanto
right-click → **Open** → **Open**.

## MCP serveris AI aģentiem

SymCad ir lokāls MCP serveris (Model Context Protocol) tikai lasīšanas režīmā. Tas izmanto tikai Node iebūvētās daļas un neprasa papildu pakotnes:

```bash
npm run mcp
```

Serveris runā pa standarta ievadi un izvadi (JSON-RPC 2.0, viena ziņa rindā) un piedāvā trīs rīkus:

- `list_designs` — uzskaita `demo/` mapes `.symcad` failus ar tīklu nosaukumiem;
- `inspect_design` — parāda dokumenta nosaukumu, versiju, skices un tīklu izmērus;
- `check_mesh` — pārbauda tīklu eksportam: atvērtās malas, nemanifolda malas, deģenerētus trijstūrus, izmērus milimetros un tilpumu.

Piemērs MCP klienta konfigurācijai:

```json
{ "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
```

Serveris lasa tikai `.symcad` failus projekta mapē un neveic tīkla savienojumus.

## Būvēšana no pirmkoda

Nepieciešams Node.js 22 vai jaunāks.

```bash
npm ci
npm run build          # produkcijas pakotne out/
npm run build:win      # Windows portable + ZIP + instalators
npm run build:linux    # Linux AppImage + DEB (uz Linux vai CI)
npm run build:mac:both # macOS DMG arm64 un x64 (uz macOS vai CI)
```

GitHub Actions workflow `.github/workflows/release.yml` būvē visas trīs sistēmas
un augšupielādē instalierus kā artefaktus. Versijas tags izveido arī GitHub
Release.

Abi Rust/WASM kodoli ir jau ierakstīti `src/renderer/features/analysis/feaCoreBinary.ts` un
`src/renderer/features/mesh/meshCoreBinary.ts`, tāpēc parastai būvei Rust nav vajadzīgs.
Ja maini `rust/fea-core` vai `rust/mesh-core` avotu, palaid `npm run build:fea-wasm` vai
`npm run build:mesh-wasm` (vajadzīgs `rustup target add wasm32-unknown-unknown`).
`npm run check:fea-wasm`, `npm run check:mesh-wasm` un testi pārbauda, vai ģenerētie faili ir svaigi.

## Valodas

Saskarne un ilustrētā pamācība ir pieejama astoņās valodās: latviešu, krievu,
angļu, ukraiņu, vācu, lietuviešu, igauņu un kazahu. Valodu jebkurā laikā var
nomainīt **Settings → General**.

## License

SymCad is released under the GNU General Public License v3.0. See [LICENSE](LICENSE).

## Trešo pušu paziņojumi

SymCad izmanto Electron, React, three.js un citas atvērtā koda komponentes. To
licences ir uzskaitītas [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Saites

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Ziņot par problēmu: [WhatsApp grupa](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Ziņot par problēmu: [Telegram grupa](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.77** · lokāla CAD darbvide
