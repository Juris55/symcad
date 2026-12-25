import type { SupportedLanguage } from './resources'
import type { TutorialDict } from './tutorial'
import whatsNew1375 from '../../shared/tutorial/whatsNew1375.json'
import whatsNew1376 from '../../shared/tutorial/whatsNew1376.json'
import whatsNew1377 from '../../shared/tutorial/whatsNew1377.json'
import new1376 from '../../shared/tutorial/new1376.json'

/**
 * The "what is new" chapter and the 3D-picture chapter.
 *
 * These strings are kept in one small file so the long manufacturing manual
 * stays readable: the new chapters sit at the top of the start group and next
 * to the project chapters, in every interface language.
 */
const en: TutorialDict = {
  t_whats_new: 'What is new in 0.13.75',
  s_whatsNew: 'Realistic furniture projects, a 3D picture for the customer, adding and removing parts, STL splitting, CNC laser nesting with G-code and simulation, a triangular hole, and the update fix.',
  st_whats_1: 'Open Tools → Production → Furniture project and choose a ready model.',
  st_whats_2: 'Review the 3D: partitions, shelves, legs and handles.',
  st_whats_3: 'In the part editor add or remove a shelf, partition, hole or milling feature.',
  st_whats_4: 'In Settings → Updates check the version; when GitHub is rate limited the app uses the public release feed.',
  t_mfg_image: 'A picture of the piece for the customer',
  s_mfgImage: 'Save the 3D view as a PNG with a background and a shadow.',
  detail_mfg_image: 'In the 3D review, turn and zoom the piece, switch on “Show hinges and runners” when needed, then press “Save image”. SymCad writes a PNG with the dark background and contact shadow, ready to send to the customer.',
  st_img_1: 'Open a ready piece in the 3D review.',
  st_img_2: 'Turn and zoom to the view you want; show hinges and runners if useful.',
  st_img_3: 'Press “Save image” and choose where to save the PNG.',
  detail_mfg_projects: 'The Furniture project tab builds a complete piece from shop dimensions: a carcass with sides, top, bottom, back and shelves, kitchen units with a plinth and worktop, a wardrobe, a shelf wall, a chest with drawer boxes, a bedside table, a TV stand, a table or a desk. Multi-door cabinets now have real partitions, shelves are split per bay, the legs are the black adjustable fittings, and every front has a visible handle. Every changed dimension rebuilds the bill of parts. Without a CNC the same specification becomes a free cut list and an A4 cutting layout. The 3D view can be saved as a PNG picture.',
  detail_settings_updates: 'Settings → Updates compares the installed version with the latest release and shows whether SymCad is up to date, with the version number and the download page when a newer build exists. The check is safe to repeat. If GitHub\'s API answers 403 because the anonymous request limit is exhausted, SymCad reads the public release feed instead and the check continues to work.',
}

