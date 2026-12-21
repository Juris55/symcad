# SymCad 0.13.76 — Beta: 16 profesionālas funkcijas, simulācija un 6 jauni rīki

**SymCad 0.13.76 Beta** ir pieejama Windows, Linux un macOS. Šis ir lielākais laidiens kopš 0.13.75: tajā ir **16 profesionālas funkcijas**, jauna **simulācijas** cilne ar detaļas izturības, montāžas kustības un darbības pārbaudi, **seši jauni rīki**, beta atjaunināšanas kanāls, galvenā procesa lokalizācija astoņās valodās, rasējumu un eksporta uzlabojumi un izlabotas kļūdas. Visi jaunie teksti ir iztulkoti latviešu, krievu, angļu, vācu, ukraiņu, lietuviešu, igauņu un kazahu valodā.

## 1. 16 profesionālās funkcijas

- **Nosauktie parametri.** Rīki → Papildu rīki → Parametri: parametri lieto izteiksmes ar citiem parametriem, funkcijām (`sqrt()`, `if()`, `min()`, `max()`, `round()` u.c.) un mērvienībām (`mm`, `cm`, `m`, `in`, `ft`, `deg`, `rad`). Poga **Pielietot dizainam** pārbūvē atbilstošos ģeneratorus un operāciju kokus. Pieejams CSV/JSON imports un eksports.
- **Parametru pārlūks (sweep).** Parametri → Parametru pārlūks: izvēlies ķermeni, parametru, “No”, “Līdz” un “Soļi”, tad **Palaist pārlūku**. Tabula rāda izmēru, tilpumu un trijstūru skaitu katrai vērtībai, nemainot atvērto dizainu.
- **Varianti un to salīdzināšana.** Parametri → Salīdzināt variantus: viena rinda katram variantam, piemēram, `Compact: width=40, height=6`. Katrs variants tiek pārbūvēts, un tabula rāda tilpuma izmaiņu procentos pret pašreizējo dizainu.
- **Nosauktie skati.** Rīki → Papildu rīki → Nosauktie skati: saglabā pašreizējo kameru ar nosaukumu, vēlāk atgriezies ar **Pielietot**, dzēs vecos skatus vai pārej uz standarta skatiem. Skati saglabājas `.symcad` dokumentā.
- **Iestatījumu profili.** Iestatījumi → Vispārīgi → Iestatījumu profili: saskarnes, izkārtojuma, tēmas, navigācijas un valodas iestatījumi kopā ar nosaukumu (piemēram, “Portatīvais” vai “Lielais monitors”); pārslēdz ar **Pielietot**, kopīgo ar **Eksportēt profilu** un **Importēt profilu**.
- **Skata iestatījumi.** Iestatījumi → Skats: redzes lauks (15–90°), krāsu redze (Protan, Deutan, Tritan), mēroga josla un skata leņķi; navigācijas preseti (Fusion, SolidWorks, Blender) orbītai un pārvietošanai.
- **Griezuma plakne un caurspīdīgums.** Iestatījumi → Skats un Īpašības → Izskats: griezuma plakne darbojas pa X, Y vai Z asi ar puses apgriešanu un nobīdi no −300 līdz 300 mm; caurspīdīguma slīdnis atlasīto ķermeni padara stiklotu un saglabājas dokumentā.
- **Lokālā materiālu bibliotēka.** Iestatījumi → Izskats → Lokālā materiālu bibliotēka: veido materiālus ar krāsu, metāliskumu, raupjumu, caurspīdīgumu un blīvumu, eksportē un importē bibliotēku kā JSON; pielietotie materiāli parādās Īpašības → Materiāls un saglabā blīvumu masas aprēķinam.
- **Mērījumi un masa.** Īpašības → Mērījumi: reālais tilpums, virsmas laukums un trijstūru skaits atlasītajam ķermenim, kā arī aptuvenā masa pēc izvēlētā iebūvētā vai lokālā materiāla blīvuma (g/cm³).
- **Vienādojumu līkne skicē.** Skices Σ (Vienādojuma līkne): zīmē `x(t)`, `y(t)` kā parametrisku līkni vai `y = f(x)` kā funkciju. Radiāni, nosauktie parametri, `pi` un diapazona izteiksmes, piemēram, `2 * pi`; 2–2000 paraugu, līknes aizvēršana un palīģeometrija, tad **Ievietot līkni**.
- **Skices eksports DXF un SVG.** Skices galvenes lejupielādes pogas eksportē skici kā DXF (īstas `LINE`, `CIRCLE`, `ARC`, `POLYLINE` un `TEXT` entītijas) vai SVG milimetros; palīģeometrija eksportā netiek iekļauta.
- **Skices ģeometrijas imports.** Skices galvenes **Importēt ģeometriju** nolasa DXF, SVG un Selig vai Lednicer aerodinamiskos profilus (`.dat`) skicē. Profils kļūst par splainu ar 100 mm hordu, pivotu 0,25 un līniju, kas aizver atvērto pakaļējo malu.
- **AutoTrace attēla vadība.** Skices galvenes poga **AutoTrace** paslēpj attēlu un izslēdz AutoTrace vai parāda to atkal. Panelī ir caurspīdīguma slīdnis (5–100 %), **Paslēpt attēlu / AutoTrace** un **Noņemt attēlu**; redzamība saglabājas skicē.
- **Pārdefinējami tastatūras īsceļi.** Tastatūras īsceļu dialogā noklikšķini uz īsceļa un spied jauno kombināciju. Ja kombināciju jau izmanto cita komanda, tā tiek automātiski samainīta; **Atiestatīt uz noklusējumu** atjauno sākotnējās pogas.
- **Dizaina īpašības.** Iestatījumi → Faili: detaļas numurs, revīzija, autors, organizācija, apraksts un licence aizpilda rasējuma galveno uzrakstu un saglabājas dokumentā.
- **Eksporta faila nosaukuma veidne.** Iestatījumi → Faili: veidne aizstāj vietturus, piemēram, `{part_number}_rev{revision}`, un izveido drošu faila nosaukumu katrai sistēmai.
- **Ikonu nosaukumi un tulkojumi.** Iestatījumi → Ikonas un visi jaunie dialogi ir iztulkoti visās astoņās valodās; ikonu nosaukumi seko aktīvajai valodai, un meklēšana atrod gan tulkotos, gan angļu nosaukumus.

