<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Vietinė parametrinė CAD aplinka**

Eskizai, kietieji kūnai, tinkleliai ir lakštinis metalas, iliustruotas vadovas ir
aštuonios sąsajos kalbos — viena darbalaukio programa be debesijos ir be
prenumeratos.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | **Lietuvių** | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="800" alt="SymCad su importuotu Oshkosh M-ATV modeliu">

<a href="https://www.youtube.com/watch?v=xlqm5sjsy74"><img src="docs/screenshots/demo.gif" width="800" alt="SymCad demonstracinis vaizdo įrašas: nuo eskizo iki tikslaus 3D modelio, parametrai, perstatantys modelį, ir paruošta dalis eksportui"></a>

</div>

## Kas tai

SymCad — darbalaukio CAD aplinka mechaninėms detalėms ir kasdieniam
projektavimui: „Fusion“ stiliaus juosta, konstrukcijų medis, 3D vaizdas ir
savybių skydelis, išsamūs nustatymai, spalvotos komandų piktogramos ir
iliustruotas vadovas kiekviena palaikoma kalba.

Programa veikia **vietiškai**. Projektai, nustatymai, piktogramų rinkiniai ir
atkūrimo istorija lieka tavo kompiuteryje. Vienintelė tinklo užklausa yra tavo
sugalvota AI užklausa, ir tik tada, kai naudoji AI komandą.

## Būsena

SymCad dabar yra beta versijoje. Jis tinka realiam darbui, bet vis dar yra beta:

- Geometrija yra parametrinė ir tinklelio pagrindu. Tikras B-Rep branduolys,
  STEP/IGES mainai ir PDF brėžiniai **dar neįgyvendinti**.
- Dokumento formatas gali keistis tarp versijų; svarbiems `.symcad` failams daryk
  atsargines kopijas.
- Versijos nepasirašytos. Windows gali rodyti SmartScreen, o macOS pirmą kartą
  paleidus prašo right-click → **Open**.

## Galimybės

- **Darbo erdvė** — Design, Solid, Surface, Mesh, Sheet Metal, Tools, Inspect ir
  Insert; perkeliami skydeliai; išdėstymo šablonai; komandų paletė (`Ctrl+K`).
- **Eskizavimas** — linijos, lankai, apskritimai, elipsės, splainai, daugiakampiai,
  plyšiai, tekstas, apribojimai, matmenys ir konstrukcinė geometrija.
- **Kietieji kūnai** — extrude, revolve, sweep, loft, fillet, chamfer, shell,
  skylės, masyvai, veidrodinis atspindys, Būlio operacijos ir pagrindiniai
  primityvai.
- **Tinkleliai** — STL/OBJ importas ir eksportas, padėties, sukimosi ir mastelio
  redagavimas.
- **Patikra** — atstumo ir trijų taškų kampo matavimas, shaded, wireframe ir ghost
  režimai, ekrano kopijos.
- **Sąsaja** — šviesi ir tamsi temos, pasirinktinės paletės, piktogramų rinkiniai,
  sąsajos mastelis, konfigūruojami skydeliai ir pelės mygtukų priskyrimas.
- **Atkūrimas** — automatinio išsaugojimo istorija, naujausi projektai ir atkūrimas
  iš nustatymų.
- **AI (pasirinktinai)** — vaizdo/brėžinio analizė ir text-to-CAD per bet kurį
  OpenAI suderinamą endpointą, kurį pats sukonfigūruosi.
- **Kalbos** — latvių, rusų, anglų, ukrainiečių, vokiečių, lietuvių, estų ir
  kazachų.

## Kas nauja 0.13.77

- **Rust/WASM FEA branduolys.** Detalės stiprumo skaičiavimas dabar atliekamas Rust branduolyje, sukompiliuotame į WebAssembly modulį: vokselizacija, standumo matricos surinkimas ir sistemos sprendimas. TypeScript sprendiklis lieka atsarginiu keliu, ir abu keliai duoda tuos pačius skaičius.
- **Rust/WASM tinklelio branduolys.** Modulis `rust/mesh-core` atlieka viršūnių suvirinimą, T-junction skaidymą, trikampių orientavimą, švarumo patikrą `isClean`, pasikartojančių briaunų (skaldų) atšaukimą `cancelDuplicateFaces`, mažų skylių užpildymą `fillSmallHoles` ir dviejų briaunų plyšių uždarymą `closeTwoEdgeSlits` eksporto taisyme. `isClean` yra 10–13,5× spartesnis, o rezultatas identiškas. Visas `repairForExport` yra 2–4× spartesnis.
- **Spartesnis skaičiavimas.** Demo detalėse su didžiausia raiška 16 Rust/WASM FEA yra 3–4× spartesnė už TypeScript (pavyzdžiui, dėžutės korpusas 66,7 ms → 16,8 ms).
- **Patikros.** Nauji testai lygina abu kelius ir tikrina, ar sugeneruoti WASM failai atitinka Rust šaltinį. CI nebeignoruoja typecheck ir testų klaidų.
- **Surinkimo medžio skydelis.** Kairiojo skydelio viršuje rodomas surinkimo medis su šaknimi, komponentais ir įdėtais surenkamaisiais mazgais. Surenkamuosius mazgus galima sulankstyti, pervadinti pieštuko mygtuku ir perkelti vilkimu: komponentą į kitą grupę arba šaknį, grupę į kitą grupę arba šaknį.
- **Mažesnis paketas ir atsisiuntimas.** Mokymo modelio STL failai (~37 MB) nebėra įtraukti į paketą. Jie atsisiunčiami pagal poreikį po vieną dalį įkėlimo lange su eigos juosta ir procentais bei saugomi vietinėje talpykloje. Jei atsisiuntimas nepavyksta, lange yra mygtukas **„Bandyti dar kartą“**.
- **Tikslesnis AutoTrace.** Pridėjus eskizo ar brėžinio vaizdą, AutoTrace automatiškai atpažįsta tieses (taip pat pasvirusias), apvalias angas, kampų sankirtas, galinius taškus ir apskritimų centrus, sukuria eskizo geometriją, svarbiuosius taškus ir pagrindinius matmenis. Skydelyje rodoma rastų taškų, linijų ir apskritimų suvestinė. Nauji tekstai išversti į visas 8 kalbas.
- **STEP/IGES ir naršyklės versija.** STEP ir IGES eksportui/importui yra testai. `npm run build:web` sukompiliuoja naršyklės versiją į `out/web/` su vietiniu failų pasirinkimu, atsisiuntimais ir `localStorage` saugykla. Patikrinta Chrome su `out/web/`: `.symcad` atidarymas su tikru failų pasirinkimu, `Ctrl+S` atsisiuntimas, bibliotekos išsaugojimas ir automatinio išsaugojimo atkūrimas po perkrovimo.

