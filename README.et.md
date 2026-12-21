<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Kohalik parameetriline CAD-keskkond**

Visandid, tahked kehad, võrgud ja plekk, illustreeritud käsiraamat ning kaheksa
liidese keelt — üks töölauarakendus ilma pilve ja tellimuseta.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | **Eesti** | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="900" alt="SymCad koos imporditud Oshkosh M-ATV mudeliga">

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

## Mis on uus versioonis 0.13.76

- **16 professionaalset funktsiooni.** Nimetatud parameetrid, parameetrite läbivaatus ja variantide võrdlus, nimetatud vaated, seadete profiilid, vaate seaded, lõiketasand ja läbipaistvus, kohalik materjalikogu, mõõtmised ja mass, võrrandikõverad, visandite DXF/SVG import ja eksport, AutoTrace juhtimine, ümber määratavad kiirklahvid, kujunduse atribuudid, ekspordi failinime mall ja tõlgitud ikooninimed.
- **Simulatsioon.** Detaili tugevus (lineaarne elastne FEA), koostu liikumine liigendite ja kokkupõrke kontrolliga, töö kontroll ja HTML-aruanne.
- **Kuus uut tööriista.** Rib ja toru detailiredaktoris, vahekaart „Inspect“ (kontroll), URDF eksport, konstruktsioongeomeetria nähtavus ja paljude servade ümardamise eelvaade.
- **Beetakanal ja lokaliseerimine.** Beeta uuenduskanal, põhiprotsessi dialoogid ja menüüd 8 keeles, Unicode’i ja mitmelehelised PDF-joonised, 3MF eksport ja STL-i ühikute skaleerimine.
- **Kontrollid.** 825 testi läbitud (4 vahele jäetud), 8 keele auditid ja 200 käsu audit ilma vigadeta.

Täielik nimekiri on failis `docs/release-0.13.76.md`.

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

**SymCad 0.13.76** · kohalik CAD-keskkond
