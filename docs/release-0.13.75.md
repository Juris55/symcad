# SymCad 0.13.75 — Beta versija un tulkojumu pārbaude

## 1. Beta statuss

- Saskarne, README un dokumentācija tagad sauc SymCad par **Beta** versiju, nevis alfa.
- Dokumenta formāts un saglabāšana nav mainīti; vecie `.symcad` faili atveras tāpat.
- Beta nozīmē, ka ikdienas darbs ir stabils, bet lielas ģeometrijas operācijas joprojām var būt lēnas.

## 2. Tulkojumi astoņās valodās

Pārbaudīti visi saskarnes teksti latviešu, krievu, angļu, vācu, ukraiņu, lietuviešu, igauņu un kazahu valodā.

- Izlabotas igauņu frāzes par AI atbildes laiku, attēla gaidīšanu, straumēšanu un tokeniem.
- Izlabotas kazahu frāzes par AI statusu, straumēšanu un laika limitu; AI saīsinājums vienots kā **ЖИ**.
- AI nosaukumi vienoti: igauņu **AI**, lietuviešu **DI**, kazahu **ЖИ**.
- “Text to CAD” tulkots visās valodās, piemēram, **Teksts uz CAD**, **Текст в CAD**, **Text zu CAD**, **Tekstist CAD**, **Мәтіннен CAD**.
- Noņemti anglicismi un nepareizi termini: “gizmo”, “build”, “Skills”, “provaideris”, “dokkimine”.
- Vācu saskarnē izlaboti atlikušie angļu termini: `Boss` → **Ausformung**, `Sweep` → **Ziehen**, `Loft` → **Übergang**, `Updates` → **Aktualisierungen**, `Panels` → **Bereiche**, `Teile-Builder` → **Teile-Editor**, `Features erkennen` → **Merkmale erkennen**.
- Latviešu, lietuviešu un igauņu `ft_boss` termini aizstāti ar savas valodas vārdiem: **Izcilnis**, **Iškilimas**, **Eend**.
- Noklusējuma detaļas nosaukums tagad tulkots visās astoņās valodās; latviešu saskarnē tas ir **Pamatplāksne**, nevis “Mounting plate”.
- Katram atslēgvārdam ir tulkojums visās astoņās valodās; vietturu skaits un `{{placeholders}}` sakrīt.
- Vācu un ukraiņu `laser_image*` bloki bija samainīti vietām — vācu saskarnē parādījās ukraiņu teksts un otrādi. Tagad katrā valodā ir pareizais teksts.
- Lietuviešu frāzē `upd_error_no_feed` bija kirilicas burts “о” latīņu vārda “manifesto” vietā; izlabots.
- Jauns regresijas tests `tests/i18n-script.test.ts`: latīņu valodās (en, lv, lt, et, de) nedrīkst būt kirilicas, bet krievu, ukraiņu un kazahu tekstā — baltu vai vācu diakritikas.
- Papildus izlabotas trīs valodu kļūdas: ukraiņu `ui.crash_help` bija krievu burts "э" vārdā "автоэбереження" (tagad "автозбереження"); latviešu un lietuviešu `cam_nest_summary` bija samainītas vietām (latviešu tekstā parādījās "Detalės", lietuviešu — "Detaļas"); lietuviešu `sk_mirrored` lietoja "Atspoguļota" ar ļ burtu, tagad "Atspindėta".
- Regresijas tests tagad pārbauda arī kirilicas valodu alfabētus: krievu tekstā nedrīkst būt ukraiņu burti (і, ї, є, ґ), ukraiņu tekstā — krievu tikai burti (ы, э, ъ, ё), kazahu tekstā — ukraiņu burti; kopā 4 testi.
- Dokumenta valodas atribūts (`<html lang>`) tagad nomainās līdz ar saskarnes valodu, arī pārslēdzot valodu dzīvajā režīmā; teksta virziens vienmēr paliek `ltr`.
- Detaļu veidotāja galvenē un koka sarakstā vairs neparādās izejas identifikatori: `box` tagad ir **Kaste**, pārnesumu sagataves — **Zobrata sagatave**, lokšņu metāla kronšteins — **Lokšņu metāla kronšteins** u. tml.
- Rasējumu daļas (`flywheelHousing`, `supportBracket`, `electronicsEnclosure`, `vBeltPulley`, `wormPulley`) rāda tulkotus nosaukumus visās astoņās valodās, nevis camelCase identifikatorus.
- Bibliotēkas noklusējuma kategorija “General” tagad tiek tulkota kā **Vispārīgi** (attiecīgi arī pārējās valodās).
- Lietuviešu sākuma ekrānā vairs nav poļu burta “ż”: “montaża” aizstāts ar **montaža**.
- Jauns regresijas tests `tests/part-builder-names.test.ts` (4 testi) pārbauda detaļu veidotāja nosaukumus, rasējumu daļu nosaukumus, parametru etiķetes un bibliotēkas “General” kategoriju.
- `tests/i18n-script.test.ts` tagad latviešu, lietuviešu un igauņu tekstā noķer arī poļu un čehu burtus (ż, ł, ń, ó, ś, ź, ć).
- **Pamācības “Kastīte ar vāciņu” un “Universālais rokturis”.** Krievu, ukraiņu un kazahu versijā vairs nav latviešu valodas teksta (piemēram, `Vāciņš`, `Vītne`, `galvenā kontūra`): soļi tagad norāda uz skices numuru un tulkotu aprakstu. Tāpat notīrīti atlikušie latviešu fragmenti angļu, vācu, lietuviešu un igauņu versijā. Jauns tests `tests/i18n-usage.test.ts` pārbauda, ka nevienā no pārējām septiņām valodām nav latviešu tikai raksturīgo burtu (izņemot valodas pašnosaukumu “Latviešu”).

