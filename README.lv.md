<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Lokāla parametriskā CAD darbvide**

Skices, cietķermeņi, tīkli un lokšņu metāls, ilustrēta pamācība un astoņas
saskarnes valodas — viena datorprogramma bez mākoņa un bez abonementa.

[English](README.md) | **Latviešu** | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="900" alt="SymCad ar importētu Oshkosh M-ATV modeli">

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

Izstrādes versija. SymCad ir lietojams reālam darbam, bet joprojām ir alfa:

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

## Kas jauns versijā 0.13.74

- **Logs vairs nepaliek balts.** Pēc 6 sekundēm parādās maziņš panelis “SymCad strādā”. Pēc 45 sekundēm logu var pārlādēt, un dizains paliek.
- **Instalators bez administratora tiesībām.** Jaunais NSIS instalators vienam lietotājam raksta tikai profila mapē, tāpēc tas izskatās pēc parastas programmas.
- **Sākuma augstums izspiešanai.** Otrais ķermenis var sākties virs skices plaknes. Piemēram, pamatne 110 × 40 × 10 mm un virs tās bloks 80 × 40 × 20 mm dod vienu detaļu 30 mm augstumā.
- **Drošāka pirmā palaišana uz Windows.** Skripts pievieno SymCad mapi un `electron.exe` / `SymCad.exe` Microsoft Defender izņēmumiem.

Pilns saraksts ir failā `docs/release-0.13.74.md`.

## Lejupielāde

Kad būvējumi būs publicēti, tie būs pieejami **[GitHub Releases](https://github.com/Juris55/symcad-downloads/releases)**.

| Sistēma | Pakotne |
| --- | --- |
| Windows 10/11 x64 | portable EXE vai ZIP |
| Linux x64 (glibc 2.35+) | AppImage vai DEB |
| macOS 12+ | DMG Apple Silicon vai Intel |

Windows portable EXE nav jāinstalē. Linux pakotnes ir viens AppImage vai parasts
DEB. macOS būvējumi nav parakstīti, tāpēc pirmajā palaišanā izmanto
right-click → **Open** → **Open**.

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

## Valodas

Saskarne un ilustrētā pamācība ir pieejama astoņās valodās: latviešu, krievu,
angļu, ukraiņu, vācu, lietuviešu, igauņu un kazahu. Valodu jebkurā laikā var
nomainīt **Settings → General**.

## Trešo pušu paziņojumi

SymCad izmanto Electron, React, three.js un citas atvērtā koda komponentes. To
licences ir uzskaitītas [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Saites

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Ziņot par problēmu: [WhatsApp grupa](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Ziņot par problēmu: [Telegram grupa](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.74** · lokāla CAD darbvide
