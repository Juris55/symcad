# SymCad 0.13.73

Šajā versijā SymCad iegūst pilnu ceļu no idejas līdz gatavam izstrādājumam:
**Ražošana** sedz mēbeļu projektu, furnitūru, CNC, lāzeru, izklāšanu un
dokumentāciju, bet **Paplašinātie rīki** — STEP/IGES apmaiņu, rasējumus,
kinemātiku, FEI, standarta detaļas, pielaides, konfigurācijas, virsmas,
skriptus un lokālo vēsturi. Visi jaunie dialogi un paziņojumi ir iztulkoti
8 valodās (lv, ru, en, de, uk, lt, et, kk).

Zemāk aprakstītas visas pogas, lauki un iestatījumi, kas atrodas aiz pogām
**Ražošana** un **Paplašinātie rīki**.

---

## Ražošana

Poga **Ražošana** atver dialogu ar 19 cilnēm. Katra cilne strādā ar atlasīto
ķermeni vai ar mēbeļu projektu, un visas izmaiņas uzreiz nonāk 3D skatā,
detaļu specifikācijā, uzlīmēs un G-kodā.

### B-Rep

- **Virsmu atpazīšana** — no trijstūriem tiek atpazītas analītiskās virsmas:
  plaknes, cilindri, konusi, sfēras un brīvās virsmas.
- **Kopsavilkums** — seju skaits, analītisko virsmu daļa un atvērtās malas,
  lai pirms eksporta redzētu, vai modelis ir korekts.
- **Poga “Eksportēt STEP B-Rep”** — raksta STEP AP214
  `MANIFOLD_SOLID_BREP` ar plaknēm un cilindriem. Fails atveras SolidWorks,
  FreeCAD un Fusion.

### CAM

- **2,5D frēzēšana** — virsmas apstrāde, kontūra un urbšana; siluets un urbumi
  tiek ņemti tieši no ķermeņa.
- **Darbarīks, materiāls un postprocesors** — darbarīku saraksts nāk no
  darbarīku bibliotēkas, padeves rēķina no izvēlētā materiāla.
- **Griezuma dziļums un solis** — slāņa dziļums un horizontālais solis.
- **Aprēķināt trajektorijas** — sagatavo instrumenta ceļu virsmai, kontūrai
  un urbumiem.
- **Eksportēt G-kodu** — sagatavo programmu izvēlētajam postprocesoram.
- **Rezultātu tabula** — apgriezieni, padeve, urbumu skaits, griezuma garums,
  laiks un iegremdējumu skaits.

### Mēbeles

- **Sagataves presets, materiāls un izmēri** — platums, augstums un biezums;
  augstums ir pilnvērtīgs otrais plaknes izmērs, pēc kura izvietojas furnitūra.
- **Furnitūras operācijas** — pievienošana un noņemšana pa vienai operācijai:
  urbumi, rievas, kabatas, eņģu kausi un rokturu caurumi.
- **Poga “Izveidot detaļu 3D”** — veido īstu apstrādātu paneli ar B-Rep
  boolean operācijām, tāpēc 3D skatā redzams tas pats, ko rakstīs G-kods.
- **Uzstādījumi un darbarīki** — operāciju skaits, katra uzstādījuma darbarīks,
  urbšanas dziļums un instrumentu maiņa (automātiska, manuāla vai bez maiņas).
- **Postprocesors un drošā Z** — GRBL, LinuxCNC, Mach3 vai Fanuc; drošās
  atkāpšanās augstums.
- **Pogas “Veidot”, “Simulēt” un “Eksportēt G-kodu”** — programma tiek
  sagatavota tikai pēc simulācijas, ja ieslēgts drošības slēgs.
- **Kopsavilkums** — laiks, uzstādījumu skaits un instrumentu nomaiņas.

### Mēbeļu projekts

Šī ir lielākā cilne: no vieniem izmēriem tā izveido pilnu mēbeli, sadala to
apstrādātās detaļās un sagatavo ražošanas failus.

**Mēbeles veidi un izmēri**

- Skapis, virtuves skapīši, virtuves komplekts ar augšējiem un apakšējiem
  skapīšiem, drēbju skapis, iebūvējamais skapis, plauktu siena, kumode,
  naktsgaldiņš, TV skapis, galds, rakstāmgalds, bērnu mēbeles, gulta,
  divstāvu gulta, sols, dīvāns, virtuves stūris, vannas istabas skapis,
  priekšnama mēbeles un citi kataloga modeļi.
- **Platums, augstums, dziļums** — visi pārējie izmēri atvasināti no šiem
  trim; korpusa, fasāžu un darba virsmas materiālu izvēlas atsevišķi.