## 3. Kļūdu labojumi

- Griešanas plaknes vilkšana pārbaudīta ar X, Y un Z asi: kamera paliek nekustīga, un vilkšana turpinās, kad kursors iziet ārpus plaknes.
- `disc-seat` tests pielāgots galda augstumam: skice ar nobīdi 0 tagad sākas uz printera galda, tāpēc tests pārbauda detaļu attiecībā pret tās apakšu, nevis absolūto Y=0.
- Lentes poga **Sadalīt daļās** tagad izsauc īsto daļu sadalītāju, nevis griešanas dialogu. Ja STL ir viens savienots ķermenis, lietotne to paskaidro un atver griešanas plakni.
- `Pudeļu griezējs-2.STL` pārbaudīts īstajā lietotnē: poga atver griešanas dialogu, X/Y/Z plakne kustas, un griešana 40% pozīcijā izveido divas daļas — `ALL PASS`.
- **Mērīt** 3D skatā tagad pieķer tuvāko redzamo virsotni 12 px rādiusā, tāpēc attālums un leņķis precīzi sakrīt ar modeļa stūriem, nevis ar nejaušu virsmas punktu.
- Jauns režīms **Mērīt izmēru** rāda X, Y un Z izmēru izvēlētai daļai vai, ja nav atlases, visai montāžai. Skatā zīmē pārtrauktu 3D kasti un izmēra uzlīmi.
- Skicē **Mērīt izmēru** rāda visas skices vai atsevišķa elementa 2D izmēru ar pārtrauktu kasti; Escape izslēdz mērīšanu.
- Pilna testu kopa atkal ir zaļa: **714 testi** (708 iziet, 4 izlaisti).
- **Skeleta skata dialogs** vairs neizmanto pilnu 860 px iestatījumu loga augstumu: piecas kartītes tagad ir kompaktā, atsaucīgā režģī, apraksti ir lasāmāki, bet poga **Aizvērt** atrodas tieši zem tām.
- **Spoka skats** tagad ir pārredzamāks (necaurredzamība 0,28 līdzšinējo 0,45 vietā), tāpēc caur korpusu ir redzamas iekšējās sienas, saglabājot skaidru siluetu.
- Latviešu saskarnē precizēti termini: **Rentgena skats** un **Stiepļu rāmis**; tie sakrīt Skeleta skata kartītē, statusa joslā un skata virsrakstā.
- Jauns pārlūka renderēšanas tests `npm run test:skeleton-visual` pārbauda visus piecus skatus ar reāliem WebGL kadriem: katra varianta atšķirību, kompakto izkārtojumu, atkārtotu pārslēgšanu bez uzkrātām līnijām un modeļa griešanu skeleta režīmā.
- Pārlūka harnests vairs nereaģē uz ģenerētajām mapēm (`.tmp`, `out`, `dist`, `docs`, `demo`, `tests`, `scripts`): iepriekš vienlaicīgi palaists tests, kas ieraksta `.tmp`, pārlādēja atvērto lapu un varēja atstāt neizpildītu atvēršanas soli. Tagad saskarnes avotu izmaiņas joprojām pārlādē lapu, bet testu darba faili to vairs netraucē.
- **Cietvielu daļas krāsas.** Izvēlētais ķermenis vairs netiek 65% sajaucis ar zilo atlases toni. Iepriekš krāsa glabājās pareizi, bet izvēlētā detaļa palika zila, tāpēc daudzi paraugi izskatījās kā nedarbojoši. Tagad visi 20 paraugi un krāsu izvēle maina gan visus ķermeņus režīmā “Viena krāsa”, gan atsevišķu ķermeni režīmā “Katrai daļai”. Atlasi joprojām rāda maigs spīdums, un “Atiestatīt” atgriež noklusējuma krāsu.
- **Arī atlases spīdums noņemts.** Pēc pirmā labojuma izvēlētais ķermenis vēl saņēma zilu `emissive` spīdumu (0,16). Gaišajās krāsās tas bija gandrīz neredzams, bet tumšajās — izvēlētais ķermenis kļuva gaišāks un zilāks nekā neizvēlētais ar tādu pašu krāsu, tāpēc “Viena krāsa visiem” joprojām izskatījās kā divas krāsas. Tagad materializētajiem cietvielu ķermeņiem atlases laikā `emissive` ir `#000000` un intensitāte 0; atlasi rāda koka izvēle, statusa josla un īpašību panelis. Pārbaudīts visiem 20 paraugiem, tostarp tumšajam `#2f3540`, uz diviem demo ķermeņiem.
- **Pirmā pamācība paplašināta no 21 uz 25 soļiem** un no 11 uz 14 attēliem visās astoņās valodās: pievienotas cietvielu krāsas, pieci Skeleta skati, izmēru mērīšana 3D/skicē un norāde uz jauno 0.13.75 nodaļu.
- **Jauna pamācības nodaļa “Kas jauns 0.13.75”** ar 24 soli pa solim izskaidrotām funkcijām un iestatījumiem, 15 lokalizētiem attēliem katrā valodā. Tā pieejama lietotnē un publicēta vietnē `symcad.id.lv/{valoda}/tutorial/whats-new`; trūkstošie `mfg-furniture3d` un `settings-updates` attēli pievienoti arī vietnes manifestam.
- Jauns pārlūka tests `npm run test:solid-colors` pārbauda visus 20 paraugus, dzīvo Three.js materiālu krāsu, atsevišķās daļas režīmu un atiestatīšanu; atjauninātais `browser-tutorial-audit.mjs` pārbauda 25 soļus/14 attēlus un jauno 24 soļu/15 attēlu nodaļu visās astoņās valodās.
- **Kreisā ātrās izvēlne.** Ar četriem nesenajiem dizainiem izvēlne iepriekš izgāja ārpus loga apakšas, un “Iestatījumi”, “Iziet no SymCad” un kājene kļuva nepieejami. Tagad `.quick-menu` augstums ir ierobežots ar `max-height: calc(100vh - 53px)` un tai ir sava ritināšana (`overflow-y: auto`, `overscroll-behavior: contain`). Pārbaudīts pie 848 px un 640 px augsta loga: poga “Iestatījumi” atver dialogu arī pēc ritināšanas, un “Iziet no SymCad” ir sasniedzama.
- Jauns pārlūka tests `npm run test:quick-menu` pārbauda četrus nesenos dizainus, izvēlnes robežas, ritināšanu, pogu sasniedzamību un atvēršanu gan pilnā, gan 640 px augstā logā — ALL CHECKS PASSED.
- **3D drukājamā kaste un vāciņš.** `printedBoxSpec({}).edgeRadius` tagad ir **3 mm** (iepriekš 2 mm), un vāka plāksne, lūpas gredzens un fiksatori tiek apvienoti ar Būla operāciju, nevis tikai salikti kopā ar pārklājošām virsmām. Vāciņa ribas un vītne tagad ir viena Būla savienota čaula, nevis divi pārklājoši apvalki; atbalsta gredzena spraugas atstāj plānu savienojošo membrānu, tāpēc tas ir viena daļa, un tam ir 0,15 mm atstarpe no centrēšanas cilindra. `buildPrintedBox` un `buildPrintedCap` atgriež jau sametinātus, slēgtus tīklus ar vienmērīgu normāļu orientāciju.
- **Demo `Kastite_ar_vacinu.symcad` un `Kanistras_vacins_no_skicem.symcad`** pārbūvēti no izlabotajiem ģeneratoriem. Kastītei ir noapaļota 3 mm apakšējā un vāka augšējā rima un 3 mm vertikālie stūri; kanistram noņemts otrais, pārklājošais vītnes tīkls. Eksportētie STL visiem šiem ķermeņiem ir **1 savienota čaula, 0 atvērtu malu, 0 nemanifolds malu, 0 pretrunīgu šķautņu un 0 nulles laukuma trijstūru**.
- **Kastes pilnā noapaļošana un gludums.** Pēc atkārtotas pārbaudes 3D drukas kastes sienas paplašinātas līdz 3,6 mm un grīda līdz 3,2 mm, lai 3 mm rādiusu varētu noapaļot gan korpusa apakšējā, gan augšējā rīmjā. Vāka biezums ir 5,2 mm: augšējais rīmis 3 mm, apakšējais — 2 mm, vertikālie stūri — 3 mm. Vāks novietots ar 0,15 mm matu līnijas atstarpi, lai novērstu koplanāru virsmu z-fight. Rādiusa loku precizitāte palielināta no 6 uz 12 soļiem (15° → 7,5°), un arī stūru lokiem tagad ir 12 segmenti, tāpēc svešā STL skatītājā nav redzamu daudzstūru šķautņu. Demo kastīte pārbūvēta atkārtoti.
- **Atjaunota oriģinālā testera forma bez robainajiem ogee griezumiem.** Pēc lietotāja norādes, ka vajadzīga tieši Kastīte ar vāciņu ar sānu izvirzījumu, noklusējuma kaste atkal ir **59 × 56 × 24 mm** ar šaurāko galveno korpusu (44 mm) un platāko zondes gultiņu. Tā vietā, lai no augsta bloka izgrieztu veco ogee plecu (tas atstāja robainas lūpas ap zondes kanāliem), tagad tiek veidoti divi noapaļoti ķermeņi: apakšējā gultiņa ar 3 mm augšējo/apakšējo rīmi un pilna augstuma galvenais korpuss ar 3 mm rīmjiem, kas tiek savienoti ar Būla operāciju. Zondes tuneļi paliek. Būvētājam pievienota otrā remonta pāreja; avota tīkls un eksportētais STL: 0 atvērtu/nemanifolds/pretrunīgu/deģenerētu malu un 1 čaula katram ķermenim.
- **STL eksporta remonts** tagad pēc caurumu aizpildīšanas saskaņo trijstūru orientāciju katrā savienotajā apvalkā un pārbauda kopējo tilpuma zīmi, saglabājot dobuma iekšējo sienu pretējo orientāciju. Tas novērš melnus/iekšpuses uz āru vērstus laukumus Flash Studio un citos skatītājos, nemainot dobu ķermeņu tilpumu.
- Jauns tests `tests/printed-models.test.ts` (4 testi) pārbauda 3 mm rādiusu, abu detaļu un vāciņa avota tīklus, demo failus, STL eksportu un bojāta trijstūra iztaisnošanu. Pārbaudīts arī vizuāli SymCad skatā.