## 2. Simulācija — cietvielas un montāžas pārbaude

Cilne **Simulācija** papildu rīkos pārbauda dizainu virtuālā vidē pirms izgatavošanas.

- **Detaļas izturība.** Statiskā lineāri elastīgā FEA atlasītajam ķermenim ar ķermeni, materiālu, tīkla izšķirtspēju un nepieciešamo drošības koeficientu. Katram slodzes gadījumam ir savs nosaukums, spēks, virziens un stiprinājums. Rezultāti rāda Mizes spriegumu, deformāciju, drošības koeficientu, masu, tīkla izmēru, risinātāja saplūšanu un ieteicamo slodzi mērķa koeficientam.
- **Spriegumu kontūra.** Kontūras attēls no elementu centru lauka punktiem ar kritiskajām zonām un krāsu leģendu, kas ir kopīga HTML atskaitei.
- **Montāžas kustība.** Savienojumu veidotājs rotācijas, slīdņa, zobratu pāra un zobstieņa savienojumiem ar asi, ātrumu, pārnesumskaitli, gājiena robežām un sākuma fāzi. **Atskaņot skatā**, **Apturēt**, **Atiestatīt pozu** un laika līnijas ritināšana vada skatu.
- **Kustības pētījums.** Cikla laiks, gājiens, maksimālais ātrums un paātrinājums, gala atduru sasniegšana, ķermeņu pārvietošanās un rotācija.
- **Sadursmju pārbaude.** Trijstūru tīkla pārbaude katrā paraugā ar iespiešanās dziļumu, pirmo kontakta laiku, minimālo atstarpi un savienojumu gājiena grafiku. Ar savienojumu saistītie pāri skaitās paredzēti kontakti; tos var arī iekļaut pārbaudē.
- **Darbības pārbaude.** Izturības un kustības pētījumi kopā dod vienu spriedumu: **Gatavs prototipam**, **Nepieciešamas izmaiņas** vai **Simulācija nepilnīga**. Kopsavilkuma tabula pārbauda slodzes gadījumus, sadursmes un gājiena robežas, un eksportē autonomu HTML atskaiti aktīvajā saskarnes valodā.
- **Ierobežojumi.** FEA ir lineāri elastīgā un kustības risinātājs ir stingo ķermeņu kinemātika. Saskarne norāda, ka kritiskos dizainus nepieciešams pārbaudīt fiziski vai ar sertificētu risinātāju.

## 3. Seši jauni rīki

- **Riba (Rib).** Detaļu veidotājā: trīsstūrveida riba ar garumu, augstumu un biezumu; stāv uz galda un ir centrēta biezumā.
- **Caurule (Pipe).** Detaļu veidotājā: doba caurule ar ārējo diametru, sienas biezumu un garumu, paliek rediģējama.
- **Pārbaude (Inspect).** Papildu rīku cilne **Inspect**: ķermeņa tilpums, virsmas laukums, masas centrs, robežkaste, uzmetuma analīze pa X, Y vai Z asi, virsmu tipi un divu ķermeņu salīdzināšana.
- **URDF eksports.** Papildu rīki → STEP / IGES → **Eksportēt URDF**: sagatavo montāžas robota aprakstu ar saitēm, fiksētajiem savienojumiem, kastu kolidētājiem un inerci metri. Vienam redzamam ķermenim — viena saite un savienojums.
- **Konstrukcijas ģeometrijas redzamība.** Iestatījumi → Ģeometrija: slēdzis **Rādīt konstrukcijas ģeometriju** paslēpj vai parāda konstrukcijas līnijas un punktus skicē.
- **Daudzšķautņu noapaļojuma priekšskatījums.** Noapaļojumā vai precizējumā izvēloties vairāk nekā sešas malas, priekšskatījums apstājas — nospied **Priekšskatījums**, lai aprēķinātu, tad **Pielietot**. Aprēķins notiek atsevišķā darba pavedienā.