- **Plaukti, durtiņas, atvilktnes, cokols, aizmugurējā sienele** — skaits un
  biezums; cokolam regulējama atkāpe, durtiņām biezums un ABS mala.
- **Augšējie skapīši** — atsevišķs augstums, dziļums, plaukti, durtiņas un
  atstarpe līdz darba virsmai. Augšējiem nav darba virsmas, tie ir seklāki un
  novietoti virs apakšējās rindas.
- **Darba virsma** — biezums, materiāls, pārkare, izlietnes un bļodas
  izgriezums, taisnstūra vai apaļa forma.
- **Korpusa augša** — visa loksne vai divas šķērsribas; ribas platums,
  novietojums (guļus/stāvus), štangu rindas un sekcijas, aizmugurējās sienas
  skrūvēšana pie ribas.
- **Atvere un stūris** — cepeškrāsns, mikroviļņu krāsns, ledusskapis, veļas
  mašīna; stūra skapis; atvilktnes virs durvīm; uzliktnis; aizmugurējais
  panelis; apakšējais plaukts; kolonnas; atvilktnes zem gultas; vāks;
  atzveltne; caurums.
- **Uzstādīšana** — uz grīdas vai pie sienas; sienas montāžas augstums.
- **Izlaide** — CNC programma vai “Bez CNC — bezmaksas griezumu saraksts”.

**Sastāvs no vairākām sekcijām**

- Pamatnes, augšējās sekcijas un antresoles; katru sekciju var pievienot,
  noņemt un novietot ar X pozīciju.
- Katrai sekcijai savs platums, augstums, dziļums, durvis, atvilktnes,
  plaukti un durvju veids.
- Garā vai īsā darba virsma ar sākuma un beigu sekciju, materiālu, biezumu un
  pārkari; darba virsmu var pievienot un noņemt.
- Poga **“Veidot sastāvu 3D”** saliek visas sekcijas vienā mezglā.

**Rokturi**

- **Rokturu tips** — uzliekamie rokturi, iegremdējamie rokturi, rokturu
  līste, rokturis-poga vai bez rokturiem.
- **Roktura modelis un garums** — 128/160/192 mm caurumu attālums, gari
  uzliekamie rokturi (L 520–680 mm) augstām durvīm.
- **Roktura orientācija** — horizontāli vai vertikāli.
- **Roktura attāluma puse** — automātiski pie atvēruma malas, no kreisā vai
  no labā sāna.
- **Roktura attālums no sāna** — attālums līdz **tuvākajai roktura malai**;
  0 = automātiski 60 mm no atvēruma malas.
- **Roktura augstums no apakšas** — attālums no mēbeles apakšas līdz roktura
  apakšējam urbumam, pogas centram vai iegremdētās kabatas apakšējai malai;
  0 = automātiski.
- **Atvilktnes roktura attālums no fasādes augšas** — atvilktnes rokturis
  vienmēr ir horizontāli pa fasādes centru; 0 = fasādes vidus.
- **Kabatas forma** — taisnstūris, aplis vai ovāls; platums, augstums,
  dziļums un stūra rādiuss.
- **Paskaidrojumi** — bīdāmajām durvīm rokturi vienmēr ir vertikāli
  iegremdējami un automātiski pie vadošās malas; atvilktnēm vertikālais
  iestatījums neattiecas.

**Durvis un bīdāmās durvis**

- **Durvju veids** — eņģu vai bīdāmās durvis.
- **Bīdāmās vērtnes aizpilda visu korpusu** — vairs nav priekšējā rāmja ar
  diviem horizontāliem dēļiem un diviem stūra dēļiem. Vērtnes pašas aizver
  atvērumu no viena sāna līdz otram, un tikai rievas augšā un apakšā liecina
  par mehānismu.
- **Divas rievas** — blakus esošās vērtnes vienmēr atrodas dažādās rievās
  (priekšējā/atmugurējā plaknē), tāpēc tās var brīvi bīdīt viena gar otru.
  Katra vērtne ir ne platāka par 900 mm, lai vertikālais rokturis būtu
  sasniedzams ar vienu roku.
- **Rokturi pretī** — divu vērtņu skapī abi rokturi atrodas pie vidējās
  šuves: kreisā vērtne pie savas labās malas, labā vērtne pie savas kreisās
  malas. Aizmugurējās vērtnes rokturis ir nobīdīts aiz pārlaiduma, lai visa
  roktura atvere paliktu redzama; trīs vērtņu skapī vidējā vērtne paliek ar
  rokturi centrā.