Visas sąrašas: `docs/release-0.13.77.md`.

## Atsisiuntimas

Kai versijos bus paskelbtos, jos bus **[GitHub Releases](https://github.com/Juris55/symcad/releases)**.

| Sistema | Paketas |
| --- | --- |
| Windows 10/11 x64 | portable EXE arba ZIP |
| Linux x64 (glibc 2.35+) | AppImage arba DEB |
| macOS 12+ | DMG Apple Silicon arba Intel |

Windows portable EXE nereikia įdiegti. Linux paketai yra vienas AppImage arba
įprastas DEB. macOS versijos nepasirašytos, todėl pirmą kartą paleidus naudok
right-click → **Open** → **Open**.

## MCP serveris DI agentams

SymCad turi vietinį MCP serverį (Model Context Protocol), veikiantį tik skaitymo režimu. Jis naudoja tik įtaisytus Node modulius ir nereikalauja papildomų paketų:

```bash
npm run mcp
```

Serveris veikia per standartinę įvestį ir išvestį (JSON-RPC 2.0, vienas pranešimas eilutėje) ir siūlo tris įrankius:

- `list_designs` — išvardija `.symcad` failus aplanke `demo/` su tinklelių pavadinimais;
- `inspect_design` — parodo dokumento pavadinimą, versiją, eskizų ir tinklelių dydžius;
- `check_mesh` — patikrina tinklelį eksportui: atviras briaunas, nemanifoldines briaunas, išsigimusius trikampius, matmenis milimetrais ir tūrį.

MCP kliento konfigūracijos pavyzdys:

```json
{ "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
```

Serveris skaito tik `.symcad` failus projekto aplanke ir nevykdo tinklo ryšių.

## Kūrimas iš šaltinio

Reikia Node.js 22 arba naujesnės.

```bash
npm ci
npm run build          # produkcinis paketas out/
npm run build:win      # Windows portable + ZIP + diegėjas
npm run build:linux    # Linux AppImage + DEB (Linux arba CI)
npm run build:mac:both # macOS DMG arm64 ir x64 (macOS arba CI)
```

GitHub Actions workflow `.github/workflows/release.yml` sukompiliuoja visas tris
sistemas ir įkelia diegėjus kaip artefaktus. Versijos žyma taip pat sukuria GitHub
Release.

Abu Rust/WASM branduoliai jau įrašyti `src/renderer/features/analysis/feaCoreBinary.ts` ir
`src/renderer/features/mesh/meshCoreBinary.ts`, todėl įprastam kompiliavimui Rust nereikia.
Jei keiti `rust/fea-core` ar `rust/mesh-core` šaltinį, paleisk `npm run build:fea-wasm` ar
`npm run build:mesh-wasm` (reikia `rustup target add wasm32-unknown-unknown`).
`npm run check:fea-wasm`, `npm run check:mesh-wasm` ir testai tikrina, ar sugeneruoti failai yra nauji.

## Kalbos

Sąsaja ir iliustruotas vadovas prieinami aštuoniomis kalbomis: latvių, rusų,
anglų, ukrainiečių, vokiečių, lietuvių, estų ir kazachų. Kalbą bet kada galima
pakeisti **Settings → General**.

## License

SymCad is released under the GNU General Public License v3.0. See [LICENSE](LICENSE).

## Trečiųjų šalių pranešimai

SymCad naudoja Electron, React, three.js ir kitus atvirojo kodo komponentus. Jų
licencijos išvardytos [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Nuorodos

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Pranešti apie problemą: [WhatsApp grupė](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Pranešti apie problemą: [Telegram grupė](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.77** · vietinė CAD aplinka
