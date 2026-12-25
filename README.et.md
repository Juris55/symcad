<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Kohalik parameetriline CAD-keskkond**

Visandid, tahked kehad, võrgud ja plekk, illustreeritud käsiraamat ning kaheksa
liidese keelt — üks töölauarakendus ilma pilve ja tellimuseta.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | **Eesti** | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="800" alt="SymCad koos imporditud Oshkosh M-ATV mudeliga">

<a href="https://www.youtube.com/watch?v=xlqm5sjsy74"><img src="docs/screenshots/demo.gif" width="800" alt="SymCadi tutvustusvideo: visandist täpse 3D-mudelini, parameetrid, mis mudelit ümber ehitavad, ja valmis detail eksportimiseks"></a>

</div>

## Mis see on

SymCad on töölaua CAD-keskkond mehaaniliste detailide ja igapäevase
projekteerimise jaoks: Fusioni stiilis riba, konstruktsioonipuu, 3D-vaade ja
omaduste paneel, täielikud seaded, värvilised käsukoonid ning illustreeritud
käsiraamat igas toetatud keeles.

Programm töötab **kohapeal**. Projektid, seaded, ikoonipaketid ja
taastamisajalugu jäävad sinu arvutisse. Ainus võrgupäring on sinu enda
konfigureeritud AI-päring ja ainult siis, kui kasutad AI-käsku.

## Olek

SymCad on nüüd beetaversioonis. See sobib päris tööks, kuid on veel beeta:

- Geomeetria on parameetriline ja võrgupõhine. Päris B-Rep-tuum, STEP/IGES-vahetus
  ja PDF-joonised **ei ole veel teostatud**.
- Dokumendivorming võib versioonide vahel muutuda; tee tähtsatest `.symcad`
  failidest varukoopiad.
- Buildid ei ole allkirjastatud. Windows võib näidata SmartScreeni ja macOS palub
  esimesel käivitamisel right-click → **Open**.

## Funktsioonid

- **Tööruum** — Design, Solid, Surface, Mesh, Sheet Metal, Tools, Inspect ja
  Insert; liigutatavad paneelid; paigutuse eelseaded; käsukäsklustik (`Ctrl+K`).
- **Visandamine** — jooned, kaared, ringid, ellipsid, splainid, hulknurgad,
  pilud, tekst, piirangud, mõõdud ja abigeomeetria.
- **Tahked kehad** — extrude, revolve, sweep, loft, fillet, chamfer, shell, augud,
  mustrid, peegeldus, Boole'i tehted ja põhilised primitiivid.
- **Võrgud** — STL/OBJ import ja eksport, asukoha, pöörlemise ja mõõtkava
  redigeerimine.
- **Kontroll** — kauguse ja kolme punkti nurga mõõtmine, shaded-, wireframe- ja
  ghost-režiimid, ekraanipildid.
- **Liides** — hele ja tume teema, kohandatud paletid, ikoonipaketid, liidese
  mõõtkava, seadistatavad paneelid ja hiireklahvide vastendus.
- **Taastamine** — automaatsalvestuse ajalugu, viimased projektid ja taastamine
  seadetest.
- **AI (valikuline)** — pildi/joonise analüüs ja text-to-CAD mis tahes
  OpenAI-ühilduva endpointi kaudu, mille ise seadistad.
- **Keeled** — läti, vene, inglise, ukraina, saksa, leedu, eesti ja kasahhi.

## Mis on uus versioonis 0.13.77

- **Rust/WASM-i FEA-tuum.** Detaili tugevuse arvutus toimub nüüd Rusti tuumas, mis on kompileeritud WebAssembly mooduliks: vokseliseerimine, jäikusmaatriksi koostamine ja süsteemi lahendamine. TypeScript-lahendaja jääb varuteeks ja mõlemad teed annavad samad numbrid.
- **Rust/WASM-i võrgutuum.** Moodul `rust/mesh-core` teeb ekspordi paranduses tippude keevitamise, T-junction-punktide jagamise, kolmnurkade orienteerimise, puhtuse kontrolli `isClean`, topeltpindade tühistamise `cancelDuplicateFaces`, väikeste aukude täitmise `fillSmallHoles` ja kahe serva pilude sulgemise `closeTwoEdgeSlits`. `isClean` on 10–13,5× kiirem ja tulemus on identne. Kogu `repairForExport` on 2–4× kiirem.
- **Kiirem arvutus.** Demo-osadel kõrgeima eraldusvõimega 16 on Rust/WASM-i FEA TypeScriptist 3–4× kiirem (näiteks karbi korpus 66,7 ms → 16,8 ms).
- **Kontrollid.** Uued testid võrdlevad mõlemat teed ja kontrollivad, et loodud WASM-failid vastavad Rusti lähtekoodile. CI ei eira enam typecheck'i ja testide vigu.
- **Koostepuu paneel.** Vasaku paneeli ülaosas on näha koostepuu juure, komponentide ja pesastatud alamkoostudega. Alamkooste saab ahendada, pliiatsi nupuga ümber nimetada ja lohistades liigutada: komponendi teise gruppi või juurde, grupi teise gruppi või juurde.
- **Väiksem pakett ja allalaadimine.** Õppemudeli STL-failid (~37 MB) ei ole enam paketis. Need laaditakse nõudmisel üks osa korraga alla laadimisdialoogis edenemisriba ja protsentidega ning salvestatakse kohalikku vahemällu. Kui allalaadimine ebaõnnestub, on dialoogis nupp **„Proovi uuesti“**.
- **Täpsem AutoTrace.** Visandi või joonise pildi lisamisel tunneb AutoTrace automaatselt ära sirgjooned (ka kaldus), ümarad augud, nurkade ristumiskohad, lõpp-punktid ja ringide keskpunktid ning loob visandi geomeetria, võtmepunktid ja põhimõõdud. Paneelil on leitud punktide, joonte ja ringide kokkuvõte. Uued tekstid on kõigis 8 keeles.
- **STEP/IGES ja brauseriversioon.** STEP-i ja IGES-i ekspordil/impordil on testid. `npm run build:web` ehitab brauseriversiooni kausta `out/web/`, kohaliku failivaliku, allalaadimiste ja `localStorage`-salvestusega. Kontrollitud Chrome'iga `out/web/` vastu: `.symcad` avamine päris failivalikuga, `Ctrl+S` allalaadimine, teegi salvestamine ja automaatsalvestuse taastamine pärast lehe uuestilaadimist.