const lv: TutorialDict = {
  t_whats_new: 'Kas jauns 0.13.75',
  s_whatsNew: 'Reālistiski mēbeļu projekti, 3D attēls klientam, detaļu pievienošana un noņemšana, STL sadalīšana, CNC lāzera izklāšana ar G-kodu un simulāciju, trijstūra caurums un atjauninājumu labojums.',
  st_whats_1: 'Atver Rīki → Ražošana → Mēbeļu projekts un izvēlies gatavu modeli.',
  st_whats_2: 'Apskati 3D: pārbaudi starpsienas, plauktus, kājas un rokturus.',
  st_whats_3: 'Detaļu redaktorā pievieno vai noņem plauktu, starpsienu, urbumu vai frēzējumu.',
  st_whats_4: 'Iestatījumos → Atjauninājumi pārbaudi versiju; GitHub limita gadījumā programma izmanto publisko laidienu plūsmu.',
  t_mfg_image: 'Mēbeles attēls klientam',
  s_mfgImage: 'Saglabā 3D skatu kā PNG attēlu ar fonu un ēnu.',
  detail_mfg_image: '3D apskatā pagriez un pietuvini mēbeli, vajadzības gadījumā ieslēdz “Rādīt eņģes un vadotnes”, tad spied “Saglabāt attēlu”. SymCad saglabā PNG ar tumšo fonu un ēnu — gatavu nosūtīt klientam.',
  st_img_1: 'Atver gatavu mēbeli 3D apskatā.',
  st_img_2: 'Pagriez un pietuvini vajadzīgo skatu; vajadzības gadījumā ieslēdz eņģes un vadotnes.',
  st_img_3: 'Spied “Saglabāt attēlu” un izvēlies faila vietu.',
  detail_mfg_projects: 'Cilnē “Mēbeļu projekts” veido gatavu mēbeli no ceha izmēriem: korpusu ar sāniem, augšu, apakšu, aizmuguri un plauktiem, virtuves skapīšus ar cokolu un darba virsmu, drēbju skapi, plauktu sienu, kumodi ar atvilktņu kastēm, naktsgaldiņu, TV skapi, galdu vai rakstāmgaldu. Daudzdurvju skapjiem tagad ir starpsienas, plaukti sadalīti pa nodalījumiem, kājas ir melnās regulējamās, un katrai fasādei ir rokturis. Jebkurš mainītais izmērs pārrēķina detaļu sarakstu. Bez CNC tā pati specifikācija kļūst par bezmaksas griezumu sarakstu un A4 izklājumu. 3D skatu var saglabāt kā PNG attēlu.',
  detail_settings_updates: 'Iestatījumi → Atjauninājumi salīdzina instalēto versiju ar jaunāko laidienu un parāda, vai SymCad ir atjaunināts, kopā ar versijas numuru un lejupielādes lapu, ja ir jaunāka versija. Pārbaudi var droši atkārtot. Ja GitHub API atbild ar 403, jo anonīmo pieprasījumu limits ir izsmelts, SymCad nolasa publisko laidienu plūsmu un pārbaude turpina strādāt.',
}

const ru: TutorialDict = {
  t_whats_new: 'Что нового в 0.13.75',
  s_whatsNew: 'Реалистичные мебельные проекты, 3D-изображение для клиента, добавление и удаление деталей, разделение STL, лазерный раскрой с ЧПУ, G-кодом и симуляцией, треугольное отверстие и исправление обновлений.',
  st_whats_1: 'Откройте Инструменты → Производство → Мебельный проект и выберите готовую модель.',
  st_whats_2: 'Проверьте 3D: перегородки, полки, опоры и ручки.',
  st_whats_3: 'В редакторе деталей добавьте или удалите полку, перегородку, отверстие или фрезеровку.',
  st_whats_4: 'В Настройках → Обновления проверьте версию; при ограничении GitHub приложение использует публичную ленту релизов.',
  t_mfg_image: 'Изображение мебели для клиента',
  s_mfgImage: 'Сохраняет 3D-вид как PNG с фоном и тенью.',
  detail_mfg_image: 'В 3D-обзоре поверните и приблизьте мебель, при необходимости включите «Показать петли и направляющие», затем нажмите «Сохранить изображение». SymCad запишет PNG с тёмным фоном и тенью — готовый для отправки клиенту.',
  st_img_1: 'Откройте готовое изделие в 3D-обзоре.',
  st_img_2: 'Поверните и приблизьте нужный вид; при необходимости покажите петли и направляющие.',
  st_img_3: 'Нажмите «Сохранить изображение» и выберите папку.',
  detail_mfg_projects: 'Вкладка «Мебельный проект» строит готовое изделие из цеховых размеров: корпус с боковинами, верхом, низом, задней стенкой и полками, кухонные тумбы с цоколем и столешницей, шкаф для одежды, стеллаж, комод с коробами ящиков, прикроватную тумбу, ТВ-тумбу, стол или письменный стол. У многодверных шкафов теперь есть перегородки, полки разделены по отделениям, опоры — чёрные регулируемые, у каждого фасада есть ручка. Любой изменённый размер пересчитывает спецификацию. Без ЧПУ та же спецификация становится бесплатным списком раскроя и раскладкой A4. 3D-вид можно сохранить как PNG.',
  detail_settings_updates: 'Настройки → Обновления сравнивают установленную версию с последним выпуском и показывают, актуален ли SymCad, с номером версии и страницей загрузки, если есть более новая сборка. Проверку можно безопасно повторять. Если API GitHub отвечает 403 из-за исчерпанного лимита анонимных запросов, SymCad читает публичную ленту релизов, и проверка продолжает работать.',
}