- **Redzama poga “Kas jauns 0.13.75”.** Sākuma ekrānā zem virsraksta ir liela izceltā poga, kas tieši atver 24 soļu/15 attēlu nodaļu; tā pati saite ir arī sānu izvēlnē, virsraksta joslā un konteksta izvēlnē. Sākuma ekrānā un virsrakstā redzams `0.13.75 · Beta`.
- **Vītnes un atpazīšanas dati pēc faila atvēršanas.** `.symcad` sanitizators tagad saglabā `threadFeature` un `recognition`; iepriekš pēc saglabāšanas un atvēršanas vītnes un atpazītie caurumi pazuda. Pievienots regresijas tests `tests/symcad-document-roundtrip.test.ts`.
- **Izdevēja skripti 0.13.75.** `scripts/publish-release.mjs` ņem versiju no `package.json`, pareizi nolasa tokenu no `.secrets/gh-token.txt` un augšupielādē tikai esošos 0.13.75 failus; release workflow norāda `docs/release-0.13.75.md`.

## 4. Pārbaudes

- `npm run typecheck` — tīrs.
- `npm run build` — uzbūvēts bez kļūdām.
- `npm test` — 718 testi: 714 iziet, 4 izlaisti.
- Pārlūka harnesā (`_app-harness.html`) visas 8 valodas iziet 80/80 pašpārbaudes testus bez konsoles kļūdām un bez neapstrādātām atslēgām; pārbaudīts arī noklusējuma detaļas nosaukums katrā valodā.
- Pilns pārlūka pārbrauciens visās 8 valodās: lentes 8 cilnes, ražošanas 19 cilnes, iestatījumu 13 cilnes, detaļu veidotāja 23 veidi, papildu rīku 13 cilnes, 114 pamācības tēmas, 303 komandu paletes ieraksti un 25 konteksta izvēlnes punkti — nav neapstrādātu atslēgu, tukšu etiķešu vai konsoles kļūdu.
- Īstā Electron lietotnē `node scripts/e2e/run.mjs`: **13/13** pārbaudes — kastes izveide, noapaļojums ar divām malām, saglabāšana ar īstu Windows dialogu, aizvēršana, atvēršana un malu atlases atjaunošana.
- Pārlūka pārbaude: sākuma ekrāns un darbvieta ielādējas visās astoņās valodās, nav neapstrādātu atslēgu un nav horizontālas pārpildes pie 1440 px.
- Īstā lietotnē ar `Pudeļu griezējs.STL`: X, Y un Z plaknes vilkšana, kameras bloķēšana un griešana 40% pozīcijā — `ALL PASS`.
- Īstā lietotnē ar divu kastu STL: izvēlētās daļas izmērs `X 10.00 · Y 10.00 · Z 20.00 mm`, montāžas kopējais izmērs `X 50.00 · Y 10.00 · Z 20.00 mm`, stūru attālums pēc pieķeršanās `10.00 mm`, skices izmērs `74.00 × 34.00 mm` — `ALL PASS`.
- Īstā lietotnē ar pagrieztu un mērogotu `Pudeļu griezējs.STL` (X 25°, Y 35°, Z 15°, mērogs 1,4): redzamā Y plakne 40% pozīcijā un faktiskais griezums sakrīt; abas puses saskaras vienā plaknē, un griezuma daļa paliek 40% — `ALL PASS`.
- Griešanas priekšskatījums labots: Three.js atmet punktus plaknes negatīvajā pusē, tāpēc zaļā puse tagad ir A (negatīvā) un violetā — B (pozitīvā), tāpat kā faktiskais griezums. Pārbaudīts ar pikseļu analīzi.
- Jauns atkārtojams tests: `npm run test:split-transform`.
- `Sadalīt daļās` pārbaudīts arī pēc Būla apvienošanas: divas atsevišķas kastes apvienotas vienā tīklā ar diviem apvalkiem, un lentes poga izveidoja **2 atsevišķas daļas**, nevis atvēra griešanas dialogu. Tests: `npm run test:split-union`.
- Vilkšanas veiktspēja uz liela STL (`Pudeļu griezējs.STL`, 58 646 trijstūri, 2,8 MB): vidēji 126,5 FPS, 95% kadru līdz 13,8 ms, sliktākais kadrs 104,1 ms; tikai 3 kadri pārsniedza 33 ms. Kamera palika nekustīga. Tests: `npm run test:split-drag-perf`.
- `npm run test:solid-colors` — **ALL CHECKS PASSED** (20 krāsu paraugi, dzīvais materiāls, atlases emissive = 0 arī tumšajam `#2f3540`, atsevišķo daļu režīms, atiestatīšana); `browser-tutorial-audit.mjs` — **ALL PASS** (Pirmā pamācība 25 soļi/14 attēli, “Kas jauns 0.13.75” 24 soļi/15 attēli, 8 valodas un mobilais izkārtojums); `verify-tutorial-parity.mjs` — **ALL PASS** pret dzīvo vietni.
- `npm run test:quick-menu` — **ALL CHECKS PASSED** (4 nesenās daļas, ritināma izvēlne, “Iestatījumi” un “Iziet no SymCad” sasniedzamas pie 848 px un 640 px augsta loga).
- `npx vitest run tests/printed-models.test.ts` — **4/4 PASS**; visu trīs demo ķermeņu un abu ģeneratoru eksportētie STL pārbaudīti ar manuālu šķautņu audītu (0 atvērtu, 0 nemanifolds, 0 pretrunīgu, 1 čaula).
- Vizuāli pārbaudīta atkārtoti pārbūvētā kaste ar noapaļotu augšu un apakšu un augstākas izšķirtspējas līknēm; ekrānuzņēmums `.tmp/printed-models-qa/box-front.png`. Eksportētajam STL joprojām 0 atvērtu, 0 nemanifolds, 0 pretrunīgu un 0 deģenerētu trijstūru.
- Eksportētais STL papildus renderēts neatkarīgā WebGL STL skatītājā ar STL asajām virsmām un ar gludajām virsotņu normālēm (`.tmp/export-qa/user-flat-iso.png`, `user-flat-bottom.png`): 13842 trijstūri, gluda noapaļota gultiņa un galvenais korpuss, bez vecajiem robainajiem ogee pleciem. Demo atkārtoti pārbūvēts pēc katras ģeometrijas izmaiņas.

