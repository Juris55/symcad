# SymCad - Pilns izstrādes plāns (Fusion 360 līdzīgs lokāls CAD ar AI)

> Saglabāšanas ceļš: `C:\Users\daimo\Desktop\SymCad\SymCad.md` (šī projekta darba kopija)  
> Projekts: `C:\Users\daimo\Desktop\SymCad` (Electron/React darbvieta)  
> Mērķis: Izveidot lokālu, daudzvalodu, ļoti pielāgojamu CAD lietotni ar AI rasējumu interpretāciju un text-to-cad integrāciju  
> Pēdējais atjauninājums: 2026-12-17

## Progress kopsavilkums (2026-10-28)

Šajā plānā aprakstītā darbvieta uzbūvēta trīs kārtās: vispirms pilns iestatījumu panelis, krāsaino ikonu pārvaldība un savienoti rīki, pēc tam SolidCraft līmeņa funkciju kārta, un visbeidzot uzticama vienklikšķa palaišana ar zīmolu.

**Pirmā kārta:**
- **Iestatījumi**: 10 sadaļas (Vispārīgi, Izskats, Izkārtojums, Ikonas, Skats, Ģeometrija, AI, Faili, Windows integrācija, Papildu) ar slēdžiem, segmentiem, slīdņiem, krāsu izvēlēm un palīdzības tekstiem.
- **Izkārtojums**: paneļu rādīšana/slēpšana, platuma maiņa, dokošana pa kreisi/labi, 4 sagataves (Default/Compact/AI focused/Inspection), atiestatīšana un izkārtojuma JSON eksports/imports.
- **Ikonas**: SymCad krāsainais komplekts pēc noklusējuma, komplekta izvēle, ieslēgšana, krāsu režīms, etiķešu režīms, izmērs, **komandu secības maiņa un paslēpšana** ar meklēšanu.
- **Rīki**: STL/OBJ imports ar transformāciju rediģēšanu, STL/OBJ eksports, ekrānuzņēmums, divpunktu mērīšana ar rādījumu statusa joslā, shaded/wireframe/ghost, režģis/asis/gizmo/skata kubs.
- **AI**: rasējuma (attēla) analīze un text-to-cad dialogs, JSON shēma, validācija, kļūdu apstrāde, atsevišķi Skills slēdži; AI teksti lokalizēti 8 valodās.
- **Valodas**: 8 valodas paplašinātas ar `ui.*` un `ai.*` atslēgām (~170 jaunas atslēgas katrā valodā).
- **Windows**: darbvirsmas un Start izvēlnes īsceļu IPC, loga vadība, `.ico`/`.png` ģenerators, electron-builder konfigurācija ar ikonu un `.symcad` asociāciju.

**Otrā kārta (funkcijas):**
- **Palaišana ar vienu klikšķi**: `SymCad.cmd` saknē; darbvirsmas un Start izvēlnes īsceļi tagad darbojas **arī bez instalatora** (norāda uz Electron + projekta ceļu, izmanto SymCad ikonu). Poga ir virsrakstjoslā, izvēlnē, komandu paletē un iestatījumos.
- **Komandu palete (Ctrl+K)**: meklēšana pa visām komandām, iestatījumu sadaļām, izkārtojuma sagatavēm un neseniejiem dizainiem; bultu navigācija, Enter izpilde, Esc aizvēršana.
- **Iestatījumu meklēšana**: sadaļu filtrs ar atslēgvārdiem abās valodās.
- **Nesenie dizaini**: saglabāts saraksts, atvēršana no paletes un izvēlnes, izņemšana, pazudušu failu apstrāde.
- **Atkopšana**: automātisko kopiju vēsture ar konfigurējamu skaitu, atjaunošana no iestatījumiem, lietotnes datu mapes atvēršana.
- **Skats**: fona izvēle (tēma/grafīts/šīferis/papīrs), FPS rādījums, peles pogu kartēšana (orbīta/pārvietošana), koordināšu rādīšanas slēdzis.
- **Mērīšana**: attālums, **leņķis** un **rādiuss/diametrs** (3 punkti) ar rādījumu statusa joslā.
- **Logs**: izmērs, pozīcija un maksimizācija saglabājas starp palaišanām (`window-state.json`).
- **Īsceļu lapa**: visu tastatūras īsceļu saraksts vienā dialogā.
- **Saskarnes mērogs**: 75–135 % tuvinājums (Ctrl +/−, Ctrl+0), saglabājas iestatījumos.

**Trešā kārta (palaišana un zīmols):**
- **Uzticams palaidējs**: `SymCad.cmd` tagad pats pārbauda Node.js, instalē atkarības, uzzīmē ikonu un uzbūvē lietotni, ja tās nav; kļūdas tiek parādītas un saglabātas `symcad-launch.log`. Diagnostikai: `SymCad.cmd --debug`.
- **Īsceļš ar logotipu**: `SymCad.cmd` uzzīmē `build/icon.ico` un palaiž lietotni; **SymCad** īsceļus ar logotipu (projekts, darbvirsma, Start izvēlne) izveido pati lietotne (poga virsrakstjoslā, izvēlnē un iestatījumos) ar mērķi `cmd.exe /c "SymCad.cmd"`. (Windows `.cmd` failam ikonu pievienot neļauj — tāpēc `.lnk`.) Agrākie `.vbs` palīgfaili vairs nav vajadzīgi un šajā mapē nav atrodami.
- **Logotips visur**: ikonu ģenerators tagad zīmē to pašu teal isometric kuba zīmi kā `assets/icons/symcad.svg`; loga ikona, uzdevumu josla un palaišanas splash logs izmanto vienu zīmolu.
- **Splash ekrāns**: īss zīmola logs ar logotipu, kamēr ielādējas darbvieta.
- **Papildu iestatījumi**: neseno dizainu limits; saskarnes mēroga vadība arī statusa joslā (− / % / +).
- **Būves labojums pēc lietotāja žurnāla**: renderer tika apstrādāti visi 2350 moduļi, bet `vite:esbuild-transpile` nokrita ar `esbuild ... Access is denied`, dzēšot temp failu `%LOCALAPPDATA%\Temp`. Tagad būve iet caur `scripts/build.cmd`, kas `TEMP`/`TMP` novirza uz projekta `.tmp`, un renderer būvē ar `target: 'esnext'` un `minify: false`, tāpēc problemātiskā esbuild pakāpe vairs netiek izsaukta.
- **GPU/sandbox kritiena risinājums**: pēc veiksmīgas būves lietotne krita ar `GPU process launch failed` → `GPU process isn't usable` (izvades kods `0x80000003`). Tagad ir trīs grafiskie režīmi: `hardware` (parasti), `software` (`disableHardwareAcceleration`, `disable-gpu-compositing`, SwiftShader) un `single` (`single-process`, `disable-gpu` — UI strādā, 3D rāda paskaidrojumu). Visos režīmos darbojas `--no-sandbox` un `--disable-gpu-sandbox`, jo šī mašīna nevar radīt smilšu kastes child procesus; konteksta izolācija paliek ieslēgta un lapa nesaņem Node. Režīms tiek izvēlēts ar `--hardware`/`--safe-mode`/`--single-process-ui` vai nolasīts no `%APPDATA%\SymCad\gpu-mode.txt`; GPU `child-process-gone` paaugstina režīmu, bet veiksmīga ielāde to saglabā. Palaidējs izmēģina visus trīs (5 s katru) un, ja neviens netur, palaiž Electron priekšplānā ar pilnu logošanu un parāda izvadi. Splash logs tiek veidots tikai `hardware` režīmā, jo caurspīdīgs always-on-top logs bez kompozīcijas izraisīja Chromium CHECK avāriju.

**Ceturtā kārta (komandu josla, logo un pilni tulkojumi):**
- **Ikonu kontrasts**: ikonu melnbaltās daļas tagad ir `currentColor` ar jaunu `--icon-stroke` mainīgo (tumšajā tēmā gaišs, gaišajā tumšs, pielāgotajā — teksta krāsa). Iepriekš `#34465b` uz tumšā fona bija gandrīz neredzams; teal akcenti paliek krāsaini.
- **Komandu josla (`su-commandbar`)**: katra komanda ir kompakta poga **ar ikonu un nosaukumu** (26 px augsta), kas pārliekas otrajā rindā, tāpēc **nav horizontālās ritināšanas** un josla ir ~60–70 px augsta. Grupu nosaukumi ir mazi dalītāji, skata pogas un paneļu slēdži paliek labajā malā. Faila komandas (Jauns/Atvērt/Saglabāt) ir virsrakstjoslas ātrpiekļuvē.
- **Nosaukumi pēc noklusējuma**: `Izskats › Rādīt lentas etiķetes` ieslēgts; izslēdzot, paliek tikai ikonas ar tooltip. `Ribbon labels` joprojām ļauj izvēlēties zem/blakus (attiecas uz veco izkārtojumu).
- **Logo vietā**: virsrakstjoslā un izvēlnē tagad ir `assets/icons/symcad.svg`, un loga ikona vienmēr tiek padota no `build/icon.ico` (arī programmatūras/single režīmos) — Electron zaļā ikona vairs neparādās.
- **Pilni 8 valodu tulkojumi**: `i18n/commands.ts` satur ~115 komandu un grupu nosaukumus visās valodās (skice, cietvielas, virsmas, tīkls, instrumenti, pārbaude, ievietošana) un skata režīmu nosaukumus; tie tiek sapludināti `app` namespace virs bāzes kataloga.

**Piektā kārta (CAD operācijas un šķēlums):**
- **Tīklu Būla operācijas** (`features/mesh/boolean.ts`): importēto tīklu apvienošana, griešana un krustošana ar `three-bvh-csg`; katram tīklam transformācijas tiek “izceptas” pasaulē, rezultāts kļūst par vienu tīklu ar identitātes transformāciju. Pogas: `Tīkls › Griezt tīklu / Apvienot tīklus / Krustot tīklus` (ar krāsainajām ikonām).
- **Šķēluma skats**: horizontāla klipēšanas plakne caur renderer `clippingPlanes`; ieslēdzama no `Instrumenti/Pārbaude › Šķēlums` vai `Iestatījumi › Skats`, augstums 0–300 mm ar slīdni.
- **Jauni i18n slāņi**: `i18n/tools.ts` (Būla kļūdas/paziņojumi, šķēluma teksti) un paplašināts `commands.ts` (`intersectMeshes`), visās 8 valodās.

**Sestā kārta (iestatījumu logs salasāms):**
- **Fiksēts logs, ritināms saturs**: `settings-modal` augstums `min(860px, 100vh-32px)`, `settings-body` ar `min-height:0`, `settings-content` ritinās atsevišķi; nekas vairs netiek nogriezts zem loga malas.
- **Atbildīgs kārbu režģis**: 1–2 kolonnas pēc platuma (`auto-fill, minmax(320px,1fr)`), `su-card-wide` aizņem visu platumu, rindas pārlūkst (`flex-wrap`) un gara palīdzteksta dēļ netiek izstumta vadība.
- **Navigācija**: sānjosla ritinās atsevišķi; šaurā logā tā pārvēršas horizontālā joslā. Tas attiecas uz `Izskats`, `Izkārtojums`, `Skats` un `Faili` sadaļām ar daudzām kārbām.

**Septītā kārta (Ikonas un Faili salasāmi):**
- **Ikonu saraksts** (`su-order-list`, ~115 komandas) tagad ir sava ritināma kaste: `max-height: min(52vh, 520px)`, `overflow-y: auto`, rindas 30 px ar 26 px ikonu, nosaukums ar ellipsi un bultiņu/acu pogas labajā malā. Kārba neizaug pāri logam.
- **Failu saraksti** (`su-history-list`: autosaglabāšana un nesenie faili) arī ritinās atsevišķi (`max-height: 300px`), rindas režģī `nosaukums | datums | darbība`, garie ceļi tiek saīsināti.
- **Ritjoslas** visiem settings iekšējiem sarakstiem un pašai sadaļai ir redzamas; `su-card` vairs neklipē saturu (`overflow: visible`), tāpēc izvēlnes un saraksti netiek nogriezti.

**Astotā kārta (rādiuss/diametrs):**
- **Mērīšanas režīms `radius`**: trīs punkti uz riņķa līnijas; rādiuss tiek aprēķināts no trijstūra malu garumiem un laukuma (Herona formula), diametrs = 2R.
- **Skatā**: dzeltens trijstūris starp punktiem un uzlīme `R … · Ø …` ar izvēlēto mērvienību un decimāldaļām; statusa joslā tas pats rādījums, notīrīšanas poga darbojas arī rādiusam.
- **Lentā**: `Skice › Diametra izmērs` un `Rādiusa izmērs` tagad palaiž mērīšanu (nevis “drīzumā”); poga kļūst aktīva. Padoms skatā iztulkots visās 8 valodās (`ui.measure_radius_hint`).

**Devītā kārta (vairākas tēmas):**
- **Saglabātās paletes**: `savedThemes` (līdz 12) Zustand persist atmiņā; poga `Saglabāt kā tēmu` saglabā pašreizējo paleti ar tās nosaukumu (atkārtota saglabāšana ar to pašu nosaukumu atjauno ierakstu).
- **Saraksts Izskats sadaļā**: katrai paletei krāsas paraugs, nosaukums, `Lietot` un `Dzēst`; lietošana uzreiz pārslēdz tēmu uz `custom` un piemēro krāsas.
- **Tulkojumi**: 4 jauni `ui.*` atslēgas (saglabāt, palīdzība, lietot, dzēst) visās 8 valodās; saraksts ritinās savā kastē (`su-theme-list`).

**Desmitā kārta (peldoši paneļi):**
- **Atvienošana**: pogas panelī (`Atvienot paneli` / `Pieslēgt paneli`) pārslēdz `treeFloating`/`propertiesFloating`; atvienotais panelis kļūst par absolūti pozicionētu kartiņu ar ēnu un noapaļotiem stūriem.
- **Vilkšana**: galvene ir velkama (`pointermove` uz `window`), pozīcija tiek ierobežota loga robežās un saglabāta (`treeFloatX/Y`, `propertiesFloatX/Y`) Zustand persist.
- **Savietojamība**: dokošanas puse, platums un izkārtojuma sagataves darbojas kā agrāk; izkārtojuma presetes atgriež paneļus dokošanā. Iestatījumos `Izkārtojums` ir arī slēdži abiem paneļiem.
- **Tulkojumi**: `ui.layout_float` un `ui.layout_dock_back` visās 8 valodās.

**Vienpadsmitā kārta (objektu pārvaldība):**
- **Pārdēvēšana**: atlases īpašībās ir nosaukuma lauks (`Name`), kas uzreiz atjaunina koku un saglabāšanas datus.
- **Dublēšana**: poga kokā un īpašībās kopē tīklu ar jaunu ID, nosaukumu `… · Kopēt` un nelielu nobīdi pa X; kopija tiek uzreiz atlasīta.
- **Tulkojumi**: `ui.props_name` un `ui.props_duplicate` visās 8 valodās; lauks `.property-name-input` ar akcenta fokusu.

**Divpadsmitā kārta (STL importa labojums):**
- **Datu pārsūtīšana**: `mesh:open` tagad atgriež `dataBase64` (nevis `Uint8Array`), jo typed array pāreja caur `contextBridge` var pārvērsties par parastu objektu un `STLLoader` krita. Rendereris dekodē ar `fromBase64` un padod `parseMeshFile`.
- **Redzamība**: pēc veiksmīgas importēšanas tiek izsaukts `requestView('fit')`, tāpēc kamera automātiski parāda jauno tīklu kopā ar detaļu; tīkls tiek uzreiz atlasīts kokā un īpašībās.
- **Diagnostika**: tukšs STL (`0` trijstūri) tagad izmet saprotamu kļūdu; paziņojumā tiek parādīts arī iemesls (`Import failed: …`), nevis tikai vispārīgs teksts.
- **Faila nosaukums**: galvenais process atgriež arī `fileName`, tāpēc kokā redzams īstais nosaukums pat tad, ja ceļš satur neredzamas rakstzīmes.

**Trīspadsmitā kārta (daļu bibliotēka un “Dzēst visu”):**
- **Bibliotēka**: jauns dialogs `Ievietot › Daļu bibliotēka` ar kategoriju joslu, kategoriju pievienošanu/pārdēvēšanu/dzēšanu un detaļu kartītēm.
- **Saglabāšana**: poga “Pievienot modeli” saglabā **visu pašreizējo modeli** — arī pašrocīgi veidoto parametrisko detaļu (plāksni ar caurumiem) kopā ar importētajiem tīkliem, kā bināru STL base64; atsevišķi var pievienot arī STL/OBJ failu no diska.
- **Ievietošana**: kategorijas detaļu var ievietot scenā ar vienu klikšķi — tā kļūst par parastu importētu tīklu, kuru var pārdēvēt, pārvietot, dublēt un apstrādāt ar Būla operācijām.
- **Glabāšana**: `%APPDATA%\SymCad\library.json`, ko lasa/raksta galvenais process (`library:load`/`library:save`); bibliotēka saglabājas starp palaišanām.
- **Dzēst visu**: lenta `Ievietot › Dzēst visu`, **koka rīkjoslas atkritumu tvertne** un **īpašību poga “Dzēst visu”** (redzama, kad atlasīta plāksne) ar apstiprinājumu **noņem gan importētos tīklus, gan pašrocīgi veidoto parametrisko detaļu** (`partVisible=false`) — scenā paliek tukšs; `Jauns dizains` atjauno sākotnējo detaļu.
- **Pieejamība**: īpašībās pie plāksnes ir arī poga **“Daļu bibliotēka”**, tāpēc sava taisnstūra saglabāšana ir viena klikšķa attālumā; `partVisible` tagad ir sesijas stāvoklis (nav persist), lai pēc pārstartēšanas netiktu atvērts tukšs skats. Versija pacelta uz **0.3.0**, lai redzētu, ka pārbūve tiešām notikusi (virsrakstjoslā).
- **Tulkojumi**: 14 jaunas `ui.library_*` atslēgas + `app.library`/`app.clearAll` visās 8 valodās.

**Četrpadsmitā kārta (ātra izmēru maiņa un ritināms panelis):**
- **Īpašību panelis ritinās** (`overflow-y: auto`, `max-height: 100%`), galvene paliek pielīmēta augšā; “Dzēst visu” pārcelts uzreiz aiz izmēriem, tāpēc tas redzams bez ritināšanas.
- **Ātra izmēru maiņa**: lauki vairs nepārbūvē ģeometriju pie katra burta — vērtību saglabā pēc `Enter` vai fokusa zaudēšanas; **↑/↓** maina par 1 vienību, **Shift+↑/↓** par 10, un katram izmēram ir **− / +** pogas.
- **Tab** pārvieto uz nākamo lauku, tāpēc Platums, Augstums, Dziļums, Cauruma Ø un Solis maināmi secīgi bez pelītes.
- Tie paši ātrie labojumi attiecas arī uz tīkla transformācijas laukiem (pozīcija/rotācija/mērogs).

**Piecpadsmitā kārta (nosaukums, materiāli, krāsas):**
- **Detaļas nosaukums**: īpašībās virs izmēriem ir rediģējams `Nosaukums`; tas uzreiz maina koku un dokumentu.
- **Materiāli**: 9 standarta preseti (tērauds, nerūsošais, alumīnijs, misiņš, varš, titāns, koks, plastmasa, guma) ar atbilstošu krāsu, metalitāti un raupjumu; izvēle uzreiz pārbūvē detaļas izskatu.
- **Ātra krāsa ar peli**: krāsas lauks (`<input type="color">`) + **9 krāsu paraugu pogas** — viens klikšķis nomaina gan materiālu, gan krāsu; aktīvais paraugs iezīmēts ar akcenta rāmi.
- **Tulkojumi**: `i18n/materials.ts` — 10 atslēgas visās 8 valodās.
- **Dokumenta saderība**: vecākiem `.symcad` failiem bez `color` tiek izmantota materiāla noklusējuma krāsa; nederīgs materiāla id tiek attēlots kā titāns.

**Sešpadsmitā kārta (materiālu salasāmība, dokumenta nosaukums, bibliotēka vienmēr pa rokai):**
- **Materiālu izvēlne gaišajā tēmā**: `select.material-select` tagad ir ar `var(--panel-raised)` fonu, `var(--text)` tekstu un `color-scheme` atbilstoši tēmai; arī nolaižamā saraksta `option` rindas ir tumšas uz balta / gaišas uz tumša, nevis balts uz balta.
- **Dokumenta nosaukums**: to var mainīt gan **virsrakstjoslā** (klikšķis uz nosaukuma, rediģējams lauks), gan `Īpašības › Dokuments`. Izmaiņas uzreiz atspoguļojas kokā un saglabāšanā.
- **Bibliotēka atrodama vienmēr**: jauna **Package poga virsrakstjoslas ātrpiekļuvē** un **koka rīkjoslā** (blakus dzēšanai), papildus `Ievietot › Daļu bibliotēka` un īpašību pogai. Bibliotēkas dialogs uzreiz rāda kategorijas un saglabātās detaļas.

**Septiņpadsmitā kārta (logs/ekrāns un uzziņas rasējums):**
- **Loga uzņēmums**: lenta `Instrumenti › Ekrānuzņēmums` tagad izmanto `webContents.capturePage()` — sagūsta visu SymCad logu (skatu, paneļus, lentes), nevis tikai WebGL audeklu; pēc tam atver **Saglabāt kā** dialogu ar noklusējuma mapi `Pictures` un datuma nosaukumu, tāpēc attēlu var saglabāt jebkurā mapē un vietā.
- **Uzziņas rasējums**: jauna komanda `Ievietot › Uzziņas rasējums` (arī `Image` ikona) ielādē PNG/JPG/WebP rasējumu un parāda to **uz laiku kā caurspīdīgu pārklājumu 3D skatā** — pēc tā var veidot detaļu pēc izmēriem.
- **Pārklājuma vadība**: mazs panelis skata stūrī ļauj regulēt **caurspīdību** un **mērogu**, paslēpt/rādīt un noņemt; rasējums atrodas tikai sesijā un netiek saglabāts dokumentā, tāpēc tas “uz laiku” nepiesārņo failu.
- **Tulkojumi**: `i18n/reference.ts` — 7 atslēgas visās 8 valodās; komandas nosaukums `app.reference`.

**Astoņpadsmitā kārta (bibliotēkas saglabāšanās, viens virsrakstjoslas logs, uzņēmuma robustums):**
- **Bibliotēka nepazūd**: papildus `library.json` katra izmaiņa tiek sinhroni saglabāta arī `localStorage` (atslēga `symcad-library-backup`); startā `library.json` tiek lasīts, un, ja tas ir tukšs vai bojāts, tiek izmantota lokālā kopija. Bibliotēka ielādējas jau programmas startā, nevis tikai atverot dialogu.
- **Viens augšējais logs**: galvenais `BrowserWindow` tagad ir **bez rāmja** (`frame: false`), tāpēc pazūd baltā Windows virsrakstjosla; paliek tikai tumšā SymCad josla ar logotipu, dokumentu un pogām. Vilkt var aiz joslas (`-webkit-app-region: drag`), pogas/ievadi ir `no-drag`.
- **Ekrānuzņēmums robustāks**: `capturePage()` un saglabāšana ietīti try/catch ar žurnālēšanu; `Pictures` ceļš tiek ņemts ar atkāpi uz `Documents`, bet, ja loga uzņēmums neizdodas, lietotne automātiski pāriet uz WebGL skata uzņēmumu (`toDataURL`) un to pašu Saglabāt dialogu.
- **Versija**: pacelta uz **0.4.0** — virsrakstjoslā redzams, ka strādā jaunā būve.

**Deviņpadsmitā kārta (īstais iemesls, kāpēc izmaiņas “neparādījās”):**
- **Atklāts cēlonis**: darbvirsmas īsceļš `SymCad.lnk` izstrādes režīmā tika veidots **tieši uz `electron.exe`**, apejot `SymCad.cmd` būvi. Tāpēc pēc pirmās būves palaistais īsceļš vienmēr startēja **veco `out`** — bibliotēkas saglabāšana, ekrānuzņēmums un citi labojumi fiziski nevarēja parādīties.
- **Labojums**: `shortcutDetails()` izstrādes režīmā tagad vienmēr norāda uz `SymCad.cmd` (palaidēju, kas pārbūvē avotus), un programmas startā esošie darbvirsmas/Start izvēlnes īsceļi tiek **automātiski pārrakstīti** uz pareizo mērķi.
- **Pirmā palaišana**: tā kā vecais īsceļš vēl rāda uz Electron, **vienu reizi** SymCad jāatver ar `SymCad.cmd` (dubultklikšķis) — pēc tam īsceļš tiks salabots automātiski.
- **Versija 0.4.1**: ja virsrakstjoslā redzams 0.4.1, tad šī kārta tiešām ir ielādēta.
- Piezīme: `SymCad.vbs` un `Create SymCad shortcut.vbs` šajā mapē vairs nav (iespējams, antivīruss tos izdzēsa); tie vairs nav vajadzīgi, jo īsceļš iet caur `SymCad.cmd`.

**Divdesmitā kārta (tiesības saglabāt un diagnostika):**
- **Ekrānuzņēmuma saglabāšana bez admin tiesībām**: ja izvēlētajā mapē rakstīt nevar (Windows “nav atļaujas”), attēls automātiski tiek saglabāts pirmajā rakstāmajā mapē — `%APPDATA%\<app>\Screenshots`, tad `Documents\SymCad Screenshots`, `Pictures`, `Temp`. Paziņojumā tiek parādīts **pilns saglabātā faila ceļš**, tāpēc attēls nekad “nepazūd”.
- **Noklusējuma mape**: saglabāšanas dialogs tagad sākas `Documents\SymCad Screenshots` (mapīti izveido pati programma), nevis `Pictures`.
- **Bibliotēka**: glabājas `library.json` + `localStorage` (`symcad-library-backup`); ielāde notiek startā, un, ja fails ir vecāks/tukšāks par lokālo kopiju, tiek izmantota kopija ar vairāk ierakstiem.
- **Versija 0.4.2** — virsrakstjoslā redzamā versija ir vienīgais drošais veids, kā pārliecināties, ka palaista jaunā būve.
- **Windows “nav administratora atļaujas”**: ja rakstīšana tiek bloķēta arī ar atkāpes ceļiem, iemesls parasti ir **Windows Defender Controlled Folder Access** (aizsargātās mapes: Documents, Pictures, Desktop). Risinājums: `Windows drošība → Vīrusu un draudu aizsardzība → Pārvaldīt izspiešanas aizsardzību → Atļaut programmu` un pievienot `node_modules\electron\dist\electron.exe` (vai visu `SymCad` mapi). Pēc tam ekrānuzņēmumi un bibliotēka rakstīsies normāli.

**Divdesmit pirmā kārta (redzama diagnostika):**
- **Bibliotēkas statuss dialogā**: kājenē tagad redzams **precīzais `library.json` ceļš**, `✓` ja fails eksistē, un **sarkanā krāsā saglabāšanas kļūda** (ja tāda ir). Tas ļauj vienā skatienā noteikt, vai problēma ir rakstīšanā vai ielādē.
- **Ekrānuzņēmuma ceļš paziņojumā**: pēc uzņemšanas toast parāda pilnu faila ceļu; ja izvēlētajā mapē nav tiesību, tur redzams atkāpes ceļš (`%APPDATA%\…\Screenshots` u.tml.).
- **Saglabāšanas dialogs ietīts try/catch**: ja Windows dialogs pats atmet kļūdu, attēls uzreiz tiek saglabāts lietotnes mapē, nevis pazūd.

**Divdesmit otrā kārta (AppData bloķēts → dati projekta mapē):**
- **Diagnostika parādīja**: `library.json` rakstīšana uz `C:\Users\daimo\AppData\Roaming\symcad` tiek noraidīta ar tiesību kļūdu, un arī Windows saglabāšanas dialogs atsaka rakstīšanu. Tāpēc visi dati tagad izstrādes režīmā tiek glabāti **projekta mapē** — `C:\Users\daimo\Desktop\SymCad\data\`:
  - `data\library.json` — daļu bibliotēka,
  - `data\Screenshots\` — ekrānuzņēmumi,
  - `data\autosave\` — automātiskās kopijas.
- **Kāpēc tas strādā**: `npm run build` jau raksta `out\` šajā mapē, tāpēc arī lietotnei tur ir rakstīšanas tiesības; Windows profila mapes (AppData, Documents, Pictures) šajā datorā ir bloķētas.
- **Saderība**: vecais `%APPDATA%\symcad\library.json` joprojām tiek lasīts kā rezerve, tāpēc iepriekšējie ieraksti netiek pazaudēti.
- **Ekrānuzņēmuma dialogs** sākas `data\Screenshots`, un, ja lietotājs izvēlas aizliegtu mapi, attēls automātiski nonāk `data\Screenshots`.
- **Versija 0.4.3** — bibliotēkas kājenē jābūt ceļam ar `\SymCad\data\library.json` un `✓`.

**Divdesmit trešā kārta (ekrānuzņēmums starpliktuvē):**
- **Kopēšana starpliktuvē**: pēc katra loga uzņēmuma attēls automātiski tiek ievietots arī **starpliktuvē** (`clipboard.writeImage`), tāpēc to var ielīmēt ar `Ctrl+V` jebkurā programmā (Paint, Word, pārlūks) un saglabāt tur, kur lietotājam ir tiesības.
- **Kāpēc citas mapes atsaka**: Windows policy/antivīruss bloķē rakstīšanu Documents/Pictures/Desktop pat ar administratora tiesībām; tāpēc noklusējuma mape paliek `SymCad\data\Screenshots`, bet starpliktuve dod izeju bez tiesību maiņas.
- **Versija 0.4.4**.

**Divdesmit ceturtā kārta (strādājošas ģeometrijas pogas):**
- **Primitīvi tagad strādā**: `Kaste`, `Cilindrs`, `Sfēra`, `Konuss`, `Torus`, `Prizma` no lentas uzreiz izveido rediģējamu tīklu pareizā mērogā, novieto uz režģa un atlases to kokā.
- **Standarta komponentes**: `Vītne` pievieno **M8×34 hex skrūvi ar spirālveida vītni**; pieejams arī **uzgrieznis (M8)**, **zobrats (20 zobi, modulis 2)** un **ķīļsiksnas skriemelis (Ø60, V-rieva)** — visi kā rediģējami tīkli (`features/geometry/standardParts.ts`).
- **Kā strādā**: `run()` vispirms pārbauda ģeometrijas generatoru sarakstu, tāpēc šīs pogas vairs nerāda “drīzumā” paziņojumu — tās pievieno ģeometriju un automātiski ietilpina skatā.
- **Versija 0.5.0**.

**Divdesmit piektā kārta (parametriski ģenerētas detaļas):**
- **Izmēru maiņa uzreiz**: katram ģenerētajam primitīvam un standarta komponentei tīklā tiek saglabāts `generator` ar parametriem. Atlasot detaļu, `Īpašības › Izmēri` rāda visus parametrus ar **−/+ pogām, ↑/↓ un Enter**.
- **Parametri**: kaste (platums/augstums/dziļums), cilindrs (diametrs/augstums), sfēra (diametrs), konuss (diametrs/augstums), torus (diametrs/caurules resnums), prizma (diametrs/augstums/skaldnes), skrūve (diametrs/garums), uzgrieznis (diametrs/augstums), zobrats (zobi/modulis/biezums/caurums), skriemelis (diametrs/platums/rieva/caurums).
- **Reģenerācija**: katra izmaiņa pārbūvē ģeometriju no parametriem, tāpēc var ātri pārbaudīt dažādus zobratu, skrūvju un skriemeļu izmērus.
- **Tulkojumi**: `i18n/params.ts` — 9 parametru nosaukumi visās 8 valodās.
- **Versija 0.5.1**.
- **Versija 0.5.2**: pēc ģenerētās detaļas izveides **īpašību panelis tiek automātiski atvērts** (ja tas bija paslēpts), tāpēc `Izmēri` ar parametriem vienmēr parādās uzreiz; paziņojums norāda, kur meklēt izmērus.
- **Versija 0.5.3 (ātra maiņa)**: ģenerēto detaļu **visi parametri tagad piemērojas uzreiz, rakstot** (`live` lauki) — nav jāspiež Enter; plāksnes izmēri arī piemērojas katrā taustiņā, kamēr vērtība ir derīga. `−/+`, `↑/↓` un `Shift+↑/↓` joprojām strādā.
- **Versija 0.5.4 (rakstīšanas labojums)**: atrasts un novērsts cēlonis, kāpēc nevarēja ātri ierakstīt savu izmēru — lauka vērtība tika sinhronizēta atpakaļ no stāvokļa **katrā taustiņā**, tāpēc pazuda decimālpunkts un ātri rakstīti cipari. Tagad lauks fokusā netiek pārrakstīts (`editing` stāvoklis), tāpēc var ierakstīt `125.5` vienā elpas vilcienā; piemērošana notiek rakstot, bet attēlojums netiek pārtraukts.
- **Versija 0.5.5 (decimālo ievadu labojums)**: izmēru lauki nomainīti no `type="number"` uz `type="text"` ar `inputMode="decimal"`. HTML number ievads nepieļauj daļēju vērtību (`12.`), tāpēc punkts pazuda un ātra rakstīšana “lēca”. Tagad var rakstīt gan `125.5`, gan `125,5` (komats tiek pieņemts), un piemērošana notiek uzreiz.

**Divdesmit sestā kārta (detaļu veidotājs, standarta vītnes, zobrati, skriemeļi un skices plakne):**
- **Ātra izmēru ievade visiem primitīviem**: poga `Kaste`, `Cilindrs`, `Sfēra`, `Konuss`, `Torus`, `Prizma` vairs neizveido detaļu ar fiksētiem izmēriem uzreiz. Tā atver **Detaļu veidotāju** (`components/parts/PartBuilderDialog.tsx`), kur **visus izmērus raksta ar klaviatūru** (Tab uz nākamo lauku, ↑/↓ vai Shift+↑/↓ par soli, −/+ pogas). Ģeometrija tiek būvēta **vienreiz** ar pogu “Izveidot detaļu”, tāpēc rakstīšana negaida pārbūvi un var ierakstīt `125.5` vai `125,5` vienā elpas vilcienā.
- **Bez aiztures arī īpašībās**: īpašību un plāksnes izmēru lauki piemēro vērtību pēc 140 ms klusuma (debounce), tāpēc ātra rakstīšana vairs neizraisa ģeometrijas pārbūri katrā taustiņā; `Enter`, fokusa zudums, ↑/↓ un −/+ joprojām piemēro uzreiz.
- **Vītne pēc standartiem**: `features/geometry/standards.ts` satur ISO 261/4017/4032 tabulu **M3–M36**. Pieejama **skrūve (ārējā vītne)** ar sešstūra, seškanšu, kvadrāta vai bez galvas, **uzgrieznis (iekšējā vītne)** un **stienis ar abām vītnēm** (ārējā vītne + iekšējā vītne caurumā). Rupjais/precīzais solis, šķautņu platums un galvas augstums nāk no standarta, un tiek aprēķināts urbšanas Ø, vijumu skaits un kopējais garums.
- **Zobrati**: četri tipi — **cilindriskais**, **slīpzobrats** (spirāles leņķis), **iekšējais zobrats** (aploce) un **zobstienis (rack)**. Moduļu rinda 0.4–10, zobu skaiti 8–120, profila leņķis, galvas/kājas koeficienti, apmales biezums, biezums un caurums. Rāda sadalīšanas, galotnes un kājas Ø, zoba augstumu.
- **Skriemeļi**: **V-profili SPZ/SPA/SPB/SPC**, vairāku rievu, gluds ar izliekumu un **zobsiksnas skriemelis** (GT2/GT3/3M/5M/8M/T5/T10 pēc zobu skaita un soļa). Aprēķina sadalīšanas Ø, rievas platumu/dziļumu un siksnas gaitu uz apgriezienu.
- **Skices plakne**: `Rīki › Skices plakne` atvēra profilu veidotāju ar **plakni XY/XZ/YZ** un gatavu profilu plus izejas augstumu. (Divdesmit septītajā kārtā to aizstāja īsta skices darbvieta — sk. zemāk.)
- **Citas pogas tagad dara darbu**: spoguļošana, lineārais un cirkulārais masīvs (kopijas ar nobīdi un rotāciju), uzsprādzinātais skats, pārklāšanās pārbaude (AABB), tīkla labošana (`mergeVertices`), formas atpazīšana (izmēri + trijstūri), ass/punkta palīgģeometrija, daļu bibliotēka no `Ievietot` un skata kubs.
- **Tulkojumi**: `i18n/parts.ts` — ~85 atslēgas visās 8 valodās (veidotāja UI, visi jaunie parametri, standarti, aprēķinu nosaukumi, paziņojumi).
- **Pārbaudes**: `npm run typecheck` tīrs; `npm run build` apstrādāja 2366 renderer moduļus; atsevišķa ģeometrijas pārbaude izgāja visiem **30 detaļu variantiem** (visi primitīvi, 4 zobratu tipi, 4 skriemeļu tipi, 4 galvas, 3 vītnes veidi, 5 skices profili, kā arī nestandarta 7/120 zobu zobrati, Ø300 daudzrievu skriemelis, M30 skrūve, M36 uzgrieznis) — visas ģeometrijas ir derīgas un nav tukšas.
- **Versija 0.6.0** (redzama virsrakstjoslā).

**Divdesmit septītā kārta (īsta skices darbvieta un visas skices pogas):**
- **Skice kā īsta 2D darbvieta**: `components/sketch/SketchPad.tsx` aizstāj 3D skatu, kamēr skice ir atvērta. Izvēlama **plakne XY/XZ/YZ**, **plaknes nobīde** (mm), **režģa solis**, **piesaiste** (režģis + galapunkti/midpunkti/centri), **tuvināšana ar riteni ap kursoru**, pārvietošana ar labo/vidējo peles pogu un poga **“Ietilpināt skici”**. Visi rīki strādā arī ar klaviatūru: `Esc` atceļ, `Enter` pabeidz ķēdi, `Delete` dzēš atlasi, `Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` ir undo/redo.
- **Visi zīmēšanas rīki**: līnija (ķēdē), polilīnija, taisnstūris, taisnstūris no centra, kvadrāts, aplis, aplis no centra, 3 punktu aplis, loks (3 punkti), loks no centra, daudzstūris (3–64 skaldnes), garenrieva, elipse, splains (Catmull-Rom), punkts, **teksts** (tekstu raksta kājenes laukā un novieto ar klikšķi) un **zobrata profils** (zobi no 6 līdz 200).
- **Modificēšana**: atlasīšana (Shift = vairāki), pārvietošana, kopēšana, pagriešana, spoguļošana, nobīde, **apgriešana** (līnijas tiek sadalītas krustpunktos un nogrieztais posms noņemts; polilīnijas tiek pārgrieztas), **pagarināšana** līdz tuvākajai līnijai, **pārtraukšana**, **noapaļošana** (īsts loks ar pieskarēm, abas līnijas tiek apgrieztas), **palīgģeometrija** un **projektēšana** (izvēlētā tīkla siluets kā slēgta palīgkontūra).
- **Izmēri skicē**: lineārs (2 punkti), leņķa (3 punkti) un rādiuss/diametrs (klikšķis uz apļa/loka), ar uzlīmēm skatā izvēlētajā mērvienībā.
- **Skice → cietviela** (`features/sketch/solid.ts`): **izspiest** (ar caurumiem un simetriski), **griezt** (360° vai daļēji, ap skices X vai Y asi), **vilkt** (pa pirmo atvērto polilīniju) un **pāreja** (starp pirmajiem diviem profiliem). Rezultāts ir parasts rediģējams tīkls; materiālam ieslēgts `DoubleSide`, tāpēc atvērtas virsmas vienmēr ir redzamas.
- **Ribbon maršruti**: jebkura skices poga atver darbvietu ar attiecīgo rīku; `Cietvielas › Izspiest/Griezt/Vilkt/Pāreja` atver cietvielas paneli; `Rīki` ieguva atsevišķu **“Mērīt rādiusu”** pogu, lai 3D rādiusa mērīšana paliktu pieejama.
- **Tulkojumi**: `i18n/sketch.ts` — ~60 atslēgas visās 8 valodās (darbvietas UI, cietvielu panelis, kļūdu un pabeigšanas paziņojumi).
- **Pārbaudes**: `npm run typecheck` tīrs; `npm run build` apstrādāja **2373 renderer moduļus**. Atsevišķs Node tests pārbaudīja izspiešanu (ar caurumu un izmēriem), griešanu (pilnu un daļēju), vilkšanu, pāreju, kļūdu ceļus, visus 14 elementu veidotājus, profila slēgtību, apgriešanu, pagarināšanu, pārtraukšanu un noapaļošanu — **visi testi izgāja**. Pārlūka harness pārbaudīja reālu peles darbību: taisnstūris 50×30 mm, aplis ar rādiusa izmēru, polilīnija ar `Enter`, līniju apgriešana krustpunktā, noapaļojums, nobīde, spoguļošana, palīgģeometrija, undo/redo, projekcija no tīkla un izspiešana uz XZ un XY plaknes, kā arī pilnu ceļu **lenta → skice → izspiest → jauns tīkls scenā**.
- **Versija 0.7.0** (redzama virsrakstjoslā).

**Divdesmit astotā kārta (visas Dizaina pogas redzamas, Atlasīt, Pabeigt elementu un izmēru panelis ar kalkulatoru):**
- **Lenta vairs nenogriež pogas**: komandu joslas augstums vairs nav fiksēts 92 px — tā izaug līdz vajadzīgajam rindu skaitam (līdz 34vh), un tikai ļoti šaurā logā ritinās vertikāli ar tievu ritjoslu, nevis nogriež rindu pusceļā. 1366×768 logā visas Dizaina pogas (51 poga) ietilpst 110 px augstumā, 1900×1000 — 82 px.
- **Atlasīt un Dzēst elementu vienmēr redzamas**: `Atlasīt` (`selectSketch`) un `Dzēst elementu` (`erase`) ir `Dizains › Modificēt` sākumā; iepriekš tās nosedza lentes nogriešana. `Atlasīt` atver skici atlases režīmā un pārtrauc zīmēšanas ķēdi, tāpēc ar to var pabeigt līniju, loku vai citu elementu.
- **Pabeigt elementu**: jauna poga skices galvenē — pabeidz līniju/polilīniju/splainu (tāpat kā `Enter`) un pārslēdz uz `Atlasīt`; elementu var pabeigt ar peli bez klaviatūras.
- **Skices izmēru panelis**: lineāla poga skices galvenē atver paneli ar visiem izmēriem; katram ir lauks ar **kalkulatoru** (`2-5`, `4+7`, `6x8`, `7:3`, `(12+8)/2`) un dzēšanas poga. Ievadītā vērtība nekavējoties pārbūvē profilu (līnijas garums, apļa diametrs, taisnstūra platums/augstums).
- **Atlases inspektors**: atlasot vienu elementu, kreisajā pusē parādās `Platums/Augstums/X/Y` (vai `Garums/Leņķis`) — katrs lauks pieņem aritmētiku, un `Enter` piemēro vērtību.
- **Ģeometriskie ierobežojumi darbojas**: `Horizontāls`, `Vertikāls`, `Paralēls`, `Perpendikulārs`, `Vienāds`, `Pieskare`, `Sakrītošs` uz atlases; pārlūkā pārbaudīts, ka slīpa līnija pēc `Horizontāls` kļūst horizontāla (y1 = y2).
- **Godīga atgriezeniskā saite**: komandas, kas vēl nav ieviestas, paziņojumā rāda `… · Drīzumā`, nevis tikai nosaukumu.
- **Versija 0.8.0**.

**Divdesmit devītā kārta (skices objektu kokā un izmēri piesaistīti elementiem):**
- **Skices dokumentā**: pēc aizvēršanas skice paliek objektu kokā sadaļā `Skices` ar elementu skaitu; to atver ar klikšķi vai dubultklikšķi (arī ar zīmuļa pogu) un dzēš ar atkritumu tvertni. Nosaukums ir lokalizēts (`Skice 1`, `Sketch 1`, `Skizze 1`, …).
- **Saglabāšana failā**: `.symcad` dokuments un automātiskā kopija tagad satur arī `sketches` (plakne, nobīde, elementi, izmēri). Vecāki faili bez šī lauka ielādējas kā agrāk, bet bojāti ieraksti tiek izlaisti, nevis sabojā koku.
- **Izmēri piesaistīti ģeometrijai**: izmēram tagad ir `refs` — konkrēta entītija un punkts (līnijas galapunkts `a`/`b`, polilīnijas/splaina virsotnes indekss, apļa/loka centrs, punkts vai teksts). Lineārs izmērs uz vienas polilīnijas **stiepj visu profilu** izmērītajā virzienā (taisnstūris maina platumu, augstums paliek), rādiuss/diametrs vada konkrēto apli vai loku, leņķa izmērs griež konkrēto plecu.
- **Izmērs pārrēķinās pats**: pēc elementa maiņas vērtība tiek nolasīta no piesaistītās ģeometrijas; dzēšot elementu, tam piesaistītie izmēri tiek noņemti kopā ar to.
- **Versija 0.9.0**.

**Trīsdesmitā kārta (izmēru kalkulators, pilna komandu palete un šķautņu noapaļošana ar malas izvēli):**
- **Izmēru kalkulators**: klikšķis uz izmēra uzlīmes vai uz kalkulatora pogas izmēru panelī atver kalkulatoru ar ciparu taustiņiem, `+ − × ÷`, `⌫`, `Notīrīt` un dzīvu rezultātu (`=48 mm`); `Enter` vai `Piemērot` pārbūvē profilu. Pārlūkā pārbaudīts: taisnstūra platums 48 mm → `4+7` = **11 mm**, mainījās gan uzlīme, gan ģeometrija.
- **Izmērs starp divām dažādām malām**: ja lineārs izmērs piesaistīts malām uz diviem dažādiem elementiem (nav kopīga stūra), otrs elements tagad pārbīdās pa mērījuma asi par vajadzīgo starpību; iepriekš šāds izmērs mainīja tikai uzlīmi.
- **Komandu palete**: rāda **visas** komandas (144 ieraksti) ar grupu virsrakstiem (`Komandas`, `Rīki`, `Izkārtojums`, `Visas komandas`, `Iestatījumi`, …), saraksts seko aktīvajai rindai, un ir **aizvēršanas poga** (iepriekš tikai `Esc`). Meklēšana atrod arī skices izmēru rīkus (`Lineārs izmērs`, `Diametra izmērs`, `Rādiusa izmērs`, `Leņķa izmērs`).
- **Cietvielas › Noapaļot / Šķautņot**: detaļu veidotāja detaļām (kaste, cilindrs, prizma) dialogā tagad ir **malas izvēle** (`Abi gali` / `Augšējā mala` / `Apakšējā mala`) un noapaļojuma **puse** (`Ārējā` — noapaļo šķautni, `Iekšējā` — radiuss uz iekšu, iegriež padziļinājumu). Ģeometrija tiek būvēta kā reāla plāna nobīde pa augstumu, tāpēc detaļas nominālais izmērs vidū nemainās. Node tests: kaste 80×20×60 ar r5 paliek 80×20×60, cilindrs Ø40 paliek Ø40, visi tilpumi pozitīvi (normāles uz āru).
- **Tulkojumi**: jaunas atslēgas 8 valodās — `solid_edge_scope`, `solid_scope_all/top/bottom`, `solid_edge_side`, `solid_side_outer/inner`, `sk_calc_clear`, `palette_close`, `measureRadius`, kā arī atjaunots `solid_edge_feature`.
- **Versija 0.10.0** — virsrakstjoslā jābūt **0.10.0**. Ja redzama **0.6.0**, palaista veca instalētā kopija (Start izvēlnes/instalatora īsceļš), nevis projekta `SymCad.cmd`, kas vienmēr pārbūvē jaunāko kodu.

**Trīsdesmit pirmā kārta (skices rīku josla, ierobežojumi no atlases, teksts, līniju rediģēšana, caurumu iegremdēšana un īsceļu labojums):**
- **Skices rīku josla**: skices darbvietā zem galvenes tagad ir **vienmēr redzama rīku josla** ar visiem zīmēšanas, modificēšanas un ierobežojumu rīkiem (Atlasīt, Līnija, Polilīnija, Taisnstūris, Kvadrāts, Aplis, Lokss, Daudzstūris, Garenrieva, Elipse, Splains, Punkts, Teksts, Zobrats, Pārvietot, Kopēt, Pagriezt, Spoguļot, Nobīde, Apgriezt, Pagarināt, Pārtraukt, Noapaļot, Palīgģeometrija, Projektēt, Horizontāls, Vertikāls, Paralēls, Perpendikulārs, Vienāds, Pieskare, Sakrītošs). Aktīvais rīks ir izcelts, un blakus ir **Pabeigt elementu** un **Pabeigt skici** — līnijas zīmēšanu vairs nav jāatceļ ar `Esc`.
- **Ierobežojumi strādā no atlases**: ja ar `Atlasīt` izvēlas vienu līniju (vai divas), pēc tam nospiež `Horizontāls`/`Vertikāls`/`Paralēls`/…, ierobežojums tiek piemērots **uzreiz** atlasītajai ģeometrijai. Iepriekš pogas nospiešana notīrīja atlasi, tāpēc izskatījās, ka tās neko nedara; tagad atlase tiek saglabāta arī tad, kad skice jau ir atvērta.
- **Teksts**: tekstam ir atsevišķs peldošs panelis ar **teksta lauku un augstumu** (redzams, tiklīdz izvēlas `Teksts`); pēc rakstīšanas klikšķis skicē novieto tekstu. Atlasītu tekstu var **rediģēt tieši inspektorā** (lauks `Teksts`, `Enter`/fokusa zudums piemēro) un dzēst ar `Dzēst`; dubultklikšķis uz teksta to atlasa rediģēšanai.
- **Līniju rediģēšana un dzēšana**: pēc līnijas uzzīmēšanas tā tiek automātiski atlasīta, un inspektorā ir `Garums`, `Leņķis`, `X`, `Y` (aritmētika `4+7`, `6x8`), kā arī `Dzēst`. `Pabeigt elementu` pārslēdz atpakaļ uz `Atlasīt`, tāpēc veco līniju var uzreiz mainīt vai dzēst.
- **Skices noapaļošana pa malām**: divu līniju noapaļojumam tagad ir **Ārējais / Iekšējais** slēdzis (izliekts vai ieliekts loks). Ja klikšķina uz **polilīnijas/taisnstūra stūra**, noapaļo tieši to stūri (nevis visu profilu) — arī iekšējo vai ārējo pusi. `Pārtraukt` šķeļ tieši klikšķēto malu.
- **Caurumu iegremdēšana skrūvēm**: `Cietvielas › Caurums` tagad atbalsta **Vienkāršs / Iegremdējums (counterbore) / Konusiegremdējums (countersink)** ar galviņas diametru un dziļumu. `Noapaļot`/`Šķautņot` dialogā ir izvēle **“Arī iegremdēt cauruma malu (skrūves galviņai)”**, kas pēc detaļas pārbūves izgriež konisku iegremdējumu cauruma malā (CSG), tāpēc skrūves galviņu var iegremdēt.
- **Slīpums (draft) pa virsmai**: draft dialogā tagad izvēlas **visu detaļu, augšu, apakšu, priekšu, aizmuguri, kreiso vai labo pusi**. Izvēloties sienu, sašķiebta tiek tikai šī siena (sānu virsma mainās proporcionāli augstumam), nevis visa detaļa uzreiz.
- **Darbvirsmas īsceļš**: izstrādes režīmā īsceļa mērķis tagad ir `cmd.exe /c "SymCad.cmd"` (Windows droši palaiž `.cmd`), un, ja Desktop/Start izvēlne ir bloķēta, īsceļš automātiski tiek izveidots `SymCad\data\SymCad.lnk` vai projekta mapē. Paziņojumā redzams **pilns izveidotā īsceļa ceļš**, tāpēc poga vairs neizskatās “nedarbojoša”.
- **Versija 0.11.0** — virsrakstjoslā jābūt **0.11.0**.

**Simt devītā kārta (detaļas pamats vienmēr tīrs; ligzdas pa caurumiem ar dzelteno apli):**
- **Zobiņu ap ārmalu īstais cēlonis**: saglabātajā failā visas 18 malas bija atzīmētas ar **Iekšējā** pusi (`sides` karte no vecas sesijas). Izliektai malai "Iekšējais" nozīmē iegravi, tāpēc diska ārējā kontūra tika griezta ar Būla operāciju un palika zobaina. Tagad atjaunojot saglabāto apstrādi **izliektās malas vienmēr atjaunojas kā parasts noapaļojums** (iegravi var izvēlēties no jauna sesijā); kontūra atkal tiek atpazīta kā apļa mala un pārbūvēta tieši (`rims-only`, bez Būla).
- **Pamats no skices**: ja saglabātais `base` ir acīmredzami blīvāks par skices cietvielu, tas tiek **pārbūvēts no skices** — veco būvju uzkrātais "pildītais" tīkls vairs netiek lietots.
- **Secība**: vispirms malu noapaļojums uz tīrās ekstrudētās virsmas, **tad** ligzdas tajā rezultātā — viena pārbuve katram posmam, bez robiem.
- **Ligzdas pa caurumiem**: katrai cauruma rindai ir **apļa pārslēgs** — dzeltens aplis = šim caurumam ligzda tiks izgriezta, pelēks = paliks vienkāršs. Tā var iegremdēt vienu, divus, trīs vai cik vēlies caurumus. Ieslēgtie caurumi redzami 3D skatā kā **dzeltenie gredzeni** (robains gredzens = izvēlētā rinda). Iestatījums saglabājas failā.
- **Pārbaudes**: `npm test` — **150/150**, typecheck/build tīri. Uz tava faila pārlūkā: `edgeDebug` rāda `rims-only, planned 2` (2 kontūras malas tieši pārbūvētas), ligzdas 6/8 pēc pārslēgšanas, detaļa bez zobiņiem.
- Versija **0.13.46**.

**Simt desmitā kārta (saglabātais dokuments atveseļojas atverot, bez "Piemērot"):**
- **Pašatveseļošanās atverot**: ja dokumentā saglabāta malu apstrāde no **vecākas būves** (`edgeFeature.build` mazāks par pašreizējo), cietais tiek **automātiski pārbūvēts no tīrā pamata ar saglabātajiem iestatījumiem** jau atveršanas brīdī — gan parastā "Atvērt" komandā, gan failā no Windows, gan starta ekrāna "Atjaunot" un automātiskajā atjaunošanā. Vecais saglabātais tīkls (starojošs "pildītais" tīkls, zobainā kontūra, uzkrātās ligzdu kārtas) vairs neparādās, ja vien pārbūve neizdodas — tad paliek saglabātā ģeometrija, lai fails vienmēr atveras.
- **Zobiņu īstais cēlonis atrasts**: no 18 saglabātajām malām 2 ir lielā apļa kontūras, bet 16 — caurumu mutes; **4 mutes ekstrūzijas triangulācija sadala atvērtās ķēdēs** (`loop: false`). Vecais ligzdas-mutes filtrs pārbaudīja tikai `loop`, tāpēc šīs 4 mutes iekļuva noapaļošanā, visa rima pārbūve tika noraidīta (`rim-rebuild-rejected`) un palika Būla ceļš — **zobi ap kontūru un 22 s gara pārbūve**. Tagad mutes atpazīst arī pēc apļa fita ķēdēm (`edgeCircle`), tāpēc filtrs izslēdz visas 16 mutes un kontūra tiek pārbūvēta tieši (`rims-only, planned 2`, 157 ms, 17 364 virsotnes).
- **Līdzīgi kā "Piemērot"**: atveseļošana iziet to pašu pārbūves ceļu, ko dialoga "Piemērot" poga — izliektās malas atjaunojas kā parasts noapaļojums (vecā "Iekšējā" izvēle izliektajām malām tiek atmesta), pamats tiek pārbūvēts no skices, ligzdas tiek grieztas tikai tajos caurumos, kuriem dzeltenais aplis bija ieslēgts, un per-caurumu rādiusi/dziļumi saglabājas.
- **Būves atzīme**: pārbūvētais cietais saglabājas ar jauno būves numuru, tāpēc dokuments pēc pirmās atvēršanas vairs netiek pārbūvēts katru reizi; saglabājot failu, jaunā ģeometrija arī ierakstās failā.
- **Atkārtota "Piemērot" ir droša**: atverot `Noapaļot`/`Šķautņot` vēlreiz un nospiežot Piemērot bez izmaiņām, detaļa tiek pārbūvēta no tīrā pamata ar to pašu rezultātu (35 796 virsotnes, `rims-only`, ligzdas 14/2 saglabājas) — vecais saglabātais tīkls netiek uzkrāts un kontūra nesabrūk. Pārbaudīts pārlūkā; katra Piemērot izsaukšana tagad tiek pierakstīta diagnostikai (`window.__applyLog`).
- Versija **0.13.47** — virsrakstjoslā jābūt **0.13.47**. Ja pēc programmas pārstartēšanas redzama vecāka versija, īsceļš rāda vecu kopiju: palaid `C:\Users\daimo\Desktop\SymCad\SymCad.bat`.

**Simt vienpadsmitā kārta ("Iekšējais" radiuss uz lielā apļa vairs nesaplēš detaļu):**
- **Īstais cēlonis melnajam ķīlim**: tu izvēlējies **Iekšējo** noapaļojumu (`sides: 'inner'`) lielā apļa 2 malām. Tiešā rim pārbūve izliektai malai ar iekšējo pusi tika **noraidīta** (`rim-reject: convex/cove`), un darbu pārņēma Būla griezējs, kas diskā izrāva melnu trīsstūrveida robu (32 490 virsotnes, atvērtas malas). Tagad iekšējais radiuss uz apaļas kontūras tiek būvēts **tieši kā apgriezienu virsma** — ceturkšņa aplis ar centru uz pašas malas: dziļākais punkts ir uz kontūras, loka pāreja beidzas 3 mm (vai cik ievadīts) uz iekšu. Bez Būla, watertight, gluda rieva.
- **Atveseļošana tagad labo arī šo failu**: ja saglabātais tīkls ir saplēsts (vairāk par 64 atvērtām malām) pat ar aktuālo būves numuru, tas tiek pārbūvēts no tīrā pamata, **saglabājot apzināto "Iekšējo" pusi** (vecākiemfailiem `inner` uz izliektām malām joprojām tiek atmests kā vecā kļūda). Tavs `Jauna detaļa.symcad` (32 490 virsotnes, melnais ķīlis) tagad atveras tīrs.
- **Aizsardzība pret saglabāšanu**: `Piemērot` vairs nepieņem rezultātu, kuram palikušas atvērtas malas (>64) — paliek iepriekšējā detaļa un parādās kļūdas paziņojums, tāpēc sabojāts tīkls vairs nevar nonākt failā.
- **Pārbaudes**: jauns tests `tests/disc-cove.test.ts` — rievas dziļums `leg·sin(60°)` abās pusēs, robežmalas ≤ 8, kontūra aiz rievas nav aizskarta. Pārlūkā: tava faila atvēršana + atkārtota Piemērošana bez Būla.
- Versija **0.13.48** — virsrakstjoslā jābūt **0.13.48**.

**Simt divpadsmitā kārta (atsevišķa cauruma malas noapaļošana/šķautņošana ar dzelteno apli):**
- **Kas nedarbojās**: ja atzīmēja konkrētu caurumu/malu (dzeltenais aplītis vai svītra 3D skatā) un gribēja to iekšēji vai ārēji noapaļot/šķautņot, nekas nenotika — caurumu mutes tika izslēgtas no malu apstrādes **bez izņēmuma**, tāpēc atzīmētā mala tika vienkārši ignorēta.
- **Jaunais modelis**: **dzeltenais aplis = ligzda** (aizstāj noapaļojumu šai mutei); **aplis izslēgts (pelēks) + atzīmēta mala = noapaļot/šķautņot tieši šo malu** ar savu rādiusu un pusi (Ārējā/Iekšējā). Tā var apstrādāt vienu, divus vai cik vēlas caurumus — pārējie paliek ar ligzdām vai vienkārši.
- **Filtrs pa mutēm**: no malu apstrādes tiek izslēgtas tikai tās mutes, kurām dzeltenais aplis ir **ieslēgts** (`rimOff` tiek ņemts vērā arī ligzdu griešanā un Piemērot pirmszarnā). Iepriekš izslēgšana bija pēc izmēra un neatkarīga no apļa, tāpēc atzīmētā mala tika ignorēta.
- **Veco failu aizsardzība**: saglabātās atlases no vecākām būvēm vairs netiek atjaunotas ar visām 16 caurumu malām (vecais “atlasīt visas”) — tās paliek neatzīmētas, tāpēc kontūras rādiuss netiek uzspiests caurumu mutēm; atzīmēšana dialogā tagad vienmēr ir apzināta darbība.
- **Pārbaudes pārlūkā**: vienam caurumam izslēgta ligzda (dzeltenais aplis), atzīmēta tā augšējā mala, per-malas laukā rādiuss 1 mm un puse **Iekšējā** → Piemērot. Rezultāts: `rims-only` (bez Būla), 35 796 → **38 964 virsotnes**, ligzda noņemta tikai šai mutei, ap to 1 mm rieva, pārējās 7 ligzdas un kontūras rieva nemainītas; apstrāde saglabāta failā kā **3 malas** (`edge-3`, `edge-12` kontūra + `edge-17` caurums, `edge-17: inner`).
- Versija **0.13.49** — virsrakstjoslā jābūt **0.13.49**.

**Simt trīspadsmitā kārta (klikšķis ar peli uz cauruma 3D skatā atzīmē tieši to caurumu):**
- **Kas nedarbojās**: 3D skatā klikšķis uz cauruma neatzīmēja to kā apstrādājamu — tika meklēta tuvākā *malas līnija*, un, ja caurumam bija ieslēgta ligzda, atzīmētā mala `Piemērot` laikā tik un tā tika izmesta (ligzda aizstāj noapaļojumu). Tāpēc klikšķis izskatījās “miris”.
- **Tagad**: klikšķis ar peli uz cauruma (uz pašas mutes, ligzdas vai tās tuvumā līdz ~12 mm) atzīmē **tieši šo caurumu** — tā mala kļūst dzeltena un šī cauruma **dzeltenais aplis automātiski izslēdzas**, lai noapaļojums/šķautne tiešām piemērotos. Atkārtots klikšķis noņem atzīmi (caurums paliek vienkāršs).
- **Klikšķis uz malas līnijas** (jebkura mala, arī cauruma ripa) arī izslēdz tās cauruma ligzdu, ja tā bija ieslēgta — tā atzīmētā mala vairs netiek ignorēta.
- **Per-malas rādiuss un puse**: pēc atzīmēšanas parādās rinda “Izmērs katrai malai” ar šī cauruma rādiusu un pogu **Ārējā / Iekšējā** — šīs vērtības attiecas tikai uz atzīmēto caurumu.
- **Pārbaude pārlūkā**: sintētiski peles klikšķi pa 8 virzieniem/6 rādiusiem, līdz tiek trāpīts caurums; pēc tam Piemērot. Pārbaudīts, ka `rimOff` un atzīmētā mala saglabājas failā (`edges ≥ 3`), pārbūve paliek `rims-only` (bez Būla).
- Versija **0.13.50** — virsrakstjoslā jābūt **0.13.50**.

**Simt piecpadsmitā kārta (8 caurumu malas — acumirklī, bez 35 s sasaluma):**
- **Kas notika**: atzīmējot 8 caurumus, **katrs klikšķis** izraisīja pilnu priekšskatījuma pārbūvi (16 ligzdas ~1 s) — tāpēc programma “karās” jau atzīmēšanas laikā.
- **Otrs, nopietnākais cēlonis**: 2 no 8 caurumu mutēm ekstrūzija dod kā **atvērtas ķēdes**. Ķēde nav slēgta ripa, tāpēc kopējā virsmas pārbūve sabruka (`rim-rebuild-rejected`) un viss krita uz Būlu — **7–35 s un saplēsts tīkls ar melnu ķīli**. 1–4 mutes strādāja, 8 — nē.
- **Labojums**: ķēdes mute tagad tiek **“piemetināta” atpakaļ pie īstā mutes apļa** — visi virsmas virsotnes uz tā apļa kļūst par vienas slēgtas ripas stacijām. Rezultāts: **8 caurumu mutes (iekšējā vai ārējā puse, 1–3 mm, noapaļot vai šķautņot) = `rims-only`, 0 atvērtu malu, 67–75 ms** (iepriekš 5–16 s Būls).
- **Atzīmēšana vairs nekar**: klikšķis (mala + dzeltenais aplis) tikai iezīmē; ģeometrija tiek būvēta, kad maina vērtību (rādiuss, puse, tips, dziļums) vai nospiež Piemērot. 8 caurumu atzīmēšana = **~170 ms, 0 pārbūvju**.
- **“Aprēķina…” stāvoklis** uz Piemērot pogas, lai logs neizskatītos iekāris; saplēstā tīkla pārbaude tagad notiek tikai pēc Būla ceļa (parasts Piemērot ātrāks).
- **Pārbaudes**: jauns tests `tests/hole-rims.test.ts` — 8 mutes, iekšējā/ārējā, 1–3 mm, noapaļot/šķautņot: `rims-only`, robežmalas 0, < 3 s. `npm test` 154/154.
- Versija **0.13.51** — virsrakstjoslā jābūt **0.13.51**.

**Simt sešpadsmitā kārta (dzeltenā apļa poga redzami ieslēdz/izslēdz cauruma rādiusu):**
- **Kas nedarbojās**: rindas apļa poga stāvokli mainīja (16→15→16), bet 0.13.51 ātruma optimizācija **nepārbūvēja 3D priekšskatījumu**, tāpēc izskatījās, ka poga neko nedara.
- **Tagad**: ligzdas apļa klikšķis **tieši izsauc vienu priekšskatījuma pārbūvi** — cilindriskais iegremdējums 3D skatā uzreiz pazūd vai parādās, un to pašu var izdarīt atpakaļ (ieslēgt konkrētam caurumam). Pārbaudīts: katrs apļa klikšķis palielina būvju skaitu tieši par 1 (izslēgt → ieslēgt → cits caurums).
- **Caurumu atzīmēšana ar peli paliek acumirklīga** (3D klikšķis maina tikai atlasi — priekšskatījums netiek pārbūvēts katrā klikšķī: 8 atzīmes ≈ 150–190 ms, 0 pārbūvju).
- **Pārbaude pārlūkā**: 16 ieslēgti → izslēgts 1 → ieslēgts atpakaļ (0 izslēgti) → izslēgts cits (1 izslēgts); katrs apļa klikšķis palaiž vienu priekšskatījuma pārbūvi; Piemērot saglabā `rimOff` tieši atlasītajam caurumam.
- Versija **0.13.52** — virsrakstjoslā jābūt **0.13.52**.

**Simt septiņpadsmitā kārta (cauruma ligzdu var ieslēgt atpakaļ — veco “izslēgts” ierakstu dēļ tas nestrādāja):**
- **Kas nedarbojās**: izslēgšana strādāja, **ieslēgšana nē**. Iemesls: mutes id satur noapaļotu centru, un jauna detekcija var dot **citu id tai pašai mutei**. `rimOff` glabāja veco `true` ierakstu; `seatSkipped` atrod tuvāko ierakstu, tāpēc ligzda palika izslēgta, lai cik reizes spiestu apli.
- **Labojums 1**: apļa poga tagad rēķina cauruma **efektīvo stāvokli** (jebkurš “izslēgts” ieraksts 0,5 mm robežās tajā pašā pusē). Ieslēgšana **notīra visus** šī cauruma ierakstus, nevis pievieno vēl vienu.
- **Labojums 2**: atverot dialogu, saglabātie ligzdu pārslēgi tiek **pārlikti uz šodienas mutes id**, tāpēc rindas dzeltenais aplis vienmēr atbilst ģeometrijai.
- **Labojums 3**: kopējā pārslēgu karte vairs neglabā `false` ierakstus.
- **Pārbaudes**: jauns tests `tests/seat-switch.test.ts` (izslēgt↔ieslēgt, blakus id, otras puses neskartas, kartes tīrīšana) — 4/4. Pārlūkā: 3D klikšķis izslēdz ligzdu, rindas aplis to ieslēdz atpakaļ, Piemērot → ligzda atgriezusies, `rimOff` tukšs. `npm test` 158/158.
- Versija **0.13.53** — virsrakstjoslā jābūt **0.13.53**.

**Simt astoņpadsmitā kārta (ieslēgtā ligzda tagad saglabājas arī pēc Piemērot):**
- **Īstais iemesls, kāpēc “ieslēgt” likās neiespējami**: `Piemērot` glabāja ligzdu izslēgšanas karti kā **vecās saglabātās kartes un dialoga kartes apvienojumu**. Tāpēc nesen ieslēgtā ligzda tika *izgriezta* (ģeometrija pareiza), bet failā palika vecais “izslēgts” ieraksts — pēc komandas atvēršanas aplis atkal kļuva pelēks, tāpēc izskatījās, ka ieslēgšana nestrādā.
- **Labojums**: saglabā **tikai dialoga karti** (tā jau satur visu, arī izslēgtos caurumus). Tas pats attiecas uz per-caurumu rādiusiem (`rims`).
- **3D klikšķis uz dzeltenā apļa**: atzīmēts caurums → atzīme noņemas; vienkāršs neatzīmēts caurums → **ligzda ieslēdzas atpakaļ**. Tā arī ar peli var gan atslēgt, gan ieslēgt.
- **Pārbaudīts pilns cikls pārlūkā**: izslēgt → Piemērot (34 644 virsotnes) → atvērt no jauna (rinda pelēka) → ieslēgt → Piemērot → **35 796 virsotnes, `rimOff: {}`** — ligzda atgriezusies un paliek.
- Versija **0.13.54** — virsrakstjoslā jābūt **0.13.54**.

**Simt deviņpadsmitā kārta (dzeltenais aplis 3D skatā: otrais klikšķis ieslēdz ligzdu atpakaļ):**
- **Kas vēl traucēja**: 3D skatā pirmais klikšķis uz cauruma izslēdza ligzdu un atzīmēja malu; **otrais klikšķis tikai noņēma malas atzīmi**, ligzda palika izslēgta — tāpēc “ieslēgt” izskatījās neiespējami. Bija vajadzīgs trešais klikšķis.
- **Tagad**: otrais klikšķis uz tā paša cauruma **ieslēdz ligzdu atpakaļ** un noņem atzīmi. Vienkāršs divu stāvokļu slēdzis: klikšķis = izslēgts, klikšķis = ieslēgts.
- **Rindā**: ieslēdzot ligzdu ar dzelteno apli, tiek noņemta arī šīs mutes malas atzīme — rinda un 3D vienmēr rāda vienu un to pašu (ligzda aizstāj noapaļojumu).
- **Rindas aplis rāda efektīvo stāvokli**: ja vecs ieraksts ar blakus id vēl pastāvēja, rinda varēja būt dzeltena, kamēr ligzda faktiski izslēgta — tāpēc klikšķis “neko nedarīja”. Tagad rinda izmanto to pašu efektīvo stāvokli, ko poga maina, un katrs klikšķis arī pārbūvē priekšskatījumu.
- **“Piemērot” vairs nevar iesprūst**: priekšskatījuma “Aprēķina…” statuss varēja palikt ieslēgts, ja starp diviem taimeriem mainījās kāda atkarība — tā rezultātā **Piemērot poga palika atslēgta** un klikšķis neko nedarīja. Tagad priekšskatījums statusu nemaina, Piemērot vienmēr ir aktīva, un statuss tiek notīrīts ar `finally`.
- **Pārbaude pārlūkā**: klikšķis uz cauruma → `off: 1`; tas pats klikšķis → `off: 0`, priekšskatījums pārbūvēts; Piemērot → 35 796 virsotnes, `rimOff: {}`.
- Versija **0.13.55** — virsrakstjoslā jābūt **0.13.55**.

**Simt divdesmitā kārta (ligzda ieslēdzas uzreiz, bez rādiusa pārrakstīšanas):**
- **Īstais iemesls, kāpēc ieslēgšana “nestrādāja”, kamēr nemaina rādiusu**: ligzdu griešanas rezultāta kešas atslēgā bija iekļauti per-caurumu rādiusi, bet **nevis caurumu izslēgšanas karte** (`holeRimSkip`). Tāpēc pēc apļa ieslēgšanas tika atgriezts kešotais rezultāts no stāvokļa “izslēgts”, un ligzda parādījās tikai tad, kad rādiusa lauka maiņa mainīja kešas atslēgu.
- **Labojums**: `holeRimSkip` tagad ir abu kešu (malu ceļa un tikai-ligzdu ceļa) atslēgā. Apļa pārslēgšana uzreiz pārbūvē pareizo priekšskatījumu, un `Piemērot` saglabā to pašu stāvokli.
- **Pārbaude pārlūkā**: izslēgts caurums → `{A:true}` → Piemērot (34 644) → atvērts no jauna (rinda pelēka) → aplis ieslēgts → priekšskatījums ar ligzdu → Piemērot → **35 796, `rimOff: {}`**.
- Versija **0.13.56** — virsrakstjoslā jābūt **0.13.56**.

**Simt divdesmit pirmā kārta (iekšējais radiuss ģenerētām detaļām — īsta rieva, arī konusam):**
- **Īstais cēlonis**: `edgeInset` iekšējā likuma gali bija **samainīti** — rieva tika izgrebta *zem* malas, bet pašu malu atstāja asu. Tāpēc “Iekšējā” izskatījās kā sienas padziļinājums ar asiem stūriem, nevis kā skaists iekšējais radiuss.
- **Otrs cēlonis**: ģenerētām detaļām ar atzīmētām malām kods gāja pa **vispārīgo malu ceļu** (`applyEdgeFeatures`), kas iekšējo pusi neņem vērā — tāpēc “Iekšējā” zīmējās kā **ārējais** noapaļojums (kastei) vai Būls (konusam). Tagad ģenerēta detaļa tiek pārbūvēta ar **savu būvētāju** (`buildGeneratedPart` ar `edgeSide`), kas vienīgais prot iekšējo rādiusu.
- **Tagad**: seja tiek nogriezta atpakaļ par rādiusu un siena atgriežas nominālajā izmērā tieši tajā dziļumā (īsts ceturkšņa apļa ievilkums), abos galos pēc izvēlētā apjoma. Tas pats attiecas uz kasti, taisnstūri, kvadrātu, cilindru un prizmu.
- **Konuss**: malu apstrāde vispār netika piemērota (`case 'cone'` ignorēja `edge` un nebija `EDGE_KINDS`) — tagad ir `roundedCone` ar to pašu likumu; augšas/apakšas rādiuss samazinās par ievilkumu (Ø40→Ø10 konuss ar 3 mm: apakšā 17, augšā 2).
- **Ārējais radiuss nav mainīts** (tam likums jau bija pareizs).
- **Testi**: jauns `tests/generated-inner.test.ts` — kaste (rieva pie malas, nomināls dziļumā, watertight), konuss (rādiuss 20→17 un 5→2), ārējais nemainīts. Pārlūkā: kaste 80×20×60, “Visas malas” + “Iekšējā” → 108 virsotnes (tīrs lofts, nevis Būla 6 084), rieva redzama pa visu augšējo malu.
- Versija **0.13.57** — virsrakstjoslā jābūt **0.13.57**.

**Simt divdesmit otrā kārta (atsevišķu malu atzīmēšana atkal strādā; visa detaļa tikai ar “Visas malas”):**
- **Kas salūza 0.13.57**: ģenerētā detaļa tika pārbūvēta ar savu būvētāju **jebkurā** gadījumā, kad bija atzīmēta kaut viena mala — būvētājs apstrādā visu detaļu, tāpēc atzīmēt vienu vai dažas malas kļuva bezjēdzīgi (rādiusu dabūja visas malas).
- **Tagad**: ģeneratora būvētājs tiek lietots **tikai tad, ja atzīmētas visas malas** un tām visām ir viena puse/rādiuss. **Daļēja atlase iet pa malu ceļu** — katra atzīmētā mala saņem savu rādiusu un savu **Ārējo/Iekšējo** pusi, pārējās paliek neapstrādātas.
- **Kastei ārējais radiuss atkal ar stūriem**: visai kastei (“Visas malas” + Ārējā) lieto analītisko noapaļotās kastes būvētāju — noapaļotas **visas 12 malas un 8 stūri** (0.13.57 ģeneratora ceļš apstrādāja tikai augšas/apakšas rimas, tāpēc vertikālie stūri palika asi).
- **Kastei iekšējais radiuss**: visai kastei izmanto detaļas būvētāju (tīras rimu rievas; 12 Būla rievas vienlaikus atstāja 783 atvērtas malas, tāpēc tās neizmanto); atsevišķām/dažām malām — malu ceļu ar Būla rievu, kas tiek sametināta.
- **Būla rieva tagad tiek sametināta**: vienas/dažu malu iekšējais radiuss tiek griezts ar Būlu, kas atstāja T-savienojumus (177 atvērtas malas) — iepriekš tāpēc `Piemērot` to noraidīja kā “saplēstu” un nekas neparādījās. Tagad pēc Būla ceļa geometrija tiek **sametināta un aizpildīta** (`repairForExport`: 177 → 0 atvērtu malu), tāpēc gan priekšskatījums, gan piemērotais rezultāts ir noslēgts.
- **Piemērot** saglabā tieši atzīmētās malas (`edges: 1`, …) ar to pusēm.
- **Pārbaude pārlūkā**: kaste → atzīmēta **viena** mala + Iekšējā → Piemērot → saglabāta 1 mala ar `inner`, pārējās 11 asas; “Visas malas” + Iekšējā → visa detaļa ar rievu (108 virsotnes).
- Versija **0.13.58** — virsrakstjoslā jābūt **0.13.58**.

**Simt divdesmit trešā kārta (poga “Iekšējā” tiešām veido iekšējo rādiusu arī vēlāk atzīmētām malām):**
- **Īstais cēlonis**: poga “Iekšējā” ieraksta **kopējo** pusi (`options.side`) un tobrīd atzīmētajām malām. Ja malas tika atzīmētas **pēc** pogas nospiešanas, tām savas puses nebija — un malu ceļš tās noapaļoja **ārēji**, lai gan poga rādīja “Iekšējā”.
- **Tagad**: katra atzīmētā mala manto kopējo pusi, ja tai nav savas; priekšskatījums un `Piemērot` lieto to pašu karti, un saglabātās `sides` atspoguļo faktiski izmantoto pusi.
- **Stūri**: kastei “Visas malas” + Ārējā noapaļo visas 12 malas un 8 stūrus (analītiskais būvētājs). Iekšējai rievai gar **vertikālo stūri** atzīmē konkrēto malu — tagad tā patiešām kļūst iekšēja (agrāk kļuva ārēja).
- **Pārbaude pārlūkā**: poga “Iekšējā” **vispirms**, tad atzīmēta viena mala → Piemērot → 1 mala ar `inner` (816 virsotnes, sametināta Būla rieva).
- Versija **0.13.59** — virsrakstjoslā jābūt **0.13.59**.

**Simt divdesmit ceturtā kārta (kastei atzīmē tikai rāmjus — vertikālās malas paliek neskartas):**
- **Kas notika**: atzīmējot visas augšējās un apakšējās malas (8), Piemērot mēģināja 8 Būla rievas, kas nesametinājās (783 atvērtas malas) — tāpēc nekas neparādījās vai izskatījās, ka tiek apstrādātas arī sāna malas.
- **Tagad**: kastei tiek atpazīts **rāmju komplekts** — visas augšējās malas, visas apakšējās malas vai abas. Tad detaļu būvē **detaļas būvētājs** (`edgeScope` = top/bottom/all), kas apstrādā tikai šos rāmjus un **vertikālās malas neaiztiek**, ja tās nav atzīmētas.
- **Atsevišķas malas** (arī vertikālie stūri) joprojām iet pa malu ceļu ar savu rievu; Būla rezultāts tiek sametināts.
- **Ārējais radiuss visai kastei** (“Visas malas”) — analītiskais būvētājs, noapaļotas visas 12 malas un 8 stūri.
- Versija **0.13.60** — virsrakstjoslā jābūt **0.13.60**.

**Simt divdesmit piektā kārta (katra atzīmētā mala kastei — arī dobai — tiek apstrādāta atsevišķi):**
- **Īstais cēlonis**: dobai kastei jebkura atzīmētā mala tika nodota `exactShellBox`, kas apstrādāja **visu ārējo vai visu iekšējo kārtu** ar vienu rādiusu. Tāpēc, atzīmējot augšas/apakšas malas, automātiski noapaļojās arī vertikālie stūri; atsevišķa stūra rieva neizdevās; un iekšējā augšmala (trauka mute) skaitījās “ārējā”.
- **Tagad**: katra atzīmētā mala tiek kartēta uz savu kārtu un vietu (`top`/`bottom` pa četrām pusēm, `vertical` pa četriem stūriem). Lofts būvē **tikai atzīmētās** malas: katras puses ievilkums pie augšas/apakšas un katra stūra loks. Neatzīmētās malas paliek asas.
- **Cietai kastei** daļēja atlase vairs neiet pa Būlu (kas plēsa rāmju komplektus): tas pats lofts būvē tikai atzīmētās malas; visas 12 malas joprojām dod analītisko noapaļoto kasti.
- **Dobas kastes iekšpuse**: iekšējās malas tiek atzīmētas ar `inset` (iekšējā kārta) — tāpēc trauka mute rādās kā **Iekšējā**, grupā “Iekšējās malas” ir 12 malas, un poga “Iekšējās malas”/“Ārējās malas” uzreiz uzstāda arī atbilstošo pusi.
- **Pārbaude pārlūkā uz tava faila**: 4 augšējās ārējās malas → **4 malas**, 576 virsotnes, vertikālie stūri asi; viens vertikālais stūris + Iekšējā → **1 mala** (rieva); viena iekšējā augšmala + Iekšējā → **1 mala** (rieva); “Iekšējās malas” → 12, “Ārējās malas” → 12; dobai kastei Šķautņot 4 augšmalas → 456 virsotnes; cietai kastei 4 augšmalas → 96 virsotnes.
- Versija **0.13.61** — virsrakstjoslā jābūt **0.13.61**.

**Simt divdesmit sestā kārta (atzīmētā iekšējā mala uzreiz iegūst iekšējo pusi):**
- **Kāpēc vēl likās, ka iekšējais radiuss neveidojas**: atzīmējot iekšējo augšmalu, tās rindā bija rakstīts “Iekšējā”, bet mazais puses pārslēgs zem tās vēl rādīja kopējo “Ārējā”. Ja lietotājs to nepārslēdza, `Piemērot` grieza malu **uz āru** (noapaļo šķautni), nevis iekšējo rievu.
- **Tagad**: atzīmējot malu, tā **uzreiz saņem dabisko pusi** — iekšējā kārta un ieliektas malas → **Iekšējā**, ārējās → **Ārējā**. Nav jāmeklē mazais pārslēgs.
- **Globālā poga paliek virspuse**: ja vispirms nospiež “Ārējā”/“Iekšējā”, tad **vēlāk** atzīmētās malas manto šo izvēli (0.13.59 uzvedība). Grupas “Iekšējās malas”/“Ārējās malas” joprojām uzstāda pusi visām savām malām.
- **Pārbaude svaigā sesijā (bez veca faila)**: Kaste → Dobt → Noapaļot → atzīmēta **Edge 9 (14 mm, iekšējais stūris)** → pārslēgs pats rāda **Iekšējā** → Piemērot → **276 virsotnes**, 1 mala; atzīmēta **Edge 21 (74 mm, iekšējā augšmala)** → **Iekšējā** → Piemērot → **744 virsotnes**, 1 mala, precīza rieva.
- Versija **0.13.62** — virsrakstjoslā jābūt **0.13.62**.

**Simt divdesmit septītā kārta (grupas atzīmē/neatzīmē; prizmai visas malas; cietai kastei iekšējie stūri):**
- **Grupas tagad strādā kā slēdži**: “Iekšējās malas · 12” atzīmē **tieši** tās 12 (nevis pievieno iepriekšējām), otrs klikšķis tās **noņem**; tas pats “Ārējās malas · 12” un “Visas malas · 24”. Tā vairs nevar sanākt, ka pēc “Iekšējās” paliek atzīmētas arī ārējās un Piemērot apstrādā visu.
- **“Visas malas” katrai malai dod dabisko pusi**: dobai kastei ārējās malas paliek **Ārējā**, iekšējās (kavējošās) — **Iekšējā**; cietai/prizmai visas ir ārējās. Pēc tam globālā **Iekšējā** joprojām var uzstādīt visas uz rievu.
- **Prizma — visas malas**: detaļas būvētājs apstrādā tikai augšas/apakšas rāmi; **vertikālās šķautnes** tagad tiek grieztas ar atsevišķiem griezējiem. “Visas malas · 18” + Ārējā/Iekšējā/Šķautņot apstrādā visas 18 malas (1104 virsotnes, ūdensnecaurlaidīgi).
- **Cieta kaste — visi iekšējie stūri**: ja visas 12 malas ir **Iekšējā**, tās vairs neiet caur detaļas būvētāju (kas taisīja tikai rāmja rievas), bet caur jaunu precīzu **rievu loftu** (`coveBoxGeometry`): katrā stūrī ieliekta rieva, augšā/apakšā iekšējais rāmis; 780 trijstūri, 0 atvērtu malu, 2340 virsotnes pārlūkā.
- **Pārbaudīts pārlūkā**: dobai kastei “Iekšējās malas” → 12 atzīmētas, otrs klikšķis → 0; “Visas malas” → 24 ar 12 `outer` + 12 `inner`, 5784 virsotnes; cietai kastei “Visas malas” + Iekšējā → 12 malas, 2340 virsotnes; prizmai visas 18 malas ārēji/iekšēji/šķautnētas → 1104 virsotnes.
- Versija **0.13.63** — virsrakstjoslā jābūt **0.13.63**.

**Simt divdesmit astotā kārta (dobā kaste tiek atpazīta arī bez saglabātās “Dobot” operācijas):**
- **Kāpēc 0.13.63 vēl sabruka**: tavā saglabātajā failā vairs nav `solidFeature: shell` — palicis tikai 168 virsotņu dobais tīkls un vecā malu apstrāde. Bez šīs pazīmes iekšējā augšmala skaitījās **ārējā**, un “Visas malas + Iekšējā” aizgāja pa Būla ceļu: **2829 virsotnes**, saburzīti rāmji (tavā ekrānā).
- **Tagad `inferHollowBox` atpazīst dobu kasti pēc paša tīkla**: ārējās un iekšējās koordinātas, sienas biezums (3 mm) un atvērtais augšas rāmis. Tāpēc iekšējā augšmala atkal ir **Iekšējā**, un apstrāde iet pa precīzo lofts ceļu.
- **Sānu piespiedu normalizācija**: dobai kastei ārējā kārta atbalsta tikai **Ārējo** noapaļojumu, iekšējā — tikai **Iekšējo** rievu. Poga “Iekšējā” vairs nevar pārvērst ārējās malas Būla rievās; nepieejamā puse rindā ir bloķēta. Tāpēc “Visas malas + Iekšējā” dod tīru rezultātu, nevis 2829 virsotņu jucekli.
- **Vecā faila atveseļošana**: atverot tavu `.symcad`, `rebuildSavedEdgeGeometry` tagad nosaka sienas biezumu, izmanto precīzo lofts un normalizē saglabātās puses. 168 virsotņu pamats → tīrs rāmis; 2829 virsotņu bojātais tīkls tiek aizstāts.
- **Pārbaudīts pārlūkā ar tavu failu**: “Visas malas” → Iekšējā → Piemērot → **5784 virsotnes**, 24 malas, 12 `outer` + 12 `inner`, `exact-shell`, 0 atvērtu malu; tas pats arī pretējā secībā (Iekšējā → Visas malas). Atveseļošana aizņem ~22 ms.
- Versija **0.13.64** — virsrakstjoslā jābūt **0.13.64**.

**Simt divdesmit devītā kārta (iekšējais radiuss arī ārējām malām; poga “Iekšējā” strādā katrai atzīmētajai malai):**
- **Kas vēl neizdevās**: 0.13.64 dobai kastei ārējās malas bija **piespiestas** Ārējam noapaļojumam, tāpēc poga “Iekšējā” uz ārējās malas neko nedarīja (pārslēgs bija bloķēts). Tavs jaunais ekrāns rāda tieši šo.
- **Tagad ārējā kārta pati atbalsta iekšējo rievu**: `loftedShellGeometry` saņem `outerCove`; augšas/apakšas malas griež pēc iekšējā likuma, bet vertikālie stūri kļūst par **ieliektiem iegriezumiem**. Tas ir precīzs lofts, nevis Būls.
- **Katrai atzīmētajai malai sava puse**: ārējai malai vari uzstādīt **Ārējo** (noapaļo šķautni) vai **Iekšējo** (rieva). Pārslēgs vairs nav bloķēts. Tikai kavējošās kārtas izliektā augšmala paliek piespiedu **Iekšējā**, jo tur ārējais noapaļojums nav būvējams.
- **“Visas malas · 24” + Iekšējā** tagad nozīmē **rievas visām 24 malām** (ārpusē un iekšpusē), nevis Būla jucekli.
- **Pārbaudīts pārlūkā ar tavu failu**: ‘Visas malas’ → Iekšējā → Piemērot → **6066 virsotnes**, 24 malas, `exact-shell`, 0 atvērtu malu; viena **ārējā augšmala** + Iekšējā → **594 virsotnes**, 1 mala; viens **ārējais vertikālais stūris** + Iekšējā → **306 virsotnes**, 1 mala. Visi trīs iet pa `exact-shell`, nevis `csg`.
- **Prizma**: “Visas malas · 18” ar ārējo/iekšējo/šķautni joprojām apstrādā arī vertikālās sānu malas (1104 virsotnes).
- Versija **0.13.65** — virsrakstjoslā jābūt **0.13.65**.

**Simt trīsdesmitā kārta (dobā kaste paliek vaļā arī ar pilnu ārējo rievu; saglabātais `build` netiek pazaudēts):**
- **Kāpēc augša aizvērās**: 3 mm sienai uzlikts 3 mm ārējais iekšējais radiuss nogrieza **visu augšējo rāmi** (ārējā rieva + stūra iegriezums sasniedza kavējošo sienu), un rāmis tika aizpildīts kā vāks.
- **Sienas ierobežojums**: ārējā rieva tagad atstāj vismaz **0,75 mm rāmi** (25 % no sienas) un stūra iegriezums netiek tuvāk par ~80 % no attāluma līdz kavējošajai sienai. Tāpēc augša paliek **vaļā**, arī ja ievadīts radiuss 3 uz 3 mm sienas (malās tas tiek ierobežots, stūros vēl vairāk pie rāmja).
- **Īstais saglabāšanas cēlonis**: dokumenta sanitizators (`sanitizeMeshes`) **izmeca `edgeFeature.build` un `rimOff`**. Tāpēc katrs atvērtais fails izskatījās pēc veca saglabājuma: ārējo malu `inner` puses tika izmestas, un 13 malu rieva tika pārbūvēta nepareizi. Tagad `build` un `rimOff` tiek saglabāti.
- **`EDGE_BUILD` pacelts uz 15** (sānu uzticamības slieksnis 14), tāpēc tavs build-14 fails tiek automātiski pārbūvēts ar jauno sienas ierobežojumu.
- **Pārbaudīts**: tavs 13 malu fails (visas ārējās + viena iekšējā, radiuss 3) tagad atveras kā **atvērta kaste**, 13 malas ar `inner`; centrālais stars no augšas trāpa kastes dibenu (y = −4), nevis vāku (y = 10). “Visas malas + Iekšējā” dod 6066 virsotnes, viena ārējā mala 594, viens ārējais stūris 306.
- Versija **0.13.66** — virsrakstjoslā jābūt **0.13.66**.

**Simt trīsdesmit pirmā kārta (poga “Iekšējā” uzreiz pārslēdz arī vēlāk atzīmētās malas):**
- **Kāpēc poga šķita nedarbojoša**: nospiežot “Iekšējā” **pirms** malu atzīmēšanas, tā ierakstīja tikai kopējo pusi. Ja pēc tam atzīmēja malu vai spieda “Visas malas”, rindas rādīja **Ārējā** (vai grupa atgrieza dabisko pusi), lai gan poga bija ieslēgta — izskatījās, ka klikšķis neko nav izdarījis.
- **Tagad globālā puse ir režīms**: pēc “Ārējā”/“Iekšējā” nospiešanas **katra vēlāk atzīmētā mala** uzreiz saņem šo pusi — arī tad, ja tai saglabāta veca pretēja puse. Rindas pārslēgs uzreiz rāda izvēlēto pusi, un priekšskatījums pārslēdzas.
- **“Visas malas · 24” respektē globālo pusi**: ja pirms tam nospiesta “Iekšējā”, visas 24 malas kļūst iekšējas (ārpusē rievas + kavējošajā kārtā rievas), nevis atgriežas pie dabiskā ārējā noapaļojuma.
- **Manuāls rindas pārslēgs** ir izņēmums: tas beidz globālo režīmu, lai konkrētā mala saglabātu savu pusi arī pēc atkārtotas atzīmēšanas.
- **Pārbaudīts pārlūkā**: “Iekšējā” **vispirms** → atzīmēta viena **ārējā** mala → rinda uzreiz **Iekšējā** → “Visas malas · 24” → visas 24 rindas **Iekšējā**, poga paliek ieslēgta → Piemērot → **6066 virsotnes**, `exact-shell`, 0 atvērtu malu.
- Versija **0.13.67** — virsrakstjoslā jābūt **0.13.67**.

**Simt trīsdesmit otrā kārta (prizmas sānu malas un visas malas ar iekšējo/ārējo rādiusu):**
- **Kāpēc prizma neizdevās**: vertikālās sānu malas tika grieztas ar atsevišķiem 3D Būla griezējiem. Uz kvadrāta un astoņstūra tie pārklājās, atstāja atvērtas malas un “noplēstus” stūrus; sānu malu atlase vispār negāja pa prizmas būvētāju.
- **Tagad sānu malas ir 2D plāna stūri**: `treatPrismPlan` noapaļo, šķautņo vai iegriež rievu katram atzīmētajam stūrim, un `prismFromPlan` izvelk iegūto plānu. Tas ir precīzi jebkuram malu skaitam un visām sānu malām uzreiz, bez Būla.
- **“Visas malas” ar vienu režīmu**: ja atzīmētas visas malas un tām ir viena puse/izmērs, plāns tiek apstrādāts kopā ar augšas/apakšas rāmjiem. “Visas malas · 18” (sešstūris) un “Visas malas · 12” (kvadrāts) tagad dod iekšējo rievu, ārējo noapaļojumu vai šķautni **visām** malām.
- **Sānu malas vienas pašas**: atzīmējot tikai vertikālās malas, augšas/apakšas rāmji paliek asi; apstrāde notiek tikai plānā. Strādā gan iekšējā, gan ārējā puse, arī jauktas puses vienā atlase.
- **Nav vaļēju malu**: plāna gali tiek triangulēti pēc faktiskā nobīdītā kontūra (nevis nominālā), un rāmja nobīde tiek ierobežota, lai iegriezums nesabruktu; šķautnes plānā tiek būvētas ar diviem punktiem, nevis koloniāliem starppunktiem. `prism-plan.test.ts` pārbauda 3/4/6/8 malu prizmu ar iekšējo/ārējo noapaļojumu un šķautni, vienu sānu malu un jauktas puses — **17/17**, `boundary 0`.
- **Gluda virsma**: prizmas plāna rezultātam uzliktas `toCreasedNormals`, tāpēc plakanā augša/apakša vairs neizskatās kā piltuve ar tumšiem ķīļiem.
- **Pārbaudīts pārlūkā**: kvadrāta prizma — 4 sānu malas iekšā, 12 malas iekšā/ārā, 12 malas šķautnē; sešstūra prizma — 6 sānu malas iekšā, 18 malas iekšā/ārā, 18 malas šķautnē. Visos gadījumos `edgeFeature` saglabā pareizo malu skaitu un pusi, Piemērot pabeidzas bez kļūdas, 0 atvērtu malu.
- Versija **0.13.68** — virsrakstjoslā jābūt **0.13.68**.

**Simt trīsdesmit trešā kārta (caurumu atzīmēšana vītnei ar dzeltenu apli; vītnes un caurumu atgriešana atpakaļ):**
- **Vītne gatavos caurumos tagad ir atzīmējama 3D skatā**: komanda “Vītne” ap katru caurumu zīmē dzeltenu apli. Spilgts aplis = caurums saņems iekšējo vītni, blāvs = paliek parasts. Klikšķis uz apļa vai uz cauruma 3D skatā pārslēdz tieši to caurumu; otrs klikšķis vītni noņem.
- **Tā pati atzīme dialogā**: rindas rāda `Vītne`/`Parasts`, dzelteno punktu un cauruma numuru. Ir pogas “Atzīmēt visus” un “Noņemt atzīmes”. Ja neviena atzīme nav uzlikta, Piemērot ir bloķēts — nevar nejauši ievīt visus caurumus.
- **Vītne vairs netiek “iebūvēta” neatgriezeniski**: Piemērot pārbūvē detaļu no saglabātā caurumu saraksta un atjaunina katra cauruma `threaded`/`pitch`, tāpēc vītni var atvērt vēlreiz un noņemt vienam vai visiem caurumiem. Caurumi paliek rediģējami arī pēc vītnes uzlikšanas.
- **Caurumu dzēšana pa vienam**: rindas ✕ tagad dzēš pēc cauruma ID, nevis vecā indeksa; ātri noklikšķinot visas rindas, tiek izdzēsti visi caurumi (iepriekš palika puse).
- **“Noņemt operāciju” caurumu dialogā**: jauna poga atgriež ķermeni pirms caurumu griešanas un notīra `holeFeature`; pēc tam var atkal likt noapaļojumu, šķautni, dobu un citas operācijas. Ctrl+Z/Ctrl+Y joprojām atsauc un atkārto visu darbību.
- **Pārbaudīts pārlūkā**: 8 caurumu kaste → Vītne → 3D klikšķis atzīmē 1 caurumu → atzīmēti 3 → Piemērot (3 vītnes, 8 caurumi) → atvērts no jauna (3 atzīmes) → “Noņemt atzīmes” → Piemērot (0 vītnes, 8 parasti caurumi) → “Noņemt operāciju” (24 virsotnes, tīra kaste) → Noapaļot “Visas malas” · 12 (6084 virsotnes). Visos soļos 0 atvērtu malu.
- **Pirmā pamācība 8 valodās**: jauns sākuma temats “Pirmā pamācība” ar 8 soļiem (kaste → caurumi → vītne → vītnes noņemšana → caurumu noņemšana → enģes → saglabāšana). Pievienotas nodaļas “Visu veidu enģes”, “Atzīmējiet caurumus iekšējai vītnei” un “Caurumu noņemšana un operācijas atsaukšana” ar attēliem latviešu, krievu, angļu, vācu, ukraiņu, lietuviešu, igauņu un kazahu valodā. Enģu attēli uzņemti no jauna katrā valodā (7 enģu saimes), kā arī dzelteno apļu un “Noņemt operāciju” attēli.
- **Testi**: `npm test` — **197/197**, typecheck/build tīri. Jauni pārbaudes skripti `probe-thread-flow.mjs`, `probe-tutorial-manual.mjs`, `capture-hinge-tutorial.mjs`, `capture-hole-tutorial.mjs`.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit ceturtā kārta (caurumu formas un leņķis kārtībā “nākamais caurums”; pārklājošu caurumu drošība):**
- **Kāpēc formas nevarēja lietot**: komandu atkārtoti atverot tika automātiski atlasīta pirmā cauruma rinda, tāpēc jauna formas, izmēra vai leņķa ievade klusi pārrakstīja jau esošo caurumu (kvadrāts kļuva par garencaurumu), nevis radīja jaunu.
- **Tagad nekas netiek atlasīts atverot**: logs sāk bez atlasītas rindas. Forma, kontūras platums/augstums un “Pagrieziens °” bez atlasītas rindas apraksta **NĀKOŠO** caurumu — dialogā ir piezīme 8 valodās (`solid_shape_next_hint`), un “+ Jauns caurums” pievieno rindu un atlasa to; pēc tam nobīdes un galvas stils attiecas tikai uz šo rindu. Rindās tagad redzama forma, izmēri `w×h`, leņķis `· N°` un galvas stils.
- **Vienu caurumu var rediģēt atsevišķi**: rindas klikšķis to atlasa, un turpmākie ieraksti maina tikai to — pārējie caurumi saglabā savu formu, leņķi un galvu.
- **Identiski sakrītoši caurumi vairs nesalauž CSG**: divi vienādi caurumi vienā vietā tagad saplūst vienā griezējā (`hole()` deduplikācija), tāpēc “Operācija neizdevās” vairs neparādās.
- **Dažādu formu pārklāšanās (garencaurums pāri kvadrātam)**: apvienotajā griezējā ķermenī trīs-bvh-csg atteicās no paššķērsojoša otas — tagad, ja apvienotais griezums neizdodas, griezēji tiek atņemti pa vienam.
- **Virsmas zonde aptver visu kontūru**: iepriekš tika pārbaudīts tikai centrs, tāpēc caurums, kura centrs bija virs esoša tukšuma, tika izlaists. Tagad, ja centra stars trāpa tukšumā, zonde velk gredzenu pa kontūras rādiusu — garencaurums pāri kvadrātam joprojām griež svaigu materiālu. Pilnībā tukšumā esošs caurums ir klus neitrāls solis (paliek sarakstā), bet pilnībā ārpus detaļas esošs caurums joprojām dod `too_small` kļūdu, kā iepriekš.
- **Iegremdējums/konusiegremdējums uz formas cauruma**: ligzda tagad automātiski paplašinās līdz `2·kontūras sasniedzamība + 1`, tāpēc stils vienmēr redzami iegriežas (garencaurums ar iegremdējumu: 5 256 → 13 380 virsotnes).
- **Pārbaudīts pārlūkā** (reāli klikšķi): 5 caurumi vienā detaļā — sešstūris rot30, kvadrāts rot45, garencaurums rot90 ar iegremdējumu, ovāls rot-30 ar konusiegremdējumu, apaļš rot15 — katrs saglabā savus datus; dublēts sešstūris tajā pašā vietā pielietojas bez kļūdas; secība kvadrāts → garencaurums pāri tam → apaļš pāri abiem — visi soļi sekmīgi. Visas 8 formas + 3 galvu stili tīrā kastē: 9/9 (arī “Pusapaļš (D)” 12×8 rot20).
- **Pamācība**: nodaļa “Dažādas caurumu formas vienā detaļā” tagad ir īpašs temats ar 5 soļiem visās 8 valodās (`s_hole_shapes` + `st_shape_1..5`), apraksts atjaunināts uz jauno “nākamā cauruma” kārtību, un visi attēli uzņemti no jauna katrā valodā.
- **Testi**: `npm test` — **198/198**, typecheck/build tīri. Jauns skripts `probe-hole-shapes-apply.mjs`; atjaunināti `probe-hole-shape-debug.mjs` (bez iekavu regex slazda), `probe-hole-overlap-debug.mjs`, `tutorial-chapters.mjs`.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit piektā kārta (leņķis 1°–90° visām formām; lauks tagad solīja pa 1°):**
- **Kur leņķis atrodas**: «Cietvielas → Caurums → cilne «Caurums» (formas cilne)» — zem formas pogām ir lauki «Kontūras platums», «Kontūras augstums» un **«Pagrieziens °»**. Tur tiek ievadīts leņķis no 1° līdz 90° (un līdz ±180°) jebkurai no astoņām formām; cilnē «Novietojums» rindā pie cauruma redzams `· N°`.
- **Leņķa lauks solīja pa 5°**: bultiņas laukā mainīja pa 5°, kas lika likt, ka 1° soļi nestrādā. Tagad `step=1` — bultiņas maina pa 1°, un brīva ievade (piem. 37°) bija un paliek iespējama.
- **Pārbaudīts pārlūkā ar reāliem klikšķiem** (`probe-hole-angle-sweep.mjs`): 24 caurumi vienā 80×60 kastē — visas 8 formas × leņķi 7°/45°/90°, plus garencaurums 37° ar iegremdējumu un taisnstūris 1° ar konusiegremdējumu. Katrs leņķis reāli griež kontūru (dažādiem leņķiem atšķirīgs virsotņu skaits; apaļais ir simetrisks, tāpēc vienāds). Atkārtoti atverot komandu nekas nav atlasīts; rindas klikšķis ielādē tās leņķi laukā (37°), pārrakstīšana uz 63° maina tikai šo rindu.
- **Testi**: `npm test` — **198/198**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit sestā kārta (īsti slīpi caurumi 1°–90°: «Slīpums» un «Slīpuma virziens» visām formām un galvu stiliem):**
- **Kas trūka**: līdz šim bija tikai kontūras «Pagrieziens» (forma griezās ap savu asi), bet urbuma **ass vienmēr bija perpendikulāra virsmai** — tāpēc nevarēja izveidot caurumu noteiktā slīpumā. Tagad formas cilnē zem «Pagrieziens» ir divi jauni lauki: **«Slīpums °»** (0° = taisns pret virsmu, 45° = slīps, 90° = gandrīz paralēls virsmai, t.i., gareniska rieva) un **«Slīpuma virziens °»** (0–360°, uz kuru pusi caurums sliecas: 0° uz priekšu +Z, 90° pa labi +X). Abi lauki ir 1° solī, redzami visām astoņām formām un darbojas ar visiem trim galvu stiliem (Vienkāršs, Iegremdējums, Konusiegremdējums), kā arī ar cauriem un akliem caurumiem un iekšējo vītni.
- **Ģeometrija** (`features.ts`): urbuma griezējs tiek pagriezts ap virsmas punktu pa slīpo asi; cauriem caurumiem griezējs ir garāks (5× ass izmērs), lai izietu cauri arī pie liela slīpuma. Iegremdējuma/konusiegremdējuma ligzda tiek griezta **pa to pašu slīpo asi**, un tagad tā tiek griezta **pirms** urbuma — pēc seklā slīpā griezuma virsma satur ļoti smalkus trijstūrus, kuros Būla operācija varēja apstāties un ligzda klusi pazuda.
- **Noturība**: pēc katras Būla operācijas tiek izmestas nulles laukuma (deģenerētas) trijstūru virsotnes — tikai indeksu filtrs, lai metinātās virsotnes paliktu un CSG nepalēninātos. Slīpie griezēji tiek atņemti pa vienam (nevis apvienoti vienā otā, kas pie gariem slīpiem cilindriem kļūst paššķērsojoša). 90° iekšēji tiek normalizēts uz 89,9°, lai cilindrs nepieskartos virsmai tieši (tangenciāls griezums sadrupināja CSG).
- **Pārbaudīts skaitliski** (jauni vienības testi `tests/hole-tilt.test.ts` ar stariem): taisns stars caur cauruma centru pretēji slīpajam caurumam trāpa urbuma sienā (t.i., caurums tiešām ir slīps), stars pa slīpo asi iziet cauri, akls slīps caurums beidzas ~6 mm pa slīpo asi, visas 8 formas, abi galvu stili, vītne, un viss 1°–90° diapazons. 90° rievas profils no augšas: 8 mm plata, 4 mm dziļa, visā garumā.
- **Pārbaudīts pārlūkā ar reāliem klikšķiem** (`probe-hole-tilt.mjs`): 10 caurumi vienā detaļā — apaļš 1°/45°/90°, ovāls 30° virzienā 45°, olveidīgs 30°/90°, pusapaļš (D) 30°/180°, kvadrāts 30°/270°, taisnstūris 30°/0°, sešstūris 45° virzienā 30° ar konusiegremdējumu, garencaurums 60° ar iegremdējumu; akls apaļš 40° virzienā 90° ar 6 mm dziļumu; komandu atverot no jauna nekas nav atlasīts, rindas klikšķis ielādē tās slīpumu (45°) un pārrakstīšana uz 75° maina tikai šo rindu. 0 JS kļūdu.
- **Pamācība**: nodaļas «Cauruma leņķis» apraksts visās 8 valodās tagad izskaidro abus leņķus (Pagrieziens un Slīpums + virziens), un dialogā ir pastāvīga piezīme `solid_tilt_hint` 8 valodās.
- **Pamācības attēli**: nodaļai «Cauruma leņķis» no jauna uzņemti attēli visās 8 valodās — `loc-<val>-hole-angle.png` (forma ar aizpildītiem laukiem Pagrieziens 30°, Slīpums 45°, Slīpuma virziens 30° un paskaidrojošo piezīmi) un jauns `loc-<val>-hole-tilt.png` (trīs caurumi ar 20°, 45° un 70° slīpumu; rindās redzami `↗20°`, `↗45°`, `↗70°`, un 45°/70° caurumi iziet arī pa sānu sienu). Galerija tagad ir `hole-angle → hole-tilt → hole-shapes`; laukiem pievienoti `data-field`/`data-action` atribūti, lai uzņemšana un testi būtu valodneatkarīgi.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri. Jauni skripti `probe-hole-tilt.mjs`, `probe-tilt-isolate.mjs`, `probe-tilt-top.mjs`; `tutorial-chapters.mjs` uzņem un pārbauda arī slīpuma attēlu (8/8 valodas).
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit septītā kārta (caurumi no skices: profila skice vairs netiek izurbta; mm mērvienības):**
- **Kāpēc caurumi no skices “nesanāca” un detaļa izskatījās drausmīgi**: logs ņēma **to pašu skici, no kuras detaļa uzbūvēta** (profilu). Cilindram Ø80 profila aplis tika padots kā “caurums” un automātiski izgriezts — detaļa pārvērtās plānā gredzenā, bet otrā skice ar 8 caurumiem tika ignorēta. Poga «Pievienot skices caurumus» pēc tam nepievienoja neko, jo profila “caurums” jau bija sarakstā (dublikāts).
- **Tagad**: profila skice (tā, kura piesaistīta detaļai) caurumus **nekad** nepievieno. Pozīcijas nāk no atsevišķas skices, kuru neviena detaļa neizmanto kā profilu (vai no skices, kas šobrīd tiek rediģēta). Skice ar 8 apļiem → 8 rindas ar saviem diametriem un pozīcijām; «Piemērot» izgriež tieši tos, detaļa paliek vesela.
- **Poga vairs neizskatās “nedarbojas”**: ja visi skices caurumi jau ir sarakstā (tie tiek pievienoti automātiski, atverot logu), poga tiek paslēpta; ja skicē ir jauni apļi, tā parāda to skaitu — «+ Pievienot skices caurumus (N)».
- **Mērvienības**: skices detaļas ģeometrija glabājas 1/25 scēnas vienībās, tāpēc dialogs rādīja `Ø0.24 @ (1.6, 0)` un ievadītais “8” nozīmēja 200 mm. Tagad caurumu logs strādā **milimetros**: skices pozīcijas rāda kā uzzīmētas (`Ø6 @ (40, 0)`), un ievadītais diametrs ir īstie mm. (Parastām mm detaļām nekas nemainās.)
- **Pārbaudīts pārlūkā ar reāliem klikšķiem** (`probe-sketch-eight-holes.mjs`): Ø80 cilindrs no profila skices + otra skice ar 8 apļiem → logs uzreiz rāda 8 pozīcijas mm, «Piemērot» izgriež 8 caurumus, virsotnes 852 → 11 958, detaļa vesela, 0 JS kļūdu. Īpašumtiesību tests (`sketch-holes-ownership.mjs`): profila skice dod 0 rindu un detaļas virsotnes nemainās; sveša (citai detaļai piesaistīta) skice arī dod 0; atsevišķa caurumu skice dod caurumus. Vecais tests (`sketch-holes.mjs`, kaste + skice ar 4 apļiem): 5/5.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri. Regresijas: `probe-hole-shapes-apply.mjs`, `probe-hole-tilt.mjs` — zaļi.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit astotā kārta (meklētājs visās 8 valodās, sarkanas modelēšanas kļūdas, skices caurumu avots):**
- **Globālais meklētājs**: augšējā joslā esošā lupa un `Ctrl+K` atver komandu paleti, kas tagad meklē ne tikai visas lentas pogas, bet arī **iestatījumu sadaļas** un **visas pamācības nodaļas**. Meklēšana darbojas **visās 8 valodās vienlaikus** (`translatedAliases`): latviski rakstot “caurum”, atrod gan komandu «Caurums», gan nodaļas «Cauruma leņķis», «Caurumu izvietošana» u.c.; angliski “hole angle” atrod to pašu latvisko nodaļu. Nodaļas atvēršana no meklētāja uzreiz atver pamācību uz šīs nodaļas (`TutorialCenter initialTopic`).
- **Sarkanas modelēšanas kļūdas**: jaudas/ģeometrijas kļūmes vairs neparādās kā 3 sekunžu zaļš paziņojums. Ir jauns **sarkans panelis «Modelēšanas kļūdas»** (labajā apakšā), kas paliek, līdz to notīra: rāda kļūdas tekstu un detaļu (operācija · iemesls), katru var aizvērt atsevišķi vai «Notīrīt visu».
  - Ziņo: tukša skice bez slēgta profila (`no_profile`), tikai palīglīnijas, sweep/loft kļūdas, caurumu griešanas neizdevība, saplēsts Būla rezultāts, ligzdu pārbūves kļūda, vītņošanas kļūda, malas operācijas kļūda, importa/eksporta un bibliotēkas kļūdas.
  - Skicei ir jauns `onError` ceļš (`SketchPad onError`), tāpēc «Izveidot cietvielu» ar tukšu skici uzreiz parāda sarkanu kļūdu ar iemeslu.
- **Skices caurumi**: caurumu saraksta galvenē tagad redzams, **no kuras skices** pozīcijas nāk («Pozīcijas no skices «Skice 2». Profila skice caurumus nepievieno.»), lai uzreiz būtu skaidrs, kāpēc profila skice neko nedod.
- **Pārbaudīts pārlūkā ar reāliem klikšķiem** (`probe-search-errors.mjs`): Ctrl+K → “caurum” → komanda + 11 pamācības nodaļas; nodaļas atvēršana no meklētāja atver tieši «Cauruma leņķis»; “hole angle” (angliski) atrod to pašu; tukšas skices izspiešana → sarkans panelis ar «Vispirms uzzīmē vismaz vienu slēgtu profilu» un «Izspiest · no_profile»; «Notīrīt visu» paneli aizver; 0 JS kļūdu. Skices caurumu tests (`probe-sketch-eight-holes.mjs`): 8 pozīcijas mm, skices nosaukums, detaļa vesela pēc griešanas.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt četrdesmit devītā kārta (tīrīšana, atjauninājumu pārbaude, iepakojums visām platformām, koda aizsardzība):**
- **Tīrīšana**: izņemti ~2 GB testu atkritumu (`.tmp`), vecie ekrānuzņēmumi (`docs/screenshots`, 101 MB), novecojušās `locales/`, `config/`, `plans/`, `tmp/` mapes un `symcad-launch.log`; izmesti 14 pamācības attēli, uz kuriem nekas neatsaucas. Pamācības 642 PNG (153 MB) pārkompresēti ar `sharp` (1100 px platums, 180 krāsu palete) → **58 MB**, teksti joprojām asi; visi 8 valodu testi pēc tam zaļi. Jauns skripts `scripts/optimize-tutorial-images.mjs`.
- **Atjauninājumu pārbaude**: jauna sadaļa **Iestatījumi → Atjauninājumi** (atrodama arī meklētājā un ātrajā izvēlnē). Rāda pašreizējo versiju, ļauj norādīt avotu — JSON manifestu `{version, url, notes}` vai `github:owner/repo` — un pēc pogas parāda: jaunāko versiju ar jaunumiem un «Atvērt lejupielādi», «Te ir jaunākā versija» vai skaidru kļūdu. Pārbaude notiek tikai pēc pogas spiešanas (nekas netiek sūtīts startā). IPC: `app:check-updates`, `app:open-external`; manifesta piemērs `docs/latest.example.json`.
- **Iepakojums**: `asar: true`, `compression: maximum`, `files` tikai `out/**` + `package.json` (bez `node_modules`, `src`, `tests`, `scripts`, `assets`). Instalējamais asar saruka no **354 MB → 98 MB**; pārbaudīts ar `asar list`, ka avota kods un `node_modules` neiekļūst. Pievienotas `linux` (AppImage/deb) un `mac` (dmg/zip) konfigurācijas un skripti `build:linux`, `build:mac`; ikonas `build/icon.ico` un 1024 px `build/icon.png` ģenerē `npm run icons`. Windows instalētājs: `SymCad-<versija>-setup-x64.exe` (desktop + Start izvēlne + `.symcad` asociācija) un portatīvā versija ar atsevišķu nosaukumu.
- **Koda aizsardzība**: instalētājs satur tikai safasēto lietotni (`app.asar`), tāpēc lietotājs ar instalētu programmu neredz TypeScript avotu — var tikai palaist programmu. Renderer būvējums tagad **minificēts** (JS 5,4 MB → 3,0 MB). Avota mape paliek tikai šajā datorā; README paskaidro, ka pilnīga aizsardzība pret dekompilēšanu Electron lietotnē nav iespējama, bet avots netiek izplatīts.
- **Platformas**: Windows 10/11 x64 (Electron 38; **Windows 7 nav atbalstīts**, jo Electron pārtrauca Win7 atbalstu pēc 22. versijas), Linux x64 (AppImage/deb), macOS (dmg/zip). Iepakotā Windows lietotne palaista un pārbaudīta (`probe-packaged-app.mjs`): renderer ielādējas, versija 0.13.69.
- **Pārbaudīts pārlūkā**: `probe-update-check.mjs` ar lokālu manifesta serveri — jaunāka versija + piezīmes, «jaunākā versija», kļūdas stāvoklis; meklētājs atrod «Atjauninājumi»; pēc minimizācijas `probe-search-errors.mjs` un update tests zaļi.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt piecdesmitā kārta (SymCad.exe “nepalaižas” labojums: Low integrity → Medium, lokālā instalācija ar logo pogu):**
- **Cēlonis**: safasētajam `SymCad.exe` šajā datorā bija **Low integrity** atzīme (`S-1-4-…`). Chromium sandbox ar to nevar startēt, un process uzreiz iziet ar kodu `2147483651` — logs pat neparādās, tāpēc poga izskatījās “mirusi”. Pārbaudīts: bez labojuma `SymCad.exe` iziet 6 sekunžu laikā, pēc `icacls … /setintegritylevel Medium` palaižas normāli (bez `--no-sandbox`).
- **Labojums**: jauns `scripts/fix-windows-integrity.mjs`, kas pēc katras Windows pakotnes uzstāda Medium līmeni `dist\win-unpacked` un instalētajai kopijai; tas iekļauts `build:win`, `build:win:portable` un `build:win:installer`.
- **Lokālā instalācija**: `npm run install:local` nokopē safasēto lietotni uz `%LOCALAPPDATA%\Programs\SymCad`, salabo integrity un izveido **SymCad** īsceļus darbvirsmā un Start izvēlnē ar logo (arī `SymCad (installed)`). Pārbaudīts: uzstādītais `SymCad.exe` palaižas bez argumentiem, īsceļu mērķi eksistē.
- **README**: pievienota sadaļa “Install the packaged build” un problēmu risinājums “Ja SymCad.exe aizveras uzreiz”.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt piecdesmit pirmā kārta (Linux/macOS palaišanas pogas un atjauninājumu izlaišanas process):**
- **Linux**: `npm run build:linux` (AppImage + deb) un `npm run install:linux` — AppImage nonāk `~/.local/bin/symcad.AppImage`, ikona `hicolor/512x512/apps/symcad.png`, un tiek uzrakstīts `~/.local/share/applications/symcad.desktop` ar nosaukumu **SymCad**, kategorijām un logo, tāpēc programma parādās lietotņu izvēlnē un ir piespraužama dokā. Pārbaudīts uz Windows ar `electron-builder --linux dir`: izveidots `dist/linux-unpacked` (Linux Electron + `app.asar` 95,8 MB, bez `src`/`node_modules`); AppImage/deb posms jāpalaiž uz Linux/CI.
- **macOS**: `npm run build:mac` (dmg + zip) un `npm run install:mac` — `SymCad.app` tiek nokopēts uz `/Applications` un noņemts karantīnas karogs; `.app` pati ir palaišanas poga ar logo (DMG → drag to Applications). macOS būvējams tikai uz macOS/CI.
- **CI**: `.github/workflows/release.yml` — uz `v*` tag vai manuāli būvē Windows, Linux un macOS, palaiž typecheck + testus, augšupielādē artefaktus un pievieno tos GitHub Release. Tādējādi visām trim platformām ir vienas pogas būvējums.
- **Atjauninājumu izlaišana**: jauns `scripts/make-update-manifest.mjs` (`npm run release:manifest -- --url … --notes …`) ģenerē `dist/latest.json` ar `{version, url, notes, publishedAt}`; atbalstīts arī GitHub releases feed `github:owner/repo` bez manifesta. README pievienota sadaļa “Publishing an update” ar soli pa solim: versijas celšana → būvēšana/CI → augšupielāde → lietotājs: Iestatījumi → Atjauninājumi → Pārbaudīt → jaunumi → Atvērt lejupielādi. Dizaini paliek datu mapē un atjaunināšana tos neskāra.
- **Labojums**: `linux.desktop` shēma electron-builder 26 prasa `desktop.entry` objektu (nevis tiešus laukus); konfigurācija izlabota, `--linux dir` būvējas bez kļūdām. Pievienots `linux.maintainer` deb pakotnei.
- **Testi**: `npm test` — **205/205**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt piecdesmit otrā kārta (Beta pamats: datu drošība, kļūdu ekrāns, licences paziņojumi):**
- **Saglabāšanas formāts v2**: dokumentam tagad ir `version: 2`, `savedAt` un `appVersion`; vecie v1 faili atveras un tiek pārvesti lasīšanas laikā. Fails no jaunākas versijas tiek **noraidīts ar saprotamu ziņu** (nevis “Unsupported format”), un bojāts JSON netiek klusi aizmirsts.
- **Lokalizētas dokumenta kļūdas** (8 valodās): `doc_err_not_json`, `doc_err_not_symcad`, `doc_err_too_new`, `doc_err_corrupt`; tās parādās sarkanajā kļūdu panelī ar faila nosaukumu.
- **Kļūdu ekrāns**: ja rendereris avarē, vairs nav tukša loga — ir sarkans ekrāns ar “Pārlādēt SymCad”, “Kopēt detaļas”, “Atvērt žurnāla mapi” un paskaidrojumu, ka jaunākais autosaglabājums ir saglabāts. Kļūda arī tiek ierakstīta žurnālā.
- **Komerciālai izplatīšanai**: `npm run notices` ģenerē `THIRD_PARTY_NOTICES.txt` (83 pakotnes, visas MIT/ISC/Apache-2.0/BSD — bez copyleft), un tas tiek iekļauts instalētājā. Pievienoti `docs/EULA-draft.md` un `docs/PRIVACY-draft.md` (veidnes, nav juridisks padoms) un `docs/beta-checklist.md` ar Beta kritērijiem un ceļu līdz maksas beta.
- **Pārbaudīts pārlūkā** (`probe-document-format.mjs`): v1 fails “Vecais fails” atveras bez kļūdām; fails ar `version: 99` netiek pieņemts, parādās «Fails ir saglabāts ar jaunāku SymCad versiju…», atvērtais dizains paliek neskarts; 0 JS kļūdu.
- **Testi**: `npm test` — **210/210** (5 jauni formāta testi), typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt piecdesmit trešā kārta (stabilitātes stiprināšana: save→aizvērt→atvērt, 55 caurumi, ligzdotas Būla operācijas, 30 min soak):**
- **Jauni automātiskie testi** (`npm run test:stability`): `probe-save-reopen-all.mjs`, `probe-stress-55-holes.mjs`, `probe-stress-booleans.mjs`, `probe-document-format.mjs`; atsevišķi `npm run test:soak` 30 minūšu testam. Testiem pievienots `symcadDebugSave` + IPC `document:write-path`, kas raksta to pašu serializēto dokumentu kā Ctrl+S bez native dialoga, un `SYMCAD_CDP_TIMEOUT` mainīgais.
- **Save→jauns→atvērt** (kaste + divi dažādi caurumi + noapaļojums + skice): virsotnes 9309 → 9309, caurumu pozīcijas/diametri, malas operācija un ģenerators sakrīt; formāts v2.
- **Atrasta un salabota kļūda**: «Jauns dizains» un «Jauna montāža» **neiztīrīja saglabātās skices** — vecā dokumenta skices palika jaunajā. Tagad tīra ķermeņus, skices un vēsturi.
- **55 caurumi** vienā komandā: **10,2 s**, 91 272 virsotnes, 0 kļūdu. **Ligzdotās Būla operācijas** Nogriezt → Apvienot → Krustot iztur (661 → 2646 → 2372 virsotnes).
- **Enģes montāžas save→reopen**: saglabā ģeneratoru, atver 23 088 virsotnes; tipa maiņa uz piano (36 427) un 4 skrūves (65 896) strādā pēc atvēršanas.
- **Smago pārbūvju UX**: ģeneratora atjaunošana tagad tiek **apvienota** (tikai jaunākie parametri) un pirms sinhronā CSG darba parāda **«Pārveido…»** slāni, lai 27 s gara enģes savienošana neizskatītos kā uzkāršanās.
- **30 minūšu soak tests (izturēts)**: 210 iterācijas (kaste → 3 caurumi → Piemērot → Jauns dizains, ik pēc 5. ar Būla griezumu), **0 neveiksmju, 0 JS kļūdu**, heap stabils ~20 MB (+4 MB 30 min), DOM 1007 elementi, beigās tukša aina.
- **Kļūdu ceļi**: saglabāšanas un eksporta kļūdas tagad iet sarkanajā panelī; Linux/macOS īsceļu izsaukumi atgriež saprotamu ziņu, nevis izņēmumu. Pievienota **diagnostikas atskaite** (Iestatījumi → Papildu) ar kopēšanu.
- **Testi**: `npm test` — **210/210**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt piecdesmit ceturtā kārta (vītnes/drafts/čaula save→reopen, visu pogu un iestatījumu audits, lielo detaļu soak):**
- **Vītnes, drafts un čaula save→reopen**: viens dokuments ar trim ķermeņiem — kaste ar 2 caurumiem un 2 vītnēm (48 156 virsotnes), kaste ar 15° draftu un kaste ar čaulu. Pēc saglabāšanas un atvēršanas virsotnes (48 156 / 24 / 168), vītņu atzīmes, `solidFeature` (draft/shell) un caurumu dati sakrīt; failā saglabājas 3 ķermeņi un 2 vītnes.
- **Visu pogu audits** (`probe-all-buttons.mjs`): 144 lentas komandas visos 8 cilņu logos; 131 izpildītas, 13 apzināti izlaistas (native dialogi/destruktīvās), **0 mirušu, 0 atliktu dialogu, 0 kļūdu**.
- **Iestatījumu audits** (`probe-settings-audit.mjs`): 12 sadaļas, visi slēdži, izvēles, skaitļu lauki un pogas; **0 problēmu**, nav neapstrādātu i18n atslēgu vai `undefined/NaN`.
- **Lielo detaļu soak**: 30 minūtes ar 55 caurumiem + 3 vītnēm katrā iterācijā. Pirmais piegājums: 24 smagas iterācijas, heap stabils (+3 MB), 0 JS kļūdu, bet 2 timeout pēdējās iterācijās. Cēlonis atrasts: Chromium **aptur taimerus, kad logs ir pārklāts/desktopa ekrāns bloķēts** (apply pēc tam “iesala” uz 10 min). Labojums: `webPreferences.backgroundThrottling: false` galvenajam logam; testi papildus izsauc `Page.bringToFront`. Atkārtotais 30 min tests **izturēja**: **64 iterācijas** (~3 520 caurumi, 192 vītnes), **0 neveiksmju, 0 JS kļūdu**, heap 31 MB (+13 MB), DOM stabils, beigās tukša aina.
- **SolidCraft salīdzinājums**: `docs/towards-solidcraft.md` — godīga tabula (B-Rep kodols, STEP, pārlūka versija, MCP) un fāžu plāns no Beta līdz SolidCraft līmenim; README papildināts.
- **Testu infrastruktūra**: `npm run test:stability` tagad ietver arī vītņu/drafta/čaulas round-trip; jauns `npm run test:soak:large` (55 caurumi + vītnes). Debug stāvoklī pievienots `solidFeature`, lai testi redzētu draftu/čaulu.
- **Testi**: `npm test` — **210/210**, typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.


**Simt piecdesmit piektā kārta (problēmu ziņojumi uz WhatsApp grupu; e-pasta piegādes diagnostika):**
- **Kāpēc e-pasts nenāca**: iebūvētais sūtītājs ir FormSubmit relays, kam vajadzīga **vienreizēja pastkastes aktivizācija** (`success:"false"`, `This form needs Activation`). Papildus šajā datorā TLS pārbaude tiek pārtverta — dzīvais tests atgriež `blocked` ar `UNABLE_TO_VERIFY_LEAF_SIGNATURE`, tāpēc ziņa nemaz netiek piegādāta. E-pasts paliek tikai kā rezerves kanāls ar godīgu paskaidrojumu programmā.
- **WhatsApp grupa kā galvenais kanāls**: dialogā «Paziņot par problēmu» tagad ir divas skaidras rindas — **WhatsApp atbalsta grupa** (zaļā poga) un **e-pasts** (rezerve). WhatsApp poga vispirms saglabā visu ziņojumu mapē (ekrānuzņēmums, projekts, mašīnas info, report.txt/json), **nokopē ziņojuma tekstu starpliktuvē** un atver grupu `https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q` pārlūkā; lietotājs ielīmē tekstu ar Ctrl+V un pievieno failus no mapes. Rezultāta panelis rāda, vai teksts nokopēts, un dod pogas «Atvērt mapi» un «Atvērt grupu».
- **Iestatījumi → Ziņojumi**: jauna **Atbalsta grupa** kartīte ar rediģējamu grupas saiti (tukša = iebūvētā SymCad grupa), pogām «Atvērt grupu» un «Kopēt saiti», kā arī atsevišķa e-pasta kartīte ar testu un paskaidrojumu par aktivizāciju. Saite tiek validēta: atvērt drīkst tikai `https` WhatsApp adreses (`chat.whatsapp.com`, `wa.me`, `*.whatsapp.com`), citādi paliek iebūvētā.
- **Avarēšanas ekrāns**: pie «Pārlādēt», «Kopēt detaļas» un «Atvērt žurnāla mapi» tagad ir arī poga **«Jautāt WhatsApp grupā»**, un palīdzības teksts 8 valodās aicina ievietot detaļas grupā — tā arī avārijas gadījumā ir izeja bez e-pasta.
- **Tulkojumi**: 13 jaunas atslēgas visās 8 valodās (dialogam un iestatījumiem), tostarp paskaidrojumi par nokopēto tekstu un e-pasta aktivizāciju.
- **Pārbaudīts pārlūkā** (`problem-report-check.mjs`): WhatsApp poga saglabā mapi un nokopē tekstu (`data-report-copied="yes"`), rezultāts ir `data-report-result="whatsapp"`, e-pasta sūtīšana pret nepieejamu serveri joprojām godīgi rāda «Nav nosūtīts», iestatījumos grupas saite un pogas redzamas, pastkastes adrese nekur neparādās — **RESULT PASS**, 0 kļūdu.
- **Atrasts un izlabots pārplūdums**: ekrānuzņēmums atklāja, ka ziņojuma formas labā mala (pogas «Sūtīt WhatsApp» / «Sūtīt e-pastā») izgāja ārpus loga un parādījās horizontālā ritjosla. Cēlonis bija `grid` kolonna bez `minmax(0, 1fr)` un garais mapes ceļš rezultāta panelī. Tagad forma un rezultāts iekļaujas dialogā, un `problem-report-check.mjs` to pārbauda (`fits without horizontal scrolling`, `fits the dialog width`).
- **Pārbaudīts instalētajā kopijā** (`%LOCALAPPDATA%\Programs\SymCad\SymCad.exe`): versija un virsrakstjoslas `0.13.69`, dialogs ar WhatsApp un e-pasta rindām, iestatījumos grupas kartīte, pastkastes adrese nekur nav redzama — **RESULT PASS**.
- **Testi**: `npm test` — **226/226** (jauns grupas saites validācijas tests), typecheck/build tīri.
- Versija **0.13.69** — virsrakstjoslā jābūt **0.13.69**.

**Simt astotā kārta (ligzdu atjaunošana neatkarīgi no izvēlētās komandas; izturīga mutes saskaņošana):**
- **“Nekas nav izveidots” īstais cēlonis**: logs lasīja saglabāto apstrādi no *pašreizējās atlases*, nevis no detaļas, uz kuru komanda attiecas. Ja atlase vēl nebija pārslēgta (vai bija atzīmēta skice), logs atvērās ar noklusējumiem — ligzdas atzīme izslēgta, malas neatzīmētas — un `Piemērot` pārbūvēja detaļu **bez ligzdām**. Tagad komanda pieraksta savu mērķi (`solidTarget`), un logs vienmēr rāda šīs detaļas saglabāto apstrādi.
- **Noapaļot ↔ Šķautņot**: pārslēdzot komandu, atzīmētās malas, to izmēri un skrūves galviņas ligzda tagad paliek (mainās tikai tips).
- **Ligzdu saskaņošana**: viena neatrasta mute vairs neizmet visu detaļu uz Būla ceļu (tas sakrāva 130 tūkst. virsotņu un saplēsa ārējo malu). Tagad tiek izlaista tikai tā viena mute, pārējās tiek izgrieztas ģeometriski; pielaide paplašināta (0,5×rādiuss / 1,5 mm).
- **Bojāta tīkla pašatveseļošanās**: ja saglabātajā tīklā ir deģenerēti trijstūri, `Piemērot` to pārbūvē no pamata pat tad, ja iestatījumi nemainījās (būves numurs palielināts).
- **Pārbaudes**: `npm test` — **145/145**, typecheck/build tīri. Uz tava faila pārlūkā: logs atjauno **2 malas + 16 ligzdu rindas + atzīmi**, `Piemērot` pārbūvē **138 768 → 30 918 virsotnes** (tīrs tīkls, bez Būla atkritumiem), mala paliek gluda.
- Versija **0.13.41**.

**Simt septītā kārta (ligzdas dziļums skices mērogā; saskaras ligzdas = caurejošs caurums):**
- **Īstais “izmēri neatbilst” cēlonis**: ligzdas dziļums tika reizināts ar `unit` (skices daļai **1/25**), tāpēc 6,7 mm ligzda kļuva **0,27 mm** dziļa — tāpēc izskatījās kā plāns gredzens, nevis ligzda. Tagad dziļums tiek ņemts tieši milimetros (ligzda tiek būvēta uz milimetru kopijas).
- **Saskaras ligzdas**: ja abu pušu ligzdu dibeni saskaras (6,7 + 6,7 uz 10 mm plates), tās tiek izgrieztas kā **viens caurejošs Ø16 caurums** tieši tādā dziļumā, kā ievadīts, un vecā urbuma siena starp dibeniem tiek izņemta (tas bija “gredzens cauruma vidū”).
- **Vienpusēja ligzda** atstāj vismaz 0,2 mm materiāla zem dibena.
- **Pārbaudes**: `npm test` — **145/145**, typecheck/build tīri. Jauni testi: skices mērogā (1/25) counterbore 3 mm → dibens precīzi 7 mm; 6,7 + 6,7 uz 10 mm plates → stars iet cauri (0 trāpījumi), `boundary 0`.
- Versija **0.13.40**.

**Simt sestā kārta (pretējo ligzdu dziļuma ierobežojums un Ø norāde):**
- **“Iegremdējumi un diametrs neatbilst”**: tavā failā bija `holeRimDepth: 6.7` — divi 6,7 mm dziļi ligzdas no abām pusēm **izgriež cauri** 10 mm platei, to dibeni satiekas un caurumā paliek gredzens. Tagad, ja ligzda ir abās pusēs, dziļums tiek ierobežots līdz **45 % no sienas** (10 mm platei — 4,5 mm katrā pusē, starp dibeniem paliek 1 mm); vienpusējai ligzdai paliek līdz 80 %.
- **Ø norāde lodziņā**: lauks ir rādiuss, bet galviņas pārdod pēc diametra — tagad blakus redzams `mm · Ø16.0`, tāpēc “8” vairs neizskatās pēc Ø8.
- **Pārbaudes**: `npm test` — **144/144**, typecheck/build tīri. Jauns tests: 6,7 mm dziļas ligzdas abās pusēs → 4,5 mm, dibeni 5,5 / 4,5 mm, `boundary 0`.
- Versija **0.13.39**.

**Simt piektā kārta (Piemērot pārbūvē no pamata arī tad, ja atlase notīrīta):**
- **“Nekas nav izveidots” cēlonis**: ja logā bija notīrīta malu atlase (vai tā neatjaunojās), `Piemērot` grieza ligzdas **jau apstrādātajā** tīklā (`target.geometry`), nevis pamatā. Mute jau bija ligzdas platumā, tāpēc `clampSeatRequests` to izlaida un rezultāts bija vecais, sabojātais tīkls — izskatījās, ka nekas nav izveidots.
- **Tagad**: ja detaļai jau ir saglabāta malu apstrāde, `Piemērot` atjauno tās malas, pārbūvē visu no `edgeFeature.base` (ligzdas + fillets) un saglabā jauno `build` numuru. Ja apstrādes nav, ligzdas tiek grieztas tīrajā pamatā. Pārbaudīts pārlūkā ar tavu `.symcad`: notīru atlasi → Piemērot → **115 101 → 35 796 virsotnes**, ligzdas un noapaļotā mala vietā.
- **Pārbaudes**: `npm test` — **143/143**, typecheck/build tīri.
- Versija **0.13.38**.

**Simt ceturtā kārta (plakanā iegremdējuma (counterbore) ģeometrija):**
- **“Iegremdējums” vairs nav Būla ceļš**: tava saglabātā detaļa bija ar `holeRimType: 'counterbore'` (plakans dibens, r=8, dziļums 3), un šis ceļš gāja pa CSG — tāpēc 115 101 virsotne, redzami gredzeni ap caurumiem un sabojāta ģeometrija. Tagad arī plakanais iegremdējums tiek būvēts ģeometriski: seja tiek pārbūvēta ar caurumu līdz galviņas rādiusam, urbums tiek nolaists par dziļumu, un starp tiem tiek iezipta **cilindra siena + plakans gredzens (dibens)** — bez Būla.
- **Viens kods abiem veidiem**: `seatHoleRims` tagad ņem `type` — konuss (90°) vai cilindrs ar dibenu; normāles katram segmentam tiek orientētas pēc tā lomas (konuss: uz augšu + pret asi, siena: pret asi, dibens: uz augšu/leju).
- **Ierobežojumi plakanajam**: rādiuss nedrīkst pārklāties ar blakus caurumu (tāpat kā konusam), un dziļums nedrīkst pārsniegt 80 % no sienas, lai paliek dibens.
- **Saglabāšana pārbaudīta**: jauns tests saglabā dokumentu ar plakano iegremdējumu (`meshToSaved` → `savedToMesh`) un pēc atvēršanas pārbauda, ka dibens joprojām ir 7 mm / 3 mm un `holeRimType` paliek `counterbore`. Iegremdējums dokumentā tiek saglabāts kopā ar ģeometriju, tipu, rādiusu, dziļumu un katras mutes rādiusu.
- **Pārbaudes**: `npm test` — **143/143**, typecheck/build tīri. Jauns tests: 8 caurumi, plakans iegremdējums r=8, dziļums 3, abas puses → dibens 7 mm / 3 mm, siena līdz r=8, seja 10 mm / 0 mm, `boundary 0`. Uz tava diska: 115 101 → **11 932 trijstūri** (35 796 virsotnes) ar tīru noapaļotu malu.
- Versija **0.13.37**.

**Simt trešā kārta (iekšējās malas atsevišķi no ārējām):**
- **Iekšējās un ārējās malas tagad ir neatkarīgas**: dobta ķermeņa analītiskais lofts tagad ņem **divus** rādiusus — ārējo un dobuma. Ja atzīmē tikai iekšējās malas (“Iekšējās malas · 8”), dobums tiek noapaļots un ārpuse paliek asa; ja tikai ārējās, otrādi. Iepriekš jebkurš atsevišķs malu komplekts gāja pa Būla ceļu, kas uz 6 mm sienas dobuma malām atstāja **322 atvērtas malas** un nekādu redzamu noapaļojumu — tāpēc “iekšējās augšējās malas nevarēju noapaļot”.
- **Dobuma augšējā loka paraugi**: atvērtai kastei dobuma augšējā pāreja netika sadalīta pa augstumiem, tāpēc pat pareizais loks izplūda kā viena 45° plakne. Tagad loks tiek paraugots arī pie augšas — 0,5 mm zem virsmas siena ir `34 − (3 − √(9 − 2,5²)) = 32,66` mm (īsts loks), nevis 31,5 (šķautne).
- **Malas klasificē pēc šķērsass**: iekšējā augšējā mala atrodas uz augšējās plaknes, tāpēc “dziļums no bbox virsmas” to uzskatīja par ārējo. Tagad skatās abas **perpendikulārās** asis — iekšējā mala atšķiras ar sienas biezumu vismaz vienā no tām.
- **Pārbaudes**: `npm test` — **141/141**, typecheck/build tīri. `tests/box-shell.test.ts` papildināts ar diviem testiem: tikai iekšējās malas (ārpuse paliek 40 mm asa, dobuma loks 32,66 mm) un tikai ārējās (ārējais loks 38,66 mm, dobums ass 34 mm); abi ūdensnecaurlaidīgi.
- Versija **0.13.36**.

**Simt otrā kārta (konusa normāles, apaļas detaļas kontūra un īsts noapaļojums kastē):**
- **Iegremdējuma konuss bija “iekšpuses uz āru”**: `seatHoleRims` konusa joslu orientēja pēc *ārējā* virziena, bet iegremdējums ir koniska kabata — tās virsma skatās **uz augšu un pret cauruma asi**. Tāpēc visi konusa trijstūri bija ar otrādi vērstām normālēm: ģeometrija bija pareiza (45° leņķis abās pusēs), bet ēnojums izskatījās kā uzcelts gredzens ap caurumu. Tagad orientāciju nosaka pareizais virziens (`−r̂ + ŷ` augšai, `−r̂ − ŷ` apakšai). Pārbaude uz tavas detaļas: **336/336 konusa trijstūri pareizi**.
- **Apaļai detaļai ārējā kontūra netika noapaļota**: `seatRim` izslēdza no filleta *jebkuru* slēgtu loku ar ≥6 punktiem, tāpēc diska ārējā mala (72 punkti) tika izmesta līdz ar caurumu malām — disks palika ass. Tagad izslēdz tikai **cauruma lieluma** lokus (rādiuss ≤ 1,6× lielākais ligzdas rādiuss). Pārbaudīts ar tavu `.bak2` disku: 8 caurumi ar iegremdējumu **+ noapaļota ārējā mala** (8860 trijstūri, `boundary 0`).
- **Dobtas kastes “noapaļojums” bija 45° šķautne**: `ringAt` profils auga lineāri (`min(r, dziļums)`), tāpēc fillet vietā bija plakana 45° josla — tāpēc “nav pareizs rādiuss”. Tagad profils ir īsts ceturtdaļaploksnes loks `√(r² − (r − dziļums)²)`. Pārbaude: kastes dobuma stūrī 1 mm virs grīdas siena ir 0,764 mm iekšā (loks), nevis 1 mm (šķautne); ārējā siena paliek 40 mm.
- **Malu saraksts vairs nepaslēpjas, kad ieslēgta ligzda**: iepriekš ar “Arī iegremdēt cauruma malu” atzīmēto sarakstu vajadzēja atvērt ar atsevišķu pogu “Rādīt malas (0)”, tāpēc šķita, ka nevar atzīmēt neko. Tagad saraksts un pogas “Iekšējās malas · N” / “Ārējās malas · N” / “Visas malas · N” ir redzamas vienmēr.
- **Vecā detaļa pārbūvējas pati**: dokumentā tagad tiek saglabāts `edgeFeature.build` (būves numurs). Ja detaļa ir no vecākas būves, “Piemērot” to pārbūvē no jauna, nevis ziņo “nav izmaiņu” — citādi iepriekšējā, bojātā ģeometrija paliktu detaļā uz visiem laikiem.
- **Pārbaudes**: `npm test` — **139/139**, typecheck/build tīri. Jauni testi: `tests/disc-seat.test.ts` (disks Ø80, 8 caurumi uz Ø48 apli: 45° konuss abās pusēs visiem 8, konusa normāles, kontūras noapaļojums) un `tests/box-shell.test.ts` papildināts ar loka profilu. Pārlūka pārbaude uz taviem failiem: disks 17 076 → **26 580 virsotnes** ar noapaļotu malu un tīriem iegremdējumiem; kaste — 24 malas, 8 iekšējās atzīmējas dzeltenā, fillets ar īstu loku.
- Versija **0.13.35**.

**Simt pirmā kārta (konusiegremdējuma krāteru novēršana; visas iekšējās malas ar vienu klikšķi):**
- **Krāteru cēlonis**: 90° konusiegremdējums ir 45° konuss, tāpēc dziļums ir rādiusa starpība. 10 mm platē 9 mm galvas rādiuss nozīmē **5 mm dziļu konusu katrā pusē** — abi konusi saskaras vidū, virsmas pārbūve pārlocās un detaļa iznāca ar krāteriem, adatām un caurumiem, kas izskatījās aizsegtī. Tagad `clampSeatRequests` pirms griešanas nospriego dziļumu līdz **45 % no sienas biezuma** uz vienu pusi un novērš arī blakus esošu ligzdu pārklāšanos (aplis var pieskarties, nevis krustoties). Pieprasītais rādiuss, kas neietilpst materiālā, tiek nogriezts līdz lielākajam, kas tajā ietilpst.
- **Otrs Piemērot vairs nepalielina ligzdu**: `relieveDetectedHoles` tagad atpazīst muti, kas jau ir tikpat plata kā pieprasītais galvas rādiuss (iepriekš tā katru reizi auga par 1,3× un pēc divām reizēm izskatījās kā krāteris), un atstāj detaļu nemainītu.
- **CSG rezerves ceļš griež tos pašus skaitļus**: ja tiešā ligzda tomēr neizdodas, Būla ceļš izmanto jau nospriegotos ligzdas izmērus, nevis sākotnējos.
- **Iekšējās malas ar vienu klikšķi**: malu sarakstā tagad ir pogas **“Ārējās · N”** un **“Iekšējās · N”** (līdzās “Visas malas · N”), tāpēc dobta ķermeņa visus iekšējos stūrus var atzīmēt dzeltenā ar vienu klikšķi, arī tad, ja tos aizsedz ārējās sienas. 8 valodās (`solid_edges_inner_all`, `solid_edges_outer_all`).
- **Rādiuss, nevis diametrs**: ligzdas rindas ievadlaukam tagad priekšā ir **`r`** un paskaidrojums (tooltip “Skrūves galviņas ligzdas rādiuss”), lai Ø vietā neierakstītu diametru — tas bija otrs krāteru iemesls (8 mm vietā 16 mm plata ligzda).
- **Pārbaudes**: `npm test` — **135/135**, typecheck/build tīri; pārlūka E2E `hole-rim-per-hole-check.mjs` — **7/7** (katram caurumam savs rādiuss 2/3/3/3), `probe-inner-edges.mjs` — dobta kaste: **24 malas, 8 iekšējās**, poga “Iekšējās malas · 8” atzīmē tās visas dzeltenā, “Visas malas · 24” atzīmē visas, Piemērot dod 5784 virsotnes (analītiskais fillets). Jauns tests: 8 caurumi ar 12 mm galvas rādiusu 10 mm platē tiek nospriegoti līdz 8,5 mm, ligzda paliek ūdensnecaurlaidīga (`degenerate 0`, `boundary 0`) un virsma aiz konusa paliek plakana.
- Versija **0.13.34**.

**Simtā kārta (dobta kaste ar visām 24 malām; iegremdējumi paliek pēc noapaļošanas):**
- **Dobtā kaste tagad ir analītisks lofts**: `three-bvh-csg` ar sienas biezumu, kas vienāds ar noapaļojuma rādiusu, atstāja simtiem atvērtu malu — tāpēc iekšējās malas nevarēja ne atzīmēt, ne noapaļot, un STL atpakaļ lasījās kā bojāta detaļa. Tagad `loftedShellGeometry` būvē ārējo un iekšējo kontūru pa augstumu un sašuj tās caur augšējo gredzenu: rezultāts ir **ūdensnecaurlaidīgs pēc uzbūves**, bez Būla operācijas.
- **Visas 24 malas ir atlasāmas**: 12 ārējās + 12 iekšējās (atvērtai kastei 8 iekšējās + 4 augšējās malas). Fillets/šķautne visām 24 malām arī tiek būvēta analītiski (`exactShellBox`), tāpēc stūros nav adatu, un ārējie izmēri paliek 80 × 20 × 60.
- **“Visas malas” poga** (līdzās “Notīrīt”) atzīmē visas atrastās malas vienā klikšķī — 8 valodās (`solid_edges_all`).
- **Iegremdējumi pēc malu apstrādes**: plakanās virsmas tagad tiek pārtriangulētas ar pārvietoto loku **pirms** pārējiem trīsstūriem, tāpēc malas Būla operācija vairs nevar pārklāt iegremdējuma muti. Testā pēc filleta visiem 8 caurumiem abās pusēs r=5 → 9 mm / 1 mm, `cappedSeats` atgriež **tukšu sarakstu**, un STL aplis atpakaļ dod **0 atvērtu malu**.
- **Pārbaudes**: `npm test` — **134/134**, typecheck/build tīri. Jauni testi: `tests/box-shell.test.ts` (dobta kaste 24 malas, tilpums 40 056 mm³, fillet/šķautne bez atvērtām malām, arī 1/25 skices mērogā) un `tests/hole-seat.test.ts` (8 iegremdējumi → fillets → STL aplis).
- Versija **0.13.33**.

**Deviņdesmit devītā kārta (bojāta STL eksporta novēršana; ģeometriskas ligzdas):**
- **Bojātā STL cēlonis**: `three-bvh-csg` izgriež trīsstūri tieši tur, kur tas saskaras ar otru ķermeni, bet **otrā pusē trīsstūri nesadala**. Rezultāts renderējas pareizi un tilpums ir pareizs, bet maliņas nesakrīt (T-krustojumi) un gar griezuma līnijām paliek sīkas plaisas. STL lasītājs savieno virsotnes pēc pozīcijas, tāpēc redz **tūkstošiem atvērtu malu** un ziņo par bojātu detaļu. Vecajā eksportā bija 31 418 atvērtas malas un 5 129 deģenerēti trīsstūri.
- **Ģeometriska ligzda bez CSG**: 90° iegremdējums tagad tiek uzbūvēts tieši — plaknē tiek pārbūvēta ** visa virsma** ar caurumu paplašinātu līdz galviņas rādiusam, urbuma siena tiek nolaista par ligzdas dziļumu un abas tiek savienotas ar konusu. Nav Būla griezuma, nav plaisu. Astoņi caurumi abās pusēs: **4 928 trīsstūri, 4 atvērtas malas** (iepriekš 29 301 trīsstūris, 33 480 atvērtas malas).
- **Katra cauruma savs rādiuss**: galviņas rādiuss tiek ņemts no katras rindas; dziļums 90° ligzdai izriet no rādiusa starpības (`headRadius − boreRadius`), tāpēc ligzda vienmēr ir īsts 45° konuss. Pārbaudīti 8 dažādi rādiusi (5.4–7.0 mm) — visi dziļumi sakrīt ar paredzēto.
- **Ligzdas pirms malu noapaļošanas**: ligzdas tagad tiek grieztas uz tīrās pamatģeometrijas, un tikai pēc tam tiek noapaļotas/sķautņotas izvēlētās malas. Pretējā secībā ligzdu būvētājs strādāja uz Būla fillet rezultātu (T-krustojumu tīklu), un daži caurumi atkal palika aizsegt. Ja malu Būla griezums tomēr pārklāj kādu ligzdu, **tikai tas viens caurums** tiek pārgriezts ar konusu un pēc tam sametināts; pārējā detaļa netiek aiztikta.
- **Griezēja šuve**: konusa triangulācijas šuve sākas uz +X ass; urbums, kas arī sadalīts X=0 plaknē (spoguļota skice), sakrita ar to, un CSG **pazuda veselu griezumu** vienam caurumam. Griezējs tagad tiek pagriezts par pusi segmenta, tāpēc visi 8 caurumi tiek izgriezti vienmēr.
- **Eksporta remonts**: pirms STL/OBJ/PLY/GLB rakstīšanas tīkls tiek sametināts **pēc pozīcijas** (nevis pēc normālēm), izmestas dublētās/deģenerētās virsotnes, T-krustojumi tiek sadalīti un atlikušās sīkās plaisas aizpildītas. Jau noslēgts vai gandrīz noslēgts tīkls (mazāk par 0,5 % atvērtu malu) netiek aiztikts. Pārbaude: kubs mīnus cilindrs 474 → **0** atvērtu malu.
- **Rezultāts uz lietotāja detaļas**: tikai ligzdas — 4 928 trīsstūri, 4 atvērtas malas (0,05 %); kopā ar ārējo fillet — visi 8 caurumi abās pusēs pareizi, ap 100 atvērtu malu no ap 50 000 (0,2 %) un bez garām adatām (garākā mala 51 mm, kas ir normāls plakanas virsmas trīsstūris). Iepriekš: 31 418 atvērtas malas, 5 129 deģenerēti trīsstūri un adatas. Pārbaudīts ar STL eksportu un atpakaļ importu.
- **Pārbaudes**: `npm test` zaļš; typecheck/build tīri; jauns tests `tests/hole-seat.test.ts` pārbauda 8 caurumus, abas puses, dažādus rādiusus un ūdensnecaurlaidību.
- Versija **0.13.27**.

**Deviņdesmit astotā kārta (augšas krāteru novēršana; apakša paliek ar ligzdām):**
- **Augšas krāteru cēlonis novērsts**: parastais augšas CSG uz skices urbuma sienas izgrieza veselu kolonnu un atstāja **platu, neregulāru krāteri**. Tagad augša tiek griezta, **apgriežot detaļu otrādi** un izmantojot apakšas CSG ceļu (tas uz šīs ģeometrijas strādā tīri), pēc tam apgriežot atpakaļ. Rezultāts ir tīrs 90° konuss visiem 8 caurumiem.
- **Apakšas ceļš**: apakšējās ligzdas tiek grieztas ar to pašu CSG ceļu bez apgriešanas. Apakšējā skatā redzamas visas 8.
- **Abas puses**: vispirms apakša, tad augša ar apgriešanu; abas puses vienā Piemērot, bez krāteriem un bez atkarības no tiešās malu pārbūves.
- **Malu atlase**: apakšējās caurumu malas joprojām ir sarakstā kā `Ø8 @ (x, z) · Apakšpuse`, ar pogām **“Augšpuse · 8”**, **“Apakšpuse · 8”**, **“Notīrīt”**; puse tiek atzīmēta dzeltenā un kamera pagriežas uz to.
- **Fillet filtrs pa pusēm**: ja ligzda ir tikai augšpusē, apakšējās malas paliek atlasāmas un filletējamas katra ar savu rādiusu; “Abas puses” izslēdz abas, jo abas saņem ligzdu.
- **Pārbaudes**: `npm test` **126/126**; typecheck/build tīri; staru tests ar apgriešanu: visiem 8 caurumiem augšā r=5 → 9 mm, apakšā r=5 → 1 mm; E2E ar `Jauna detaļa.symcad` — 8+8 ligzdas.
- Versija **0.13.26**.

**Deviņdesmit septītā kārta (apakšējo caurumu malu atlase un ligzdas abās pusēs):**
- **Apakšējās malas tagad var atzīmēt ar dzeltenu**: malu sarakstā katra cauruma mala tiek parādīta kā `Ø8 @ (x, z)` ar skaidru pusi — **Augšpuse** vai **Apakšpuse**. Virs saraksta ir pogas **“Augšpuse · 8”**, **“Apakšpuse · 8”** un **“Notīrīt”**. Nospiežot pusi, tā tiek atzīmēta un kamera automātiski pagriežas uz šo pusi, tāpēc dzeltenās malas ir redzamas arī apakšā.
- **Katrai malai savs rādiuss**: atlasīto malu sarakstā zemāk parādās katrai cauruma malai sava rinda ar `Ø8 @ (x, z)` un mm ievadlauku; astoņām apakšējām malām var ierakstīt astoņus dažādus rādiusus.
- **Fillet filtrs pa pusēm**: kad ieslēgta ligzda tikai augšpusē, no fillet tiek izslēgtas tikai **augšējās** caurumu malas. Apakšējās paliek atlasāmas un noapaļojamas/šķautņojamas katru ar savu rādiusu. Izvēloties “Abas puses”, tiek izslēgtas abas (jo abas saņem ligzdu).
- **Drošības piespēle abām pusēm**: pēc tiešajiem 45° ligzdas griezumiem gan apakšas, gan augšas ligzdas tiek vēlreiz pārbaudītas ar CSG griezēju. Labajām malām tas ir idempotents; divām spoguļotajām malām, kuras tiešā pārbūve nepaņēma, tas izgriež ligzdu. Apakšējā skatā tagad redzamas visas 8 ligzdas.
- **Pārbaudes**: `npm test` **124/124**; `typecheck` tīrs; `build` veiksmīgs; E2E ar `Jauna detaļa.symcad` — 8 augšas + 8 apakšas kartiņas, abas puses 59 904 virsotnes, apakšējā skatā 8 ligzdas. Malu saraksts rāda 9 apakšējās malas (8 caurumi + ārējā) un pogas “Augšpuse · 8”, “Apakšpuse · 8”, “Notīrīt”.
- Versija **0.13.25**.

**Deviņdesmit sestā kārta (abas puses tiešām abās pusēs — tiešs 45° ligzdas griezējs):**
- **Sakne atrasta**: “Abas puses” formāli izsauca divus CSG griezumus, bet uz skices detaļas urbuma siena sastāv no gariem trijstūriem no augšas līdz apakšai. Konusa CSG atstāja neskartu tikai konusa ārējo daļu, bet iekšējo sienu izgrieza līdz pat apakšai — tāpēc apakšā izskatījās, ka nekas nav izgriezts. Diagnostika ar stariem rādīja: augšā r=5 mm → nav virsmas, apakšā r=5 → 0; tikai r=5,5–6 palika materiāls.
- **Risinājums**: 90° iegremdējums tagad tiek veidots kā **tiešs 45° cauruma malas šķautnes griezums**, nevis konusa CSG. Tiek izmantota tā pati apaļo malu pārbūve, kas jau strādāja filletiem: augšas/apakšas plaknes rims tiek pārbīdīts par `(ligzdas rādiuss − urbuma rādiuss)`, urbuma siena — par to pašu, un starp tiem tiek iebūvēta koniska josla. Rezultāts ir ūdensnecaurlaidīgs abās pusēs.
- **Sadalītās caurumu malas**: atvērtās malu ķēdes (72 punkti, iztrūkst viens segments) tagad tiek sakārtotas pēc leņķa un aizvērtas par ciklu, ja lielākā atstarpe < 0,6 rad. Tā visas 16 malas (8 augšā + 8 apakšā) iet pa tiešo ceļu; vairs nav lēna CSG fallback uz 4 ķēdēm.
- **Ātrums**: ar tiešo ceļu Piemērot abām pusēm aizņem ~2 s, nevis 18 s; virsotņu skaits 23 400 (nevis 87 009 ar CSG).
- **Jauna poga “Apakša XZ”**: Cietvielu cilnē pie skatiem tagad ir arī apakšējais skats, lai uzreiz redzētu apakšējās ligzdas. Skats centrējas uz detaļu un ietilpina to kadrā.
- **Pārbaudes**: 16 malu tiešais šķautnes tests uz `Jauna detaļa.symcad` — 0 NaN virsotņu, bbox 3,2×0,4×3,2; stars r=4,5 → augša 8,5 mm / apakša 1,5 mm; r=5 → 9 / 1 mm. E2E: augšpuse 19 944 virsotnes, apakšpuse 19 944, abas puses 23 400; apakšējā skata ekrānuzņēmumā redzami 8 ligzdu konusi. Skatīt `docs/screenshots/135-relief-abas-puses-apaksa.png`.
- **Pogu audits pēc jaunās pogas**: **128 unikālās** komandas, **144 instances**, 131 OK, 13 apzināti izlaistas (native/dzēšana), **0 “drīzumā”, 0 iesprūdušu**; `npm test` **124/124**.
- Versija **0.13.24**.

**Deviņdesmit piektā kārta (skrūves ligzdas uzreiz no augšas un apakšas):**
- **Trešā izvēle “Abas puses”**: `Ligzdas puse` tagad ir **Augšpuse / Apakšpuse / Abas puses**. Izvēloties abas, vienā Piemērot tiek izgrieztas ligzdas **gan augšējā, gan apakšējā plaknē** — nav jāpielieto divas reizes.
- **Droša griešana abās pusēs**: katra puse tiek sagatavota kā atsevišķa griezēju grupa un izgriezta secīgi. Plānās detaļās augšas un apakšas ligzdas var saskarties materiālā; vienā sapludinātā griezējā tas radītu sevi krustojošu, nemanifold ģeometriju. Arī glabātajiem caurumiem (`HoleSpec`) katrs caurums tiek dublēts ar `from: 'top'` un `from: 'bottom'`; detaļu veidotāja vienam caurumam abas puses tiek grieztas secīgi.
- **Malu filtrs abām pusēm**: kad ligzda ir ieslēgta, no fillet tiek izslēgtas gan augšējās, gan apakšējās caurumu malu šķautnes, tāpēc neveidojas krāteris ne no vienas puses.
- **16 rādiusu kartiņas**: izvēloties “Abas puses”, rādiusu sadaļā parādās **divas grupas** — `AUGŠPUSE · 8` un `APAKŠPUSE · 8`, katrā savas 8 kartiņas ar numuru, `Ø8 @ (x, z)` un mm ievadlauku. Katrai pusei rādiusu var mainīt atsevišķi; kopējais lauks “Skrūves galviņas ligzdas rādiuss” joprojām aizpilda visas redzamās kartiņas. Grupām nav iekšējās ritjoslas, un pēc ieslēgšanas sadaļa automātiski tiek parādīta. Kartiņas saīsinātas līdz 50 px, tāpēc **visas 16** ietilpst vienā dialogā (`rimClient 543 ≤ bodyClient 594`).
- **Saglabāšana**: `holeRimSide: 'both'` saglabājas `edgeFeature` un `.symcad` failā; vecajiem failiem noklusējums paliek augšpuse.
- **Unit testi**: jauns tests `relieveHoleRims` ar diviem pieprasījumiem (`from: 'top'` un `from: 'bottom'`) — augšā r=5 → 9 mm, apakšā r=5 → −9 mm, ārpus ligzdas abas plaknes paliek 10/−10 mm. `symcad-document-roundtrip` pārbauda `holeRimSide: 'both'` saglabāšanu. Kopā `npm test` **124/124**.
- **E2E abas puses** (`probe-relief-look.mjs`): “Abas puses” rāda **16 kartiņas** (8+8), visas vērtības `6`; Piemērot uzbūvē **75 081 virsotni** (salīdzinājumā ar 45 255 tikai augšai un 45 099 tikai apakšai). Skatīt `docs/screenshots/134-relief-rim-rows-both.png`.
- Versija **0.13.23**.

**Deviņdesmit ceturtā kārta (skrūves ligzda no apakšas; visi 8 rādiusi redzami uzreiz):**
- **Ligzdas puse: Augšpuse / Apakšpuse**: `Noapaļot un Sķautņot` dialogā tagad izvēlas, no kuras detaļas puses tiek griezta skrūves galviņas ligzda. Caurumu mutes tiek meklētas attiecīgi augšējā vai apakšējā plaknē (iepriekš tikai augšā), un 90° konuss vai cilindriskā ligzda tiek griezta no izvēlētās puses.
- **Apakšējās caurumu malas tiek izslēgtas no fillet**: kad ieslēgta ligzda no apakšas, apakšējās (un augšējās) caurumu malu šķautnes vairs netiek vispirms noapaļotas — citādi atkal veidojas krāteris. Ārējās malas paliek parastais noapaļojums.
- **Katram caurumam sava rādiusa karte**: `IEGREMDEJUMA RĀDIUSS KATRAI` tagad ir **kartiņu režģis** ar kārtas numuru, cauruma izmēru/koordinātēm (`Ø8 @ (18.4, -18.4)`) un lielāku mm ievadlauku. Kartiņas numurētas vienādi abās pusēs — pulksteņrādītāja virzienā no +X ass. Visi **8** (vai vairāk) rādiusi ir redzami uzreiz, bez iekšējās ritjoslas; 168 px ierobežojums noņemts.
- **Malu saraksts tiek sakļauts**: kad ligzda ir ieslēgta, garā “Apstrādājamās malas” lapa un katrai malai atsevišķie izmēri tiek paslēpti aiz pogas **“Rādīt malas (10)”**, lai visa ligzdas sadaļa ar 8 kartiņām ietilptu dialogā bez ritināšanas. Poga ļauj jebkurā brīdī atvērt malu sarakstu un mainīt ārējo noapaļojumu.
- **Saglabāšana**: `holeRimSide` tagad tiek saglabāts `edgeFeature` un `.symcad` failā; vecajiem failiem noklusējums ir augšpuse.
- **E2E ar lietotāja failu** (`probe-relief-look.mjs`): atvērts `Jauna detaļa.symcad`, ieslēgta ligzda. Augšpuse: **8 rādiusi**, visi `6`; Apakšpuse: **8 rādiusi**, visi `6`; visi 8 kartiņu uzraksti redzami pilnībā (`Ø8 @ (-18.4, 18.4)` u.t.t.); `rimScroll == rimClient` (305 px) — pašai rādiusu sadaļai nav iekšējās ritjoslas, un tā automātiski tiek parādīta, ieslēdzot ligzdu. Augšas Piemērot → 45 255 virsotnes; atkārtoti atvērts, pārslēgts uz apakšu un Piemērot → **45 099 virsotnes** (ligzda faktiski izgriezta no apakšas). Skatīt `docs/screenshots/132-relief-rim-rows-top.png` un `133-relief-rim-rows-bottom.png`.
- **Unit testi**: `rim-seat.test.ts` papildināts ar apakšējo staru testu — 90° siena no apakšas iet caur (r=4,5 → −8,5; r=5 → −9; r=5,5 → −9,5; r=6,5 → −10) un augšpuse paliek neskarta; atsevišķs tests `holeRimSide: 'bottom'` vienam caurumam. Kopā `npm test` **123/123** (35 faili).
- Versija **0.13.22**.

**Deviņdesmit trešā kārta (AI kļūdu labojumi un pilns pogu/iestatījumu audits):**
- **AI taimauts vairs neizskatās kā “Pārtraukts”**: kad beidzas atbildes laiks, pieprasījums tagad beidzas ar kļūdu **“MI pieprasījums pārsniedza laika limitu…”**, nevis ar lietotāja apturēšanas ziņu. Poga **Pārtraukt** joprojām rāda “Pieprasījums pārtraukts”.
- **Stop poga vairs nezaudē kontroli**: katram AI pieprasījumam ir savs `AbortController`; iepriekš ātrs otrs pieprasījums varēja notīrīt jauno kontrolieri, un Stop vairs neapturēja neko.
- **OpenAI-saderīgu atbilžu masīvi**: `message.content` tagad var būt tekstu daļu masīvs (`[{type:'text',text:'…'}]`), nevis tikai string; agrāk šāda atbilde avarēja ar “replace is not a function”.
- **Rasējuma analīze bez attēla vairs nav nosūtāma**: vision režīmā poga **Ģenerēt** ir aktīva tikai pēc rasējuma pievienošanas (iepriekš teksts vien ļāva nosūtīt tukšu attēla pieprasījumu).
- **Lieli rasējumi tiek samazināti**: pirms base64 attēls tiek samazināts līdz **1800 px** garākajai malai (PNG line art paliek PNG, fotogrāfijas → JPEG 90 %). 3000×2000 tests tagad aiziet kā 1800×1200, tāpēc provideri nenoraida milzīgu attēlu.
- **Tulkojumi AI kļūdām**: iestatījumu statuss un paziņojums vairs neparāda neapstrādātas atslēgas (`ai.invalidResponse`, `ai.timeout`); tās tiek tulkotas. Savienojuma tests lieto **32 tokenus** un `stream:false`, jo daži gateway nepieņem 8 tokenu minimumu.
- **Savietojamība ar gateway**: ja serveris noraida `stream_options` ar HTTP 400/422, pieprasījums tiek automātiski atkārtots **bez** šī lauka, tāpēc straumēšana nesabrūk vecākos Ollama/LiteLLM variantos.
- **Ctrl+Enter** AI ievadlaukā palaiž ģenerēšanu; parastais Enter joprojām liek jaunu rindu.
- **Pilns pogu audits pārlūkā** (`probe-all-buttons.mjs`): sasniegtas visas **127 unikālās** lentas komandas, noklikšķinātas **143 instanču** visās 8 cilnēs — **130 OK, 0 “drīzumā”, 0 iesprūdušu modāļu, 0 renderētāja kļūdu**. 13 instances (11 unikālas) apzināti izlaistas: native failu dialogi un dzēšana; tās pārklāj atsevišķi testi (STL eksports 8/8, pilnais `run.mjs` 13/13).
- **Pilns iestatījumu audits** (`probe-settings-audit.mjs`): 11 sadaļas, **27 slēdži**, **8 izvēlnes**, **16 skaitļu lauki** un **5 slīdņi** pārslēgti un atgriezti; 22 drošas komandas; **0 kļūdu**, nav neapstrādātu tulkojumu.
- **AI e2e audits** (`probe-ai-pattern.mjs`) **ALL OK**: 401 kļūda, taimauts (nevis “pārtraukts”), vision bez attēla bloķēts, 3000×2000 → 1800×1200 samazinājums, kā arī iepriekšējie rakstu/AI/HUD/tokenu testi.
- **Unit testi**: `npm test` **117/117** (34 faili), tostarp jauni `tests/ai-client.test.ts` (masīva atbilde, taimauts, `stream_options` atkārtotais pieprasījums) un `tests/ai-job-store.test.ts` (Stop aptur pieprasījumu un stāvoklis kļūst `aborted`).
- Versija **0.13.21**.

**Deviņdesmit otrā kārta (caurumu malas krātera vietā — īsts skrūves galviņas iegremdējums; vienmērīgs lielo apļu noapaļojums):**
- **“Arī iegremdēt cauruma malu” vairs neveido krāteri**: ja šī izvēle ir ieslēgta, atlasītās caurumu malu šķautnes vairs netiek vispirms noapaļotas ar fillet rādiusu (iepriekš 3 mm noapaļojums + konuss = plata bļoda ap katru caurumu). Caurumu malas apstrādā tikai skrūves galviņas ligzdas griezējs, bet ārējās malas paliek parastais noapaļojums/šķautne.
- **Divu veidu ligzdas**: dialogā tagad izvēlas **Konusiegremdējums 90°** (plakangalvas skrūvei; dziļums automātiski = ligzdas rādiuss − cauruma rādiuss) vai **Cilindrisks iegremdējums** (ligzdas galviņai) ar atsevišķu **ligzdas dziļumu** mm. Rādiuss paliek katram caurumam atsevišķi.
- **Ģeometrija pārbūvēta**: vecais pilnais konuss ar smaili divreiz dziļāk par virsmu aizstāts ar īsu nošķeltu konusu (frustumu) ar 64 segmentiem un nelielu pagarinājumu tukšajā urbumā. 90° siena tagad ir precīzi 45° pret asi, urbuma mala paliek asa, nav plānu slīdošu trijstūru vai “ieliektas” piltuves. Cilindriskajai ligzdai ir taisns, ass dibens.
- **Lielo rādiusu apļi gludāki**: apaļo malu tiešā apstrāde tagad skalē loka segmentus ar rādiusu (3 mm → 14 segmenti, 10 mm → 24), bet rezerves ceļa riņķa griezējs lieto **48 stacijas** 24 vietā. 40 mm diska mala vairs neveido 10 mm plakanas skaldnes uz izgaismojuma.
- **Saglabāšana**: ligzdas veids, dziļums, šķautnes leņķis un katras cauruma malas rādiuss tiek saglabāti `edgeFeature` un `.symcad` failā, tāpēc pēc faila atvēršanas un komandas atvēršanas redzami tie paši iestatījumi.
- **Atvēršana vairs neiesaldē**: atkārtoti atverot jau pielietotu Noapaļot/Šķautņot, preview vairs netiek griezts uzreiz (63 tūkst. virsotņu detaļai tas prasīja sekundes); 3D skats jau rāda rezultātu. Pirmā priekšskatīšana sākas tikai pēc lietotāja izmaiņas. **Piemērot bez izmaiņām** vienkārši aizver logu, nevis atkārto smago boolean.
- **Atklāta un izlabota galvenā “lielā apļa” kļūda**: vecajos `.symcad` failos netika saglabāts `sketchSource` (skices izcelsme), tāpēc pēc faila atvēršanas skices detaļa tika uzskatīta par milimetru mērogu. 3 mm noapaļojums tika griezts kā **3 scēnas vienības = 75 mm**, un visa detaļa pārvērtās par cauruli. Tagad `meshToSaved` saglabā `sketchSource`, bet vecajiem failiem mērogu nosaka arī pēc `ui.sk_op_*` etiķetes — 3 mm paliek 3 mm.
- **Saglabāšanas sanitizators** (`parseSymCadDocument`) tagad saglabā arī šķautnes leņķi un ligzdas laukus; agrāk tie tika izmesti jau faila lasīšanas laikā.
- **Vecie faili**: jau saglabātā `Jauna detaļa.symcad` ģeometrija satur veco krāteri; tā nav maģiski jālabo failā. Atver detaļu, `Cietvielas → Noapaļot un Sķautņot`, atzīmē **“Arī iegremdēt cauruma malu”**, pārbaudi rādiusu (6 mm) un spied **Piemērot** — detaļa tiks pārbūvēta ar tīriem 90° iegremdējumiem. No jauna saglabātais fails saglabās arī ligzdas iestatījumus.
- **E2E pārbaude ar lietotāja failu** (`probe-relief-look.mjs`): atvērts `Jauna detaļa.symcad`, ieslēgta ligzda, rādiuss 6 mm. Filtrs atstāja tieši **2 ārējās malas** (caurumu malas izslēgtas), priekšskatījums **456 ms** (malu daļa 75 ms, 8 ligzdas 381 ms), Piemērot uzbūvēja 45 255 virsotņu disku. `docs/screenshots/129-relief-salabots-izo.png` un `130-relief-salabots-virsas.png` redzami tīri koniski iegremdējumi bez krātera; 128 ir dialogs ar abām ligzdas tipa pogām.
- **Sadalītās caurumu malas**: Extrude triangulācija dažas caurumu malas sadala atvērtās ķēdēs; tās tagad arī tiek atpazītas pēc mazākā kvadrāta riņķa aproksimācijas un izslēgtas no fillet, tāpēc nepaliek daļēji noapaļotas malas.
- **Pārbaudes**: `npm run typecheck` tīrs; `npm test` **113/113** (32 faili), tostarp jauni `tests/rim-seat.test.ts` — staru tests pārbauda, ka 90° konuss iet caur (r=4,5 → 1,5 mm dziļi; r=5 → 1 mm; r=5,5 → 0,5 mm) un cilindriskā ligzda ir plakana 3 mm dziļumā; `tests/symcad-document-roundtrip.test.ts` pārbauda, ka `sketchSource`, šķautnes leņķis un ligzdas lauki izdzīvo saglabāšanu; `npm run build` veiksmīgs.
- **Iestatījumu un lentas audits** (`probe-settings-audit.mjs`): **AUDIT OK** — 11 iestatījumu sadaļas, 8 lentas cilnes, 22 drošas komandas, 0 kļūdu, nav neapstrādātu tulkojumu; AI sadaļas **Pārbaudīt savienojumu** poga atbild.
- **AI un rakstu audits** (`probe-ai-pattern.mjs`): **ALL OK** — rakstu skaitītāji 4/6/8/12/16/24, lineārais 6→5 kopijas, apļveida 8→7 kopijas, AI temperatūra/maxTokens/taimauti/straumēšana, savienojuma tests 100% (19 ms), dzīvais progress 1→3%, HUD pēc loga aizvēršanas, tokenu patēriņš 88/120.
- **Atvēršanas logs vairs nedublējas**: Ctrl+O tagad aizsargāts pret atkārtotu palaišanu, tāpēc neturēta taustiņa dēļ nevar atvērties divi failu dialogi kaudzē.
- Versija **0.13.20**.

**Deviņdesmit pirmā kārta (visas 127 lentas komandas savienotas; iestatījumu un pogu audits):**
- **Neviena poga vairs neziņo “drīzumā”**: audits pārbaudīja visas **127** lentas komandas 8 cilnēs — **127 darbojas, 0 tukšu**. Pēdējās četras savienotas: **Virsmas apgriešana** sadala atlasīto ķermeni, **Lokšņu metāls** atver lokšņu detaļas veidotāju, **Savienojums** apvieno atlasītos ķermeņus (union), bet **Nolikšana uz grīdas** ir jauna darbība, kas nolaiž atlasīto ķermeni uz **Y = 0** un centrē to X/Z asīs (ņemot vērā mērogu, arī negatīvu).
- **Nolikšanas aprēķins izdalīts** `features/mesh/transforms.ts` (`groundPlacement`) un pārklāts ar trim testiem: simetrisks ķermenis, nobīdīts ķermenis un negatīvs/nevienmērīgs mērogs.
- **Iestatījumu audits**: atvērtas visas **11 sadaļas** (Vispārīgi, Izskats, Izkārtojums, Ikonas, Skats, Ģeometrija, AI, Faili, Integrācija, Papildu, Testi). Katrā pārbaudīts saturs, **30 slēdži** pārslēgti uz abām pusēm un atgriezti, nav neapstrādātu tulkojumu atslēgu (`ui.*`, `app.*`), `undefined` vai `NaN`. AI sadaļā atrasta un pārbaudīta **Pārbaudīt savienojumu** poga.
- **Lentas audits ar peli**: visas 8 darbvirsmas cilnes atvērtas, katrai pārbaudīts, ka pogām ir tulkojumi (nevis tukši vai neapstrādāti nosaukumi); **22 drošas skata, mērīšanas un rakstu komandas** noklikšķinātas bez vienas renderētāja kļūdas.
- **Rakstu kopijas vēl ātrāk**: Lineārais/Apļveida raksts atver kompaktu izvēlni tieši zem pogas; **viens klikšķis uz 4, 6, 8, 12, 16 vai 24** uzreiz izveido kopijas — bez pilnekrāna modāļa un bez atsevišķa apstiprinājuma. Citam skaitlim paliek ievadlauks ar Enter atbalstu; izvēle tiek atcerēta katram raksta veidam.
- **Ātruma pārbaude uz lietotāja spoguļotā 8 caurumu diska** (`probe-mirror-slow.mjs`): Noapaļot/Sķautņot dialogs atveras **335 ms**, pirmā malu griešana **954 ms**, caurumu malu reljefs **35 ms**, bet **Piemērot — 18 ms** (atkārtots rezultāts tiek ņemts no keša). Nav neviena “slow” ieraksta pēc Piemērot.
- **Pārbaudes**: `npm run typecheck` tīrs; `npm run build` veiksmīgs; `npm test` **109/109** (31 fails); `probe-ai-pattern.mjs` **ALL OK** (raksti + AI plūsma); jauns `probe-settings-audit.mjs` — **AUDIT OK** (11 iestatījumu sadaļas, 8 lentas cilnes, 22 komandas, 0 kļūdu). Vitest `testTimeout` pacelts uz 60 s, jo CSG/ģeometrijas testi aukstā palaišanā aizņem 20–30 s un agrāk tika maldīgi atzīmēti kā “timeout”; `tmp-*` veiktspējas eksperimenti vairs neaptur ikdienas testu kopu.
- Versija **0.13.18**.

**Deviņdesmitā kārta (AI iestatījumi, progress un tokeni; rakstu kopiju skaits):**
- **Cietvielas → Lineārs raksts / Apļveida raksts**: parādās logs “Cik kopijas izveidot?” ar gataviem skaitītājiem **4, 6, 8, 12, 16, 24** un brīvu ievadlauku (2–999, veseli skaitļi, ieskaitot oriģinālu). Izvēlētais skaits tiek atcerēts katram raksta veidam; poga **Izveidot** to izpilda vienā solī.
- **Iestatījumi → AI (Pieprasījums)**: jaunas rindas — **Radošums (temperatūra)**, **Maksimālais atbildes garums (tokeni)** (noklusējums 17 000, atļauts 256–32 000), **Atbildes taimauts (sekundes)**, **Attēla gaidīšana (sekundes)** un **Straumēt atbildi**. Visi iestatījumi tiek saglabāti un paliek pēc programmas pārstartēšanas.
- **MI statuss un savienojuma pārbaude**: rinda “MI statuss” parāda “Nav iestatīta adrese — 0%”, “Konfigurēts — nospiediet Pārbaudīt savienojumu, lai apstiprinātu 100%” un pēc pārbaudes “Darbojas — 100% (ms)” vai “Neatbild — kļūdas tekstu”. Poga **Pārbaudīt savienojumu** nosūta pavisam nelielu pieprasījumu (“ping”), nevis tukšu attēlu.
- **Progress logā un HUD**: “Teksts uz CAD” un “Rasējuma analīze” tagad parāda reālu procentjoslu: straumēšanas režīmā skaita saņemtās rakstzīmes (≈% no tipiskas atbildes garuma), bez straumēšanas — godīgu taimera procentu. HUD (neliels čips apakšā) paliek redzams pat tad, ja logu aizver: “MI strādā — 43% — 1 340 rakstzīmes”.
- **Tokenu patēriņš**: pēc pabeigšanas rezultātā un paziņojumā redzams “Atbilde: N tokenu · Pieprasījums: M tokenu · X s” (ja pakalpojums nesniedz usage, tas tiek aprēķināts). Poga **Pārtraukt** aptur pieprasījumu; HUD un logs parāda to brīdi “Pieprasījums pārtraukts”.
- **Darbs, aizverot logu**: ģenerēšana neapstājas, ja AI logs tiek aizvērts — atbilde turpinās fonā, un to var piemērot vēlāk (atverot logu no jauna, gatavais rezultāts jau gaida).
- **Rezultāta priekšskatījums**: pirms pogas “Piemērot modelim” redzamas MI nolasītās dimensijas un elementi (piem. `width 80 mm`, `hole Ø8`), kā arī piezīmes — nepareizu rasējuma nolasījumu var noraidīt, nevis vispirms sabojāt dokumentu. Sistēmas uzvedne papildināta ar norādēm lasīt visus rasējuma skatus, izmēru izsaukumus, vītnes apzīmējumus un urbumu pozīcijas.
- Maksimālais gaidīšanas laiks: ar attēlu — 200 s, bez attēla — 350 s.
- **Pārbaudes**: `npm run typecheck` tīrs; `npm test` **98/98**; e2e — rakstu skaits un AI plūsma (`probe-ai-pattern.mjs`) **ALL OK**, spoguļota 8 caurumu diska Noapaļot/Sķautņot `probe-mirror-slow.mjs` (pirmā griešana ~0.8 s, atkārtota Piemērot **18 ms**), skati `probe-stab-views.mjs`, urbumu redaktors **19/19**, malu funkcijas **10/10**, skices funkcijas **12/12**, STL eksports **8/8**, pamācības **14/14**, pilnais `run.mjs` **13/13**.
- Versija **0.13.18**.

**Septiņdesmit astotā kārta (Priekša XY / Pamatne XZ / Sāns YZ, vēl ātrāka rādiusurediģēšana):**
- **Cietvielas joslā pievienota grupa “Skati”**: **Priekša XY**, **Pamatne XZ**, **Sāns YZ** un **Izometrija**. *Pamatne XZ* parāda detaļu no augšas — kā tā guļ uz 3D printera galda; *Priekša XY* un *Sāns YZ* ir abas gultnes sānu puses. Visi šie skati fokusējas uz pašas detaļas centru un pietuvinājas tās izmēram — detaļa vienmēr paliek redzama arī tad, ja tā atrodas citur, ne tikai sākuma punktā.
- Skatiņi skatās uz detaļas ģeometrisko centru: iepriekš standarta skati vienmēr tēmēja uz fikstu sākuma punktu (0, 0.4, 0), tāpēc uz tālu novietota objekta detaļa daļēji aizgāja ārā no ekrāna.
- **Rādiusurediģēšana vēl ātrāk**: pēdējais griezuma rezultāts tiek saglabāts — ierakstot to pašu rādiusu otrreiz un spiežot **Piemērot**, ģeometrija tiek atkārtoti izmantota (nevis visi 8 caurumi tiek pārsagriezti vēlreiz). Kad dialogs aizveras, kešs tiek atbrīvots.
- Versija **0.13.17**.

**Septiņdesmit septītā kārta (viena noklusējuma mape visiem logiem, malu iezīmēšana ar dzeltenu, atmiņas tīrīšana):**
- **Noklusējuma mape visai programmai**: izvēlies vienu mapi (piem., `Downloads`) — **visi** saglabāšanas, eksporta, atvēršanas un importa logi sāksies tajā. Iestatījumi → **Faili** → **Noklusējuma mape** → “Izvēlēties mapi…”. Izvēle saglabājas starp palaišanām (`data\folders.json`), un pēc katra faila loga izvēlētā mape tiek atcerēta automātiski.
- **Malu iezīmēšana ar dzeltenu**: dialogā tagad ir pastāvīgs paskaidrojums — *“Klikšķiniet malas 3D skatā — izvēlētās kļūst dzeltenas. Atzīmējiet visas vajadzīgās, tad spiediet Piemērot.”* Klikšķa tolerance palielināta (14 → 22 px), tāpēc plānākas malas ir vieglāk trāpīt; atzīmēt var vairākas pēc kārtas.
- **Atmiņas noplūde novērsta**: katrs priekšskatījums aizstāja iepriekšējo ģeometriju, bet vecā netika atbrīvota — pēc daudzām rādiusa izmaiņām uzkrājās simtiem MB un programma varēja “uzkarst”. Tagad vecā priekšskatījuma ģeometrija tiek atbrīvota uzreiz pēc nomaiņas (arī aizverot dialogu).
- Versija **0.13.16**.

**Septiņdesmit sestā kārta (atrasts īstais STL cēlonis — Low integrity uz electron.exe):**
- **Īstais iemesls**: `electron.exe` bija atzīmēts ar **“Low integrity”** Windows drošības līmeni. Tāpēc Windows liedza tam rakstīt **jebkur ārpus SymCad mapes** un pat atvērt `Downloads` (avastam ar to nebija sakara — tāpēc arī ar izslēgtu Avast nekas nemainījās). Kļūda `EPERM` un Windows paziņojums “nav atbilstošo atļauju” nāca no šī.
- **Labojums**: `SymCad.bat` un `scripts/ensure-build.mjs` tagad **katrā palaišanā** pārliek `electron.exe` (un `node_modules\electron\dist`) uz **Medium** integritātes līmeni: `icacls … /setintegritylevel Medium`. Tas ir normāls līmenis lietotāja palaistai programmai.
- **Pārbaudīts uz šīs mašīnas**: pirms labojuma rakstīšana uz `Downloads` deva `EPERM`; pēc labojuma — **OK**, un STL saglabājas tieši izvēlētajā mapē.
- **Ātrums**: palika iepriekšējie uzlabojumi (vienreizēja lielās malas griešana, 8 caurumu malu kešošana, 220 ms preview debounce) + žurnālā redzami `edgeMs`/`reliefMs` mērījumi.
- Versija **0.13.15**.

**Septiņdesmit piektā kārta (žurnāls katrai eksporta darbībai, vispārīgāks drošības skaidrojums):**
- **Katrs eksporta solis tagad tiek pierakstīts** `data\profile\symcad-app.log`: “Export requested”, “Export folder chosen”, “Export canceled before a folder was chosen”, “The chosen folder refused the export”, “Export delivered into the project data folder”. Ja saglabāšana “nedarbojas”, žurnālā precīzi redzams, kur tā apstājās un kāds ir kļūdas kods.
- **Skaidrojums vairs nav saistīts tikai ar Avast**: logs un paziņojums tagad min “drošības politika” (antivīruss vai Windows Controlled folder access) un parāda kļūdas kodu; poga “Atvērt Avast iestatījumus” paliek.
- **Ātruma mērījumi žurnālā**: ja Noapaļot/Sķautņot sagatavošana vai piemērošana pārsniedz 350–400 ms, ieraksts satur `edgeMs`, `reliefMs`, virsotņu skaitu — pēc viena mēģinājuma var precīzi noteikt, kas bremzē.
- Versija **0.13.14**.

**Septiņdesmit ceturtā kārta (ātruma diagnostika, malu atkārtota izmantošana, STL iemesls žurnālā):**
- **Malu noteikšana netiek veikta divreiz**: atverot Noapaļot/Sķautņot, jau atrastās malas tagad tiek izmantotas arī caurumu malu noteikšanai (agrāk tā pati detaļa tika pārmeklēta vēlreiz 25× mērogā — lielām detaļām tas bija vairākas sekundes).
- **Lēnākas vietas tagad nonāk žurnālā**: ja Noapaļot/Sķautņot sagatavošana vai piemērošana pārsniedz 350–400 ms, `data\profile\symcad-app.log` ieraksta `Solid feature slow` vai `Solid dialog open slow` ar laikiem (`edgeMs`, `reliefMs`, virsotņu skaitu). Tā turpmāk var precīzi redzēt, kas bremzē tieši tavā detaļā, nevis minēt.
- **Preview debounce 120 → 220 ms**: rakstot rādiusu, netiek palaisti vairāki lieki CSG aprēķini.
- **STL saglabāšanas iemesls pierādīts žurnālā**: 0.13.12 sesijā izvēlētā mape `C:\Users\daimo\Downloads` atgrieza `EPERM operation not permitted` — to bloķē **Avast**, nevis SymCad. Fails tika saglabāts `data\exports\...-2.stl`. Lai saglabātu tieši izvēlētajā mapē, Avast jāatļauj `electron.exe` (poga logā “Atvērt Avast iestatījumus”).
- **Kontekstizvēlne vairs neaizveras pati**: labās pogas izvēlne tika aizvērta ar jebkuru pointerdown notikumu (arī no pašas izvēlnes), tāpēc dažkārt “Skice” klikšķis neko nedarīja. Tagad tā aizveras tikai ar klikšķi ārpus izvēlnes.
- **Pārbaudes**: `npm test` — **98/98**, `export-stl-check.mjs` — **7/7**, `run.mjs` — **13/13**, `hole-editor-check.mjs` — **19/19**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.13**.

**Septiņdesmit trešā kārta (STL saglabāšana mapē bez Windows “administratora” loga):**
- **STL eksports tagad prasa MAPI, nevis faila logu**: Windows saglabāšanas logs pirms faila atdošanas pārbauda mapi un uz šīs mašīnas atbild “nav administratora tiesību”. Tā vietā SymCad tagad parāda **mapes izvēli**, pats ieraksta `<detaļas nosaukums>.stl` izvēlētajā mapē un **nekad neparāda maldinošo Windows kļūdu**.
- **Ja Avast bloķē rakstīšanu**: fails tiek garantēti saglabāts `SymCad\data\exports\` (ar unikālu nosaukumu, nevis pārrakstot), tiek atvērta **gan faila mape, gan tava izvēlētā mape**, un paziņojumā (tagad redzams 12 s) ir precīza instrukcija, kā atļaut SymCad: **Avast → Aizsardzība → Ransomware Shield → Atļautās lietotnes → pievieno `electron.exe`**. Pēc tam saglabāšana izvēlētajā mapē notiek automātiski.
- **Projekta `.symcad` saglabāšana** izmanto to pašu mapes izvēli un drošo rezervi, tāpēc arī tur vairs nav Windows “administratora” loga.
- **Pirmais bloķētais mēģinājums parāda logu ar pogām**: “Atvērt Avast iestatījumus”, “Rādīt failu”, “Aizvērt” — vienā klikšķī var atvērt Avast un atļaut SymCad.
- **Pārbaudes**: `npm test` — **98/98**, `export-stl-check.mjs` — **7/7** (izvēlētā mape + bloķētās mapes rezerve), `run.mjs` — **13/13** (projekta saglabāšana/atvēršana ar jauno mapes izvēli), `hole-editor-check.mjs` — **19/19**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.12**.

**Septiņdesmit otrā kārta (ātrs iegremdējums, STL saglabāšana 100%, Detaļu veidotājs Cietvielās):**
- **Ātrs 8 caurumu iegremdējums**: Fillet/Chamfer preview vairs negriež lielo malu no jauna, kad maina caurumu galvas rādiusu. Mala tiek sagriezta **vienu reizi**, un katrs galvas rādiusa labojums tikai pārgriež 8 mazos caurumus. Uz testa detaļas “Piemērot” tagad aizņem **~50 ms** (agrāk ~500 ms), cauruma rādiusa maiņa — ~30 ms.
- **STL saglabāšana atrisināta 100%**: Windows saglabāšanas logs uz šīs mašīnas neļauj rakstīt ārpus programmas mapes (antivīrusa aizsardzība → “nav administratora tiesību”). Tagad, ja atlasītajā mapē rakstīt nevar, SymCad **pats nogādā failu** `<SymCad>\data\exports\` mapē un **atver Exploreri ar failu atzīmētu**. Nekas netiek pazaudēts; lai saglabātu jebkur citur, pievieno SymCad antivīrusa atļauto lietotņu sarakstam (Avast → Ransomware Shield / File Shield izņēmumi). Tas pats attiecas uz projekta `.symcad` saglabāšanu.
- **Cietvielu cilnē ir poga “Detaļu veidotājs”**: Tagad to var atvērt tieši no **Cietvielas** lentas (pirmā poga grupā “Detaļu izveide”), nevis tikai no koka vai komandu meklētāja. Tulkojumi visās 8 valodās.
- **Pārbaudes**: `npm test` — **98/98**, `export-stl-check.mjs` — **7/7** (tostarp bloķētā mapē ar garantēto rezervi), `hole-editor-check.mjs` — **19/19** (tostarp Detaļu veidotājs Cietvielās), `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.11**.

**Septiņdesmit pirmā kārta (atsevišķs 8 caurumu iegremdējuma rādiuss):**
- **Atsevišķs lauks “Caurumu iegremdējuma rādiuss”**: Fillet/Chamfer logā, atzīmējot **“Arī iegremdēt caurumu malu”**, parādās atsevišķs rādiuss **tikai mazajiem caurumiem**. Lielās malas lauks **“Malas rādiuss”** paliek neatkarīgs (piem., lielajai malai 2 mm, 8 caurumiem 3 mm).
- **Viens rādiuss visiem 8**: ievadītais caurumu rādiuss tiek piemērots visiem atrastajiem caurumiem; lielās malas rādiuss tos neietekmē.
- **Vītne 8 skices caurumiem**: skices mazie apļi pēc izspiešanas ir vienkārši tukšumi. Lai tiem būtu vītne, uz izspiestās detaļas palaid **Caurums**, izvēlies to pašu apli (8 caurumi, tāds pats rādiuss/diametrs), ieslēdz **Vītni** un izvēlies **Vienkāršs / Iegremdējums / Konusiegremdējums**; esošie tukšumi tiek izgriezti no jauna ar vītni un galvu.
- **Pārbaudes**: `npm test` — **94/94**, `hole-editor-check.mjs` — **18/18**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.10**.

**Septiņdesmitā kārta (skaidri atdalīti rādiusi, sānu iegremdējums):**
- **Atsevišķi rādiusi ar skaidriem nosaukumiem**: Fillet/Chamfer logā lielās malas lauks tagad ir **“Malas rādiuss”** (vai **“Malas šķautnes izmērs”**), bet mazo caurumu lauki — **“Caurumu galvas diametrs”** un **“Caurumu galvas dziļums”**. Mainot vienu, otrs nemainās: lielajam aplim savs rādiuss, 8 mazajiem caurumiem sava galva.
- **Sānu caurumu konusiegremdējums izlabots**: konusa platais pamats tagad precīzi sākas pie sānu virsmas (iepriekš tas atradās ārpus detaļas, tāpēc iegremdējums bija gandrīz neredzams). Tagad Priekša/Aizmugure/Kreisā/Labā caurumiem redzams Iegremdējums un Konusiegremdējums.
- **Pārbaudes**: `hole-editor-check.mjs` — **18/18** (tostarp sānu konusiegremdējums), `npm test` — **93/93** (tostarp sānu iegremdējuma tilpuma tests), `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Attēls `121-sanu-konusiegremdejums.png`. Versija **0.13.9**.

**Sešdesmit devītā kārta (sānu iegremdējums, atsevišķi rādiusi, 8 caurumu galvas):**
- **Sānu caurumiem tagad strādā visi tipi**: **Vienkāršs**, **Iegremdējums** un **Konusiegremdējums** darbojas arī Priekša/Aizmugure/Kreisā/Labā puse caurumiem. Galvas ligzda tiek griezta pa cauruma asi, nevis tikai no augšas.
- **Lielajai malai un 8 mazajiem caurumiem ir atsevišķi rādiusi**: Fillet/Chamfer logā **Rādiuss** ir lielās malas noapaļojums, bet **Galvas diametrs/dziļums** ir mazo caurumu skrūves galviņas. Mainot vienu, otrs nemainās.
- **Per-hole galva**: pēc 8 caurumu apļa izveides ir atlasīts pirmais caurums; galvas diametrs maina tikai to. Visiem — poga **“Piemērot šo galviņu visiem caurumiem”**.
- **Vītne zem iegremdējuma**: vītne sākas zem galvas ligzdas, tāpēc 8 vītņoti caurumi ar konusiegremdējumu ir tīri.
- **Pārbaudes**: `hole-editor-check.mjs` — **18/18** (tostarp sānu cauruma konusiegremdējums), `npm test` — **93/93**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.8**.

**Sešdesmit astotā kārta (galvas rādiuss katram caurumam atsevišķi, vītne zem iegremdējuma):**
- **Pēc apļa izveides tiek atlasīts pirmais caurums**: tā galvas diametrs/dziļums maina **tikai šo vienu** caurumu. Sarakstā redzama izvēlētā rinda, un virs tā ir paskaidrojums: “Klikšķiniet rindai, lai mainītu tikai šo caurumu; visiem — ar pogu cilnē Caurums.”
- **“Piemērot šo galviņu visiem caurumiem”** nokopē izvēlētā cauruma tipu, galvas diametru un dziļumu uz visiem 8 (vai cik ir).
- **Vītne sākas zem iegremdējuma**: ja caurumam ir Iegremdējums/Konusiegremdējums, vītnes helikss vairs neaizpilda galvas ligzdu — tas sākas zem tās. Tāpēc 8 vītņoti caurumi ar konusiegremdējumu izskatās tīri, un vītne nelien laukā.
- **Skices caurumu “Arī iegremdēt cauruma malu”** joprojām atrod visus 8 caurumus (arī sadalītos lokus) un izmanto dialogā doto galvas diametru/dziļumu.
- **Pārbaudes**: `hole-editor-check.mjs` — **17/17** (tostarp 8 caurumu aplis ar pareizām pozīcijām, atsevišķs 18 mm galvas diametrs un “visiem uzreiz”), `npm test` — **93/93**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Attēls `120-8-caurumi-ar-konusiegremdejumu.png`. Versija **0.13.7**.

**Sešdesmit septītā kārta (iegremdējums katram caurumam atsevišķi vai visiem):**
- **Atsevišķs iegremdējums katram no 8 caurumiem**: izvēloties caurumu sarakstā, **Galvas diametrs** un **Galvas dziļums** maina tikai šo vienu caurumu. Pārējie paliek ar saviem izmēriem.
- **“Piemērot šo galviņu visiem caurumiem”**: jauna poga cilnē **Caurums** nokopē izvēlētā cauruma iegremdējuma tipu, galvas diametru un dziļumu uz visiem saraksta caurumiem.
- **Pēc apļa izveides** (nav atlasīts neviens konkrēts caurums) stila maiņa joprojām attiecas uz visiem 8, bet pēc rindas atlases — tikai uz vienu.
- **Skices caurumu “Arī iegremdēt cauruma malu”** izmanto dialogā ievadīto galvas diametru/dziļumu, tāpēc to var mainīt visiem uzreiz; 8 caurumi tiek atrasti arī tad, ja daļa loku izspiešanā sadalīta atklātos lokos.
- **Vītne caurumā** beidzas urbuma iekšpusē (0.13.5), tāpēc vairs nelien virs virsmas.
- **Pārbaudes**: `hole-editor-check.mjs` — **17/17** (tostarp atsevišķs 18 mm galvas diametrs vienam caurumam un “visiem uzreiz”), `npm test` — **93/93**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Versija **0.13.6**.

**Sešdesmit sestā kārta (vītne caurumā, 8 caurumu iegremdēšana, Šķautņot):**
- **Vītne vairs nelien no cauruma**: vītnes helikss tagad beidzas **cauruma iekšpusē**, nevis virs augšējās virsmas, un ievades rampa ir pie **cauruma mutes** (nevis pretējā galā). Tā vairs neveido paceltu spirāli uz detaļas virsmas un nav “pārāk gara”.
- **“Arī iegremdēt cauruma malu (skrūves galviņa)” strādā ar 8 skices caurumiem**: ja caurumi nāk no skices profiliem (nav saglabāta caurumu saraksta), programma atrod mazos caurumu lokus uz augšējās virsmas, arī tos, kas izspiešanas triangulācijā sadalīti atklātos lokos (pielāgo apli), un iegremdē **visus 8**.
- **CSG atribūtu labojums**: skices cietvielām trūka UV atribūta, tāpēc iegremdēšana krita ar “Cannot read properties of undefined”. Tagad tukšs UV komplekts tiek pievienots pirms CSG.
- **Iegremdējums/Konusiegremdējums visiem 8 caurumiem**: galvas stils un izmēri tiek piemēroti visam caurumu sarakstam, arī pēc apļa izveides.
- **“Šķautņot” ar Š**: pirmkodā un būvē ir tikai **Šķautņot**; tests nepieļauj “Sķautņot”.
- **Pārbaudes**: `npm test` — **93/93**, `hole-editor-check.mjs` — **15/15**, `edge-feature-check.mjs` — **10/10**, `sketch-features-check.mjs` — **12/12**, `tutorial-check.mjs` — **14/14**. Attēli `118-caurumu-malas-ieklava-logs.png`, `119-caurumu-malas-ieklava.png`. Versija **0.13.5**.

**Sešdesmit piektā kārta (noapaļojums uz skices detaļas, īsts aplis, bez “sēnes”):**
- **Skices detaļas vienības**: skices izspiestā ģeometrija tiek glabāta scenas vienībās (1/25 mm), bet dialogs runā milimetros. Iepriekš 3 mm noapaļojums tika griezts kā **3 scenas vienības = 75 mm**, tāpēc lielais disks “izkusa” vai pārvērtās par sēni. Tagad malas izmērs tiek pārrēķināts ar **1/25**, un 3 mm noapaļojums/šķautne tiešām ir 3 mm.
- **Apļveida malas griezējs**: apļveida malai tagad tiek veidots **īsts apgrieziens ap asi** (revolve), nevis profila vilkšana pa katras virsotnes rāmjiem. `ExtrudeGeometry` malas rāmji bija nekonsekventi, tāpēc vecais vilkums sagrieza detaļu “sēnē”. Tagad disks ar 8 caurumiem saņem tīru 3 mm noapaļojumu vai šķautni.
- **Caurumi paliek**: ja detaļai jau ir 8 caurumi, noapaļošana/šķautne vispirms tiek uzlikta tīrajai pamatnei un pēc tam caurumi tiek no jauna izgriezti.
- **Iegremdējums visiem 8 caurumiem**: izvēloties **Iegremdējums** vai **Konusiegremdējums** pēc apļa izveides, stils tagad tiek piemērots **visiem sarakstā esošajiem caurumiem**, nevis tikai vienam. Galvas diametrs/dziļums arī tiek piemērots visiem.
- **Pārbaudes**: jauns tests ar `ExtrudeGeometry` disku — 3 mm noapaļojums noņem mazāk par 3 % tilpuma un neizjauc detaļu; `npm test` — **93/93**, `sketch-features-check.mjs` — **12/12**, `edge-feature-check.mjs` — **10/10**, `hole-editor-check.mjs` — **15/15** (tostarp “Konusiegremdējums attiecas uz visiem 8 caurumiem”), `tutorial-check.mjs` — **14/14**. Attēli `114-skice-noapalota-3mm.png`, `115-skice-noapalota-3mm-piemerota.png`, `116-skice-skautne-3mm.png`, `117-skice-skautne-3mm-piemerota.png`. Versija **0.13.4**.

**Sešdesmit ceturtā kārta (bez liekiem cilindriem, gluda šķautne, slīpuma atcelšana, iegremdējumi):**
- **Apļveida raksts un spoguļošana vairs neveido liekus cilindrus**: kopijas, kas pēc spoguļošanas/raksta izkristu ārpus lielā apļa, tiek izlaistas. Spoguļojot “visus apļus”, lielais aplis paliek korpuss un tiek spoguļoti tikai caurumi — tā vairs neveidojas otrs lielais cilindrs. Ja atlasīts viens mazais aplis un skaits 8, visi 8 paliek lielajā aplī.
- **Šķautne vairs nav grumbuļaina**: šķautnei normāles tiek sadalītas ar mazāku leņķi (20°) nekā noapaļojumam, tāpēc šķautnes plakne paliek plakana un malas asas, nevis “viļņotas”. Cilindra malas griezējs jau tiek novirzīts ārpus virsmas, tāpēc nav arī robu.
- **Slīpums (draft) tagad saglabājas un ir noņemams**: pēc Piemērot slīpums tiek saglabāts kopā ar sākotnējo ģeometriju. Atverot **Slīpums** vēlreiz, redzams iepriekšējais leņķis un izvēlētās virsmas, kā arī poga **“Noņemt”**, kas atgriež detaļu pirms slīpuma. Slīpums arī paliek `.symcad` failā.
- **Iegremdējums un Konusiegremdējums strādā**: konusiegremdējuma griezējs tagad ir slēgts konuss ar nelielu pārkari virs virsmas (atvērts konuss CSG atņēma mazāk materiāla nekā vienkāršs caurums). **Galvas diametrs** un **Galvas dziļums** tagad ir redzami tajā pašā cilnē **Caurums**, kur tiek izvēlēts iegremdējuma tips. Pievienots tilpuma tests: konusiegremdējums noņem vairāk par vienkāršu caurumu, iegremdējums — vēl vairāk.
- **Palaišana bez PowerShell/WScript** (jau no 0.13.2): `SymCad.bat` startē `electron.exe` tieši, bez `wscript.exe`, `.vbs` un PowerShell.
- **“Šķautņot” ar Š**: latviešu komandas nosaukums ir **Šķautņot**; testi nepieļauj rakstību ar parasto “S”.
- **Pārbaudes**: `npm test` — **91/91** (tostarp iegremdējumu un malas tilpuma testi), `sketch-features-check.mjs` — **12/12** (tostarp “nav apļu ārpus lielā apļa”), `edge-feature-check.mjs` — **10/10** (tostarp slīpuma saglabāšana un noņemšana), `hole-editor-check.mjs` — **14/14**, `tutorial-check.mjs` — **14/14**. Versija **0.13.3**.

**Sešdesmit trešā kārta (droša palaišana, apļveida raksts, tīras malas):**
- **Palaišana bez PowerShell un Windows Script Host**: `SymCad.bat` vairs neizmanto `wscript.exe`/`SymCad.vbs`. Tā vispirms pārbauda būvi ar `node scripts/ensure-build.mjs` (kas tagad palaiž `electron-vite` tieši caur Node, bez `npm`/`cmd` čaulas) un pēc tam startē `electron.exe` tieši. Antivirusa (Avast) bloķētie script-host ceļi vairs netiek izmantoti. Vecās `.vbs` palaišanas vairs nav.
- **Apļveida skices raksts atkopjas no nepareizas atlases**: ja bija atlasīts lielais aplis un lietotājs klikšķina tā centrā, programma vairs neiestrēgst vienā brīdinājumā — atlase tiek notīrīta, un nākamie divi klikšķi (mazais aplis → lielā centrs) izveido 8 kopijas. Pievienots soli-pa-solim padoms: “1. klikšķis – mazais aplis · 2. klikšķis – lielā apļa centrs”.
- **Spoguļošana**: spoguļa režīmā ir poga **“Visi apļi”**, kas uzreiz atlasa visus skices apļus. Ja atlasīts **viens mazais aplis** un ievadīts skaits **8**, spoguļošana izveido **8 apļus ap lielā apļa centru** (nevis tikai vienu spoguļattēlu); ja atlasīti vairāki apļi, tie tiek spoguļoti parasti. Spoguļa skaits (0 = visa atlase, 6/8 = pirmie N) darbojas.
- **Noapaļot/Sķautņot vairs neapstrādā malu uzreiz**: atverot komandu, **neviena mala vairs nav automātiski atlasīta**, un **“Piemērot” ir neaktīva**, līdz atlasa vismaz vienu malu. Malu izvēlas 3D skatā vai sarakstā, un tikai pēc tam spiež **Piemērot**. Tas novērš nejaušu vienas malas noapaļošanu/sķautņošanu.
- **Gluda cilindra mala bez robiem**: apļveida malas griezējs tagad tiek novirzīts par nieku ārpus detaļas virsmām, tāpēc tas vairs nav koplanārs ar cilindra virsmu un CSG neatstāj dziļus radiālus robus. Pārbaudīts ar tilpuma testiem: 4 mm šķautne noņem ~2500 mm³, 4 mm noapaļojums ~1080 mm³ (nevis nejaušus ķīļus).
- **Malu var apstrādāt arī pēc caurumiem**: ja detaļai jau ir izurbti caurumi, Noapaļot/Sķautņot vispirms apstrādā **tīro pamatni** un pēc tam **no jauna izgriež visus caurumus**. Iepriekš CSG caurumu mala bija sadalīta atklātās daļās, tāpēc šķautne aizgāja tikai pa loku un varēja iznīcināt augšējo virsmu. Tagad 8 caurumi + šķautne dod tīru malu, un caurumu saraksts paliek rediģējams.
- **Pārbaudes**: jauns `edge-feature-check.mjs` — **8/8** (bez automātiskas atlases, “Piemērot” gaida malu, priekšskatījums, abas komandas), `npm test` — **89/89** (tostarp jauni malas tilpuma testi), `sketch-features-check.mjs` — **11/11** (tostarp spoguļa aplis un raksta atkopšanās), `hole-editor-check.mjs` — **14/14**, `tutorial-check.mjs` — **14/14**. Versija **0.13.2**.

**Sešdesmit otrā kārta (sānu caurumi, liekais vītņotais caurums novērsts):**
- **Aplis ar 8 caurumiem tagad izvieto 8 dažādas pozīcijas**: atrasta kļūda, kur `Pievienot aplī` visiem caurumiem ierakstīja pozīciju **0, 0** — tāpēc priekšskatījumā un pēc apstiprināšanas izveidojās viens centrālais caurums. Tagad topa/apakšas aplis izmanto X/Z, priekšas/aizmugures — X/augstumu, bet kreisās/labās — Z/augstumu. Testā pārbauda, ka visiem 8 ir dažādas pozīcijas un rādiuss ~30 mm.
- **Tukšs caurumu saraksts vairs neveido fantoma caurumu centrā**: iepriekš tukšs saraksts tika uzskatīts par “nav norādīts” un priekšskatījumā parādīja vienu caurumu pie 0,0; klikšķis tieši tajā centrā izgāja cauri tukšumam, tāpēc caurums nepievienojās. Tagad tukšs saraksts nozīmē “nav caurumu”, un klikšķis pa centru nostrādā.
- **Liekais vītņotais caurums novērsts**: katrs caurums tagad vispirms tiek pārbaudīts ar staru pret īsto detaļas virsmu. Ja urbis neatrod materiālu (piem., apļa rādiuss ir ārpus detaļas), caurums un tā vītne netiek veidota vispār — vairs nepaliek peldoši vītņoti “stabiņi” ārpus detaļas. Apļa rādiusu automātiski ierobežo, lai visi 8 caurumi paliktu uz detaļas.
- **Caurumi sānos (6 virsmas)**: caurumu loga cilnē **Caurums** ir pogas **Augša, Apakša, Priekša, Aizmugure, Kreisā puse, Labā puse**. Sānu caurumam ievada **Augstumu no centra**, un dziļums tiek mērīts no noklikšķinātās virsmas. Tas darbojas kvadrātam, taisnstūrim, aplim/cilindram, prizmai, sfērai, konusam un torusam, jo virsmu nosaka klikšķa normāle.
- **Klikšķis uz jebkuras virsmas**: klikšķis uz cilindra liektās sānu virsmas, kuba sāniem vai augšas tagad izvēlas pareizo urbšanas virzienu. Noņemta vecā neredzamā augšējā plakne, kas visus klikšķus pārvērta augšas caurumos.
- **Apļveida skices raksts**: ja nekas nav atlasīts, pirmais klikšķis atlasa mazo apli, otrais klikšķis uz **lielā apļa centra** uzreiz izveido 6/8 kopijas. Ja klikšķina paša mazā apļa centrā, programma brīdina, nevis sakrauj kopijas vienā vietā; pēc izveides kopijas netiek atstātas atlasītas, tāpēc atkārtots klikšķis nevar “iesaldēt” skici ar tūkstošiem apļu.
- **Spoguļošanas skaits**: rīkā **Spoguļot** ir lauks **“Spoguļojamo caurumu skaits”** (0 = visa atlase). Ieraksta 6 vai 8, un tik atlasītu caurumu tiek spoguļoti pa diametru. Shift-klikšķis jau spoguļošanas režīmā pievieno atlasei.
- **Sānu caurumu attālumi no malām**: sānu caurumam rādiusa lauki tagad ir pareizajā plaknē — **No kreisās/labās malas** un **No augšas/apakšas malas** (nevis nederīgie priekšas/aizmugures lauki). Vērtības tiek mērītas no detaļas pamatģeometrijas, nevis no vītnes izvirzījumiem.
- **3D skata WebGL kļūda**: ja Canvas piemontējas pirms izkārtojuma un paliek 300×150 izmērā, renderētājs tagad vienu reizi “iebiksta” izmēru, tiklīdz konteiners ir gatavs. Tas novērš “Darbība neizdevās” arī tad, kad GPU darbojas.
- **Palaišana vairs nepalaiž vecu būvi**: `SymCad.bat` tagad vispirms pārbauda/atjauno būvi (parasti <1 s) un tikai pēc tam atver logu. Versija tagad **0.13.1**, tāpēc virsrakstjoslā var pārbaudīt, ka atvērta jaunā būve.
- **Pārbaudes**: `hole-editor-check.mjs` — **14/14** (tostarp 8 caurumu pozīcijas uz rādiusa, tukša saraksta dzēšana, sānu caurums, tā attālumi no malām un saglabāšana), `sketch-features-check.mjs` — **9/9**, `npm test` — **87/87**, `tutorial-check.mjs` — **14/14**. Jauni attēli `94-caurums-sanā.png`, `96-caurums-virsmas.png`.

**Sešdesmit pirmā kārta (8 caurumi aplī un pilnībā redzams caurumu logs):**
- **Apļveida caurumu izvietojums**: caurumu dialogā ir sadaļa **“Apļveida izvietojums”** ar **Caurumu skaitu** un **Apļa rādiusu**. Ievada, piemēram, 8 un 30 mm, spiež **“Pievienot aplī”**, un uzreiz izveidojas 8 vienādi caurumi noteiktā attālumā no detaļas centra. Tie visi ir sarakstā un rediģējami, ar to pašu diametru, vītni, dziļumu un pusi (augša/apakša), kā arī iegremdējumu.
- **Apļa vietā tiek aizstāts viens pending caurums**, lai neveidotos 9 caurumi (8 + centrālais).
- **Viss logs redzams**: caurumu dialogs tagad ir platāks un sadalīts **3 cilnēs** — **Novietojums**, **Caurums** un **Vītne** —, tāpēc visas pogas un to apraksti ir redzami bez garas ritināšanas; **apakšējā josla ar “Atcelt” un “Piemērot” vienmēr ir redzama** (sticky footer).
- **Pārbaudes**: `hole-editor-check.mjs` — **10/10**, tostarp “logā redzamas apakšējās pogas” un “apļveida izvietojums izveido 8 caurumus noteiktā rādiusā”. Pamācības attēls atjaunināts ar 8 caurumu apli (8 valodās).

**Sešdesmitā kārta (visas apakšējās pogas redzamas):**
- **Peles labās pogas izvēlne vienmēr ir pilnībā redzama**: tā vairs neiziet ārpus loga apakšas. Ja klikšķis ir tuvu apakšai, izvēlne atveras augstāk (maksimālais augstums = loga augstums), un visas sadaļas, tostarp Skats un Palīdzība, ir redzamas bez nogriešanas.
- **Izmēru kalkulators**: lauks tiek novietots tā, lai **“Piemērot” poga** un viss ciparu lauks būtu redzams arī pie skices apakšas; poga ir “sticky” pie paneļa apakšas, tāpēc tā nepazūd arī mazākos logos.
- **Testi**: `sketch-features-check.mjs` pārbauda izvēlni pie loga apakšas (7/7 → 8/8), `parts-tree-check.mjs` pārbauda kalkulatora “Piemērot” pogas redzamību. Build un typecheck tīri.

**Piecdesmit devītā kārta (uzklikšķināmi, rediģējami caurumi):**
- **Caurumu tagad liek ar peli uz detaļas virsmas**: atverot **Cietvielas → Caurums**, klikšķis uz jebkuras detaļas vietas uzreiz pievieno caurumu, un 3D skatā redzams **dzīvais priekšskatījums** ar izgriezto caurumu pirms apstiprināšanas.
- **Izmēri no visām četrām malām**: dialogā ir lauki **No kreisās / labās / priekšējās / aizmugurējās malas**, kā arī Nobīde X/Z; jebkuru var mainīt, un caurums pārceļas uzreiz.
- **Vairāki caurumi vienā komandā**: poga **+ Jauns caurums** pievieno nākamo; saraksts rāda katru caurumu ar **savu diametru, vītni un iegremdējumu**.
- **Rediģēšana un dzēšana**: klikšķis uz saraksta rindas ielādē caurumu labošanai, **✕** to izdzēš; pēc **Piemērot** visi caurumi tiek izgriezti vienā reizē. Atkārtoti atverot Caurums, visi iepriekšējie caurumi ir redzami un rediģējami.
- **Saglabāšanās**: caurumu saraksts un sākotnējā ģeometrija tiek saglabāta `.symcad` failā, tāpēc caurumus var labot arī pēc dokumenta atvēršanas.
- **Ātrā vītne M3–M16**, caurumu tips (vienkāršs / iegremdējums / konusiegremdējums) un “Cauri visam” darbojas katram caurumam atsevišķi.
- **Akli caurumi ar dziļumu un pusi**: noņemot “Cauri visam”, parādās **Dziļums** un izvēle **Urbt no → Augšas / Apakšas**; priekšskatījums un vītne tiek veidota no izvēlētās virsmas, tāpēc var izveidot vītni noteiktā dziļumā no augšas vai apakšas.
- **Klikšķis ir pielaidīgāks**: caurumu var novietot, klikšķinot jebkurā vietā virs detaļas (lielā neredzamā uztveršanas plakne), nevis precīzi jātrāpa plānā malā.
- **Stabilums**: ja 3D skats zaudē WebGL kontekstu (piem., pēc vairākām atvērtām SymCad instancēm), tagad parādās poga **“Mēģināt vēlreiz”**, kas pārbūvē skatu bez programmas restarta. Vecās instances pirms palaišanas labāk aizvērt.
- **Pamācībā** atjaunināts tēmas “Vītne, šķautne un noapaļojumi caurumos” teksts un pievienots attēls ar uzklikšķināšanas dialogu, malu izmēriem un priekšskatījumu.
- **Testi**: jauns `hole-editor-check.mjs` — **8/8** (klikšķis pievieno caurumu, malu izmēri, M8 vītne, atvēršana/rediģēšana, pārvietošana, akls caurums no apakšas ar dziļumu 7 mm, dzēšana); `hole-feature.test.ts` pārbauda caurumu saglabāšanu failā. Ekrānuzņēmumi: `88-caurums-ar-malam-un-vitni.png`, `89-caurums-izdzesh.png`, `91-caurums-ar-dzilumu.png`.

**Piecdesmit astotā kārta (peles labās pogas izvēlne un daudz caurumu ar spoguļošanu):**
- **Peles labā poga tagad atver pilnu komandu izvēlni** 3D skatā, detaļu kokā un parametru panelī — 25 komandas 6 sadaļās: **Fails** (Jauna detaļa, Jauna montāža, Atvērt, Saglabāt), **Skice** (Skice, Skices izmēri), **Cietviela** (Izspiest, Griezt ap asi, Caurums, Noapaļot, Šķautņot, Dobt), **Rediģēt** (Dublēt, Dzēst, Redzamība, Atsaukt, Atkārtot), **Skats** (Ietilpināt, Izometrisks, Priekšpuse, Augša, Mērīt) un **Palīdzība** (Bibliotēka, Pamācība, Iestatījumi).
- **Skicē labā poga joprojām paredzēta pārvietošanai** (pan), tāpēc zīmēšana netiek traucēta; izvēlne atveras tikai darbvietā, kokā un parametros.
- **Jauna pamācības tēma “Daudz caurumu: spoguļošana un apļveida raksts”** ar 4 attēliem: kā no viena cauruma ar **Spoguļot** iegūst 2 un pēc tam 4 caurumus (kopijas paliek atlasītas, tāpēc spoguļošanu var atkārtot), kā ar **Apļveida skices rakstu** iegūst 6/8/vairāk caurumu pa apli un kā no šīs skices ar **Izspiest** izveido gatavo disku ar 8 caurumiem (tieši kā parauga attēlā).
- **Jauni lokalizēti attēli** `many-holes-sketch` un `many-holes-part` visās 8 valodās; pamācība tagad **65 tēmas**, **38 apraksti**, **69 attēli katrā valodā (552 kopā)**.
- **Testi**: `sketch-features-check.mjs` papildināts ar peles labās pogas pārbaudēm — **7/7** (izvēlne ar 25 pogām, tā netraucē skices pārvietošanu un atver skici). Ekrānuzņēmumi: `86-labas-pogas-izvelne.png`, `87-pamaciba-daudz-caurumu.png`.

**Piecdesmit septītā kārta (ātrā vītne, stūru šķautne un apļveida raksts):**
- **Ātrā vītne caurumu dialogā**: kad ieslēgta Vītne, parādās pogas **M3, M4, M5, M6, M8, M10, M12, M14, M16**; viens klikšķis aizpilda gan diametru, gan soli (un galvas izmēru), tāpēc dažādas vītnes var izveidot uzreiz bez skaitļu rakstīšanas. Tas darbojas arī uz vairākiem caurumiem no skices.
- **Skices šķautne un visu stūru apstrāde**: jauns rīks **“Skices šķautne”** un opcija **“Visi stūri”** gan noapaļošanai, gan šķautnei. Taisnstūrim, kvadrātam vai jebkuram slēgtam profilam var vienā klikšķī apstrādāt visus 4 stūrus (vai tikai vienu). Profils paliek viena polilīnija, tāpēc izmēri un izspiešana turpina darboties.
- **Apļveida raksts skicē**: jauns rīks **“Apļveida skices raksts”** ar skaitītāju (2–48). Atlasa apli, noklikšķina centru, un uzreiz izveidojas 6, 8 vai vairāk vienādu apļu pa 360° – tieši tas, kas vajadzīgs skrūvju lokam ap lielo apli.
- **Trīs jaunas pamācības tēmas** (tagad **65 tēmas**): “Vītne, šķautne un noapaļojumi caurumos”, “Stūru noapaļošana un šķautnošana” un “Apļveida raksts skicē”.
- **Seši jauni attēli katrā valodā**: plāksne ar **4 vītņotiem caurumiem**, **4 iegremdēti caurumi skrūvju galviņām**, caurums ar **nošķeltu malu**, taisnstūris ar **visiem noapaļotiem stūriem**, taisnstūris ar **visiem šķautnētiem stūriem** un **8 caurumu apļveida raksts**.
- **Latviešu pareizrakstība izlabota**: visur lietots **“Šķautņot/šķautne”** ar š (nevis “Sķautņot”); pievienots tests, kas pārbauda, ka latviešu tekstos nav neviena “Sķaut”/“sķaut”.
- **Testi**: `npm test` — **84/84**, tostarp pareizrakstības tests, 64 tēmu/37 aprakstu pārbaude un stūru apstrādes testi; `sketch-features-check.mjs` — **4/4** (ātrā vītne M3–M16, M6 diametrs/solis, visu 4 stūru šķautne, 8 apļu raksts); `tutorial-check.mjs` — 14/14 un 7 jaunās tēmas. Ekrānuzņēmumi: `82-pamaciba-vitne-caurumos.png`, `83-atra-vitne.png`, `84-skices-skautne-visi-sturi.png`, `85-skices-aplveida-raksts.png`.

**Piecdesmit sestā kārta (pamācības attēli un teksti atbilst jaunajai programmai):**
- **Visa pamācība pārbaudīta pret jauno saskarni un visi lokalizētie ekrānuzņēmumi pārtverti.** Vecajos attēlos vēl bija demo “Mounting plate/Pamatplāksne + Caurumu raksts”, koks labajā panelī un vecā skices rīkjosla; tagad attēlos ir tukša jauna detaļa, **detaļu koks kreisajā Pārlūka panelī**, skices rīkjosla ar **+/− tuvināšanu** un jaunie izmēru lauki ar **✕ dzēšanu**.
- **4 jaunas pamācības tēmas** (tagad **61 tēma 9 grupās**): “Kaste ar vāku un skrūvēm”, “Izliekti korpusi”, “Lokšņu metāla detaļas ar caurumiem” un “Caurumu izvietošana”. Katrai ir savi soli pa solim un “Noderīgi zināt” apraksts.
- **Jauni dažādi attēli katrā valodā**: kaste ar vāku un divām skrūvēm, izliekts korpuss (Revolve), divi caurumi dažādās vietās (viens gluds, viens ar vītni), lokšņu metāla kronšteins ar 4 caurumiem, dobums (Shell rezultāts) un vītņots cilindrs.
- **Galerijas vairs neatkārto vienus un tos pašus attēlus**: katram tematam ir savs attēlu komplekts; `sketch.png` un `box.png` vairs netiek atkārtoti desmitiem nodaļu. Tests pārbauda, ka nav divu identisku galeriju un ka katrā galerijā nav atkārtota attēla atslēga.
- **Teksti atjaunināti jaunajām funkcijām**: skices apraksts piemin +/− tuvināšanu, izmēru dzēšanu ar ✕ un “Rediģēt skici” → “Pārbūvēt detaļu”; operāciju koka apraksts piemin kreiso Pārlūka paneli un labo izmēru/iestatījumu paneli.
- **Visi jaunie teksti tulkoti 8 valodās** (4 virsraksti + 4 “Noderīgi zināt” apraksti), un visi jaunie attēli uzņemti ar attiecīgās valodas saskarni. Attēlu atkārtošanai izveidots atsevišķs `localized-assembly-shots.mjs` (kaste ar vāku un izliekts korpuss visās 8 valodās).
- **Testi**: `npm test` pārbauda 61 tēmu, 34 detalizētus aprakstus katrā valodā, unikālas galerijas un visu attēlu esamību 8 valodās; `tutorial-check.mjs` pārbauda jaunās 4 tēmas un to lokalizētos attēlus. Ekrānuzņēmums: `81-pamaciba-kaste-ar-vaku.png`.

**Piecdesmit piektā kārta (bibliotēkas tulkojumi, koks kreisajā pusē, skices zoom un izmēru labojumi):**
- **Visi Daļu bibliotēkas nosaukumi tulkoti 8 valodās un seko saskarnes valodai.** Katrai iebūvētajai detaļai tiek saglabāta tulkojuma atslēga (`labelKey`) un izmēru apraksts (`detail`), tāpēc pārslēdzot valodu “Cilindriskais zobrats” kļūst par “Spur gear”, “Stirnrad” u.t.t. Vecākas bibliotēkas tiek salabotas automātiski, un arī ievietotās detaļas iegūst nosaukumu aktuālajā valodā.
- **Detaļu koks tagad ir kreisajā Browser panelī, nevis labajā.** Zem atlasītās detaļas redzams pilns operāciju koks, ko var rediģēt: pārvietot soļus augšup/lejup, ieslēgt/izslēgt, dzēst un mainīt katra soļa parametrus. Labajā Properties panelī paliek tikai nosaukums, bibliotēka, materiāls/krāsa, transformācija un izmēru lauki.
- **“Jauna montāža” novirza uz komponentu montāžu**: atver tukšu montāžu, **Insert** cilni un uzreiz **Daļu bibliotēku**, lai varētu ievietot pirmo komponentu.
- **Skices tuvināšana/attālināšana darbojas**: ribbon “Tuvināt/Attālināt”, statusa joslas pogas un jaunās skices rīkjoslas pogas zoomē pašu skici, nevis 3D kameru.
- **Izspiešanas izmēru ātra rediģēšana**: pēc skices izspiešanas detaļai saglabājas saite uz skici; Properties panelī parādās **“Rediģēt skici”**, un skices solid panelī poga **“Pārbūvēt detaļu”** atjauno to pašu detaļu, nevis veido jaunu. Saite tiek saglabāta arī `.symcad` failā.
- **Centra taisnstūris un aplis**: izmērs starp taisnstūra malu un apļa centru tagad vienmēr mēra **perpendikulāri malai** (nevis diagonāli pēc klikšķa vietas) un pārvieto **apli pa dimensijas asi**, tāpēc taisnstūris paliek centrā. No centra veidots taisnstūris arī pēc platuma ievades paliek precīzi centrā. Apli var atzīmēt ar klikšķi gan uz tā līnijas, gan iekšpusē.
- **Spoguļošana**: spoguļotie apļi saglabā precīzi to pašu rādiusu, un spoguļotajiem elementiem tiek nokopēti arī izmēri (piesaistīti jaunajām kopijām). Pēc spoguļošanas atlasīti paliek gan oriģināls, gan kopijas, tāpēc atkārtota spoguļošana no viena apļa dod **4 vienāda izmēra apļus**. Apakšā parādās padoms, kā izvēlēties spoguļa asi.
- **Izmēru redzamība un dzēšana**: izmēru līnijas, punkti un uzlīmes izmanto tēmas krāsas (labi redzamas gan dienas, gan nakts režīmā); uz katra izmēra ir maza **✕** poga tā dzēšanai, darbojas arī esošais izmēru saraksts un Undo. Snap kursors un izmēru uzlīmes ir mazākas, lai netraucētu zīmēt.
- **Jaunas tulkojumu atslēgas** (`sk_zoom_in`, `sk_zoom_out`, `sk_dim_deleted`, `sk_edit_sketch`, `sk_edit_sketch_toast`, `sk_rebuild_solid`, `sk_rebuilt`, `sk_mirrored`, `sk_mirror_hint`) pievienotas visās 8 valodās.
- **Testi**: `npm test` — **77/77** (jauni testi `sketch-dimensions.test.ts` un `library-i18n.test.ts`); `parts-tree-check.mjs` — **21/21** (bibliotēkas nosaukumi lv/en, koks kreisajā panelī un tā rediģēšana, montāžas bibliotēka, skices zoom, “Rediģēt skici” → pārbūve, izmērs no malas līdz aplim, centra saglabāšana, 4 vienāda izmēra spoguļoti apļi un izmēru dzēšana). Ekrānuzņēmumi: `76-biblioteka-lv.png`, `77-detalas-koks-kreisa.png`, `78-jauna-montaza-ar-biblioteku.png`, `79-skices-tuvinasana.png`, `80-spoguloti-4-apli.png`.

**Piecdesmit ceturtā kārta (tukša jauna detaļa un redzami detaļu koki):**
- **Jauna detaļa vairs neparāda demo plāksni ar diviem caurumiem.** `newDocument()` un `newAssembly()` sāk ar tukšu scēnu; `partVisible` sākumvērtība ir `false`, un demontāžas plāksne netraucē veidot skices un detaļas.
- **Tukšajā operāciju kokā ir skaidri sākuma soļi**: “Izveidot skici”, “Detaļu veidotājs” un “Daļu bibliotēka”. Tie atver tieši to darbību, kas jāsāk.
- **Detaļu koki redzami uzreiz**: atlasot detaļu, tās soļi redzami kreisajā Browser panelī, un labajā Properties panelī paliek izmēri, krāsa un pārējie iestatījumi.
- **Tukša dokumenta stāvoklis saglabājas**: `.symcad` failā tiek saglabāts `partVisible`, tāpēc atkārtoti atvērta tukša detaļa paliek tukša, nevis atkal rāda demo plāksni.
- **Jauna montāža** atveras tukša un uzreiz ar **Insert** cilni, lai varētu ievietot komponentus.
- **Testi**: `new-part-check.mjs` — tukša detaļa, skices sākšana no koka, detaļas soļu koks, tukša montāža ar Insert; `npm test` papildināts ar dokumenta `partVisible` testiem. Ekrānuzņēmumi: `74-jauna-detala-tuksa.png` un `75-jauna-detala-ar-koku.png`.

**Piecdesmit trešā kārta (sākuma pogas, testu tēma, lokšņu metāls un dažādi attēli):**
- **Sākuma lapas pogas tagad novirza pareizajā vietā**: “Sākums” paliek sākuma lapā un ritina uz augšu; “Uz darbvietu” atver darbvietu; Jauna detaļa/montāža, Atvērt, Importēt, Atsauce, Saglabāt, Atjaunot, Nesenie, Bibliotēka, Pamācība, Īsinājumi un Iestatījumi katrs atver savu mērķi. Bibliotēka/iestatījumi/pamācība/īsinājumi tagad aizver sākuma lapu un atveras pāri darbvietai, tāpēc pēc aizvēršanas lietotājs paliek darbvietā, nevis atkal sākumā.
- **Paziņojumi virs sākuma lapas**: “Nav automātiski saglabāta darba” un citi toast tagad ir redzami (z-index 335), nevis paslēpti aiz sākuma ekrāna.
- **Run-Tests vairs nemaina tēmu**: testi pirms destruktīvajām pārbaudēm saglabā **visus** iestatījumus un pēc tam tos atjauno; arī `restoreDefaults` tests vairs neatstāj tumšo tēmu. Pārbaudīts ar gaišo tēmu: pēc 80 testiem `data-theme="light"` un `symcad-settings.theme="light"`.
- **Lokšņu metāls tagad ir reāla funkcija**: jauns `sheetMetalBracket` generators (pastāvīgs biezums, U-profils, iekšējais liekuma rādiuss, 2/4 caurumi), **Izklājums** ar K=0,44 liekuma pielaidi, **DXF** eksports ar OUTLINE/BEND/HOLES slāņiem, sagatave bibliotēkā un 5 pamācības tēmas.
- **Lokšņu metāla cilne ir savienota**: “Lokšņu metāla kronšteins”, “Izklājums”, “Eksportēt DXF” un “Standarta skati” vairs nav tukši placeholdery; tie atver veidotāju, pārbūvē salocīto/izklāto ģeometriju, eksportē DXF un maina skatu. Pamācībā tagad ir **65 tēmas 9 grupās**.
- **Daudz dažādāki attēli**: **69 lokalizēti ekrāni katrā valodā** (552 kopā), no tiem **65 dažādas ilustrācijas** pašā pamācībā — skices izmēri/ierobežojumi/apgriešana/teksts, stūru noapaļošana un šķautne, apļveida raksts, kaste, kaste ar vāku, dobums, caurums bez vītnes, caurums ar vītni, 4 vītņoti caurumi, iegremdēti caurumi, nošķelta cauruma mala, divi caurumi dažādās vietās, noapaļojums, šķautne, slīpums, spoguļošana, lineārie un apļveida raksti, Būla operācijas, sadalīšana, skrūve, uzgrieznis, stienis, vītņots cilindrs, 4 zobratu veidi, 3 skriemeļu veidi, skrūves+uzgriežņa montāža, kaste+skrūves, lokšņu metāls salocīts/izklāts/ar 4 caurumiem, izliekts korpuss, mērīšana, griezums, traucējumi un komandu meklēšana. Visi attēli uzņemti ar attiecīgās valodas saskarni.
- **38 detalizēti “Noderīgi zināt” apraksti katrā valodā** (304 teksti) par visām galvenajām darbplūsmām, tostarp skici, caurumiem, vītnēm, lokšņu metālu, montāžu, mērīšanu, griezumu un traucējumiem.
- **Montāžas tēma**: jauns `assembly` pamācības tips ar soli pa solim (bibliotēka → novietošana X/Y/Z → traucējumu pārbaude) un diviem montāžas attēliem. Pārbaudes ekrānuzņēmumi: `72-pamaciba-zobrati.png` (4 zobratu galerija) un `73-pamaciba-lokshnu-metals.png` (2 lokšņu metāla attēli).
- **Profesionālās pārbaudes**: `professional-check.mjs` — **visas 24 sākuma pogas**, visas **11 iestatījumu sadaļas**, **80/80** iekšējie testi ar saglabātu gaišo tēmu, lokšņu metāla izveide un Izklājums (1815 → 1212 virsotnes). `tutorial-check.mjs` — 65 tēmas, 9 grupas, 8 valodas un lokalizēti galerijas attēli. `npm test` — **84/84** ar lokšņu metāla, attēlu un tulkojumu testiem; typecheck tīrs, build veiksmīgs.

**Piecdesmit otrā kārta (lokalizēti pamācības attēli un plašāki apraksti):**
- **16 ekrānuzņēmumi katrā no 8 valodām** (kopā **128 attēli**): sākums, darbvieta, skice, izspiešana, caurums, vītne, bibliotēka, zobrats, skriemelis, skrējratu korpuss, operāciju koks, Oshkosh M-ATV, iestatījumi, AI, īsinājumi un pati pamācība. Visi uzņemti ar **attiecīgajā valodā pārslēgtu saskarni**, nevis vienā valodā ar pārtulkotu virsrakstu.
- **Katrai no 42 tēmām tagad ir vismaz viens attēls**, bet svarīgākajām darbplūsmām (skice, izspiešana, caurums, vītne, zobrats, skriemelis, bibliotēka, operāciju koks, mašīna) — **divu attēlu galerija**: komanda un rezultāts.
- **20 detalizēti “Noderīgi zināt” apraksti katrā valodā** (160 teksti): precizē urbšanas diametru, vītnes soli, noapaļošanas malas, zobratu moduli, skriemeļa rievas, operāciju koka rediģēšanu, rasējumu detaļas, bibliotēkas recepti, importa formātus, eksportu, iestatījumus, AI un īsinājumus.
- **Galerija ar `object-fit: contain`**, lai ekrānuzņēmums netiktu nogriezts; attēla paraksts un valoda mainās līdz ar pamācības valodu.
- **Attēla palielināšana**: jebkuru ekrānuzņēmumu var atvērt gandrīz pilnā ekrānā (`tutorial-lightbox`), lai sīkie dialogi un izmēri būtu salasāmi; aizvēršana ar klikšķi vai X.
- **Stabili testa selektori**: `data-command`, `data-tab`, `data-kind`, `data-preset` un `data-topic`, lai lokalizēto attēlu ģenerēšana un pārbaudes nestrādātu ar 8 valodu tekstiem.
- **Pārbaudīts**: `tutorial-check.mjs` pārslēdz visas 8 valodas, pārbauda virsrakstu, “Noderīgi zināt” tekstu (>60 rakstzīmes), 42 tēmas, attēla palielināšanu un to, ka galerijas attēls nāk no `loc-<valoda>-sketch`; saglabāti `69-pamaciba-<valoda>.png` (8 attēli). `npm test` — **61/61**, typecheck tīrs, build veiksmīgs.

**Piecdesmit pirmā kārta (pilna pamācība 8 valodās ar attēliem):**
- **Jauns pamācības centrs** (`components/tutorial/TutorialCenter.tsx`) ar **42 tēmām** septiņās grupās: Sākums, Dizains un skices, Cietvielu rīki, Zobrati un skriemeļi, Bibliotēka un operāciju koki, Faili un apmaiņa, Iestatījumi un AI.
- Katrai tēmai: **attēls**, īss apraksts, **soli pa solim instrukcija** un navigācija uz iepriekšējo/nākamo.
- **8 valodas** (lv, ru, en, de, uk, lt, et, kk): tulkojumi gan virsrakstiem, gan aprakstiem, gan soļiem; valodu var pārslēgt pašā pamācībā.
- Soļu teksts izmanto **jau tulkotās SymCad pogu etiķetes**, tāpēc instrukcija vienmēr atbilst saskarnei (piem., “Nospiediet „Noapaļot”.”).
- **Meklēšana**, grupu izvēlne un 21 ilustrēts ekrānuzņēmums (`assets/tutorial/`).
- Atverama no sākuma ekrāna **“Pirmā pamācība”** un no virsrakstjoslas grāmatas pogas; vecais īsais pamācības modālis aizstāts.
- **Pārbaudīts**: `tutorial-check.mjs` — 42 tēmas, attēls ielādēts (1850 px), pārslēgšanās uz krievu valodu; ekrānuzņēmumi `67-pamaciba.png`, `68-pamaciba-ru.png`; `npm test` — **57/57**.

**Piecdesmitā kārta (uzlabots parametriskās mašīnas izskats un kameras fit):**
- **Mašīna tagad izskatās kā bruņu auto**: smilšu krāsa (`#c2a878`), **slīps pārsegs un slīps vējstikls** (jauna `wedge` operācija), 4 lieli riteņi ar arkām un spārniem, buferi, reste, lukturi, sānu logi, durvju paneļi, spoguļi, snorkelis, jumta lūka, vinča un 2 antenas — **43 soļi**.
- **Kameras fit izlabots**: kad scēnā parādās jauns tīkls, “Ietilpināt” pārrēķinās vēlreiz, tāpēc lielie modeļi vairs neatveras tukši.
- Parametriskā versija paliek bibliotēkā līdzās **STL versijai** (100% izskats); abas ir redzamas un lietojamas.
- **Testi**: `npm test` — **57/57**; ekrānuzņēmumi `65-oshkosh-parametrisks.png`, `66-oshkosh-parametrs-urbums.png`.

**Četrdesmit devītā kārta (uzlabots parametriskais M-ATV):**
- Parametriskā mašīna pārbūvēta **1:10 mērogā (620 mm)** ar **41 soli**: bruņu virsbūve, pārsegs, kabīne, jumts, buferi, 4 spārni, 4 riteņu arkas, 4 riepas, 4 diski, 5 restes spraugas, 2 lukturi, vējstikls, 2 sānu logi, 2 durvju paneļi, 2 spoguļi, snorkelis, jumta lūka, vinča, 2 antenas.
- Modelis tagad **stabili attēlojas skatā** (iepriekš 6,2 m versija bija ārpus kameras robežām).
- Joprojām saglabāta arī **STL kartīte** 100% vizuālai atbilstībai; parametriskā versija ir rediģējama, bet vienkāršota.
- **Testi**: `npm test` — **57/57**; ekrānuzņēmumi `65`, `66`.

**Četrdesmit astotā kārta (parametriska M-ATV mašīna ar rediģējamām pazīmēm):**
- **Jauns bibliotēkas paraugs “Oshkosh M-ATV (parametrisks koks)”** ar **29 soļiem**:
  - Virsbūve 6200×2500×1100 (R350, 45° mala), pārsegs, kabīne, jumts, priekšējais/aizmugurējais buferis,
  - 4 riteņu arkas (caurumi Ø1600), 4 riteņi (Ø1500×500), 4 diski (Ø850),
  - reste, 2 lukturi, vējstikls, 2 sānu logi, 2 spoguļi, jumta lūka, 2 antenas.
- **Katru urbumu, izgriezumu, slīpumu un izmēru var mainīt atsevišķi**, kā arī dzēst/pārkārtot soli. Pārbaudīts: riteņa arkas cauruma diametrs **1600 → 1200 mm** pārbūvēja modeli.
- **STL versija paliek** kā atsevišķa kartīte “Oshkosh M-ATV (STL, 1:10)” 100% vizuālai atbilstībai; parametriskā versija ir rediģējama, bet vienkāršota forma.
- Ekrānuzņēmumi: `65-oshkosh-parametrisks.png`, `66-oshkosh-parametrs-urbums.png`; `npm test` — **57/57**.

**Četrdesmit septītā kārta (katram mašīnas gabalam reāli izmēri):**
- **Katram no 6 importētajiem gabaliem** (virsbūve, 4 riteņi, antenas) tagad ir **Garums, Platums, Augstums** milimetros un **X/Y/Z nobīde**, nevis tikai mērogs.
- Parametri tiek inicializēti no katras daļas faktiskā bounding-box izmēra (noapaļoti līdz 0,1 mm).
- Mainot jebkuru izmēru, pārbūvējas tikai attiecīgā daļa; pārbaudīts: virsbūves garums **700 mm**, koka rindā `700 × 297 × 221`, modelis pārbūvēts.
- Ekrānuzņēmums `64-oshkosh-stl-tree.png`; rindas `["Virsbūve","Ritenis"×4,"Antenas"]`; katrai 6 parametri; `npm test` — **57/57**.
- **Piezīme**: izmēri tiek piemēroti kā STL daļas bounding-box mērogošana pa asīm (nevis B-Rep parametri), tāpēc tie ir precīzi kā ārējie gabarīti, bet ne kā atsevišķas konstruktīvas pazīmes.

**Četrdesmit sestā kārta (katra importētā daļa rediģējama pa izmēriem):**
- **Katram no 6 STL daļu soļiem** tagad ir atsevišķi parametri: **Mērogs X, Mērogs Y, Mērogs Z** un **nobīde X, Y, Z** (`importedBase` operācija).
- Mainot kādu no tiem, tiek pārbūvēta **tikai attiecīgā daļa** (virsbūve, konkrētais ritenis vai antenas) un tā tiek apvienota ar pārējām.
- Pārbaudīts: virsbūves **Mērogs X = 0,8** pārbūvēja modeli un koka rindā parādījās `×0.8 / 1 / 1`; ekrānuzņēmums `64-oshkosh-stl-tree.png`, rindas `["Virsbūve","Ritenis"×4,"Antenas"]`, katrai 6 parametri.
- **Testi**: `npm test` — **57/57**.
- **Piezīme**: importētai STL daļai izmērus maina ar mēroga asīm (proporcionāli), nevis ar parametriskiem diametra/garuma laukiem; parametriskie zobrati, skriemeļi un rasējumu detaļas joprojām ir pilnībā parametriski.

**Četrdesmit piektā kārta (STL sadalīts soļu kokā):**
- **STL sadalīts 6 ģeometriskās daļās** pēc trijstūru telpiskās piederības: **virsbūve, 4 riteņi, antenas** (attiecīgi 19,4 MB + 4×2,8–2,9 MB + 5,8 MB). Daļas saglabātas `content/models/truck/` (0.13.77: lejupielādējams saturs, nevis pakotnē iekļauti faili).
- **Bibliotēkas kartīte “Oshkosh M-ATV (STL, 1:10)”** tagad ievieto **6 soļu koku**:
  1. **Virsbūve**
  2. **Ritenis** ×4
  3. **Antenas**
- Katru soli var **izdzēst, pārvietot, izslēgt un mainīt mērogu**; `importedBase` soļi tagad tiek **apvienoti** (nevis aizstāti), tāpēc dzēšot riteni pazūd tikai tas.
- **Pārbaudīts**: `truck-tree.mjs` — koka rindas `["Virsbūve","Ritenis","Ritenis","Ritenis","Ritenis","Antenas"]`; `npm test` — **57/57**.
- **Piezīme**: dalījums veikts pēc ģeometrijas (4 riteņu centri un augšējās antenas), tāpēc riteņu robežas var nedaudz pārklāties ar arkām; visa virsbūve paliek vienā solī.

**Četrdesmit ceturtā kārta (importētā Oshkosh M-ATV STL kā koks):**
- **ZIP izpakots** un STL (`oshkosh-m-atv.stl`, 36,5 MB, 2,29 milj. virsotņu) iekļauts `assets/models/` un Vite buildā.
- **Bibliotēkā jauna kartīte “Oshkosh M-ATV (STL, 1:10)”**: ielādē STL, orientē Z-up → Y-up, mērogo uz 620 mm (1:10 displeja modelis), centrē uz ass sākumpunktu un ievieto scenā.
- **Operāciju koks**: modelis tiek ievietots ar vienu soli **“Importētā virsbūve”** (`importedBase`), kura mērogu var mainīt; STL ģeometrija tiek reģistrēta `registerImportedModel`, un pēc dokumenta atvēršanas tā atkal tiek piesaistīta no saglabātā tīkla.
- **Pārbaudīts**: `truck-tree.mjs` — STL ielādēts, koka solis “Importētā virsbūve” redzams; ekrānuzņēmumi `63-oshkosh-stl.png`, `64-oshkosh-stl-tree.png`; `npm test` — **57/57**.
- **Piezīme**: STL ir viens fiksēts tīkls, tāpēc kokā ir viens importētās virsbūves solis (ar rediģējamu mērogu), nevis atsevišķi riteņu/virsbūves parametri. 1:10 mērogs izvēlēts, lai 6,2 m modelis stabili attēlotos skatā.

**Četrdesmit trešā kārta (automašīnas operāciju koks):**
- **Jauns bibliotēkas paraugs “Sporta automašīna (operāciju koks)”** ar **19 soļiem**: Pamatne (virsbūve 4500×1900×650, R260, 45° mala), 3 Plāksnes (salons, pārsegs, bagāžnieks), 4× Caurums (riteņu arkas), 4× Bose (riteņi, ass Z), Kabata (reste), 2× Kabata (lukturi), 2× Kabata (sānu logi), 2× Kastes bose (spoguļi).
- Katru soli var **dzēst, pārvietot, izslēgt un mainīt izmērus**; automašīna tiek pārbūvēta no jauna.
- **Kameras labojumi lieliem modeļiem**: `far` palielināts līdz 100 000 mm un fit distancei noteikts minimums **2,6× rādiuss**, lai kamera nepaliktu modeļa iekšpusē.
- **Pārbaudes**: `npm test` — **57/57** (ieskaitot automašīnas koka testu); `car-tree.mjs` — 19 soļi; ekrānuzņēmumi `62-automasina-modelis.png`, `62-automasina-feature-tree.png`.
- **Godīgi**: automašīna ir stilizēta, no CSG primitīviem veidota modeļa koka versija (virsbūve, salons, riteņi, reste, lukturi, logi, spoguļi), nevis oriģinālā organiskā virsmu modeļa precīza kopija — tādu nevar iegūt ar Būla operācijām.

**Četrdesmit otrā kārta (bibliotēka tikai ar operāciju kokiem):**
- **Bibliotēka attīrīta no dublējošām ģeneratora kartītēm**: tagad tieši **14 paraugi** trijās sadaļās — **3 rasējumu detaļas** (korpuss, kronšteins, kārba), **8 zobrati**, **3 skriemeļi**. Katrai kartītei redzama atzīme **KOKS**.
- **Visas kartītes ievieto feature tree**; vecās atsevišķās “operāciju koka” kartītes un dublējošās skriemeļu/zobratu ģeneratora kartītes noņemtas.
- **Saglabātie bibliotēkas ieraksti** ar ģeneratora recepti ievietošanas brīdī automātiski pārvēršas kokā; vecajiem STL-only ierakstiem paliek transformācija (tiem nav operāciju receptes).
- **Pārbaudīts**: `library-trees.mjs` — **14 kartītes / 14 KOKS atzīmes**, ekrānuzņēmums `61-biblioteka-visi-koki.png`; `npm test` — **56/56**.

**Četrdesmit pirmā kārta (visi bibliotēkas ieraksti → operāciju koki):**
- **Visas bibliotēkas kartītes** (3 rasējumu detaļas, 8 zobrati, 3 skriemeļi, 3 koku paraugi) tagad ievieto **feature tree**, nevis ģeneratoru. Pārbaudīts: rasējuma kartīte “Skrējratu korpuss” ievieto 8 soļu koku.
- **Saglabātie bibliotēkas ieraksti**: ja ierakstam ir saglabāta ģeneratora recepte, tas ievietošanas brīdī tiek automātiski pārvērsts par tādu pašu koku (`featureTreeForGenerator`). Tas attiecas uz korpusu, kronšteinu, kārbu, skriemeļiem, zobratiem un vispārīgiem skriemeļiem.
- **Poga “Pārvērst par operāciju koku”**: jebkuram atlasītam ģeneratora modelim Parametru panelī. Pārbaudīts: parastais “Zobrats” no detaļu veidotāja pārvēršas par viena soļa koku “Zobrata profils”, kuru var rediģēt un dzēst.
- **Pārbaudes**: `convert-tree.mjs` — **2/2**; `all-trees.mjs` — **4/4**; `npm test` — **56/56**; ekrānuzņēmums `60-parvert-par-koku.png`.
- **Piezīme**: ļoti vecus, tikai kā STL saglabātus bibliotēkas ierakstus nevar sadalīt soļos, jo tiem nav saglabātas operāciju receptes; tiem paliek transformācijas rediģēšana.

**Četrdesmitā kārta (visi bibliotēkas paraugi kā operāciju koki):**
- **Visas bibliotēkas detaļas tagad tiek ievietotas kā feature tree**, nevis tikai ģeneratori:
  - 3 rasējumu detaļas (korpuss, kronšteins, kārba) → attiecīgie koki (8/12/19 soļi),
  - 8 zobrati → “Zobrata profils” solis ar rediģējamu zobu skaitu, moduli, biezumu un urbumu,
  - 3 skriemeļi → 5 soļu koks: **Cilindra pamatne → Rievu raksts → Bose (rumba) → Caurums (urbums) → Caurums (šķērscaurums)**.
- **Jaunas operācijas**: `cylinderBase`, `groovePattern` (V-rievas ar LatheGeometry griezēju), `gearBase` (zobrata profils ar tipu 0–7 un zobrata tipa parametriem).
- **Pārbaudīts ar E2E**: skriemeļa 5 soļi, **rievu dzēšana** (24 354 → 6 708 virsotnes), zobrata zobu skaits kokā **24 → 30** (2 016 → 2 232 virsotnes). Ekrānuzņēmumi `58`, `59`.
- **Testi**: `npm test` — **56/56**; `all-trees.mjs` — **4/4**.
- **Piezīme**: skriemeļiem profils, rievas, rumba, urbums un šķērscaurums ir atsevišķi dzēšami soļi. Zobratiem profils, biezums un urbums ir vienā “Zobrata profils” solī (tos var mainīt, bet ne atsevišķi dzēst), jo zoba profils tiek ģenerēts kā viens EVOLVENT profils.

**Trīsdesmit devītā kārta (operāciju koki korpusam un kronšteinam):**
- **Feature tree paplašināts** ar jaunām operācijām: **Plāksne, Kastes bose, Slīpa platforma, Ribu raksts, Caurumu raksts, Iegremdējumu raksts** (bez jau esošajām Pamatne/Dobums/Bose/Caurums/Kabata/Ventilācija).
- **Skrējratu korpuss (operāciju koks)** — 8 soļi: Pamatne 210×210×12, Plāksne augšā, Bose Ø160×80, Ribu raksts 12×, Ø65 caurums, Ø120×58 urbums, 12× caurumu raksts PCD145, 8× iegremdējumu raksts PCD105. Katru soli var dzēst, pārvietot, izslēgt un mainīt izmērus.
- **Atbalsta kronšteins (operāciju koks)** — 12 soļi: Pamatne 65×50×6, divas kastes boses, 45° platforma, divas Ø26 boses, divi Ø20 caurumi, četri Ø4 caurumi.
- **Bibliotēkā** tagad trīs operāciju koku paraugi: elektronikas kārba (19 soļi), skrējratu korpuss (8), atbalsta kronšteins (12).
- **Pārbaudīts**: korpusa ribu solis izdzēsts (26 445 → 27 108 virsotnes, 8 → 7 soļi), koks pārbūvēts; `feature-tree-parts.mjs` — **3/3**; ekrānuzņēmumi `55`–`57`.
- **Testi**: `npm test` — **54/54**.
- **Atlikušais darbs**: 3 skriemeļu un 8 zobratu pārvēršana par tādiem pašiem kokiem (profils, rievas, rumba, urbums, šķērscaurums; zobiem — profils, biezums, urbums, vainags/planētas).

**Trīsdesmit astotā kārta (īsts, rediģējams feature tree):**
- **Operāciju koks ar dzēšanu un pārkārtošanu**: jauns `features/geometry/featureTree.ts` un `components/solid/FeatureTreePanel.tsx`. Katrs solis ir operācija (Pamatne, Dobums, Bose, Caurums, Kabata, Ventilācijas raksts); to var **izdzēst, pārvietot augšup/lejup, izslēgt un mainīt izmērus**, un detaļa tiek pārbūvēta no jauna, izpildot atlikušos soļus secībā.
- **Bibliotēkā jauns paraugs “Elektronikas kārba (operāciju koks)”** ar **19 solīm**: pamatne 160×100×50 R10/45°, dobums 2,5/3 mm, 6 boses, 6 vītņotās atveres, 4 priekšējie savienotāju caurumi, ventilācijas raksts. Dzēšot soli, pazūd attiecīgā ģeometrija; pārkārtojot, mainās Būla operāciju secība.
- **Koks saglabājas dokumentā**: `features` tiek ierakstīts `.symcad` failā un atjaunots pēc faila atvēršanas.
- **Izmēru kalkulators**: `max-height` + ritināšana, kompaktākas pogas un pareizs novietojums — visas pogas vairs neizkritīs ārpus skata.
- **Valodu kontrasts**: sākuma ekrāna valodu `select` un `option` tagad ir gaiši ar tumšu tekstu.
- **Trīs skriemeļi bibliotēkā** ar parametriskiem ģeneratoriem (zobu 40T, 3 rievu, 5 rievu) un tulkojumiem 8 valodās.
- **Pārbaudes**: `npm test` — **53/53** (tai skaitā feature tree dzēšana/pārkārtošana); `feature-tree.mjs` — **4/4** (19 soļi, dzēšana, pārkārtošana, izmēra maiņa); `pulley-presets.mjs` — **6/6**; ekrānuzņēmumi `51`–`54`.
- **Darbības joma**: pilns rediģējams koks šobrīd ir elektronikas kārbas paraugam un jebkuram kokam, kas sākts no tā. Pārējām rasējumu detaļām (korpuss, kronšteins, zobrati, skriemeļi) Parametru panelī redzams “Būvēts ar” recepšu saraksts ar pogām un izmēriem, bet tie vēl nav pārvērsti par dzēšamiem/pārkārtojamiem soļiem — tas ir nākamais solis katrai detaļai atsevišķi.

**Trīsdesmit septītā kārta (kalkulators, valodu kontrasts, skriemeļi un operāciju saraksts):**
- **Izmēru kalkulators vienmēr pilnībā redzams**: panelim tagad ir `max-height: calc(100% - 16px)` un ritināšana, kompaktākas pogas (26 px), augstāks `z-index` un pareizs novietojuma ierobežojums (300 px rezerve apakšā). Iepriekš tas tika novietots pēc 232 px augstuma, tāpēc apakšējās pogas izgāja ārpus skata. Tas pats attiecas uz ātrā izmēra logu.
- **Sākuma ekrāna valodu saraksts**: `select` tagad ir gaišs ar tumšu tekstu un `option { color:#17202b; background:#fff }`, tāpēc tumšajā tēmā valodu nosaukumi vairs nav balti uz balta.
- **Trīs skriemeļi bibliotēkā** (sadaļa “SKRIEMEĻI”, tulkojumi 8 valodās):
  - **Zobu skriemelis 40T** — Ø27,5, 40 zobi, 7 mm siksna, Ø8 urbums (parametrisks: zobu skaits, solis, platums, urbums).
  - **3 rievu skriemelis** — Ø55, 3 rievas, 40° leņķis, Ø18 urbums, rumba, šķērscaurums (parametri: ārējais Ø, platums, rievu skaits/solis/platums/leņķis/dziļums, rumba, urbums).
  - **5 rievu skriemelis** — Ø104,8, 4/5 rievas, Ø45 rumba, Ø28 urbums, PCD caurumi, rieva, šķautne.
- **Operāciju saraksts “Būvēts ar”**: katram ievietotajam modelim Parametru panelī un detaļu veidotājā redzams soli pa solim, **ar kuru SymCad pogu** detaļa veidota (Skice · DIZAINS, Griezt ap asi · CIETVIELAS, Rieva · CIETVIELAS, Caurums, Vītne, Šķautne u.c.) un konkrētie izmēri katrā solī. To nodrošina `features/geometry/buildSteps.ts`.
- **Visi 7 rasējumi**: korpuss, kronšteins, elektronikas kārba, 8 zobrati (ieskaitot konusveida, tārpu, planētu, hipoidālo), 3 skriemeļi — visi kā parametriski ģeneratori ar rediģējamiem izmēriem.
- **Pārbaudes**: `npm test` — **51/51**; `pulley-presets.mjs` — **6/6**; `parametric-check.mjs` — **7/7**; ekrānuzņēmumi `47`–`50`.
- **Statuss**: visas detaļas ir rediģējamas un saglabājamas bibliotēkā. “Būvēts ar” saraksts ir operāciju recepte ar pogām un izmēriem; tā nav pilna SolidWorks tipa pārbūvējama feature tree, kur katru soli var atsevišķi izdzēst — to prasītu atsevišķu ģeometrijas kodola pārbūvi.

**Trīsdesmit sestā kārta (detaļas tagad ir parametriskas un rediģējamas):**
- **Galvenā problēma atrisināta**: rasējumu detaļas vairs nav iekodēti tīkli. Tās ir jauni **detaļu veidotāja tipi** (`flywheelHousing`, `supportBracket`, `electronicsEnclosure`) ar pilnu parametru sarakstu — tāpat kā Kaste vai Cilindrs.
- **Rediģēšana Parametru panelī**: pēc ievietošanas labajā panelī parādās **Garums, Platums, Augstums, Sienas biezums, Grīdas biezums, Stūra rādiuss, Šķautne** u.c. Katra vērtības maiņa pārbūvē detaļu uzreiz. Pārbaudīts: elektronikas kārbas garums 160 → 200 mm pārbūvēja modeli (18 039 → 18 195 virsotnes).
- **Detaļu veidotājā** jauna sadaļa **“RASĒJUMU DETAĻAS”** ar trim detaļām; tās var atvērt, mainīt izmērus un izveidot no jauna. Poga “Mainīt izmērus un atjaunināt detaļu” rediģē jau esošo detaļu.
- **Parametri iztulkoti 8 valodās**: kopējais izmērs, flanča biezums, korpusa diametrs, aizmugures urbums, ribas, vītņotie caurumi, urbuma diametrs, iegremdējumi, pamatnes biezums, platformas izmērs, boses diametrs, sienas/grīdas biezums u.c.
- **Zobrati**: bibliotēkā visi 8 veidi; cilindriskais, slīpzobrats un iekšējais zobrats tiek ievietoti kā **parametriski zobrati** — tiem Parametru panelī var mainīt **zobu skaitu, moduli, biezumu, urbumu, profila leņķi** (pārbaudīts: 24 → 30 zobi pārbūvēja ģeometriju). Konusveida/tārpu/planētu/hipoidālais/zobstienis ir salikti modeļi, kuriem rediģējama transformācija.
- **Testi**: `npm test` — **42/42** (jauni testi parametru ietekmei uz visiem trim rasējumu tipiem); `parametric-check.mjs` — **7/7** (rediģēšana, detaļu veidotājs, zobrata parametri); ekrānuzņēmumi `44`–`46`.
- **Statuss**: funkcionālā prasība — pašam mainīt izmērus — tagad ir izpildīta. Casting geometrijas līdzība vēl nav 100%: kronšteina un korpusa liešanas ribu/saplūdumu precizēšana paliek nākamais darbs.

**Trīsdesmit piektā kārta (visi 8 zobrati bibliotēkā, korpusa un kārbas precizēšana):**
- **Zobratu bibliotēka**: sadaļā **“Zobrati”** tagad ir visi 8 veidi no references lapas ar pogu “Ievietot” un tulkojumiem 8 valodās:
  - **Cilindriskais zobrats** (24 zobi, modulis 2, Ø18 urbums), **Slīpzobrats** (20° slīpums), **Iekšējais zobrats** (40 zobi), **Konusveida zobrats** (26 zobi, konusveida vainags), **Tārpu zobrats** (Ø14 tārps + 30 zobu rats), **Planētu zobrats** (48 zobu loks, 18 zobu saule, 3 planētas + nesējs), **Zobstienis un zobrats** (12/18 zobi), **Hipoidālais zobrats** (nobīdīts konusveida pāris).
  - `features/geometry/gearParts.ts`: spur/helical/internal/rack nāk no parametriskā ģeneratora; bevel/hypoid iegūti ar konusveida taperi, tārps izmanto esošo helix ģeometriju, planētu komplekts ir salikts no lokā, saules un trim planētām.
- **Skrējratu korpuss tuvāk rasējumam**: kvadrātveida **210×210** flange ar **R30** stūriem (nevis apaļš disks), apaļais Ø160 korpuss ar **8 ribām**, **12× M10×1,5 caurumi cauri visam augstumam** ar vītnēm augšpusē, **8× Ø5,8 caurumi ar Ø14×8 iegremdējumu augšpusē**, Ø120 H7 centrālais urbums un Ø65 H8 aizmugures urbums. Caurumu griešana sadalīta divās CSG pāsēs, lai saglabātu saprātīgu uzbūves laiku.
- **Elektronikas kārba**: precīzi **160×100×50**, **R10** stūri, **45° 3 mm malu šķautne** (ExtrudeGeometry bevel), 2,5 mm sienas, 4× M4 un 2× M3 boses, priekšējie Ø20/16/12/10/5 caurumi, sānu ventilācijas spraugas.
- **Pārbaudes**: `npm test` — **39/39** (jauni testi visiem 8 zobratiem un trim rasējumu detaļām); `gear-presets.mjs` — **9/9** (8 zobrati + bibliotēkas pārbaude), `drawing-parts.mjs` — **4/4**; ekrānuzņēmumi `31`–`43`.
- **Precizitātes statuss**: galvenās dimensijas, urbumu izvietojums, vītnes, sienu biezumi un 45° šķautnes ir ievērotas. Liešanas mainīgie saplūdumi (R2/R5/R6 pārejas), precīzie ribu profili un kronšteina sarežģītā ģeometrija joprojām ir parametriski tuvinājumi — nākamais darbs ir to precizēšana pēc rasējuma šķērsgriezumiem.

**Trīsdesmit ceturtā kārta (rasējumu detaļas bibliotēkā un kameras labojumi):**
- **Jauna bibliotēkas sadaļa “Rasējumu detaļas”**: trīs gatavas detaļas no pievienotajiem rasējumiem, ar pogu **“Ievietot”** un tulkojumiem visās 8 valodās:
  - **Skrējratu korpuss FHA-4501** — Ø210 flange, Ø120 H7 centrālais urbums, Ø65 H8 aizmugures urbums, Ø160 H7 spraudnis, 12× M10×1,5 vītņoti caurumi uz 180 PCD, 8× Ø5,8 caurumi ar Ø14 iegremdējumu 8 mm dziļumā, 8 radiālas ribas, augstums 95 mm.
  - **Atbalsta kronšteins** — 65×50×6 pamatne ar R5, vertikālā siena, 45° platforma, Ø26 boses ar Ø20 caurumiem, Ø4 montāžas caurumi.
  - **Elektronikas kārba** — 160×100×50, R10 stūri, 2,5 mm sienas, 3 mm grīda, 4× M4 un 2× M3 vītņotas boses, Ø20/Ø16/Ø12/Ø10/Ø5 priekšējie savienotāju caurumi, sānu ventilācijas spraugas.
- **Kameras labojumi, kas bija kritiski lielām detaļām**:
  - `OrbitControls` `maxDistance` bija **90 mm**, tāpēc jebkura detaļa virs ~100 mm (Ø210 korpuss, 160 mm kārba) nevarēja tikt ietilpināta — kamera palika detaļas iekšpusē. Tagad robeža ir 20 000 mm.
  - Ja skata virziens ir gandrīz vertikāls, `lookAt` kļūst deģenerēts un skats paliek tukšs; tagad šādā gadījumā tiek izmantots izometriskais virziens.
- **Pārbaudes**: `tests/drawing-parts.test.ts` pārbauda visu trīs detaļu izmērus (210×210×98, 72×50×59, 160×100×50), galīgo ģeometriju un uzbūves laiku; `npm test` — **32/32**; `drawing-parts.mjs` — **4/4** (visas trīs detaļas ievietojas, saglabājas bibliotēkā, ekrānuzņēmumi `31`–`34`).
- **Godīga piezīme par precizitāti**: šīs versijas ģeneratoros ir ievērotas rasējuma galvenās dimensijas, urbumu izvietojums, vītnes un sienu biezumi, bet liešanas radiālie ribiņu tīkli, mainīgie R2/R5/R6 saplūdumi un 45° šķautņu precīzā ģeometrija ir parametriski tuvinājumi — mesh CAD kodols vēl neprot B-Rep liešanas saplūdumus. Nākamais solis ir katras detaļas precizēšana pēc konkrētā rasējuma sadaļu izmēriem.

**Trīsdesmit trešā kārta (0.12.0 — acumirklīga palaišana, sākuma ekrāns, vītnes un Cietvielas pārbaudes):**
- **Palaišana bez 10 minūšu gaidīšanas**: `SymCad.bat` tagad startē Electron uzreiz (izmērīts `app ready ≈ 50–90 ms`, logs redzams pēc ~0,4 s), bet avotu pārbūve notiek **fonā** (`.tmp\rebuild.log`). Ja fona pārbūve beidzas, darbojošā lietotne piedāvā restartu ar jauno kodu. Vajadzības gadījumā sinhronā pārbūve joprojām pieejama `SymCad-sinhrona-pabuve.bat`.
- **Sākuma ekrāns** (`components/start/StartScreen.tsx`): katrā startā redzams zīmola sākumlogs ar pogām **Jauna detaļa, Jauna montāža, Atvērt, Importēt STL un citus failus, Izstrādājumu bibliotēka, Pirmā pamācība, Atsauce, Īsinājumtaustiņi, Iestatījumi, Nesenie, Valoda, Aizvērt** un “Uz darbvietu” (Esc). Papildus ir **“Piemēri”** rinda ar zīmētām skrūves, uzgriežņa un zobrata kartītēm, kas vienā klikšķī atver detaļu veidotāju ar pareizo saimi. Bibliotēka un īsinājumi atveras **virs** sākuma ekrāna (modāļu `z-index` pacelts virs tā), tāpēc pēc aizvēršanas lietotājs atgriežas sākumlapā.
- **Sākuma ekrāna tulkojumi**: jauns `i18n/start.ts` ar visām astoņām valodām (lv, ru, en, de, uk, lt, et, kk); iepriekš citās valodās bija redzami latviešu noklusējuma teksti.
- **Vītne tuvāk fotogrāfijām**: 96 soļi uz apgriezienu, vītnes izejas rampa pirmajā/pēdējā ceturtdaļapgriezienā; skrūves sešstūra galvai un uzgrieznim pievienotas **nošķautnes** (`prism(..., edge)` un `extrudeSilhouette` bevel), tāpēc malas ķer gaismu kā fotogrāfijās. Uzgrieznim un stienim urbuma mute jau iepriekš tika iegremdēta ar CSG.
- **“Sadalīt ķermeni” salabots**: poga iepriekš tikai rādīja paziņojumu. Tagad `splitMeshGeometry()` sadala atlasīto ķermeni divās pusēs ar CSG plakni, abas daļas parādās kokā (`· A`, `· B`) un viena Ctrl+Z atjauno sākotnējo daļu.
- **Ctrl+N / “Jauns dizains” tīra scenu**: iepriekš jaunais dokuments paturēja iepriekšējās importētās/generētās daļas; tagad tīkli tiek notīrīti un tīklu vēsture nodzēsta. Tas pats “Jauna montāža” gadījumā.
- **Tīklu Atcelt/Atgriezt**: `useToolStore` glabā līdz 40 tīklu stāvokļiem; Ctrl+Z vispirms atceļ ģeometrijas izmaiņas (pievienošanu, dzēšanu, Būla operācijas, sadalīšanu), pēc tam dokumenta izmaiņas.
- **Bibliotēkas poga redzama**: atlasot jebkuru ģenerēto/importēto daļu, Parametru panelī ir **“Pievienot bibliotēkai”** un **“Daļu bibliotēka”**; dialoga rindās ir **“Ievietot”**, kas uzreiz ievieto daļu scenā.
- **E2E pārbaudes ar ekrānuzņēmumiem** (`docs/screenshots/`):
  - `solid-sweep.mjs` — **38/38**: Kaste, Cilindrs, Sfēra, Konuss, Torus, Prizma, Vītne, Noapaļot, Šķautņot, Dobt, Caurums, Slīpums, Sabiezināt, Spoguļot, Lineārs/Apļveida raksts, Sadalīt ķermeni, Nogriezt/Apvienot/Krustot — katrai darbībai pārbaudīts arī **Atcelt**.
  - `sketch-sweep.mjs` — **4/4**: taisnstūra skice → **Izspiest, Griezt ap asi, Vilkt pa ceļu, Savienot profilus**.
  - `sketch-holes.mjs` — **5/5**: skicē uzzīmēts taisnstūris un **4 apļi**, pēc tam Cietvielas → Caurums → “Pievienot skices caurumus” izveido četrus **vītņotus urbumus** tieši skices pozīcijās (`28-plaksne-ar-skices-urbumiem.png`), un Ctrl+Z atgriež sākotnējo 24 virsotņu kasti.
  - `start-check.mjs` — **9/9**: sākuma ekrāns latviski/krieviski/angliski, bibliotēka, īsinājumi, atgriešanās sākumlapā, piemēru kartīte.
  - `thread-shots.mjs` — skrūve ar ārējo vītni (`22-skruve-vitne.png`), uzgrieznis ar iekšējo vītni (`23-uzgrieznis-vitne.png`, `23b-uzgrieznis-augsa.png`), stienis ar abām vītnēm (`24-stienis-ar-vitni.png`), plāksne ar vītņotu un vienkāršu caurumu (`25-plaksne-ar-vitni.png`), daļa bibliotēkā (`26-dalu-biblioteka.png`).
  - `ai-check.mjs` — **2/2**: “Teksts uz CAD” un “Rasējuma analīze” atver AI logu; bez API adreses tas rāda norādi uz iestatījumiem.
- **Kļūda, kas izraisīja tukšu logu**: Cauruma/Slīpuma/Dobt/Sabiezināt ķeksīši (`SolidFeatureDialog`) lasīja `event.currentTarget` atliktā `setOptions` atjauninājumā. React to izpilda pēc notikuma, kur `currentTarget` jau ir `null`, tāpēc pēc ķeksīša nospiešanas viss React koks nomira un logs palika melns. Tagad vērtība tiek nolasīta notikuma brīdī. Tas bija īstais iemesls, kāpēc vītņotie urbumi “pazuda”.
- **Ātrāki vītņotie urbumi**: visi urbumu griezēji tagad tiek apvienoti **vienā CSG operācijā** (iepriekš katrs caurums bija atsevišķa CSG pase arvien lielākam rezultātam), urbumu vītnei 48 soļi/apgriezienu, un liekais CSG iegremdējums katram caurumam noņemts. Četri vītņoti urbumi tagad izveidojas stabili (~107 tūkst. virsotņu) un ir skaidri redzami.
- **Iekšējās vītnes tests**: `tests/internal-thread.test.ts` pārbauda, ka uzgriežņa un stieņa vītne tiešām izvirzās urbumā, nevis paliek urbuma sienā; `tests/threaded-holes.test.ts` pārbauda četru urbumu CSG un galīgo ģeometriju; `tests/split-body.test.ts` pārbauda sadalīšanas tilpumu.
- **Pārbaudes**: `npm run typecheck` tīrs; `npm run build` (~2397 renderer moduļi); vitest **28/28** (tai skaitā sadalīšanas tilpums, iekšējās vītnes izvirzījums urbumā un četru vītņotu urbumu CSG); pilnais E2E ar īstiem failu dialogiem **13/13** (saglabāšana, atvēršana, noapaļojums ar divām malām, atkārtota palaišana); Cietvielas **38/38**, skices → Cietvielas **4/4**, skices urbumi **5/5**, sākuma ekrāns **9/9**, AI logi **2/2**.

**Trīsdesmit otrā kārta (0.12.0 — zīmēšanas, noapaļojuma, vītnes un apmaiņas labojumi):**
- **Melnās bedres 3D skatā novērstas**: jauna detaļa (kaste, cilindrs, importēts STL) tika novietota tieši uz demonstrācijas “Mounting plate”, kurai ir tādi paši 80×20×60 mm; abas virsmas z-fightoja un izskatījās kā lieli melni trijstūri. Tagad, tiklīdz scenā parādās īsta detaļa, demonstrācijas plāksne tiek paslēpta (`setPartVisible(false)`), bet to joprojām var ieslēgt kokā.
- **Ātra šķautņu atpazīšana**: `detectEdges` katru soli meklēja visus atlikušos segmentus (O(n²)), tāpēc blīvs skrūves STL (~30–60 tūkst. trijstūru) iesaldēja UI pat minūtēm. Tagad segmenti ir indeksēti pēc galapunktiem; 32 000 trijstūru tests izpildās ~0,2–0,35 s. Tas novērš arī “pēc 10 minūtēm izmēru maiņa sāk strādāt” sajūtu.
- **Gaišā tēma / Noapaļot**: `.solid-side-toggle` izmantoja tikai tumšajai tēmai definēto `--surface-2` krāsu ar tumšu fallback; tagad fons ir `--panel-raised`, teksts `--text`. Poga “Ārējā / Iekšējā” ir salasāma abās tēmās.
- **Viens izmēru logs**: skices elementa izmēri vairs neparādās vienlaikus kreisajā peldošajā inspektorā, labajā Parametru panelī un apakšējā joslā. Palicis viens — labais Parametru panelis; pēc līnijas/teksta uzzīmēšanas elements tiek uzreiz atlasīts. Apakšējie dubultie teksta lauki noņemti.
- **Teksta pārvilkšana ar peli**: teksts (un citi skices elementi) tagad tiek vilkts ar Select rīku; pārbaudīts pārbūvē, teksts pārvietojās par 120 px.
- **Noapaļojuma priekšskatījums**: atverot Noapaļot/Šķautņot, garākā mala tiek automātiski atzīmēta, tāpēc 3D skatā uzreiz redzams reāls rezultāts. Malas var atzīmēt ar peli; kursoram tuvojoties, tuvākā mala iekrāsojas gaiši zilā krāsā. Globālais “Ārējā/Iekšējā” slēdzis tagad redzams vienmēr un piemēro izvēli visām atzīmētajām malām; katrai malai joprojām ir savs slēdzis.
- **Šķautnes leņķis tiešām strādā**: šķautņošanas profils izmanto `angle` (45° pēc noklusējuma), nevis vienmēr vienādas kājas; 30° un 45° dod atšķirīgu tilpumu. Iekšējais radiuss uz ārējās malas ir ceturtdaļcilindra rieva (`πr²/4`), bet uz iekšējā stūra — aizpildīts noapaļojums.
- **CSG tīrīšana**: pēc Būla operācijas tiek sametinātas virsotnes, izmestas deģenerētas un dublētas koplanāras virsmas, kas citādi z-fightoja un krāsoja veselus laukumus melnus. Taisnām malām griezējs tiek ekstrudēts ar īstiem galiem; liekais pagarinājums tiek noņemts iekšējiem stūriem.
- **Vītne**: “Vītne” tagad veido **vītni uz cilindra** (jauns `threadedCylinder` tips ar diametru, garumu, soli un galu šķautni), nevis tikai skrūvi. Uzgriežņa iekšējā vītne tika būvēta uz āru metāla iekšienē, tāpēc caurums izskatījās gluds; tagad vītnes crest iet uz iekšu no urbuma sienas. Skrūvei saglabāts 45° gala šķautnes konuss. Vītnes solis palielināts līdz 64 soļiem uz vijumu.
- **STL imports**: STL tiek pārbūvēts kā neindeksēts tīkls un normāles tiek aprēķinātas plakaniski. Iepriekš faila izlīdzinātās normāles “pazuda” vītni un šķautni; tagad tās ir redzamas.
- **Standarta failu apmaiņa**: imports papildus STL/OBJ/PLY atbalsta **GLB, glTF un 3MF**; eksports papildus STL/OBJ/PLY atbalsta **GLB**. Pogas ir gan `Tīkls`, gan `Ievietot` cilnē. GLB imports/eksports pārbaudīts ar īstu saglabāšanas dialogu (3924 baitu GLB, `glTF` magic) un atpakaļ ielādi.
- **Bibliotēka**: jauna lentes poga `Ievietot › Pievienot bibliotēkai`, kas saglabā pašreizējo modeli pirmajā bibliotēkas kategorijā; dialogs jau rāda “Pievienot modeli” gan augšā, gan kājenē.
- **Redzams / Drīzumā**: acs poga kokā vairs nepaslēpj pašu koku — tā rāda/paslēpj visas detaļas; “Kopēt” dublē atlasīto tīklu vai paziņo, ka nekas nav atlasīts, nevis rāda “Drīzumā”. Dzēšana bez atlases arī vairs nerāda “Drīzumā”.
- **Testu izolācija**: `SYMCAD_PROFILE_DIR` un `SYMCAD_DATA_DIR` ļauj testiem izmantot atsevišķu profilu un datu mapi, tāpēc iepriekšējais autosave nepievieno scenā otru kasti.
- **Pārbaudes**: `npm run typecheck` tīrs; `npm test` — **22/22** testi (tai skaitā šķautņu tilpumi, 32k trijstūru veiktspēja, GLB round-trip, vītnes un dokumenta round-trip); `npm run build` — 2392 moduļi, JS 4,26 MB. E2E ar īstiem dialoglodziņiem: 10/12 (divas pārbaudes krīt tikai testa UI automatizācijas dēļ — saglabāšanas dialogs netika aizvērts; pats dokuments ar malu operāciju tika ierakstīts).

> **Validācijas statuss.** `npm run typecheck` iziet bez kļūdām. `npm run build` apstrādāja **2379 renderer moduļus** un uzbūvēja `out/main`, `out/preload` un `out/renderer` (CSS 97.5 kB, JS 3.87 MB). 30. kārta pārbaudīta pārlūka harness: izmēru kalkulators atvērās no izmēru paneļa, `6x8` deva `=48 mm`, `4+7` pārbūvēja taisnstūri no 48 uz **11 mm**; komandu paletē 144 rindas, 6 grupu virsraksti un strādājoša aizvēršanas poga; meklēšana `dim` atrada visus četrus izmēru rīkus. Šķautņu ģeometrija pārbaudīta ar Node testu (`buildGeneratedPart` ar `edgeScope`/`edgeSide`): izmēri saglabājas, tilpumi pozitīvi. 31. kārta pēc pēdējām izmaiņām atkārtoti izgāja `npm run typecheck` un `npm run build` (2379 moduļi, CSS 97.5 kB, JS 3.87 MB). Palicis jāpārbauda manuāli pašā lietotnē uz Windows 11: skices rīku joslas izskats, ierobežojumi no atlases, teksta panelis, līnijas inspektors, noapaļošana pa stūriem, cauruma iegremdējums/CSG malas un īsceļa izveide no pogas — šajā vidē to nevar izdarīt.
> ```bash
> npm install
> npm run typecheck
> npm run icons
> npm run dev
> ```
> Ātrai palaišanai: divklikšķis uz **`SymCad.bat`** (lietotne atveras uzreiz; pirmajā reizē tā pati izveido **SymCad** īsceļus ar logotipu darbvirsmā, Start izvēlnē un projekta mapē). Ja nepieciešama garantēti svaiga koda palaišana ar sinhronu pārbūvi, izmanto `SymCad-sinhrona-pabuve.bat`; diagnostikai `SymCad.bat --debug`.

## 1) Mērķis
Izveidot nākamās paaudzes lokālu datorlietotni (Electron/Tauri - prioritāte Electron.js sākumā, ar iespējamu migrāciju uz Tauri vēlāk) līdzīgu Fusion 360/SolidWorks ar:
- Fusion 360 stila interfeisu (augšējā rīkjosla, kreisais Feature Tree, labais Properties/Parameters, centrālais 3D skats)
- Pilnībā pielāgojamu logu/zonu izkārtojumu (dockable/pannable/resizable, pieslēgt/atslēgt, vilkt)
- Multimodālu AI: attēls/PDF rasējums -> strukturēti parametri -> OpenCascade/Replicad ģeometrija
- `text-to-cad` iespēja (integrācija ar [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad), ieslēdzams/atslēdzams caur Skills)
- Ikonu sistēma no `icon-themes` mapes ar kontroli (ieslēgt/atslēgt, krāsa, atrašanās vieta augšējā izvēlnē)
- Tēmas: gaišā/tumšā + lietotāja pielāgotas krāsas un jauna tēma
- STL importēšana + rediģēšana
- Ekrānuzņēmums no 3D skata
- Mērīšana un citi rīki
- Daudzvalodu UI (lv, ru, en, de, uk, lt, et, kk)
- Skaists, profesionāls dizains + skaista SymCad ikona/logo
- Windows 11: iespēja uzreiz palaist programmu no īsceļa/izvēlnes

## 2) Tehnoloģiju kaudze
- [x] **Shell/App**: Electron.js (TypeScript) ar main/preload/renderer atdalīšanu, loga vadību un IPC
- [x] **Frontend**: React 18 + TypeScript + Vite (electron-vite)
- [ ] **UI komponenti**: Tailwind CSS + shadcn/ui nav ieviesti; UI veidots ar projekta CSS un pašu `su-*` vadīklām
- [x] **3D renderēšana**: Three.js, @react-three/fiber, @react-three/drei
- [ ] **CAD ģeometrija (B-Rep)**: OpenCascade.js/Replicad nav ieviests; ir trijstūru tīkla CSG prototips (`three-bvh-csg`)
- [x] **I18n**: i18next + react-i18next, 8 valodas, trīs atslēgu grupas (`app.*`, `ui.*`, `ai.*`)
- [x] **Stāvoklis**: Zustand ar persist — iestatījumi, izkārtojums, ikonu secība, AI, autosave; parametriskā daļa ar undo/redo
- [x] **Failu apstrāde**: `.symcad` JSON, tēmas/izkārtojuma JSON, STL/OBJ imports, STL/OBJ/PNG eksports; PDF/attēlu priekšapstrāde vēl nav
- [x] **AI integrācija**: fetch uz OpenAI saderīgu `chat/completions`, JSON shēma, validācija un dimensiju kartēšana
- [x] **Pakotne**: electron-builder NSIS/portable konfigurācija ar ikonu, īsceļiem un `.symcad` asociāciju (Windows būve vēl nav pārbaudīta)

> Piezīme: Saglabāt abstrakciju `geometry-engine/` lai vēlāk viegli pāriet uz Tauri + Rust CAD backend.

## 3) Projekta arhitektūras apraksts
- **Moduļu princips**: Katrs lielais bloks (ui, viewport, geometry, ai, i18n, themes, icons, settings) ir atsevišķs modulis ar skaidru API; skat. `docs/architecture.md`.
- **Core**: `src/shared` (IPC līgumi), `src/main` (logs, dialogs, īsceļi), `src/renderer/core` nav atsevišķa — stāvoklis sadalīts `store/*`.
- **Renderer**: React UI ar komponentu izkārtojumu (ribbon, settings, viewport, tree, properties, statusbar).
- **Main/Preload**: Electron IPC (failu I/O, screenshot, īsceļi, loga vadība, autosave, ikonu paku skenēšana).
- **Geometry Engine**: `features/geometry` — parametriskais modelis, validācija, CSG būve; `features/mesh` — STL/OBJ I/O.
- **AI Engine**: `features/ai` — orchestrators, JSON validācija, dialogs.
- **Theme/Icon system**: `themes/` (light/dark/custom) un `icons/registry.ts` (SVG sanitizācija, krāsu aizvietošana, paku ielāde).

## 4) Mapju struktūra
```text
SymCad/
├── assets/
│   ├── icons/                 # SymCad logo (SVG) + ģenerētie PNG
│   └── (icon-themes saknē)    # Krāsainie ikonu avoti
├── build/                     # icon.ico / icon.png (ģenerē ar npm run icons)
├── docs/                      # Arhitektūra un zināmās nepilnības
├── icon-themes/               # Ikonu avoti pa kategorijām (common, sketch, part, ...)
├── scripts/                   # generate-icons.mjs
├── src/
│   ├── main/                  # Electron main, IPC, logger
│   ├── preload/               # contextBridge
│   ├── renderer/
│   │   ├── components/
│   │   │   ├── layout/        # Viewport
│   │   │   ├── ribbon/        # Ribbon, ToolButton, commands.ts
│   │   │   └── settings/      # SettingsDialog, IconSettings, controls
│   │   ├── features/
│   │   │   ├── ai/            # aiClient, AiDialog
│   │   │   ├── geometry/      # model, operations, partStore
│   │   │   └── mesh/          # meshIo (STL/OBJ)
│   │   ├── i18n/              # resources, ui, ai, languages
│   │   ├── icons/             # registry
│   │   ├── store/             # useAppStore, useToolStore
│   │   ├── styles/            # global.css, ui.css
│   │   └── themes/            # theme engine, types
│   └── shared/                # IPC tipi, global.d.ts
├── package.json
├── tsconfig.json
├── electron.vite.config.ts
├── README.md
└── SymCad.md
```

- [x] Izveidot visas mapes/struktūru pēc plāna (ar novirzēm: `locales/` vietā `src/renderer/i18n`, `assets/icon-themes` vietā saknes `icon-themes`)

## 5) UI/UX arhitektūra (Fusion 360 līdzīgs)
### Galvenais izkārtojums
- [x] **Top Ribbon**: 8 darbvietas ar komandu katalogu (`commands.ts`), AI grupa un skata slēdžiem; **komandu josla ar ikonu + nosaukumu, 2 rindas (~65 px), bez ritināšanas**; neīstenotās komandas paziņo "drīzumā"
- [x] **Application Menu / Quick Access**: ātrpiekļuves josla (jauns/atvērt/saglabāt/undo/redo), izvēlne ar īsceļiem, nesenie dizaini, darbvirsmas īsceļa poga un **komandu palete (Ctrl+K)**
- [x] **Left Panel - Feature Tree**: dokuments, korpuss, sākumpunkts, palīgģeometrija, pamatplāksne, caurumi un **importētie tīkli** ar redzamības/dzēšanas pogām
- [x] **Center - Viewport**: Three.js, orbīta/tālummaiņa, režģis, asis, gizmo, skata kubs, shaded/wireframe/ghost, fona izvēle, FPS; šķēlums nav ieviests
- [x] **Right Panel - Properties/Parameters**: daļas izmēri, materiāls, skata slēdži; tīkla transformācija (novietojums/rotācija/mērogs) un dzēšana
- [x] **Bottom/Status Bar**: atlase, koordinātas (izslēdzamas), mērījuma attālums/leņķis, FPS, mērvienības, režģa slēdzis
- [x] **Dockable System**: paneļus var atvienot (peldoši, velkami aiz galvenes), peldēt darba zonā un pieslēgt atpakaļ; ir kreisā/labā dokošana, platuma maiņa, sagataves un izkārtojuma fails

### Pielāgojamība
- [x] Paneļu rādīšana/slēpšana (koks, parametri, lente, statusa josla, skata kubs) ar saglabāšanu
- [x] Ikonu pozīcija augšējā izvēlnē (pārvietošana augšup/lejup un paslēpšana iestatījumos)
- [ ] Komandu grupēšana (grupas fiksētas pēc darbvietas kataloga)
- [x] Layout presets (Default/Compact/AI-Focused/Inspection)
- [x] Saglabāt `layout.json` lietotāja konfigurācijā (eksports/imports caur iestatījumiem)

## 6) Daudzvalodu atbalsts (i18n)
### Valodas
- [x] lv, ru, en, de, uk, lt, et, kk

### Struktūra
```text
src/renderer/i18n/
├── resources.ts   # app.* (pamata tulkojumi, 8 valodas)
├── commands.ts    # app.* lentas komandas, grupas un skata režīmi (8 valodas)
├── ui.ts          # ui.* (iestatījumi, rīki, statusa josla)
├── ai.ts          # ai.* (AI dialogs, kļūdas, brīdinājumi)
├── workspace.ts   # ui.* papildinājumi (palaišana, atkopšana, palete)
└── languages.ts   # valodu saraksts izvēlnei
```

### Sadaļas
- [x] `menu.*` / `toolbar.*` - izvēlnes un **visas lentas komandas** (`app.*`, `i18n/commands.ts`)
- [x] `panels.*` - koks/īpašības/statusa josla (`app.*`, `ui.*`)
- [x] `settings.*` - visi 10 iestatījumu sadaļu teksti (`ui.*`)
- [x] `ai.*` - AI dialogi, kļūdas un brīdinājumi
- [x] `geometry.*`, `file.*`, `view.*`, `theme.*`, `icons.*` - pārklāti ar `app.*`/`ui.*`/`commands.ts`
- [x] Skata režīmi (`Shaded`/`Wireframe`/`Ghost`) tulkoti visās 8 valodās
- [ ] `errors.*`, `confirm.*`, `units.*` - daļēji: kļūdas ir `app.error`/`ui.toast_*`, apstiprinājumi vēl nav lokalizēti

### Integrācija
- [x] i18next init ar fallback `en` un `ui`/`ai` sapludināšanu
- [x] Valodas maiņa iestatījumos ar tūlītēju UI atjauninājumu
- [x] AI prompti lokalizējami (`ai.localeInstruction` katrai valodai; sistēmas JSON shēma paliek angliska)

## 7) Ikonu sistēma no `icon-themes/`
### Funkcionalitāte
- [x] Ielādēt ikonu tēmas no `assets/icon-themes/<theme-name>/` un lietotāja `userData/icon-themes`
- [x] Ieslēgt/atslēgt ikonas vispār
- [x] Mainīt ikonu krāsu (krāsains komplekts vai viens tonis ar krāsu izvēli)
- [x] Mainīt atrašanās vietu augšējā izvēlnē (pārvietošana augšup/lejup, paslēpšana, meklēšana)
- [x] Rādīt ikonu nosaukumus / tikai ikonas / mix režīms
- [x] Saglabāt konfigurāciju iestatījumos (Zustand persist)

### Struktūra
```text
assets/icon-themes/
├── default/
│   ├── theme.json
│   ├── icons/*.svg
│   └── mapping.json
└── <custom>/
```

- [x] `IconRegistry` dinamiski reģistrē tematiskus SVG, sanitizē marķējumu un krāso akcentu; Lucide kā rezerve
- [x] Iestatījumos ikonu pārvaldība: komplekta izvēle, krāsa, etiķetes, izmērs, secība un redzamība

## 8) Tēmas (tumšā/gaišā + pielāgotas)
- [x] Bāzes: `light`, `dark`
- [x] Viena nosaucama pielāgota tēma ar 10 rediģējamām UI un viewport krāsām
- [x] CSS custom properties
- [x] Reāllaika priekšskatījums
- [x] Eksportēt/importēt `.json` tēmu ar lauku validāciju
- [x] Saglabāt aktīvo tēmu un paleti
- [x] **Vairākas saglabātas pielāgotās tēmas**: līdz 12 nosauktām paletēm ar lietošanas un dzēšanas pogām (`savedThemes` Zustand persist), viena aktīvā `customTheme` palete

## 9) Iestatījumu lapa (visaptveroša)
Jābūt visiem iestatījumiem ar kategorijām:
- [x] **Vispārīgi**: valoda, mērvienības (mm/cm/m/inch), decimāldaļas, leņķu decimāldaļas, pēdējā dizaina atvēršana, palaišana maksimizētā logā, tēma
- [x] **Izskats**: gaišā/tumšā/pielāgotā tēma, 10 krāsas ar priekšskatījumu, import/eksports, blīvums, teksta mērogs, **saskarnes mērogs 75–135 %**, animācijas, **lentas etiķešu novietojums (zem/blakus ikonai)**, rādīt etiķetes, **vairākas saglabātas paletes**
- [x] **Izkārtojums**: paneļu rādīšana, lentes/statusa joslas/skata kuba slēdži, platumi, dokošana, **peldoši paneļi ar vilkšanu**, sagataves, atiestatīšana, izkārtojuma fails, koordināšu rādīšana
- [x] **Ikonas**: komplekts, krāsa, etiķetes, izmērs, komandu secība/paslēpšana, atiestatīšana
- [x] **Skats**: režģis, asis, gizmo, skata kubs, ēna, kvalitāte, pretsaistīšana, tuvināšanas virziens, tuvināt uz kursora, orbītas jutība, režģa solis, **fona izvēle, FPS rādījums, peles pogu kartēšana, šķēluma skats ar augstuma slīdni**
- [x] **Ģeometrija**: precizitāte, tolerance (mm), pieslēgšanās; tolerance šobrīd tiek glabāta, bet dzinējs to vēl neizmanto
- [x] **AI**: ieslēgšana, galapunkts, atslēga, modelis, Vision un text-to-cad Skills slēdži, privātuma piezīme
- [x] **Fails**: autosave ieslēgšana/intervāls, **atkopšanas kopiju vēsture ar atjaunošanu**, nesenie dizaini, dublējumu opcijas ar **.bakN rotāciju saglabāšanas laikā**, apstiprinājums pirms aizvēršanas (aizvēršanas apstiprinājums vēl netiek izpildīts)
- [x] **Integrācija**: darbvirsmas un Start izvēlnes īsceļi (strādā arī bez instalatora), **vienklikšķa palaidējs**, asociācijas (`.symcad` atvēršana no Explorer), App ID informācija
- [x] **Papildu**: žurnāla līmenis (darbojas), izstrādātāja rīki (F12), dzinēja/versijas info, visu iestatījumu atiestatīšana

## 10) AI modulis
### 10.1 Rasējumu analīze (Vision)
- [x] Augšupielāde: attēls (jpg/png/webp) ar priekšskatījumu un vilkšanu
- [ ] PDF rasējumu atbalsts (pdf.js) vēl nav
- [x] Strukturēts prompts ar JSON schema:
```json
{
  "partName": "...",
  "units": "mm|inch",
  "dimensions": [{"name": "...", "value": 0, "unit": "..."}],
  "tolerances": [{"feature": "...", "value": "..."}],
  "features": [{"type": "extrude|cut|hole|fillet|chamfer|...", "params": {...}}],
  "notes": "...",
  "confidence": 0-1
}
```
- [x] Validācija + lietotāja korekcija (validācija pirms pielietošanas; izmērus pēc tam labo Parameters panelī)
- [ ] Ģenerēt Replicad/OpenCascade.js kodu — šobrīd shēma tiek kartēta uz parametrisko plāksni, nevis B-Rep kodu

### 10.2 text-to-cad integrācija
Avots: [earthtojake/text-to-cad](https://github.com/earthtojake/text-to-cad)
- [x] Skills sadaļa iestatījumos: Vision un Text-to-CAD ieslēgšana/atslēgšana (ietekmē lentu un dialogus)
- [x] UI: "AI › Text to CAD" dialogs
- [x] Lokāls vai attāls risinājums atkarībā no konfigurācijas (jebkurš OpenAI saderīgs galapunkts)
- [ ] Parsēt rezultātu uz B-Rep/STEP/STL un importēt scenā (pašlaik parametri)
- [x] Kļūdu apstrāde un progresa indikators (spinner, lokalizētas kļūdas, JSON skats)

## 11) 3D, imports/eksports, rediģēšana
- [x] **Imports**: STL (binārs/ASCII) un OBJ; STEP/IGES nav; **daļu bibliotēka ar kategorijām un ievietošanu**
- [x] **Rediģēšana**: pārvietošana/rotācija/mērogošana, transformācijas atiestatīšana, dzēšana, **pārdēvēšana un dublēšana**, **materiālu preseti un krāsu maiņa**; **tīklu Būla operācijas (apvienot/griezt/krustot) ar `three-bvh-csg`**, B-Rep operācijas nav
- [x] **Standarta komponentes**: skrūve/uzgrieznis/stienis ar ISO M3–M36 vītnēm, 4 zobratu tipi (cilindriskais, slīpzobrats, iekšējais, zobstienis) un 4 skriemeļu tipi (V SPZ/SPA/SPB/SPC, vairāku rievu, zobsiksna, gluds) — visi ar ātru izmēru ievadi Detaļu veidotājā (26. kārta)
- [x] **Šķēluma skats**: horizontāla klipēšanas plakne (renderer `clippingPlanes`), ieslēdzama no lentas vai iestatījumiem
- [x] **Eksports**: STL (binārs) un OBJ; STEP nav
- [x] **Ekrānuzņēmums**: viewport PNG ar saglabāšanas dialogu
- [x] **Mērīšana**: attālums (2 punkti), **leņķis** (3 punkti) un **rādiuss/diametrs** (3 punkti uz riņķa līnijas, aprēķins caur trijstūra laukumu) ar rādījumu statusa joslā un uzlīmi skatā
- [x] **Feature Tree** sync ar ģeometriju (daļa + importētie tīkli + atlase)

## 12) SymCad ikona, logo un Windows 11
- [x] Logo/ikonas ģenerators `scripts/generate-icons.mjs` (analītisks zīmējums, PNG kodētājs un ICO konteiners, 16–256 px)
- [x] `assets/icons/symcad.svg` plus `assets/icons/symcad-*.png` un `build/icon.ico` pēc `npm run icons` izpildes
- [x] electron-builder konfigurācija ar `build/icon.ico`, NSIS un portable mērķiem
- [x] **Windows shortcut**: lietotne (poga virsrakstjoslā, izvēlnē, komandu paletē un iestatījumos) izveido **SymCad** īsceļus ar logotipu (projekts, darbvirsma, Start izvēlne) ar mērķi `cmd.exe /c "SymCad.cmd"`; ja Desktop/Start ir bloķēti, īsceļš nonāk `data` vai projekta mapē
- [x] Logotips logā, uzdevumu joslā un palaišanas (splash) ekrānā — viena zīme ar `assets/icons/symcad.svg`
- [x] App ID `com.symcad.desktop`, productName `SymCad`, `.symcad` asociācija; atverot `.symcad` no Explorer, ceļš tiek padots lietotnei un dizains ielādējas

> Piezīme: `.ico` fails šajā vidē netika ģenerēts, jo komandrinda nebija pieejama; palaid `npm run icons` pirms `npm run build:win`.

## 13) Īstenošanas fāzes (ar atzīmējamiem uzdevumiem)
### Fāze 0: Sagatavošana
- [x] Inicializēt repo struktūru
- [x] package.json, tsconfig, vite/electron config
- [x] .gitignore, README

### Fāze 1: Pamata infrastruktūra
- [x] Electron main/preload (loga vadība, žurnāls, dialogs, autosave)
- [x] React + Vite
- [x] Layout skeleton (darbvietas čaula ar sadaļām)
- [x] IPC pamats (`SymCadBridge` ar 20 metodēm)
- [x] Logging (līmeņi, F12 izstrādātāja rīki)

### Fāze 2: UI layout + pielāgojamība
- [ ] Dockable layout (brīva peldēšana)
- [x] Ribbon, Tree, Viewport, Properties, StatusBar (savienotas darbības)
- [x] Ikonu pozīciju/reorder un komandu paslēpšana
- [x] Paneļu platuma maiņa, dokošana, sagataves, layout save/load (JSON)

### Fāze 3: I18n + Tēmas + Ikonas
- [x] 8 valodas ar `app`/`ui`/`ai` atslēgām
- [x] Theme engine (light/dark/custom + JSON)
- [x] Icon-themes loader + UI kontrole (krāsa, izmērs, secība, redzamība)

### Fāze 4: Viewport + Geometry engine
- [x] Three.js viewport
- [ ] OpenCascade.js/Replicad integrācija (worker) — nav; tīkla CSG prototips
- [x] Feature Tree
- [x] Pamata operācijas (parametriska plāksne ar diviem caurumiem, undo/redo)

### Fāze 5: Iestatījumi + Windows integrācija
- [x] Pilnā iestatījumu lapa (10 sadaļas)
- [x] Shortcut izveide (darbvirsma + Start izvēlne; jāpārbauda sapakotā būvē)
- [x] App ikona (ģenerators + electron-builder konfigurācija)

### Fāze 6: AI modulis
- [x] Vision upload + schema + validācija
- [x] text-to-cad skills toggle
- [x] Integrācija ar viewport (rezultāts tiek pielietots parametriskajam modelim)
- [ ] B-Rep/STEP ģenerēšana no AI rezultāta

### Fāze 7: Import/Export + rīki
- [x] STL imports + rediģēšana (arī OBJ)
- [x] Screenshot, mērīšana (attālums)
- [x] Eksports STL/OBJ
- [x] `.symcad` parametriska dokumenta saglabāšana/atvēršana

### Fāze 8: Polishing + build
- [x] Dizaina pilnveide (iestatījumu UI, ikonu pārvaldība, statusa josla)
- [ ] Testēšana Windows 11 (nav veikta)
- [x] electron-builder konfigurācija un `build:win` skripts
- [x] Dokumentācija (`README.md`, `docs/architecture.md`, šis plāns)

## 14) Validācija
- [x] Layout pielāgojams un saglabājas (redzamība, platumi, dokošana, **peldoši paneļi ar velkamu galveni**, sagataves, JSON)
- [x] Valodas pārslēgšanās bez restart
- [x] Ikonu kontrole strādā (komplekts, krāsa, izmērs, etiķetes, secība, paslēpšana)
- [x] Lentas ikonas salasāmas tumšajā/gaišajā tēmā (`currentColor` + `--icon-stroke`); komandu josla ar ikonu + nosaukumu, 2 rindas, bez ritināšanas; logo virsrakstjoslā un loga ikonā
- [x] Komandu nosaukumi un grupas iztulkotas visās 8 valodās (`i18n/commands.ts`)
- [x] Tīklu Būla operācijas (apvienot/griezt/krustot) darbojas ar diviem vai vairākiem importētiem tīkliem (kods gatavs; jāpārbauda ar reāliem STL)
- [x] Šķēluma skats ieslēdzas/izslēdzas un augstums regulējas, saglabājas iestatījumos
- [x] Iestatījumu logs pilnībā salasāms: fiksēts augstums, ritināms saturs, 1–2 kolonnu režģis, neviena kārba netiek nogriezta (jāapstiprina lietotājam)
- [x] Ikonu secības saraksts un Failu autosaglabāšanas/neseno saraksti ritinās savās kastēs — visas rindas sasniedzamas
- [x] Īpašību panelis ritinās uz augšu/leju, un izmērus var mainīt ātri (Enter/blur, ↑/↓, Shift, −/+) — jāapstiprina lietotājam
- [ ] Pārbaudīt lentas izskatu visos 8 valodu garumos un abos blīvumos (jāaplūko lietotājam)
- [x] Tēmas + custom krāsas, **vairākas saglabātas paletes ar lietot/dzēst** (kods gatavs, jāpārbauda)
- [x] Detaļas nosaukuma maiņa, 9 materiālu preseti un ātra krāsu maiņa ar paraugiem (kods gatavs, jāpārbauda)
- [x] Dokumenta nosaukuma maiņa virsrakstjoslā un īpašībās; materiālu izvēlne salasāma gaišajā tēmā; bibliotēka sasniedzama no virsrakstjoslas un koka (jāapstiprina lietotājam)
- [x] Standarta vītnes (M3–M36; ārējā, iekšējā un abas vienā detaļā), zobrati (4 tipi, moduļu rinda, profila leņķis) un skriemeļi (4 tipi) — ieviesti 26. kārtā
- [x] Detaļu veidotājs: visi primitīvi un standarta komponentes atver dialogu ar visiem izmēriem, ko var ierakstīt ar klaviatūru bez ģeometrijas pārbūves katrā taustiņā
- [x] **Skices darbvieta**: plakne XY/XZ/YZ ar nobīdi, režģi un piesaisti; līnija, polilīnija, taisnstūris (arī no centra), kvadrāts, aplis (arī no centra un 3 punktiem), loks (3 punkti un no centra), daudzstūris, garenrieva, elipse, splains, punkts, teksts un zobrata profils
- [x] **Skices modificēšana**: atlasīšana, pārvietošana, kopēšana, pagriešana, spoguļošana, nobīde, apgriešana krustpunktos, pagarināšana, pārtraukšana, noapaļošana ar īstu loku, palīgģeometrija un projekcija no tīkla
- [x] **Skices izmēri**: lineārs, leņķa un rādiuss/diametrs ar uzlīmēm skatā
- [x] **Skice → cietviela**: izspiest (ar caurumiem, simetriski), griezt (360°/daļēji), vilkt pa polilīniju un pāreja starp profiliem; rezultāts ir rediģējams tīkls scenā
- [x] Skices undo/redo, dzēšana, tīrīšana, skices ietilpināšana, tuvināšana ar riteni un pārvietošana ar labo peles pogu
- [x] Masīvu komandas (spoguļot, lineārais, cirkulārais), uzsprādzinātais skats, pārklāšanās pārbaude, tīkla labošana, formu atpazīšana, ass/punkts un skata kubs darbojas
- [x] Dizaina lenta: visas pogas redzamas (augstums automātisks, ritināšana tikai ļoti šaurā logā), `Atlasīt` un `Dzēst elementu` sasniedzamas
- [x] Skicē elementu var pabeigt ar peli (`Pabeigt elementu`) un pāriet uz atlasi
- [x] Skices izmēru panelis ar kalkulatoru (`4+7` → 11 mm) pārbūvē profilu; izmērus var arī dzēst
- [x] Skice pēc aizvēršanas paliek kokā (`Skices`), atveras ar klikšķi/dubultklikšķi un saglabā izmaiņas; dzēšana no koka strādā
- [x] `.symcad` un autosave satur skices; vecie faili bez `sketches` ielādējas, bojāti ieraksti tiek izlaisti
- [x] Izmēri piesaistīti elementiem: lineārs izmērs uz polilīnijas stiepj profilu (75→48 mm, augstums nemainījās), rādiuss vada apli, leņķis griež plecu
- [x] Dzēšot elementu, tam piesaistītie izmēri tiek noņemti; vērtība pārrēķinās no ģeometrijas
- [x] Atlases inspektora lauki ar kalkulatoru (`6x8` → 48 mm) pārbūvē elementu
- [x] Ģeometriskie ierobežojumi (horizontāls, vertikāls, paralēls, perpendikulārs, vienāds, pieskare, sakrītošs) strādā uz atlases
- [ ] B-Rep operācijas (fillet, chamfer, shell, loft/sweep, virsmas, sheet metal, STEP) — joprojām nepieciešams OpenCascade; pogas pagaidām ziņo "drīzumā"
- [ ] Savienojumu (joint/ground) un DXF/šablonu komandas — nav ieviestas
- [x] STL importēšana un rediģēšana, tīklu pārdēvēšana un dublēšana (12. kārtā labota datu pārnese un auto-fit; jāpārbauda palaižot)
- [x] Daļu bibliotēka: kategoriju pievienošana/pārdēvēšana/dzēšana, **sava modeļa (arī parametriskās detaļas) saglabāšana** un ievietošana, dzēst visu ar apstiprinājumu (jāpārbauda palaižot)
- [x] Bibliotēka saglabājas pēc pārstartēšanas: `library.json` + sinhronā `localStorage` rezerve, ielāde startā (jāpārbauda)
- [x] Darbvirsmas/Start īsceļi izstrādē norāda uz `SymCad.cmd` un tiek automātiski salaboti startā (iebūvētā būve vairs netiek palaista no vecā `out`)
- [x] Viens tumšais virsrakstjoslas logs bez baltās Windows joslas (`frame: false`, vilkšanas zonas)
- [x] Ekrānuzņēmums (logs caur `capturePage`, saglabāšana ar dialogu, atkāpe uz skata uzņēmumu; jāpārbauda palaižot)
- [x] Uzziņas rasējums kā pagaidu pārklājums ar caurspīdības/mēroga vadību (jāpārbauda palaižot)
- [x] Mērīšana (attālums, leņķis, rādiuss/diametrs) — kods gatavs, jāpārbauda ar peli
- [x] Komandu palete (Ctrl+K) un iestatījumu meklēšana
- [x] Atkopšanas kopiju atjaunošana un nesenie dizaini
- [x] Vienklikšķa palaišana: `SymCad.cmd`, **SymCad īsceļš ar logotipu** (projekts/darbvirsma/Start izvēlne) un poga lietotnē
- [x] Būves kļūda diagnosticēta (Windows esbuild temp faila dzēšana) un apieta ar `scripts/build.cmd` + `minify: false`
- [x] GPU process kritiens diagnosticēts; ieviests automātisks programmatūras renderēšanas fallback (`safe-mode.flag`, `--safe-mode`, in-process GPU + SwiftShader)
- [ ] Palaidēja darbība reālā Windows 11 datorā — jāapstiprina, ka logs tagad atveras
- [ ] AI vision atgriež derīgu JSON — nepieciešams konfigurēts galapunkts, nav pārbaudīts
- [x] text-to-cad ieslēgts/atslēgts (lenta un dialogs reaģē)
- [ ] Windows 11 instalatora būve — īsceļu izveide pārbaudīta tikai kodā, nevis sapakotā būvē

## 15) Riski
| Risks | Mitigācija |
|---|---|
| OpenCascade.js bundle izmērs | WebWorker + code-split, lazy load |
| PDF rasējumi sarežģīti | Sākt ar attēliem, PDF.js + priekšskatījums |
| text-to-cad ārēja atkarība | Skills toggle, konfigurējams, graceful fallback |
| Dockable layout sarežģīts | Izmantot pārbaudītu pieeju vai modulāru layout engine |
| Windows īsceļa izveide | IPC + node modules (shell) ar error handling |
| Tips/kompilācija nav verificēta šajā vidē | Palaist `npm run typecheck` un `npm run dev` pirms izplatīšanas |

## 16) Tūlītējais nākamais solis
1. Palaist `SymCad.cmd` (vai īsceļu) un virsrakstjoslā pārbaudīt, ka redzama **0.11.0** — tā ir vienīgā drošā pazīme, ka palaista jaunā būve. Ja redzama **0.6.0**, tiek palaista veca instalētā kopija — atver `SymCad.cmd` projekta mapē.
2. Atvērt `Dizains › Taisnstūris` (vai jebkuru skices pogu). Atvērsies **skices darbvieta**: uzzīmēt profilu ar diviem klikšķiem, pārbaudīt piesaisti, `Tab`/`Enter`/`Esc`, riteni un labo peles pogu.
3. Nozīmēt izmērus (`Lineārs izmērs`, `Rādiusa izmērs`), pēc tam `Cietvielas › Izspiest` → iestatīt dziļumu → “Izveidot cietvielu”. Scenā jāparādās jaunam tīklam, kamēr skice paliek saglabāta.
4. Pārbaudīt modificēšanu: divas krustojošas līnijas → `Apgriezt`; divas līnijas ar kopīgu stūri → `Skices noapaļošana`; `Nobīde`, `Spoguļot`, `Pagriezt` pēc atlases ar `Atlasīt`.
5. Pārbaudīt pārējos skices rīkus: daudzstūris, garenrieva, elipse, splains, teksts, zobrata profils.
6. Pārbaudīt `Cietvielas › Griezt / Vilkt / Pāreja` ar vienu vai diviem slēgtiem profiliem un atvērtu polilīniju kā ceļu.
7. Ja kāds tulkojums izskatās nepareizi, iedod ekrānuzņēmumu — skices teksti ir `i18n/sketch.ts`.
8. Pārbaudīt izmēru paneli: uzzīmēt taisnstūri, nozīmēt `Lineārs izmērs` starp diviem stūriem, panelī ierakstīt `6x8` un nospiest `Enter` — platumam jākļūst 48 mm, bet augstumam jāpaliek nemainīgam. Pārbaudīt arī `Pabeigt elementu` polilīnijai un `Atlasīt` pēc tam.
9. Pārbaudīt izmēru kalkulatoru: klikšķis uz izmēra uzlīmes skatā vai uz kalkulatora pogas izmēru panelī atver kalkulatoru; `4+7` → `=11 mm`, `6x8` → `=48 mm`; pēc `Piemērot` profilam jāpārbūvējas.
10. Pārbaudīt `Cietvielas › Noapaļot` detaļai no Detaļu veidotāja: izvēlēties `Augšējā mala` un pusi `Ārējā`, tad `Iekšējā` — jāredz noapaļota augšmala vai padziļinājums ar radiusu uz iekšu. Pārbaudīt arī `Šķautņot` un `Slīpums`.
11. Pārbaudīt komandu paleti (`Ctrl+K`): jāredz grupu virsraksti, aizvēršanas poga un meklēšana pa visām komandām.
12. Pārbaudīt skices koku: aizvērt skici (`Pabeigt skici`) → `Skices` sadaļā parādās `Skice 1`; dubultklikšķis atver to pašu profilu ar izmēriem, un pēc platuma maiņas un atkārtotas atvēršanas izmaiņas saglabājas.
13. Pēc tam: OpenCascade/Replicad worker slānis, lai `Fillet/Chamfer/Shell/Loft/Sweep`, virsmu un sheet-metal pogas kļūtu par īstām B-Rep operācijām, kā arī `Joint/Ground`, DXF un STEP/IGES.
14. Sapakot Windows būvi (`npm run build:win`) un pārbaudīt īsceļus, ikonu un asociāciju uz Windows 11.
15. Pārbaudīt 31. kārtas rīkus ar peli: skices rīku joslā `Līnija` → `Pabeigt elementu` (nevis `Esc`); izvēlēties līniju ar `Atlasīt` un nospiest `Horizontāls`; `Teksts` → ierakstīt tekstu panelī → klikšķis → rediģēt inspektorā → `Dzēst`; taisnstūra stūris ar `Noapaļot` (`Ārējais`/`Iekšējais`); `Cietvielas › Caurums` ar `Iegremdējums`/`Konusiegremdējums`; `Slīpums` ar izvēlētu sienu (nevis `Visu detaļu`); īsceļa poga — paziņojumā jābūt pilnam `.lnk` ceļam.


**Simt trīspadsmitā kārta (0.13.70: vietnes poga ar QR kodu, e-pasts caur vietnes API, atjauninājumu poga):**
- **SymCad vietne**: jauna rīkjoslas poga `Rīki › SymCad vietne` (arī komandu paletē un ātrajā izvēlnē). Atver dialogu ar QR kodu uz `https://symcad.id.lv`, ko var nokopēt kā attēlu, saglabāt kā PNG (`screenshot:save`), nokopēt saiti un atvērt pārlūkā. QR matrica ir iepriekš aprēķināta (`features/website/siteQr.ts`, versija 2, EC M), pārbaudīta, dekodējot renderēto attēlu atpakaļ uz adresi. Teksti 8 valodās (`i18n/website.ts`).
- **Pogu kontrasts**: `.accent-button` vispār nebija globāla stila, tāpēc QR loga poga bija balta ar baltu uzrakstu; tagad `.website-actions` pogām ir skaidras krāsas (tumšs teksts gaišajā tēmā). Rīkjoslas pogai `[data-command="symcadWebsite"]` ir pilna teksta krāsa.
- **E-pasts 100%**: paziņojumi vairs neiet caur FormSubmit relay (kuram vajadzēja aktivizāciju), bet gan uz **`https://symcad.id.lv/api/report`** — to pašu sūtītāju, ko izmanto publiskā vietne. Adresāts paliek **support@symcad.id.lv**, un API atbild ar atsauces numuru (`SC-…`), ko rāda dialogā. Ziņojums iet JSON formā (`name`, `email`, `description`, `category`, `os`, `version`, `screenshotData`, `consent`, `lang`), ekrānuzņēmums ceļo kā data URL līdz 3 MB. Ja lietotājs nav norādījis savu e-pastu, tiek izmantots `support@symcad.id.lv`, jo vietne prasa adresi.
- **Atjauninājumu poga**: noklusējuma avots tagad `github:Juris55/symcad-downloads` (`DEFAULT_UPDATE_FEED`), tāpēc Iestatījumi → Atjauninājumi strādā uzreiz; tukšs lauks pārbauda šo pašu avotu.
- **Pārbaudes**: `npm run typecheck` tīrs, `npm test` 226/226. Jauni e2e: `scripts/e2e/email-delivery-check.mjs` (lokālais relay saņem multipart ar pielikumu → `sent`; vietnes API atgriež `SC-…` → `sent`) un `scripts/e2e/website-qr-check.mjs` (poga, QR audekls, adrese, 4 pogas, saites kopēšana).
- **Instalācijas**: `SymCad_instalācijas` mapēs 1 un 2 nomainītas Windows būves uz 0.13.70 ar jauniem SHA256; Linux/macOS būves paliek 0.13.69, jo tās būvē CI uz tagu `v0.13.70`.
- Versija **0.13.70**.

**Simt piecdesmit sestā kārta (0.13.75: Beta statuss un astoņu valodu tulkojumu audits):**
- **Beta statuss.** README visās astoņās valodās, `docs/towards-solidcraft.md` un `docs/beta-checklist.md` sauc SymCad par **Beta** versiju; izlaista `docs/release-0.13.75.md`.
- **Tulkojumu audits visām 8 valodām.** Pārbaudītas visas 3222 atslēgas: trūkstošas atslēgas, `{{placeholder}}` nesakritības, mojibake un svešas rakstības teksts — nav nevienas trūkstošas atslēgas vai vietturu kļūdas.
- **Atrastas un izlabotas īstas kļūdas:** `manufacturing2.ts` vācu un ukraiņu `laser_image*` bloki bija samainīti vietām (vācu saskarnē rādījās ukraiņu teksts un otrādi); `ui.ts` lietuviešu `upd_error_no_feed` bija kirilicas “о” vārda “manifesto” vietā; `workspace.ts` ukraiņu `crash_help` bija krievu burts “э” vārdā “автоэбереження” (tagad “автозбереження”); `manufacturing19.ts` latviešu un lietuviešu `cam_nest_summary` bija samainītas vietām (tagad lv “Detaļas”, lt “Detalės”); `sketch.ts` lietuviešu `sk_mirrored` “Atspoguļota” → “Atspindėta”.
- **Papildu angļu terminu labojumi:** vācu `Boss` → **Ausformung**, `Sweep` → **Ziehen**, `Loft` → **Übergang**, `Updates` → **Aktualisierungen**, `Panels` → **Bereiche**, `Teile-Builder` → **Teile-Editor**, `Features erkennen` → **Merkmale erkennen**; latviešu, lietuviešu un igauņu `ft_boss` tagad **Izcilnis**, **Iškilimas**, **Eend**; noklusējuma detaļas nosaukums tulkots visās 8 valodās (**Pamatplāksne**, **Montageplatte**, **Монтажная пластина** u.c.).
- **Jauns regresijas tests** `tests/i18n-script.test.ts` (4 testi): latīņu valodās (en, lv, lt, et, de) nedrīkst būt kirilicas un katrā latīņu valodā — svešas alfabēta zīmes; krievu tekstā nedrīkst būt ukraiņu burti (і, ї, є, ґ), ukraiņu tekstā — krievu tikai burti (ы, э, ъ, ё), kazahu tekstā — ukraiņu burti (izņemot zīmolu Häfele).
- **README.kk.md** atjaunināts: 0.13.75 sadaļa tagad atbilst pārējām valodām (Beta statuss, tulkojumu pārbaude, testi).
- **Pārbaudes:** `npm run typecheck` tīrs; `npm test` — **636/636** (104 faili); `npm run build` bez kļūdām; pārlūka harnesā (`_app-harness.html`) visās 8 valodās paštesti — **80/80**, nav konsoles kļūdu, neapstrādātu atslēgu vai `undefined`, un noklusējuma detaļas nosaukums ir tulkots; e2e ar īstiem failu dialogiem (`scripts/e2e/run.mjs`) — **13/13**.
- Versija **0.13.75** (Beta).

**Simt piecdesmit septītā kārta (0.13.75: valodas atribūts, detaļu nosaukumi un pilns pārlūka pārbrauciens):**
- **`<html lang>` sinhronizācija.** `src/renderer/i18n/index.ts` tagad iestata `document.documentElement.lang` (un `dir="ltr"`) ielādes laikā, uz `languageChanged` notikumu un `changeLanguage()` izsaukumā, tāpēc pārlūka un ekrāna lasītāja valoda vienmēr sakrīt ar izvēlēto saskarnes valodu.
- **Detaļu veidotāja nosaukumi.** `standardParts.ts` `generatedLabelKey` tagad atgriež īstas atslēgas (`primitiveBox`, `gear_preset_*`, `pb_sheet_bracket`), nevis izejas ID; `PartBuilderDialog.tsx` un `App.tsx` `createGeneratedPart` meklē `ui.*` → `app.*`, tāpēc galvenē un koka sarakstā vairs nav `box`, `sheetMetalBracket` u. tml.
- **Rasējumu daļas.** `App.tsx` izmanto `DRAWING_PARTS` un `ui.drawing_<kind>` atslēgas: `flywheelHousing`, `supportBracket`, `electronicsEnclosure`, `vBeltPulley`, `wormPulley` tagad rāda tulkotus nosaukumus visās 8 valodās, nevis camelCase identifikatorus.
- **Bibliotēka.** `LibraryDialog.tsx` noklusējuma kategoriju “General” rāda ar `t('ui.nav_general')`, tāpēc tā ir tulkota visās 8 valodās.
- **Lietuviešu sākuma ekrāns.** Trīs `start.*` atslēgās poļu “montaża” aizstāts ar **montaža/montažos**; `tests/i18n-script.test.ts` tagad lv/lt/et tekstā noķer arī poļu/čehu burtus (ż, ł, ń, ó, ś, ź, ć).
- **Jauns tests.** `tests/part-builder-names.test.ts` (4 testi): visiem 23 detaļu veidotāja veidiem ir nosaukumi 8 valodās, rasējumu daļās nav camelCase, parametru etiķetes atrisinās un bibliotēkas “General” ir tulkots.
- **Pārbaudes:** `npm run typecheck` tīrs; `npm test` — **640 testi** (636 iziet, 4 izlaisti; 103 faili iziet, 1 izlaists); `npm run build` bez kļūdām (tikai brīdinājums par >4096 kB chunk); pārlūka harnesā visās 8 valodās — lentes 8 cilnes, ražošanas 19, iestatījumu 13, detaļu veidotāja 23 veidi, papildu rīku 13 cilnes, 114 pamācības tēmas, 303 komandu paletes ieraksti, 25 konteksta izvēlnes punkti — bez neapstrādātām atslēgām, tukšām etiķetēm un konsoles kļūdām; `scripts/e2e/run.mjs` — **13/13**.
- **E2E testa labojums.** `scripts/e2e/run.mjs` tagad vispirms aizver sākuma ekrānu (kā īsts lietotājs) un gaida, kamēr detaļas kartīte mainās, nevis meklē izejas ID “box”; tāpēc tests pārbauda uzvedību, nevis veco kļūdu.
- Versija **0.13.75** (Beta).

**Simt piecdesmit astotā kārta (0.13.75: Skeleta skata QA, tulkojumu tīrīšana un harnesta stabilitāte):**
- **Skeleta skata dialogs.** Visi pieci varianti pārbaudīti ar reāliem pārlūka WebGL kadriem. Dialogs vairs nemanto 860 px augsto iestatījumu logu: tas ir 720 × 358 px kompakts režģis ar 11 px aprakstiem, skaidru aktīvā varianta atzīmi un pogu “Aizvērt” tieši zem kartītēm (arī šaurā ekrānā).
- **Spoka skats.** Necaurredzamība samazināta no 0,45 uz 0,28, lai iekšējās sienas būtu redzamas caur korpusu, saglabājot siluetu. Normāls, Rentgens, Skelets, Stiepļu rāmis un Spoks tagad dod piecus izteikti atšķirīgus kadrus.
- **Latviešu termini.** `Rentgens` → **Rentgena skats**, `Stieples` / `Stieples rāmis` → **Stiepļu rāmis**; termini saskaņoti Skeleta dialogā, skata virsrakstā un statusa joslā.
- **Pamācību tulkojumi.** No krievu, ukraiņu, kazahu, kā arī angļu, vācu, lietuviešu un igauņu versijas “Kastīte ar vāciņu” un “Universālais rokturis” soļiem izņemti latviešu teksta fragmenti (`Vāciņš`, `Vītne`, `galvenā kontūra`, `Rokturis — profils ap asi` u. c.). Skices tagad atpazīstamas pēc numura un tulkotā apraksta.
- **Jauni regresijas testi.** `npm run test:skeleton-visual` pārbauda piecu skatu renderēšanu, dialogu izmērus, atkārtotu pārslēgšanu bez uzkrātām līnijām un orbītu; `tests/i18n-usage.test.ts` papildināts ar pārbaudēm par nepārtulkotām angļu frāzēm, latviešu burtiem citās valodās un visiem Skeleta aprakstiem astoņās valodās.
- **Harnesta novērošana.** `vite.harness.config.ts` vairs neuzrauga `.tmp`, `out`, `dist`, `docs`, `demo`, `tests` un `scripts`; testu darba faili vairs nepārlādē pārlūka testu lapu.
- **Pārbaudes:** `npm test` — **711 testi** (707 iziet, 4 izlaisti, 113 testu faili iziet, 1 izlaists); `npm run typecheck` tīrs; `npm run build` bez kļūdām (tikai >4096 kB chunk brīdinājums); `skeleton-icons-check` — visi varianti un 189 lentu pogas, 8 valodas; `test:skeleton-visual` — ALL CHECKS PASSED; `test:browser-i18n` — 8 × 80 paštests, ALL PASS; plašais `browser-i18n-ui-audit` — 8 valodas, 0 failures, 0 issues.
- Versija **0.13.75** (Beta).

**Simt piecdesmit devītā kārta (0.13.75: cietvielu krāsu labojums un 24 jaunumu pamācība 8 valodās):**
- **Cietvielu krāsu kļūda.** `Viewport.tsx` izvēlētajam ķermenim sajauca īsto krāsu ar 65% zilo atlases toni. Tāpēc pēc sarkanā, dzeltenā vai zaļā parauga nospiešanas izvēlētā detaļa palika zila, kaut arī `mesh.color` bija pareiza. Krāsu aizvietošana noņemta; atlasi tagad rāda maigs emissive spīdums (0,16), saglabājot izvēlēto krāsu. Pārbaudīti visi 20 paraugi gan “Viena krāsa”, gan “Katrai daļai” režīmā, arī izvēlētais ķermenis un “Atiestatīt”.
- **Jauns krāsu tests.** `npm run test:solid-colors` atver demo detaļu pārlūkā un pārbauda gan saglabātās krāsas, gan dzīvos Three.js materiālus visiem 20 paraugiem, atsevišķās daļas krāsu un atiestatīšanu. Tests iziet — ALL CHECKS PASSED.
- **Pirmā pamācība.** `src/shared/tutorial/firstTutorial.json` paplašināts no 21 uz 25 soļiem visās 8 valodās un no 11 uz 14 attēliem. Pievienoti soļi par cietvielu krāsām, pieciem Skeleta skatiem, izmēru mērīšanu un jauno 0.13.75 nodaļu.
- **Jauna pamācības nodaļa “Kas jauns 0.13.75”.** `src/shared/tutorial/whatsNew1375.json` satur 24 soli pa solim izskaidrotas funkcijas un iestatījumus astoņās valodās; lietotnē tā ir `whats-new` ar 24 soļiem un 15 attēliem. Publicēta vietnē `https://symcad.id.lv/lv/tutorial/whats-new` un saskarnes valodās `/{lang}/tutorial/whats-new`.
- **Attēli.** 24 jauni lokalizēti ekrānuzņēmumi (`solid-colors`, `skeleton-view`, `measure-size` × 8 valodas) pievienoti `assets/tutorial/`. Vietnē tie augšupielādēti caur admin API kā PNG un pievienoti `data/tutorial-images.json`; atklātie trūkstošie `mfg-furniture3d` un `settings-updates` arī augšupielādēti, tāpēc visi 15 attēli ielādējas.
- **Publicēšana un sinhronizācija.** Vietnes `data/translations/*.json`, `data/tutorial.json` un `data/tutorial-images.json` atjaunināti; `scripts/e2e/verify-tutorial-parity.mjs` pārbauda dzīvās lapas: 8 × 25/25 Pirmās pamācības soļi un 8 × 24/24 jaunās nodaļas soļi, visi attēli un kartīte — ALL PASS. `browser-tutorial-audit.mjs` — ALL PASS visās 8 valodās, ieskaitot mobilā izkārtojuma pārbaudi.
- **Pārbaudes:** `npm test` — 712 testi (708 iziet, 4 izlaisti); `npm run typecheck`; `npm run build`; `npm run test:solid-colors`; `browser-tutorial-audit.mjs`.
- **Kreisā ātrās izvēlne.** Atklāts, ka ar četriem nesenajiem dizainiem fiksētā `.quick-menu` iznāca ārpus loga apakšas, apslēpjot “Iestatījumus”, “Iziet no SymCad” un kājeni. Pievienots `max-height: calc(100vh - 53px)`, `overflow-y: auto` un `overscroll-behavior: contain`. Jauns `npm run test:quick-menu` pārbauda 4 nesenos failus, ritināšanu, “Iestatījumu” atvēršanu un “Iziet no SymCad” sasniedzamību pie 848 px un 640 px augsta loga — ALL CHECKS PASSED.
- Versija **0.13.75** (Beta).

**Simt sešdesmitā kārta (0.13.75: 3D drukas kastes un kanistra vāciņa tīri STL):**
- **3 mm rādiuss.** `printedBoxSpec({}).edgeRadius` tagad ir 3 mm, nevis 2 mm; tas tiek droši ierobežots tikai ļoti plānām sienām. Kastītes apakšējā rima, vāka augšējā rima un vertikālie stūri ir noapaļoti.
- **Vāka Būla savienojums.** `buildLid` tagad secīgi apvieno plāksni, lūpas gredzenu un fiksatorus ar `ADDITION` (pirms tam tie tika tikai salikti ar pārklājošām virsmām). Fiksatora un gredzena savienojumi tiek ielaisti plāksnē par 0,5–0,6 mm, lai Būla operācijai būtu reāls tilpums. Rezultātā 1 čaula, 0 atvērtu un 0 nemanifolds malu.
- **Kanistra vāciņš.** Ribas un vītne tiek secīgi savienotas ar korpusu vienā slēgtā Būla čaulā. Atbalsta gredzenam ir 0,15 mm atstarpe no centrēšanas cilindra un plāna apakšējā membrāna, kas notur 8 spraugu segmentus kā vienu savienotu daļu.
- **Demo faili.** `demo/Kastite_ar_vacinu.symcad` (Korpuss + Vāciņš) un `demo/Kanistras_vacins_no_skicem.symcad` (Vāciņš + Atbalsts) pārbūvēti no izlabotajiem ģeneratoriem. No kanistra demo noņemts otrais, pārklājošais Vītnes tīkls — vītne tagad ir daļa no vāciņa čaulas.
- **STL eksporta remonts.** `repairForExport` pēc caurumu aizpildīšanas saskaņo katras savienotās komponentes triangulācijas orientāciju un pārbauda kopējo tilpuma zīmi, nevis apgriež katru ligzdu atsevišķi. Tā tiek saglabātas dobuma iekšējās sienas un novērsti negatīvi orientēti laukumi. Dobu kārbu testi (`box-shell`) paliek zaļi.
- **Pārbaudes.** `tests/printed-models.test.ts` (4 testi) pārbauda 3 mm rādiusu, avota un STL tīklu: boundary=0, nonManifold=0, inconsistent=0, degenerate=0, components=1 visiem ģeneratoru un demo eksportiem. Vizuāli pārbaudīts SymCad skatā: kaste ar noapaļotu apakšu, vāku un kanistra vāciņu ar vienotu vītni un atbalstu. `npm test` — 716 testu (712 iziet, 4 izlaisti).
- **Krāsu atlases spīdums noņemts.** Arī pēc 65% zilā sajaukuma noņemšanas izvēlētajam ķermenim palika zils `emissive` ar intensitāti 0,16. Tumšajos toņos (piemēram, `#2f3540`) izvēlētais ķermenis tāpēc joprojām izskatījās gaišāks un zilāks nekā neizvēlētais ar to pašu krāsu. Tagad atlases emissive ir `#000000`, intensitāte 0; atlasi rāda koks, statusa josla un īpašību panelis. `npm run test:solid-colors` pārbauda visus 20 paraugus, divus demo ķermeņus, dzīvo materiālu krāsu un nulles emissive; tumšā toņa ekrānuzņēmums saglabāts `.tmp/solid-colors-qa/fixed-dark-selected.png`.
- **Kastes pilnā noapaļošana (atkārtota pārbaude).** Korpusa sienas tagad 3,6 mm, grīda 3,2 mm; abi korpusa rīmji noapaļoti ar 3 mm. Vāka biezums 5,2 mm ar 3 mm augšējo un 2 mm apakšējo rīmi; visi vertikālie stūri 3 mm. Vāks novietots ar 0,15 mm atstarpi, lai nebūtu z-fight. `roundedPrism` rādiusa lokiem un `roundedRectPoints` stūriem izšķirtspēja palielināta līdz 12 soļiem, tāpēc STL izskatās gludāks. Demo `Kastite_ar_vacinu.symcad` atkārtoti pārbūvēts; `printed-models.test.ts` un eksporta audīts joprojām 0 atvērtu/nemanifolds/pretrunīgu/deģenerētu malu, 1 čaula katram ķermenim.
- **Oriģinālās Kastītes formas atjaunošana.** Pēc tam, kad vienkāršotais taisnstūris tika noraidīts kā „cita kaste”, `PRINTED_BOX_DEFAULTS` atkal ir oriģinālā forma: galvenais korpuss 59 × 44 × 24 mm un apakšējā platā zondes gultiņa ar sānu izvirzumiem līdz 56 mm platumam, arī ar zondes tuneļiem. Vecais `airFront/airBack` ogee griezums, kas atstāja robainas malas, vairs netiek lietots. Tā vietā `buildBody` izveido noapaļotu gultiņas prizmu (augstums 15 mm, abi rīmji 3 mm) un noapaļotu pilnā augstuma korpusa prizmu, kurus `unite` savieno, pēc tam izgriež iekšējo kameru, zondes tuneļus un caurumus. `buildPrintedBox` veic otru remonta pāreju. Rezultāts: avota un eksporta tīkls ar 0 atvērtu/nemanifolds/pretrunīgu/deģenerētu malu, 1 čaula katram ķermenim; demo atkārtoti pārbūvēts. Neatkarīgais STL skats `.tmp/export-qa/user-flat-iso.png` rāda tīru, noapaļotu divlīmeņu kasti bez vecajiem robiem.
- Versija **0.13.75** (Beta).
- **Precīzā oriģinālā Kastītes forma atgriezta.** `demo/Kastite_ar_vacinu.symcad` atkal satur lietotāja oriģinālo formu, tagad ar sametinātiem tīkliem: `Korpuss` 8836 trijstūri (1 čaula), `Vāciņš` 4272 trijstūri (2 slēgtas čaulas: plāksne+fiksatori un iekšējais lūpas gredzens). Noklusējuma `buildPrintedBox({}, part)` atgriež šo iegulto oriģinālo ģeometriju (`printedEnclosureOriginal.ts`); parametriskais variants ar pielāgotiem parametriem paliek. Automātiskā `applyEdgeFeatures` filletēšana uz oriģinālā tīkla izrādījās bojājoša (atvērtas šuves, pazuduši laukumi), tāpēc oriģinālā malu ģeometrija šajā būvē nav mainīta.

**Simt sešdesmit pirmā kārta (0.13.77: pilna remonta Rust pārnešana, montāžas koks, lejupielādes progress, pārlūka būvējums):**
- **Rust `mesh-core` remonts pabeigts.** Pievienotas `symcad_fill_small_holes` un `symcad_close_two_edge_slits` (ar ausu izgriešanas triangulāciju). TypeScript paliek kā rezerves ceļš. Sintētisko tīklu un demo detaļu testi rāda identiskus rezultātus; pilns `repairForExport` uz demo detaļām ir 2,1–4,0× ātrāks (piem., Korpuss 212,4 → 67,1 ms).
- **Montāžas koks.** Ligzdotas apakšmontāžas ar `parentId`, pārdēvēšana ar zīmuļa pogu un pārvietošana ar vilkšanu (komponents vai grupa uz citu grupu/sakni). Cikli tiek noraidīti. Loģika `features/assembly/tree.ts`, testi `tests/assembly-tree.test.ts`.
- **Mācību modeļa lejupielāde.** Daļas ielādē secīgi ar skaitītāju “1/6…6/6”; kļūdas paziņojumā ir poga “Mēģināt vēlreiz”. Pārbaudīts arī ar pārlūka e2e testu, kas simulē pirmo kļūdi un atkārtošanu.
- **Pārlūka versija.** `src/renderer/webBridge.ts` uzstāda `window.symcad` aizvietotāju (failu izvēle/lejupielāde, `localStorage` bibliotēka un autosaglabāšana, Cache Storage modeļiem). `npm run build:web` būvē uz `out/web/` ar `vite.web.config.ts`; Electron būvējumā pārlūka tilts netiek uzstādīts. `npm run typecheck`, `npm run build`, `npm run build:web` iziet.
- **E2E.** Jauns `npm run test:assembly-tree-model` (`scripts/e2e/assembly-tree-model-check.mjs`) — visi 12 soļi iziet: lejupielādes kļūda + retry + progress, koka rindas, apakšmontāžas izveide, pārdēvēšana, komponenta pārvietošana uz sakni un atpakaļ, ligzdošana ar vilkšanu.
- **Precīzā AutoTrace.** Pievienojot skices/rasējuma attēlu, AutoTrace automātiski atpazīst taisnes (arī slīpas), apaļus caurumus, galapunktus, stūru krustpunktus un riņķu centrus, un izveido skices ģeometriju, `point` elementus, kopējo platuma/augstuma izmēru un riņķu diametrus. Panelī redzams punktu/līniju/riņķu/izmēru kopsavilkums; jaunie teksti iztulkoti 8 valodās. Testi `tests/sketch-extras.test.ts` (13/13) un `tests/i18n-parity.test.ts` (2/2) iziet. Ierobežojums: rasējuma izmēru tekstu OCR netiek veikts — precīzam mērogam jāievada attēla platums milimetros.
- **STEP/IGES.** Eksporta/importa testi `tests/advanced-tools.test.ts` iziet; funkcionalitāte jau bija paplašinātajos rīkos.
- **Izlaiduma gatavība.** Kodu parakstīšana, īsta Linux/macOS testēšana, juridiskais nosaukums/e-pasts privātuma politikā un mācību modeļa tiesības paliek izdevēja darbi; tie dokumentēti `docs/release-0.13.77.md` 8. sadaļā.