const de: TutorialDict = {
  t_whats_new: 'Neu in 0.13.75',
  s_whatsNew: 'Realistische Möbelprojekte, ein 3D-Bild für den Kunden, Teile hinzufügen und entfernen, STL-Zerlegen, Laser-Verschachtelung mit G-Code und Simulation, ein dreieckiges Loch und die Update-Korrektur.',
  st_whats_1: 'Öffne Werkzeuge → Fertigung → Möbelprojekt und wähle ein fertiges Modell.',
  st_whats_2: 'Prüfe die 3D-Ansicht: Trennwände, Böden, Füße und Griffe.',
  st_whats_3: 'Füge im Teile-Editor einen Boden, eine Trennwand, ein Loch oder eine Fräsung hinzu oder entferne sie.',
  st_whats_4: 'Prüfe unter Einstellungen → Updates die Version; bei einer GitHub-Drosselung nutzt die App den öffentlichen Release-Feed.',
  t_mfg_image: 'Ein Bild des Möbels für den Kunden',
  s_mfgImage: 'Speichert die 3D-Ansicht als PNG mit Hintergrund und Schatten.',
  detail_mfg_image: 'Drehe und zoome das Möbel in der 3D-Ansicht, blende bei Bedarf „Scharniere und Führungen zeigen“ ein und drücke „Bild speichern“. SymCad schreibt ein PNG mit dunklem Hintergrund und Kontaktschatten — fertig zum Senden an den Kunden.',
  st_img_1: 'Öffne ein fertiges Möbel in der 3D-Ansicht.',
  st_img_2: 'Drehe und zoome zur gewünschten Ansicht; blende bei Bedarf Scharniere und Führungen ein.',
  st_img_3: 'Drücke „Bild speichern“ und wähle den Speicherort.',
  detail_mfg_projects: 'Die Registerkarte „Möbelprojekt“ baut ein komplettes Stück aus Werkstattmaßen: einen Korpus mit Seiten, Ober- und Unterboden, Rückwand und Böden, Küchenunterschränke mit Sockel und Arbeitsplatte, einen Kleiderschrank, eine Regalwand, eine Kommode mit Schubladenkästen, einen Nachttisch, einen TV-Schrank, einen Tisch oder einen Schreibtisch. Schränke mit mehreren Türen haben jetzt echte Trennwände, die Böden sind je Fach geteilt, die Füße sind schwarze verstellbare Beschläge, und jede Front hat einen sichtbaren Griff. Jede geänderte Größe baut die Stückliste neu. Ohne CNC wird dieselbe Liste zur kostenlosen Zuschnittliste und A4-Aufteilung. Die 3D-Ansicht lässt sich als PNG speichern.',
  detail_settings_updates: 'Einstellungen → Updates vergleicht die installierte Version mit der neuesten Veröffentlichung und zeigt, ob SymCad aktuell ist, mit Versionsnummer und Downloadseite, wenn ein neuerer Build vorliegt. Die Prüfung lässt sich gefahrlos wiederholen. Antwortet die GitHub-API mit 403, weil das Limit anonymer Anfragen erschöpft ist, liest SymCad stattdessen den öffentlichen Release-Feed und die Prüfung funktioniert weiter.',
}