- **Mehānisms** — Häfele 404.14.31x vadotne (3000 mm, 12 × 10 mm, iespiesta
  rievā), 404.19.320 augšējais fiksators un 404.20.340 apakšējais rullītis.
  3D skatā mehānisma bloki netiek zīmēti.

**Furnitūra un savienotāji**

- **Eņģu sistēma** — CLIP TOP eņģes Ø35/Ø26 ar 12,5–13 mm kausiem; kausa
  diametrs un dziļums.
- **Atvilktņu vadotnes** — TANDEM, MOVENTO, LEGRABOX, METABOX, TANDEMBOX,
  MERIVOBOX un lodīšu vadotnes; katra sistēma nosaka sānu urbumus, dibena
  rievu un priekšpuses stiprinājuma urbumus.
- **Pacelšanas mehānismi** — AVENTOS.
- **Savilcēju sistēma** — Minifix, Rafix, konfirmāti, dībeļi, Genifix un
  Cabineo; Genifix rieva 12 × 10 × 60 mm un ekscentrs Ø15 mm, Cabineo kabata
  34 × 17 × 11 mm un Ø5 × 12 mm urbums.
- **Plauktu stiprinājums** — 32 mm tapas vai fiksēts plaukts.
- **Štanga garajām drēbēm** — augstums, dziļums, viena vai divas rindas,
  sekcijas un novietojums (guļus/stāvus).
- **Furnitūras bibliotēka** — CLIP TOP, TANDEM/MOVENTO/LEGRABOX/METABOX/
  TANDEMBOX/MERIVOBOX, AVENTOS, uzliekamie/pogu/iegremdējamie/līstes rokturi,
  plauktu tapas, Minifix, Rafix, konfirmāti un dībeļi. Katrs iestatījums
  pārvēršas konkrētos urbumos un frezējumos, un furnitūras saraksts parāda
  daudzumus.

**Plauktu un starpsienu izvietojums**

- **Plauktu izvietojums** — katra plaukta Y un X pozīcija, platums,
  pievienošana un noņemšana; “izlīdzināt” sadala plauktus vienmērīgi.
- **Starpsienas** — katra starpsiena ar X pozīciju, pievienošana un
  noņemšana. Daudzdurvju skapji, pusskapji un virtuves skrējieni saņem īstu
  vertikālu starpsienu tur, kur satiekas divas iekšējās durvis. Divdurvju
  skapī starpsiena nav vajadzīga; četrām durvīm vidū ir viena, sešām — divas.
  Plaukti tiek sagriezti pa starpsienām, un apģērbu stienis tiek dalīts pa
  nodalījumiem, nevis urbts cauri panelim.

**Katalogs un bibliotēka**

- **202 kataloga modeļi** 10 sadaļās: virtuve, dzīvojamā istaba, guļamistaba,
  drēbju skapji, priekšnams, vannas istaba, birojs, ēdamistaba, bērnu istaba
  un citi.
- **Meklēšana, apdare un materiāli** — katras mēbeles korpusu, fasādes un
  darba virsmu var nomainīt pret jebkuru materiālu no saraksta; izmēri,
  urbumi un frezējumi paliek rediģējami.
- **“Atvērt projektā”** — ielādē gatavu modeli ar visu furnitūru.
- **Bibliotēka** — saglabāt savu mēbeli, atvērt, pievienot paraugus, noņemt.
- **Furnitūras attēli** — katram modelim redzams attēls, izmērs un
  furnitūras saraksts.

**3D skats un izlaide**

- **Tuvināšana/attālināšana** ar peles riteni vai `+` / `−`; `⤢` atgriež
  visu detaļu skatā. Kamera neatgriežas sākuma stāvoklī pēc katra soļa.
- **“Rādīt eņģes un vadotnes”** — rentgena skats: durtiņu eņģes ar roku,
  atvilktņu vadotnes, savilcēji un šūpoles; redzamas arī tad, kad fasādes
  noņemtas.
- **“Rādīt slēpto furnitūru”** — ieslēdz iekšējos savienotājus; pēc
  noklusējuma 3D skatā redzamas tikai īstās lietas: eņģes, vadotnes, rokturi,
  kājas, profils un cokola stūri.
- **“Saglabāt attēlu”** — saglabā tieši to skatu, kādu rāda ekrāns, kā PNG
  failu klientam.
- **“Izveidot mēbeli 3D”**, **“Sadalīt detaļās”** un **“Detaļu uzlīmes”**.
- **“Ģenerēt G-kodu visām detaļām”** — viens fails ar katras detaļas galvu,
  izmēriem, ABS maliņām un M0 pauzi starp detaļām.