## 5. Ierobežojumi

- 3D skats pārlūka testa režīmā neparādās, ja videi nav WebGL; īstajā Electron lietotnē 3D skats strādā.
- Beta joprojām izmanto tīklu ģeometriju, nevis B-Rep kodolu. STEP/IGES imports ir pieejams, bet PDF rasējumi vēl nav ieviesti.
- **Atjaunota precīza lietotāja oriģinālā Kastītes forma (pēdējais labojums).** `demo/Kastite_ar_vacinu.symcad` saturs tagad ir precīzi lietotāja oriģinālais fails, tikai ar sametinātu, eksportam tīru ģeometriju (Korpuss 8836 trijstūri, Vāciņš 4272; vāka plāksne/fiksatori un iekšējais lūpas gredzens ir divas slēgtas salas). `buildPrintedBox({}, part)` noklusējuma parametriem atgriež šo pašu iegulto oriģinālo ģeometriju no `printedEnclosureOriginal.ts` — tā vairs nav parametriskā tuvinājuma forma. Parametriskā būvēšana paliek pieejama tikai ar pielāgotiem parametriem. Mēģinājumi automātiski filletēt oriģinālā tīkla rīmju malas ar `applyEdgeFeatures` radīja atvērtas šuves/izdzēsa virsmas, tāpēc pēdējā būvē oriģinālā malu ģeometrija nav mainīta.