const uk: TutorialDict = {
  t_whats_new: 'Що нового в 0.13.75',
  s_whatsNew: 'Реалістичні меблеві проєкти, 3D-зображення для клієнта, додавання й видалення деталей, поділ STL, лазерний розкрій із ЧПК, G-кодом і симуляцією, трикутний отвір і виправлення оновлень.',
  st_whats_1: 'Відкрий Інструменти → Виробництво → Меблевий проєкт і вибери готову модель.',
  st_whats_2: 'Переглянь 3D: перегородки, полиці, опори й ручки.',
  st_whats_3: 'У редакторі деталей додай або прибери полицю, перегородку, отвір чи фрезерування.',
  st_whats_4: 'У Налаштуваннях → Оновлення перевір версію; за обмеження GitHub застосунок використовує публічну стрічку релізів.',
  t_mfg_image: 'Зображення меблів для клієнта',
  s_mfgImage: 'Зберігає 3D-вид як PNG із фоном і тінню.',
  detail_mfg_image: 'У 3D-огляді поверни й наблизь меблі, за потреби увімкни «Показати петлі та напрямні», тоді натисни «Зберегти зображення». SymCad запише PNG із темним фоном і тінню — готовий для надсилання клієнту.',
  st_img_1: 'Відкрий готовий виріб у 3D-огляді.',
  st_img_2: 'Поверни й наблизь потрібний вид; за потреби покажи петлі та напрямні.',
  st_img_3: 'Натисни «Зберегти зображення» і вибери місце для файлу.',
  detail_mfg_projects: 'Вкладка «Меблевий проєкт» будує готовий виріб із цехових розмірів: корпус із боковинами, верхом, низом, задньою стінкою й полицями, кухонні тумби з цоколем і стільницею, шафу для одягу, стелаж, комод із коробами шухляд, приліжкову тумбу, ТБ-тумбу, стіл або письмовий стіл. У багатодверних шафах тепер є перегородки, полиці поділені за відділеннями, опори — чорні регульовані, кожен фасад має ручку. Будь-який змінений розмір перераховує специфікацію. Без ЧПК та сама специфікація стає безкоштовним списком розкрою та розкладкою A4. 3D-вид можна зберегти як PNG.',
  detail_settings_updates: 'Налаштування → Оновлення порівнюють встановлену версію з останнім випуском і показують, чи SymCad актуальний, з номером версії та сторінкою завантаження, якщо є новіша збірка. Перевірку можна безпечно повторювати. Якщо API GitHub відповідає 403 через вичерпаний ліміт анонімних запитів, SymCad читає публічну стрічку релізів, і перевірка продовжує працювати.',
}

const lt: TutorialDict = {
  t_whats_new: 'Naujiena 0.13.75',
  s_whatsNew: 'Realistiški baldų projektai, 3D vaizdas klientui, dalių pridėjimas ir šalinimas, STL skaidymas, lazerinis pjovimas su CNC, G-kodu ir simuliacija, trikampė anga ir atnaujinimų pataisa.',
  st_whats_1: 'Atidaryk Įrankiai → Gamyba → Baldų projektas ir pasirink paruoštą modelį.',
  st_whats_2: 'Apžiūrėk 3D: pertvaras, lentynas, kojeles ir rankenas.',
  st_whats_3: 'Dalių redaktoriuje pridėk ar pašalink lentyną, pertvarą, skylę ar frezavimą.',
  st_whats_4: 'Nustatymuose → Atnaujinimai patikrink versiją; kai GitHub riboja, programa naudoja viešą leidimų srautą.',
  t_mfg_image: 'Baldų vaizdas klientui',
  s_mfgImage: 'Išsaugo 3D vaizdą kaip PNG su fonu ir šešėliu.',
  detail_mfg_image: '3D apžvalgoje pasuk ir priartink baldą, jei reikia įjunk „Rodyti vyrius ir kreipiančiąsias“, tada spausk „Išsaugoti vaizdą“. SymCad išsaugos PNG su tamsiu fonu ir šešėliu — paruoštą siųsti klientui.',
  st_img_1: 'Atidaryk paruoštą baldą 3D apžvalgoje.',
  st_img_2: 'Pasuk ir priartink norimą vaizdą; jei reikia, parodyk vyrius ir kreipiančiąsias.',
  st_img_3: 'Spausk „Išsaugoti vaizdą“ ir pasirink failo vietą.',
  detail_mfg_projects: 'Skirtukas „Baldų projektas“ sukuria visą baldą iš cecho matmenų: korpusą su šonais, viršumi, apačia, galine sienele ir lentynomis, virtuvės spinteles su cokoliu ir stalviršiu, drabužių spintą, lentynų sieną, komodą su stalčių dėžėmis, naktinį stalelį, TV spintelę, stalą ar rašomąjį stalą. Daugiadurės spintos dabar turi pertvaras, lentynos padalytos pagal skyrius, kojelės — juodos reguliuojamos, kiekvienas fasadas turi rankeną. Bet kuris pakeistas matmuo perskaičiuoja detalių sąrašą. Be CNC ta pati specifikacija tampa nemokamu pjovimo sąrašu ir A4 išdėstymu. 3D vaizdą galima išsaugoti kaip PNG.',
  detail_settings_updates: 'Nustatymai → Atnaujinimai palygina įdiegtą versiją su naujausiu leidimu ir parodo, ar SymCad naujausias, su versijos numeriu ir atsisiuntimo puslapiu, jei yra naujesnė versija. Patikrą galima saugiai kartoti. Jei GitHub API atsako 403 dėl išsekusio anoniminių užklausų limito, SymCad nuskaito viešą leidimų srautą ir patikra veikia toliau.',
}