Täielik nimekiri on failis `docs/release-0.13.77.md`.

## Allalaadimine

Kui buildid on avaldatud, leiad need **[GitHub Releases](https://github.com/Juris55/symcad/releases)** alt.

| Süsteem | Pakett |
| --- | --- |
| Windows 10/11 x64 | portable EXE või ZIP |
| Linux x64 (glibc 2.35+) | AppImage või DEB |
| macOS 12+ | DMG Apple Silicon või Intel |

Windowsi portable EXE-d ei ole vaja installida. Linuxi paketid on üks AppImage või
tavaline DEB. macOS-i buildid ei ole allkirjastatud, seega kasuta esimesel
käivitamisel right-click → **Open** → **Open**.

## MCP-server AI-agentidele

SymCadis on kohalik MCP-server (Model Context Protocol) ainult lugemise režiimis. See kasutab ainult Node'i sisseehitatud mooduleid ja ei vaja lisapakette:

```bash
npm run mcp
```

Server töötab standardse sisendi ja väljundi kaudu (JSON-RPC 2.0, üks sõnum rea kohta) ja pakub kolme tööriista:

- `list_designs` — loetleb `.symcad` failid kaustas `demo/` võrgutükkide nimedega;
- `inspect_design` — näitab dokumendi nime, versiooni, visandite ja võrkude suurusi;
- `check_mesh` — kontrollib võrku ekspordiks: avatud servad, mittemanifoldservad, mandunud kolmnurgad, mõõdud millimeetrites ja ruumala.

Näide MCP-kliendi konfiguratsioonist:

```json
{ "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
```

Server loeb ainult projekti kaustas olevaid `.symcad` faile ega loo võrguühendusi.

## Allikast ehitamine

Vajab Node.js 22 või uuemat.

```bash
npm ci
npm run build          # tootmispakett out/
npm run build:win      # Windows portable + ZIP + paigaldaja
npm run build:linux    # Linux AppImage + DEB (Linuxis või CI-s)
npm run build:mac:both # macOS DMG arm64 ja x64 (macOS-is või CI-s)
```

GitHub Actionsi workflow `.github/workflows/release.yml` ehitab kõik kolm
süsteemi ja laadib paigaldajad artefaktidena üles. Versioonisilt loob ka GitHub
Release'i.

Mõlemad Rust/WASM-i tuumad on juba sisse kirjutatud failidesse `src/renderer/features/analysis/feaCoreBinary.ts` ja
`src/renderer/features/mesh/meshCoreBinary.ts`, seega tavaliseks ehitamiseks pole Rusti vaja.
Kui muudad `rust/fea-core` või `rust/mesh-core` lähtekoodi, käivita `npm run build:fea-wasm` või
`npm run build:mesh-wasm` (vajab `rustup target add wasm32-unknown-unknown`).
`npm run check:fea-wasm`, `npm run check:mesh-wasm` ja testid kontrollivad, kas loodud failid on värsked.

## Keeled

Liides ja illustreeritud käsiraamat on saadaval kaheksas keeles: läti, vene,
inglise, ukraina, saksa, leedu, eesti ja kasahhi. Keelt saab igal ajal muuta
**Settings → General** all.

## License

SymCad is released under the GNU General Public License v3.0. See [LICENSE](LICENSE).

## Kolmandate osapoolte teated

SymCad sisaldab Electronit, Reacti, three.js-i ja teisi avatud lähtekoodiga
komponente. Nende litsentsid on loetletud
[THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Lingid

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Teata probleemist: [WhatsAppi grupp](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Teata probleemist: [Telegrami grupp](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.77** · kohalik CAD-keskkond