- **Lokšņu simulācija** — visas detaļas tiek izklātas uz loksnes (2800 × 2070
  vai cita izmēra) un rāda, kā urbis un frēze pārvietojas pa loksni pirms
  programmas nonākšanas pie CNC. Ir loksnes izmērs, atstarpe, atskaņošana,
  pauze, kopsavilkums, izlietojums un neietilpušās detaļas; otrais piegājiens
  rāda malu urbšanu un rievošanu.
- **Formātzāģa loksnes izklājums** — A4 šķērslapa ar vienu loksni uz lapas:
  katrai detaļai tīrais izmērs, zāģējamais izmērs, ABS malas kā sarkanas
  joslas ar burtiem F/B/L/R un biezumiem, QR uzlīmes stūris un R atzīme
  pagrieztām detaļām, atgriezumi ar izmēriem, zāģēšanas secība un detaļu
  tabula. Var drukāt A4 vai saglabāt HTML.
- **Detaļu redaktors** — pēc mēbeles izveides mainīt katra urbuma un
  frezējuma X/Y, skaitu, diametru un dziļumu, pievienot/noņemt elementus,
  iestatīt ABS maliņu katrai malai un mainīt eņģes kausa diametru/dziļumu.
  “Pārbūvēt 3D”, “Sadalīt detaļās” un G-kods izmanto tos pašus labojumus.
- **Detaļu pievienošana un noņemšana** — pievienot jaunu plauktu (pa vienam
  katrā nodalījumā) vai starpsienu un noņemt nevajadzīgo detaļu.

### Detaļu uzlīmes

- **Detaļas izvēle** — viena detaļa vai visas detaļas.
- **Uzlīmes platums un augstums**, materiāls, ABS biezums katrai malai
  (0,6 / 0,8 / 1 / 1,5 / 2 mm), priekšpuse, aizmugure, kreisā un labā mala.
- **Uzlīmē redzamais** — detaļas numurs, nosaukums, izmēri, materiāls, urbumi,
  frezējumi un īsts QR kods.
- **QR kods** — detaļas numurs, izmēri, materiāls, ABS maliņas un
  urbumu/frezējumu saraksts; noskenējot telefonā, var pārbaudīt detaļu pie
  mašīnas.
- **“Drukāt uzlīmi”** un **“Drukāt visas uzlīmes”** — atver sistēmas
  drukāšanas logu, kur izvēlas uzlīmju printeri vai parasto printeri, bez
  faila saglabāšanas.
- **“Eksportēt uzlīmes”** — sagatavo drukājamu HTML lapu.

### Lāzers

- **Materiāls un biezums**, režīms **Griešana / Gravēšana / Marķēšana**.
- **Postprocesors** — GRBL (M4), GRBL (M3) vai vispārīgs.
- **Jaudas diapazons, jauda, ātrums, gājieni, fokuss**.
- **Kerf kompensācija, tiltiņi un to platums, ievads, ēnojuma solis**.
- **“Ielādēt presetu”** — jauda un ātrums no materiāla preseta.
- **“Aprēķināt lāzera darbu”** — griešanas garums, gravēšanas garums,
  caurdurumi un laiks.
- **“Simulēt lāzeru”** — lāzera ceļš ar paneļa kontūru, urbumiem, rievām un
  kabatām; lāzera plāns iekļauj tās pašas furnitūras kontūras, ko urbj CNC.
- **“Eksportēt G-kodu”** — lāzera programma izvēlētajam postprocesoram.
- **Attēls gravēšanai** — PNG, JPG vai SVG; platums, augstums, līnijas solis,
  slieksnis (0–255), invertēšana, attēla režīms, jauda, ātrums un X/Y
  novietojums. Attēls tiek pārvērsts rastra līnijās: tumšāki pikseļi saņem
  lielāku jaudu, gaišie tiek izlaisti.

### Simulācija

- **Simulācijas avots** — mēbeļu detaļa (urbšana, frēzēšana) vai lāzergriešana.
- **Process** — visi, urbšana, frēzēšana vai lāzers.
- **Atskaņošana** — atskaņot, pauze, solis atpakaļ, solis uz priekšu, sākt no
  sākuma un ātrums līdz 8×.
- **Soli pa solim** — ātrā pārvietošana, iegremdēšana, urbšana ar pakāpieniem,
  rievas gājiens, kabatas rasteris, profila kontūra un lāzera segments.
- **Tabula** — solis, uzstādījums, darbarīks, darbība, pozīcija X/Y/Z un
  padeve.
- **Kopsavilkums** — soļi, laiks, uzstādījumi, instrumentu nomaiņas, pagājis
  un atlicis laiks, griešanas un ātrā ceļa garums.