const et: TutorialDict = {
  t_whats_new: 'Uus versioon 0.13.75',
  s_whatsNew: 'Realistlikud mööbliprojektid, 3D-pilt kliendile, detailide lisamine ja eemaldamine, STL-i jagamine, laserlõikus ja paigutus CNC, G-koodi ja simulatsiooniga, kolmnurkne ava ning värskenduste parandus.',
  st_whats_1: 'Ava Tööriistad → Tootmine → Mööbliprojekt ja vali valmis mudel.',
  st_whats_2: 'Vaata 3D-d: vaheseinad, riiulid, jalad ja käepidemed.',
  st_whats_3: 'Detailiredaktoris lisa või eemalda riiul, vahesein, augu või frees.',
  st_whats_4: 'Seadetes → Värskendused kontrolli versiooni; GitHubi piirangu korral kasutab rakendus avalikku väljalaske voogu.',
  t_mfg_image: 'Pilt mööbliesemest kliendile',
  s_mfgImage: 'Salvestab 3D-vaate PNG-na koos tausta ja varjuga.',
  detail_mfg_image: 'Pööra ja suumi mööblit 3D-vaates, vajadusel lülita sisse „Näita hingi ja siine“ ning vajuta „Salvesta pilt“. SymCad kirjutab PNG tume tausta ja kontaktvarjuga — valmis kliendile saatmiseks.',
  st_img_1: 'Ava valmis ese 3D-vaates.',
  st_img_2: 'Pööra ja suumi soovitud vaade; vajadusel näita hingi ja siine.',
  st_img_3: 'Vajuta „Salvesta pilt“ ja vali faili asukoht.',
  detail_mfg_projects: 'Vahekaart „Mööbliprojekt“ ehitab töökoja mõõtudest valmis eseme: kere külgede, ülemise ja alumise paneeli, tagaseina ja riiulitega, köögialused sokli ja tööplaidiga, rõivakapi, riiuliseina, kummuti sahtlikastidega, öökapi, TV-kapi, laua või kirjutuslaua. Mitme uksega kapid on nüüd vaheseinadega, riiulid sektsioonide kaupa jaotatud, jalad on mustad reguleeritavad ja igal fassaadil on käepide. Iga muudetud mõõt uuendab detailide nimekirja. Ilma CNC-ta saab samast loendist tasuta lõikeloendi ja A4 paigutuse. 3D-vaate saab salvestada PNG-na.',
  detail_settings_updates: 'Seaded → Värskendused võrdlevad paigaldatud versiooni uusima väljaandega ja näitavad, kas SymCad on ajakohane, koos versiooninumbri ja allalaadimislehega, kui uuem versioon on olemas. Kontrolli võib ohutult korrata. Kui GitHubi API vastab 403, sest anonüümsete päringute limiit on otsas, loeb SymCad avalikku väljalaske voogu ja kontroll jätkab tööd.',
}

