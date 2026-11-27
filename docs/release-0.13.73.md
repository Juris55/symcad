# SymCad 0.13.73

Šajā versijā SymCad iegūst profesionālo datu apmaiņu, rasējumu dokumentāciju un
inženiera ikdienas rīkus. Visi jaunie dialogi un paziņojumi ir iztulkoti visās
8 programmas valodās (lv, ru, en, de, uk, lt, et, kk).

## Jaunie rīki (Ribbon → Tools → Advanced)

- **STEP / IGES apmaiņa** — eksports uz `.step`/`.stp` kā šķautņots B-Rep
  (`FACETED_BREP` + `POLY_LOOP`, AP214) un `.iges` (tips 106). Imports nolasa
  gan `POLY_LOOP`, gan planāras `ADVANCED_FACE` virsmas ar taisnām un apaļām
  malām, tāpēc SolidWorks, FreeCAD un Fusion faili atveras tieši.
- **2D tehniskie rasējumi** — ortogonālie skati, griezums A–A ar šrafējumu,
  izmēri ar ISO 2768 pielaidēm, raupjuma un metinājuma apzīmējumi, GD&T rāmis
  un detaļu specifikācija. Priekšskatījums kā SVG, eksports PDF, DXF R12 un
  BOM CSV (Excel).
- **Kinemātika** — rotācijas, virzuļa, zobratu un zobstieņa savienojumi ar
  gājiena ierobežojumiem; kustību var atskaņot skatā.
- **FEI (FEA)** — vokseļu heksaedru tīkls ar Jacobi-preconditioned CG risinātāju:
  maksimālais fon Mīzes spriegums, deformācija, drošības koeficients un
  kritiskās vietas. Vienkāršota pārbaude pirms ražošanas, nevis sertificēta
  simulācija.
- **ISO/DIN standarta detaļas** — ISO 4762/4017/7380 skrūves, ISO 4032/4035 un
  DIN 985 uzgriežņi, ISO 7089/7093 un DIN 127 paplāksnes, DIN 625 gultņi un
  ISO 3601 blīvgredzeni; ievietošana ar vienu klikšķi.
- **Pielaides un tolerances** — ISO 286 IT tabula (0–500 mm), H7/g6 u. c.
  ieteikumi gan paplašinātajā dialogā, gan skices izmēru ievades logā.
- **Paplašināts AI asistents** — parametriskas skices no teksta, salauzta
  operāciju koka labošana un drukas orientācijas optimizācija bez atbalstiem
  (darbojas lokāli, bez tīkla).
- **Konfigurācijas un dizaina tabulas** — vairāki detaļas varianti vienā
  `.symcad` failā, pārslēgšana ar vienu klikšķi, CSV imports/eksports.
- **Virsmu modelēšana** — G2 nepārtraukta loftēta virsma (kvintiskais profils)
  ergonomiskiem rokturiem.
- **Skriptēšana** — lokāls JavaScript ar `symcad` API (`box`, `cylinder`, `gear`,
  `bracket`, `dxf`, `table`, `file`); piemērā lokšņu metāla korpusu saime no
  tabulas. Paredzēts tikai uzticamam kodam.
- **Lokālā vēsture** — atskaites punkti programmas profilā (līdz 20 versijām,
  ~3,5 MB), versiju salīdzināšana un atgriešanās.
- **Noturība pret TNP** — operāciju koks atsaucas uz ģeometriju, nevis skaldņu
  numuriem; mainot pamatnes izmēru, caurumi, vītnes un kabatas pārrēķinās.

## Ražošana un CNC

- **Mēbeļu detaļu sagataves** — sagatavju saraksts tagad ir sagrupēts un satur
  pilnu skapja saimi: cokolu, kreiso, labo un vidējo sānu, kreisās un labās
  durtiņas, kā arī augšējo, vidējo un apakšējo plauktu. Katra sagatave jau
  nes savu furnitūru — 32 mm plauktu tapas, konfirmātus, dībeļus, rievas un
  enģu kausus.
- **Augstums kā pilnvērtīgs izmērs** — detaļai ir platums, augstums un biezums;
  augstums ir otrais plaknes izmērs, pēc kura tiek izvietota visa furnitūra.
- **Redzama apstrāde 3D skatā** — poga “Izveidot detaļu 3D” tagad veido īstu
  apstrādātu paneli: urbumi, rievas, kabatas un durvju profils tiek izgriezti
  ar B-Rep boolean operācijām, tāpēc ekrānā redzams tas pats, ko rakstīs
  programma.