## 4. Citi uzlabojumi

- **Beta atjaunināšanas kanāls.** Iestatījumos var izvēlēties stabilo vai beta kanālu; beta kanāls izvēlas augstāko versiju, ignorē melnrakstus un nolasa arī pirmsizlaiduma versijas. Ja atjauninājumu piezīmes nav pieejamas, tiek rādīta lokalizēta rindiņa visās astoņās valodās.
- **Galvenā procesa lokalizācija.** Dabiskie dialogi, lietotnes izvēlne, eksporta filtru nosaukumi, sāknēšanās, iesaldēšanas un restartēšanas uzvednes seko aktīvajai saskarnes valodai; pirms saskarnes ielādes valodu nosaka pēc sistēmas lokalizācijas.
- **AI kļūdu skaidrojumi.** AI kļūdas tiek izskaidrotas vienkāršā valodā ar nākamajiem soļiem visās astoņās valodās.
- **Skices ierobežojumi un ģeneratori.** Koncentriskums, kolinearitāte, viduspunkts, fiksācija, spoguļošana, punkts uz līnijas; spirālveida atspere un šļicu vārpsta. Skice atpazīst automātiskos ierobežojumus un parāda definīcijas stāvokli.
- **Skriptu bibliotēka.** Visi skriptu bibliotēkas piemēri darbojas bez kļūdām.
- **Eksports un dokumenta vienības.** STL eksports mērogojas uz izvēlēto mērvienību; pieejams 3MF eksports ar modeļa XML un trijstūriem; dokumenta mērvienības un decimālzīmes saglabājas `.symcad` failā.
- **Rasējumi un PDF.** Unicode burtu iegulšana PDF (latviešu, krievu, ukraiņu un kazahu teksti paliek salasāmi), vairāklapu PDF ar lapu numuriem, izmēru bultu stili un tolerances formāti, A2 papīrs, uzņēmuma un datuma lauki, iegults logo SVG un PDF, automātiska izmēru izvietošana bez pārklāšanās, slīpu malu izlīdzinātie izmēri, diametra un rādiusa izmēri un griezuma skats rāmī.
- **Ziedojumu dialogs.** Pieejams ziedojumu dialogs ar PayPal un Revolut QR kodiem.
- **Privātums.** Anonīmu lietošanas statistiku var izslēgt sadaļā Iestatījumi → Privātums.

## 5. Izlabotās kļūdas un pārbaudes

- **Terminoloģija un tulkojumi.** Vienots “Teksts uz ķermeni” termins igauņu valodā; latviešu atsaukšanas mājiens norāda uz Īpašību paneli; brīvformas virsmas apraksts lieto standartizētus terminus; lentes un skices operāciju nosaukumi saskaņoti visās valodās; vienots nestingošanas termins katrā valodā skriptu piemēros un rokasgrāmatā. Angļu etiķetes vairs nepaliek citās valodās, un galvenā procesa vārdnīcās nav mojibake.
- **Saglabāšana un atvēršana.** Parametri, nosauktie skati, ķermeņu caurspīdīgums, pielāgotie materiāli, dokumenta metadati, mērvienības un decimālzīmes, skices attēla paslēpšana un caurspīdīgums, konstrukcijas ģeometrija un daudzšķautņu priekšskatījuma protokols saglabājas `.symcad` dokumentā; vecie faili atveras kā agrāk.
- **Testi.** `npm run typecheck` un `npm run build` iziet bez kļūdām; `npx vitest run` — 130 testu faili (825 testi iziet, 4 izlaisti); 8 valodu pārlūka testi, 200 komandu pogu audits, 32/32 darbplūsmu audits un 13/13 iestatījumu sadaļu audits iziet bez kļūdām.

## 6. Atjaunināšana

0.13.76 Beta ir pieejama [lejupielādes lapā](https://symcad.id.lv/lv/download/) un GitHub izlaidumos:

- [Juris55/symcad releases](https://github.com/Juris55/symcad/releases/tag/v0.13.76)
- [Juris55/symcad-downloads releases](https://github.com/Juris55/symcad-downloads/releases/tag/v0.13.76)

Windows: `SymCad-0.13.76-portable-x64.exe` un `SymCad-0.13.76-win.zip`. Linux: `SymCad-0.13.76-x86_64.AppImage` un `SymCad-0.13.76-amd64.deb`. macOS: `SymCad-0.13.76-arm64.dmg`, `SymCad-0.13.76-x64.dmg` un atbilstošie ZIP faili.