const kk: TutorialDict = {
  t_whats_new: '0.13.75 жаңалықтары',
  s_whatsNew: 'Шынайы жиһаз жобалары, клиентке 3D сурет, бөлшектерді қосу және жою, STL бөлу, CNC лазерлік кесу, G-код және симуляция, үшбұрыш тесік және жаңартуларды түзету.',
  st_whats_1: 'Құралдар → Өндіріс → Жиһаз жобасын ашып, дайын үлгіні таңдаңыз.',
  st_whats_2: '3D шолуды қараңыз: бөлгіштер, сөрелер, аяқтар және тұтқалар.',
  st_whats_3: 'Бөлшек редакторында сөрені, бөлгішті, тесікті немесе фрезерлеуді қосыңыз немесе жойыңыз.',
  st_whats_4: 'Параметрлер → Жаңартулар бөлімінде нұсқаны тексеріңіз; GitHub шектеуінде қолданба ашық релиз ағынын пайдаланады.',
  t_mfg_image: 'Клиентке жиһаз суреті',
  s_mfgImage: '3D көріністі фонмен және көлеңкемен PNG ретінде сақтайды.',
  detail_mfg_image: '3D шолуда жиһазды бұрап, жақындатыңыз, қажет болса «Ілмектер мен бағыттағыштарды көрсету» қосыңыз, содан кейін «Суретті сақтау» түймесін басыңыз. SymCad қою фонмен және көлеңкемен PNG жазады — клиентке жіберуге дайын.',
  st_img_1: 'Дайын бұйымды 3D шолуда ашыңыз.',
  st_img_2: 'Қажетті көрініске бұрап, жақындатыңыз; қажет болса ілмектер мен бағыттағыштарды көрсетіңіз.',
  st_img_3: '«Суретті сақтау» түймесін басып, файл орнын таңдаңыз.',
  detail_mfg_projects: '«Жиһаз жобасы» беті цех өлшемдерінен дайын бұйым жасайды: бүйірлері, жоғарғы және төменгі панельдері, артқы қабырғасы мен сөрелері бар корпус, цоколь мен үстел үсті бар ас үй шкафтары, киім шкафы, сөре қабырғасы, жәшік қораптары бар комод, төсек жанындағы үстел, ТВ шкафы, үстел немесе жазу үстелі. Көп есікті шкафтарда енді бөлгіштер бар, сөрелер бөлімдерге бөлінген, аяқтар — қара реттелетін, әр қасбеттің тұтқасы бар. Кез келген өзгерген өлшем бөлшектер тізімін қайта есептейді. CNC болмаса, сол тізім тегін кесу тізіміне және A4 орналасуына айналады. 3D көріністі PNG ретінде сақтауға болады.',
  detail_settings_updates: 'Параметрлер → Жаңартулар орнатылған нұсқаны соңғы шығарылыммен салыстырып, SymCad-тың өзекті екенін нұсқа нөмірімен және жаңарақ құрастырылым болса жүктеу бетімен көрсетеді. Тексеруді қауіпсіз қайталауға болады. Егер GitHub API анонимді сұраныстар шегі таусылғандықтан 403 қайтарса, SymCad ашық релиз ағынын оқиды және тексеру жалғасады.',
}

/**
 * The 24-step 0.13.75, 16-step 0.13.76 and 9-step 0.13.77 chapters are shared
 * byte-for-byte with the public website: edit src/shared/tutorial/whatsNew1375.json,
 * whatsNew1376.json and whatsNew1377.json only. Their keys override the short
 * legacy summary above so the app and the website cannot drift apart.
 */
export const tutorialWhatsNew: Record<SupportedLanguage, TutorialDict> = {
  en: { ...en, ...whatsNew1375.en, ...whatsNew1376.en, ...whatsNew1377.en, ...new1376.en },
  lv: { ...lv, ...whatsNew1375.lv, ...whatsNew1376.lv, ...whatsNew1377.lv, ...new1376.lv },
  ru: { ...ru, ...whatsNew1375.ru, ...whatsNew1376.ru, ...whatsNew1377.ru, ...new1376.ru },
  de: { ...de, ...whatsNew1375.de, ...whatsNew1376.de, ...whatsNew1377.de, ...new1376.de },
  uk: { ...uk, ...whatsNew1375.uk, ...whatsNew1376.uk, ...whatsNew1377.uk, ...new1376.uk },
  lt: { ...lt, ...whatsNew1375.lt, ...whatsNew1376.lt, ...whatsNew1377.lt, ...new1376.lt },
  et: { ...et, ...whatsNew1375.et, ...whatsNew1376.et, ...whatsNew1377.et, ...new1376.et },
  kk: { ...kk, ...whatsNew1375.kk, ...whatsNew1376.kk, ...whatsNew1377.kk, ...new1376.kk },
}