- **“Atzīmēt kā pārbaudītu”** — drošības slēgs: ja iestatījumos ieslēgts
  “Pieprasīt simulāciju pirms G-koda”, eksporta poga ir aizslēgta, līdz
  simulācija ir noskatīta un atzīmēta. Jebkura detaļas, mašīnas vai lāzera
  plāna izmaiņa atzīmi notīra.
- Simulācija ir tikai pārbaudei: G-kods netiek nosūtīts uz kontrolieri.

### Imports

- **DXF vai SVG teksts** — ielīmēšana vai faila izvēle.
- **Nosaukums un biezums** — no kontūrām izspiestās plātnes biezums.
- **“Nolasīt kontūras”** — atrod slēgtās kontūras un parāda to skaitu.
- **“Pievienot ķermeni”** — izspiež slēgtās kontūras plātnē un pievieno
  modelim.

### Izklāšana

- **Profesionāla izklāšana (MaxRects)** — lokšņu bibliotēka ar standarta
  izmēriem vai pielāgotu loksni.
- **Materiāls, kerf, atstarpe, apmale, apmales atgriezums un minimālais
  atgriezums**.
- **“Atļaut pagriezt”** un **“Ievērot graudu”** — detaļas ar šķiedras
  virzienu paliek gar loksni.
- **Detaļu tabula** — pozīcija, nosaukums, garums, platums, biezums, materiāls,
  rotācija, grauds un malu līmēšana.
- **Rezultāti** — lokšņu skaits, izlietojums, atgriezumi un neietilpušās
  detaļas.
- **“Eksportēt DXF”**, **“Eksportēt SVG”** un **“Griezumu saraksts (CSV)”**.

### Izvērsums

- **Lokšņu metāla izvērsums** ar neitrālās šķiedras pieaugumu:
  θ·(R + K·t) katram liekumam.
- **Profils, materiāls, platums un biezums**, kājas A/B/C, rādiuss un leņķis.
- **K koeficients, pielaide un atskaitījums** — izvērsuma garums, liekumu
  skaits un gatavā izmēra aprēķins.
- **“Eksportēt DXF”** — izvērsums CNC vai lāzerim.

### Savienojumi

- **Ķermenis A un B**, savienojuma tips: sakrītoši, koncentriski, attālums,
  leņķis vai zobratu pāris.
- **Ass un vērtība**, savienojuma pievienošana.
- **“Aprēķināt”** — savienojumu risinātājs parāda konverģenci, atlikumu,
  brīvības pakāpes un iterācijas.

### Specifikācija

- **BOM no modeļa ķermeņiem** — nosaukums, materiāls, daudzums un masa.
- **Kopā** — detaļu skaits un kopējā masa.
- **“Eksportēt CSV”** — specifikācija izklājlapai.

### Sadursmes

- **Orientēto aptverošo kastu pārbaude (15 asis)** — atrod sadursmes starp
  ķermeņiem.
- **“Pārbaudīt”** — sadursmju pāri un iespiešanās dziļums.
- **“Uzspridzināt”** un **uzspridzināšanas attālums** — vizuāli atdala
  ķermeņus, lai sadursmes būtu redzamas.

### Pielaides

- **Izmēru ķēdes uzkrājums** — sliktākais gadījums (worst case) vai
  statistiskā (RSS) metode.
- **Rindu pievienošana** — nosaukums, nominālais izmērs un pielaide.
- **Rezultāti** — minimālais un maksimālais izmērs, kā arī pielaides josla.

### Izmaksas

- **Aprēķins pa pozīcijām** — materiāls, mašīnlaiks, lāzera griešana,
  uzstādīšana un peļņa.
- **Materiāls, daudzums, CAM minūtes, lāzera metri, uzstādīšanas minūtes**.
- **Mašīnas stunda, lāzera metrs, uzstādīšanas stunda un peļņas %**.
- **Masa, sagataves masa, vienības cena un kopējā cena**.

### Dokuments

- **Ģeometrijas pirkstu nospiedumi** — dokumenta stāvokļu salīdzināšana.
- **“Uzņemt”** — saglabā pašreizējo stāvokli.
- **“Salīdzināt”** — parāda izmaiņas starp stāvokļiem.
- **“Salabot”** — metina virsotnes un izmet deģenerētus trijstūrus.

### Analīze

- **Slodzes gadījumi** — spēks, virziens, stiprinājums un materiāls.
- **“Aprēķināt gadījumus”** — maksimālais fon Mīzes spriegums, deformācija,
  drošības koeficients, elementi/mezgli un masa.