- **CNC simulācija pirms G-koda** — jaunā cilne “Simulācija” atskaņo katru
  ātrās pārvietošanas, iegremdēšanas, urbšanas, frezēšanas un lāzera soli ar
  instrumenta galvu, ceļu, urbumiem un laika atskaiti. Ir process filtrs
  (urbšana / frezēšana / lāzers), soļa atpakaļ/uz priekšu un ātrums līdz 8×.
- **Drošības slēgs** — iestatījumos ieslēgts “Pieprasīt simulāciju pirms
  G-koda”: eksporta poga ir aizslēgta, līdz simulācija ir noskatīta un
  atzīmēta kā pārbaudīta. Jebkura detaļas, mašīnas vai lāzera plāna izmaiņa
  atzīmi notīra.
- **Lāzera ceļš ar furnitūru** — lāzera priekšskatījums tagad rāda paneļa
  kontūru, urbumus, rievas un kabatas; lāzera plāns iekļauj tās pašas
  furnitūras kontūras, ko urbj CNC.
- **Iztulkotas pamācības** — rokasgrāmatā ir jauna sadaļa “Ražošana un CNC”
  ar 20 nodaļām un ekrānuzņēmumiem visās 8 valodās, tostarp par sagatavēm,
  sāniem, durtiņām, plauktiem, augstumu, furnitūru, simulāciju, lāzeru,
  izklāšanu un paplašinātajiem rīkiem.
- **Gatavi mēbeļu projekti** — jauna cilne “Mēbeļu projekts” veido pilnu
  skapi, virtuves skapīšus, drēbju skapi, iebūvējamu skapi, plauktu sienu,
  kumodi, naktsgaldiņu, TV skapi, galdu vai rakstāmgaldu no vieniem izmēriem.
  Poga “Izveidot mēbeli 3D” parāda gatavo mēbeli, bet “Sadalīt detaļās”
  aizstāj to ar katru apstrādāto paneli atsevišķi.
- **Virtuves komplekts ar augšējiem un apakšējiem skapīšiem** — augšējiem
  skapīšiem nav darba virsmas; tie ir seklāki, novietoti virs darba virsmas
  ar regulējamu atstarpi. Apakšējiem ir darba virsma, pareizi padziļināts
  cokols un regulējamas kājas — kājas ir aiz cokola un izvietotas ik pēc
  apmēram 600 mm, lai gara rinda stāvētu stabili.
- **Rokturi** — uzliekamie, iegremdējamie vai rokturu līstes; apakšējiem
  skapīšiem viena gara līste, kas apvieno visu rindu. Rokturu urbumi un
  rievas nonāk arī CNC programmā un detaļu uzlīmēs.
- **Detaļu redaktors** — pēc mēbeles izveides var mainīt katra urbuma un
  frezējuma X/Y, skaitu, diametru un dziļumu, pievienot/noņemt elementus,
  iestatīt ABS maliņu katrai malai un mainīt eņģes kausa diametru/dziļumu.
  “Pārbūvēt 3D”, “Sadalīt detaļās” un G-kods izmanto tos pašus labojumus.
- **Furnitūras bibliotēka** — CLIP TOP eņģes Ø35/Ø26 ar 12,5–13 mm kausiem,
  TANDEM / MOVENTO / LEGRABOX / METABOX / TANDEMBOX / MERIVOBOX atvilktņu
  sistēmas, AVENTOS pacelšanas mehānismi, uzliekamie, pogu, iegremdējamie un
  līstes rokturi, plauktu tapas, Minifix, Rafix, konfirmāti un dībeļi. Katrs
  iestatījums pārvēršas konkrētos urbumos un frezējumos, un furnitūras saraksts
  parāda daudzumus.
- **Modernas atvilktnes** — katra atvilktne iegūst priekšu, abus sānus,
  dibenu un aizmuguri; izvēlētā sistēma (TANDEM, MOVENTO, LEGRABOX,
  METABOX vai lodīšu vadotnes) nosaka sānu urbumus, dibena rievu un
  priekšpuses stiprinājuma urbumus.
- **Rokturu sistēmas** — uzliekamie rokturi ar 128/160/192 mm caurumu
  attālumu, iegremdējamie pirksta rokturi (augšējām durtiņām apakšā,
  apakšējām augšā), rokturu līstes un viena gara līste visai apakšējai rindai.
- **Frēzējamie rokturu profili** — trīs Häfele līstes modeļi: L 23 × 49,3 mm,
  L 23 × 50,8 mm un C 23 × 70 mm. CNC izfrēzē 23 mm rievu katras apakšējās
  fasādes augšmalā, katras augšējās fasādes apakšmalā un abu apakšējo sānu
  priekšējā malā, tāpēc viena līste aptver visu rindu, atvilktņu fasādes un
  noslēdzas pāri skapīša sāniem. Rievai ir izvēlētā profila dziļums
  (1,7 / 2,7 / 3 mm), un tā nonāk simulācijā, uzlīmēs un G-kodā.
