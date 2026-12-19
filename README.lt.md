<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Vietinė parametrinė CAD aplinka**

Eskizai, kietieji kūnai, tinkleliai ir lakštinis metalas, iliustruotas vadovas ir
aštuonios sąsajos kalbos — viena darbalaukio programa be debesijos ir be
prenumeratos.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | **Lietuvių** | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="900" alt="SymCad su importuotu Oshkosh M-ATV modeliu">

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

## Kas nauja 0.13.75

- **Beta statusas.** Sąsaja, vadovas ir dokumentacija dabar vadina SymCad beta versija.
- **Patikrintos visos aštuonios kalbos.** Ištaisytos estų ir kazachų frazės, DI pavadinimai ir techniniai terminai; kiekvienas tekstas išverstas visomis kalbomis.
- **Pavadinimai išversti visur.** Detalių kūrėjas, brėžinių detalės ir modelio medis rodo išverstus pavadinimus, o ne pirminius identifikatorius; keičiant kalbą atnaujinamas ir puslapio kalbos atributas.
- **Visi testai sėkmingi.** 718 testų (714 sėkmingi, 4 praleisti), įskaitant pjovimo plokštumos vilkimo pagal X, Y ir Z patikras.

Visas sąrašas yra `docs/release-0.13.75.md`.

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

**SymCad 0.13.75** · vietinė CAD aplinka