- **Kritiskās vietas** un brīdinājums, ja detaļa ir plānāka nekā tīkls spēj
  izšķirt.
- **“Eksportēt atskaiti”** — Markdown atskaite.

### Makro

- **“Ierakstīt”** — šajā dialogā veiktās darbības tiek ierakstītas kā
  `symcad.*` skripts.
- **“Notīrīt”**, **“Eksportēt skriptu”** un žurnāls.

### Iestatījumi

- **Postprocesors** — GRBL, LinuxCNC, Mach3 vai Fanuc.
- **Instrumentu maiņa** — automātiska, manuāla vai bez maiņas.
- **Drošā Z**, **iesildīšanās laiks**, **G54** un **“Atgriezties sākumā”**.
- **“Pieprasīt simulāciju pirms eksporta”** — kad ieslēgts, G-koda eksports ir
  bloķēts, līdz attiecīgā programma ir apskatīta simulācijā un atzīmēta kā
  pārbaudīta.
- **Darbarīku bibliotēka** — iebūvētie un pašu pievienotie darbarīki. Jauns
  darbarīks tiek saglabāts šajā datorā un parādās arī CAM darbarīku sarakstā.
- **“Pievienot darbarīku”** — T numurs, nosaukums, veids, diametrs, asmeņi,
  maksimālais dziļums, minimālie/maksimālie apgriezieni, padeve uz zobu,
  iegremdēšanās koeficients un materiālu grupas (masīvkoks, plāksnes,
  plastmasa, metāls).
- **“Noņemt”** — noņem tikai pašu pievienoto darbarīku.

---

## Paplašinātie rīki

Poga **Paplašinātie rīki** atver 12 cilnes inženiera ikdienas darbam.

### STEP / IGES

- **Eksportēt STEP** — šķautņota B-Rep (AP214) ar savienotiem punktiem un
  kopīgām plaknēm; atveras SolidWorks, FreeCAD un Fusion.
- **Importēt STEP** — nolasa `POLY_LOOP` un planāras `ADVANCED_FACE` virsmas
  ar taisnām un apaļām malām.
- **Eksportēt IGES** — IGES 5.3 106. tipa slēgti ceļi, ko pieņem ikviens
  lasītājs.
- **Importēt IGES** — atver `.iges` failu tieši modelī.

### Rasējumi

- **Ortogonālie skati** — priekšpuse, augša un labā puse; griezums A–A ar
  šrafējumu.
- **Lapa, mērogs, rasējuma numurs, nosaukums, autors, datums un revīzija**;
  projekcija un vispārīgā pielaide (ISO 2768).
- **“Izmēri ar pielaidēm”**, **“Detaļu specifikācija”**, **“Metinājuma
  piezīme”**, **“Raupjums Ra”** un **GD&T rāmis**.
- **Ķermeņi uz lapas** — izvēlas, kuras detaļas zīmēt.
- **Priekšskatījums kā SVG**.
- **“Eksportēt PDF”**, **“Eksportēt DXF”** un **“Eksportēt BOM CSV”**.

### Kinemātika

- **Savienojumu tipi** — rotācijas savienojums, virzulis, zobratu pāris un
  zobstienis ar zobratu.
- **Dzenošais un dzenamais ķermenis**, ass, ātrums (°/s) un pārnesuma
  attiecība.
- **“Pievienot savienojumu”** un **“Atskaņot kustību”**; kustību var
  apturēt, un gājiens ir ierobežots.

### FEI (FEA)

- **Ķermenis, materiāls, slodze, virziens un stiprinājums** (apakšējā,
  kreisā vai labā skaldne).
- **Tīkla izšķirtspēja** un **“Aprēķināt”**.
- **Rezultāti** — maksimālais fon Mīzes spriegums, maksimālā deformācija,
  drošības koeficients, elementi/mezgli, masa un kritiskās vietas.
- **Brīdinājums par pārāk plānu detaļu** — palieliniet izšķirtspēju vai
  analizējiet biezāku posmu.
- Vokseļu heksaedru tīkls ar lineāri elastīgu aprēķinu; tā ir ātra pārbaude
  pirms drukāšanas vai apstrādes, nevis sertificēta simulācija.

### Standarta detaļas

- **ISO 4762/4017/7380 skrūves**, **ISO 4032/4035 un DIN 985 uzgriežņi**,
  **ISO 7089/7093 un DIN 127 paplāksnes**, **DIN 625 gultņi** un
  **ISO 3601 blīvgredzeni**.
- **Standarts, izmērs un “Ievietot”** — detaļa tiek pievienota modelim ar
  vienu klikšķi.