- **Profila malas** — izvēle, vai rieva iet abos sānos, tikai kreisajā vai tikai
  labajā; priekšējās fasādes rievu tas neietekmē, un furnitūras saraksts
  uzskaita tikai faktiski profīlētās malas.
- **L-profila virtuve** — 23 mm rieva iefrēzēta apakšējo fasāžu augšmalā,
  augšējo fasāžu apakšmalā un abu skapīšu sānu priekšējās malās, tāpēc
  profils apiet stūri tieši tā, kā to montē uz vietas. Apakšējā skapīša augšā
  ir sprauga ar profila knābi, augšējā skapīša apakšā — 18 mm knābis, bet
  augšējā skapīša apakšējais panelis ir par 20 mm šaurāks, lai pirksti
  aizsniegtu fasādi un durvis varētu atvērt no apakšas.
- **Reālistiski paraugi** — durvju un atvilktņu fasādes tagad pieguļ ar 2–3 mm
  spraugām, nevis lielu tukšumu virs durtiņām. Cokols paliek tikai tur, kur tas
  pieder (virtuve, skapji, iebūvētās mēbeles), bet kumodei, naktsgaldiņam un
  TV skapim ir apaļas regulējamas kājas ar pamatplāksni. Kājas ir ievilktas
  55 mm no malām un slēpjas aiz ievilktā cokola.
- **Atvilktnes aizstāj apakšējās durtiņas** — ja izvēlētas atvilktnes, apakšējā
  fasādē ir tikai atvilktņu priekšas (bez pārklāšanās ar durtiņām), un katrai
  priekšai ir sava roktura rieva tieši virs fasādes.
- **G-kods visām detaļām** — “Ģenerēt G-kodu visām detaļām” sagatavo vienu
  failu ar katras detaļas galvu, tās izmēriem, ABS maliņām un M0 pauzi starp
  detaļām, lai operators nomainītu sagatavi.
- **Bezmaksas griezumu saraksts bez CNC** — izvēloties “Bez CNC — bezmaksas
  griezumu saraksts”, tā pati detaļu specifikācija tiek sagatavota pašā SymCad:
  lejupielādējams CSV (UTF-8, ar `;` atdalītām kolonnām) vai kopējama tabula
  izklājlapai, kurā ir detaļas numurs, nosaukums, platums, augstums, skaits,
  materiāls, biezums un ABS malas (`F1 B0.6 L0.6 R0.6`). Nekādas reģistrācijas,
  maksas vai ārējas vietnes — vecā smartcut.online saite ir noņemta.
- **Detaļu uzlīmes** — katrai detaļai izdrukājama A4 uzlīme ar detaļas
  numuru, nosaukumu, izmēriem, materiālu, ABS maliņas biezumu katrai malai
  (0,6 / 0,8 / 1 / 1,5 / 2 mm) un īstu QR kodu. QR kodā ir detaļas numurs,
  izmēri, materiāls, maliņas un urbumu/frezējumu saraksts, tāpēc to var
  pārbaudīt telefonā pie mašīnas.
- **Tieša uzlīmju drukāšana** — uzlīmes izmēru, ABS malas un QR kodu var
  mainīt pirms drukāšanas; “Drukāt uzlīmi” un “Drukāt visas uzlīmes” atver
  sistēmas drukāšanas logu, kur izvēlas uzlīmju printeri vai parasto printeri,
  bez faila saglabāšanas.
- **Formātzāģa loksnes izklājums** — katrai loksnei rasējums ar detaļu
  izvietojumu, uzlaidi platumā un garumā (10–15 mm, maināma), šķiedras
  virzienu, numurētu zāģēšanas secību (apmale → gareniskie → šķērsgriezumi) un
  detaļu tabulu. Izklājumu izdrukā uz A4 vai saglabā kā HTML failu. Detaļas ar
  šķiedras virzienu paliek gar loksni, pārējās programma pagriež automātiski,
  lai labāk izmantotu loksni.
- **Jaunas pamācību nodaļas** — rokasgrāmata papildināta ar nodaļām par
  gataviem mēbeļu projektiem, sadalīšanu detaļās, ABS uzlīmēm un QR kodiem
  visās 8 valodās ar jauniem ekrānuzņēmumiem.

## Citas izmaiņas

- Failu atvēršanas filtrs tagad ietver `.step`, `.stp`, `.iges` un `.igs`.
- Dokumenta formāts saglabā `configurations` sarakstu (vecāki faili atveras
  bez izmaiņām).
- Jaunas ikonu komandu id: `step`, `iges`, `drawing`, `fea`, `fastener`, `fits`,
  `script`, `advanced`.