### Pielaides

- **Nominālais izmērs, urbums un vārpsta** — ISO 286 IT tabula (0–500 mm).
- **Robežas** — sprauga, uzspīlējums vai pārejas pielaide.
- **Ieteicamās pielaides** — slīdes, centrēšanas, pārejas, preses, kustības,
  rupjā un karstās presēšanas pielaide.
- **“Izmantot izmērā”** — pielaide tiek nokopēta; tas pats ieteikums parādās
  skices izmēru ievades logā.

### AI asistents

- **Teksta komandas** — piemēram, “Skice: taisnstūris 80x50, augstums 10”,
  “Skice: aplis d=25, augstums 6”, “Zobrats z=20 m=2 biezums 8”.
- **“Izpildīt komandu”** — parametriska skice no teksta.
- **Operāciju koka labošana** un **drukas orientācijas optimizācija bez
  atbalstiem**; orientāciju var pielietot.
- **“Atvērt pilno AI dialogu”** — papildu iespējas.
- Strādā lokāli, bez tīkla.

### Konfigurācijas

- **Viens dokuments, vairāki izmēri** — konfigurācijas pārslēgšana pārbūvē
  atlasīto detaļu.
- **“Pievienot konfigurāciju”** un **“No pašreizējās detaļas”**.
- **“Pielietot”**, **“Dzēst”**, **“Salīdzināt”** un atšķirību skats.
- **“Importēt dizaina tabulu”** un **“Eksportēt dizaina tabulu”** (CSV).

### Virsmas

- **Loftēts rokturis ar kvintiskā profila rādiusu** — virziens saglabā
  nepārtrauktu liekumu.
- **Garums, rādiuss, izliekums, liekums un virsmas kvalitāte**.
- **“Veidot rokturi”** — izveido virsmas ķermeni.
- **Maks. normāles leņķis** un **liekuma lēciens** — G2 nepārtrauktības
  pārbaude.

### Skripti

- **Lokāls JavaScript ar `symcad` API** — `box`, `cylinder`, `gear`,
  `bracket`, `dxf`, `table` un `file`.
- **“Palaist skriptu”**, **“Ielādēt piemēru”** un **“Pievienot ķermeņus
  skatam”**.
- **Žurnāls** un **ģenerētie faili**.
- Piemērā ir lokšņu metāla korpusu saime no tabulas. Paredzēts tikai
  uzticamam kodam.

### Vēsture

- **Atskaites punkti šajā datorā** — līdz 20 versijām, ~3,5 MB.
- **Apzīmējums un “Saglabāt atskaites punktu”**.
- **“Atjaunot”**, **“Salīdzināt ar pašreizējo”** un **“Dzēst”**.
- **Kopsavilkums** — ķermeņi, trijstūri, skices un konfigurācijas.

### Noturīgs koks

- **Atsauces seko ģeometrijai, nevis skaldņu numuriem** — mainot pamatnes
  izmēru, caurumi, vītnes un kabatas pielāgojas.
- **“Pārrēķināt koku”** — atjaunina atsauces un parāda izmaiņas: pozīcija
  seko plānam, skaldne pārnesta uz jauno skaldni, augstums mērogots, caurums
  saglabāts kā caurējošs, dziļums ierobežots un rādiuss ierobežots jaunajam
  izmēram.

---

## Labojumi un uzlabojumi

- **Rokturi visiem kataloga modeļiem** — katrām durtiņām un katrai atvilktnei
  ir redzams metāla rokturis ar diviem statīviem. Atvilktņu rokturi ir
  horizontāli pa fasādes centru (agrāk tie kļūdaini stāvēja vertikāli pāri
  visai atvilktnei), durvju rokturi — vertikāli fasādes malā.
- **Roktura attālums no sāna** mērīts līdz tuvākajai roktura malai; izmēru
  panelī redzami lauki “Roktura puse” un “Roktura attālums no sāna” arī tad,
  ja pirmā roktura rinda pieder atvilktnei, ja vien modelim ir arī durvis.
- **Bīdāmajām durvīm** rokturi vienmēr vertikāli iegremdējami; rokturu tips un
  modelis attiecas uz eņģu durvīm. Bīdāmo durvju rāmja lauki ir paslēpti, un
  tā vietā parādās paskaidrojums.
- **Bīdāmās vērtnes bez priekšējā rāmja** — vērtnes aizpilda visu korpusu un
  bīdās pa divām rievām; katra vērtne ne platāka par 900 mm.
- **Atvilktņu roktura attālums no fasādes augšas** — `drawerHandleDrop`
  (noklusējums 40 mm, 0 = fasādes centrs).
- **Redzams būvējuma laiks** — iestatījumu sadaļā “Atjauninājumi” zem versijas
  numura tagad ir būvējuma datums un laiks. Tas ļauj pārliecināties, ka atvērta
  ir aktuālā programma, nevis veca portatīvā kopija.
- **Atjauninājumu 403 kļūda novērsta** — GitHub API anonīmajam pieprasījumu
  limitam izsīkstot, programma vairs neparāda 403, bet automātiski nolasa
  publisko `releases.atom` plūsmu un izveido lejupielādes saites no laidiena
  numura.
- **202 kataloga modeļi pārbaudīti pārlūkā** — visi modeļi atveras, un katram
  ir rokturi, kājas un pareiza furnitūra. Pārbaude aptver arī sadaļu “Citi”.
- **Pamācība atjaunināta 8 valodās** — jaunas nodaļas par Ražošanu, CNC,
  paplašinātajiem rīkiem, mēbeļu projektiem, rokturiem, bīdāmajām durvīm un
  3D attēla saglabāšanu. Visi attēli pārzīmēti visās 8 valodās.
- **Tīrs 3D skats** — plauktu tapas, dībeļi, savilcēji un citi iekšējie
  savienotāji vairs netiek zīmēti kā oranži ķīļi visā mēbelē. Tie paliek detaļu
  specifikācijā un furnitūras sarakstā, bet 3D skatā redzamas tikai īstās
  lietas: eņģes, vadotnes, rokturi, kājas, profils un cokola stūri.
- **Melnās regulējamās kājas virtuvei** — Ø30 mm plastmasas kājas (Häfele
  637.45.308, +15 mm regulējums) ar Ø50 pamatplāksni un augšējo stiprinājuma
  plāksni; kājas ir atsevišķa 3D daļa un tiek skaitītas furnitūras sarakstā.
- **Cokola stūra savienojumi** — Volpato elastīgais stūris
  (702.100.91.310) 3D skatā redzams kā tumšs vertikāls stūris abos cokola
  galos.
- **Reālistiski paraugi** — durvju un atvilktņu fasādes pieguļ ar 2–3 mm
  spraugām; cokols paliek tikai tur, kur tas pieder; kumodei, naktsgaldiņam un
  TV skapim ir apaļas regulējamas kājas ar pamatplāksni.
- **G-kods visām detaļām** un **bezmaksas griezumu saraksts bez CNC** — CSV
  (UTF-8, `;` atdalītas kolonnas) vai kopējama tabula ar detaļas numuru,
  nosaukumu, platums, augstums, skaits, materiāls, biezums un ABS malas
  (`F1 B0.6 L0.6 R0.6`). Nekādas reģistrācijas, maksas vai ārējas vietnes.
- **Detaļu uzlīmes ar QR** un **formātzāģa loksnes izklājums** — aprakstīti
  augstāk.

---

## Lejupielādes

Šajā laidienā (`v0.13.73`) ir pievienotas visas platformu būves:

- `SymCad-0.13.73-portable-x64.exe` — pārnēsājamā Windows versija bez
  instalācijas.
- `SymCad-0.13.73-win.zip` — Windows instalētās versijas atjauninājums; to
  lejupielādē arī Iestatījumi → Atjauninājumi.
- `SymCad-0.13.73-amd64.deb` — Debian/Ubuntu instalators (amd64).
- `SymCad-0.13.73-x86_64.AppImage` — pārnēsājams Linux AppImage (x86_64).
- `SymCad-0.13.73-linux-x64-portable.tar.gz` — pārnēsājama Linux versija
  arhīvā.
- `SymCad-0.13.73-arm64.dmg` — macOS Apple Silicon instalators.
- `SymCad-0.13.73-x64.dmg` — macOS Intel instalators.

Iestatījumi → Atjauninājumi pēc noklusējuma lasa
`github:Juris55/symcad-downloads`.

Būves nav parakstītas: Windows pirmajā palaišanā var parādīt SmartScreen,
bet macOS pirmajā palaišanā nepieciešams right-click → Open. Ja programma
neatveras, pārbaudiet, vai lejupielādētā versija ir 0.13.73, un Iestatījumu →
Atjauninājumi sadaļā pārbaudiet būvējuma datumu.

---

**Pilns saraksts:** visi jaunie dialogi un paziņojumi ir iztulkoti 8 valodās
(lv, ru, en, de, uk, lt, et, kk), un pamācība ir papildināta ar nodaļām par
Ražošanu, Paplašinātajiem rīkiem, mēbeļu projektiem un atjauninājumiem.
