/**
 * Texts of the Settings → Run-Tests panel in the eight site languages.
 * The tests themselves keep Latvian group and case names as their source key;
 * the panel translates those keys for display.
 */
export type SelfTestLanguage = 'lv' | 'ru' | 'en' | 'de' | 'uk' | 'lt' | 'et' | 'kk'

export interface SelfTestDictionary {
  intro: string
  run: string
  running: string
  again: string
  passed: string
  failed: string
  copy: string
  copied: string
  onlyFailed: string
  idle: string
  copyFailed: string
  groups: Record<string, string>
}

const lv: SelfTestDictionary = {
  intro: 'Pārbauda visas programmas daļas: katru ribbon pogu, skices elementus un izmērus, standarta detaļas, noapaļošanu, šķautņošanu, slīpumu, lokšņu metālu, izklājumu un DXF, montāžas pozīcijas, krāsu un malu izmēru saglabāšanos, failu formātus, dokumenta ciklu, iestatījumus un tulkojumus.',
  run: 'Palaist testus',
  running: 'Notiek pārbaude…',
  again: 'Palaist vēlreiz',
  passed: 'izturēti',
  failed: 'neizdevās',
  copy: 'Kopēt rezultātus',
  copied: 'Nokopēts',
  onlyFailed: 'Tikai kļūdas',
  idle: 'Gatavs pārbaudīt {{count}} pārbaudes.',
  copyFailed: 'Kopēšana nav pieejama',
  groups: {
    Pogas: 'Pogas', Skice: 'Skice', 'Standarta detaļas': 'Standarta detaļas', Izskats: 'Izskats',
    Cietvielas: 'Cietvielas', 'Lokšņu metāls': 'Lokšņu metāls', Faili: 'Faili', 'Faili un tīkli': 'Faili un tīkli',
    Dokuments: 'Dokuments', Iestatījumi: 'Iestatījumi', Valodas: 'Valodas', Lietotne: 'Lietotne',
  },
}

const en: SelfTestDictionary = {
  intro: 'Checks every part of the program: each ribbon button, sketch entities and dimensions, standard parts, fillets, chamfers, draft, sheet metal, flat pattern and DXF, assembly positions, saved colours and edge sizes, file formats, the document cycle, settings and translations.',
  run: 'Run tests',
  running: 'Checking…',
  again: 'Run again',
  passed: 'passed',
  failed: 'failed',
  copy: 'Copy results',
  copied: 'Copied',
  onlyFailed: 'Failures only',
  idle: 'Ready to check {{count}} tests.',
  copyFailed: 'Copy is not available',
  groups: {
    Pogas: 'Buttons', Skice: 'Sketch', 'Standarta detaļas': 'Standard parts', Izskats: 'Appearance',
    Cietvielas: 'Solids', 'Lokšņu metāls': 'Sheet metal', Faili: 'Files', 'Faili un tīkli': 'Files and meshes',
    Dokuments: 'Document', Iestatījumi: 'Settings', Valodas: 'Languages', Lietotne: 'Application',
  },
}

const ru: SelfTestDictionary = {
  intro: 'Проверяет все части программы: каждую кнопку ленты, элементы и размеры эскиза, стандартные детали, скругления, фаски, уклон, листовой металл, развёртку и DXF, позиции сборки, сохранение цвета и размеров кромок, форматы файлов, цикл документа, настройки и переводы.',
  run: 'Запустить тесты',
  running: 'Идёт проверка…',
  again: 'Запустить снова',
  passed: 'пройдено',
  failed: 'не удалось',
  copy: 'Копировать результаты',
  copied: 'Скопировано',
  onlyFailed: 'Только ошибки',
  idle: 'Готово проверить {{count}} тестов.',
  copyFailed: 'Копирование недоступно',
  groups: {
    Pogas: 'Кнопки', Skice: 'Эскиз', 'Standarta detaļas': 'Стандартные детали', Izskats: 'Внешний вид',
    Cietvielas: 'Тела', 'Lokšņu metāls': 'Листовой металл', Faili: 'Файлы', 'Faili un tīkli': 'Файлы и сетки',
    Dokuments: 'Документ', Iestatījumi: 'Настройки', Valodas: 'Языки', Lietotne: 'Приложение',
  },
}

const de: SelfTestDictionary = {
  intro: 'Prüft alle Teile des Programms: jede Menüband-Schaltfläche, Skizzenelemente und Maße, Normteile, Verrundungen, Fasen, Schräge, Blech, Abwicklung und DXF, Baugruppenpositionen, gespeicherte Farben und Kantenmaße, Dateiformate, den Dokumentzyklus, Einstellungen und Übersetzungen.',
  run: 'Tests starten',
  running: 'Prüfung läuft…',
  again: 'Erneut starten',
  passed: 'bestanden',
  failed: 'fehlgeschlagen',
  copy: 'Ergebnisse kopieren',
  copied: 'Kopiert',
  onlyFailed: 'Nur Fehler',
  idle: 'Bereit, {{count}} Tests zu prüfen.',
  copyFailed: 'Kopieren ist nicht verfügbar',
  groups: {
    Pogas: 'Schaltflächen', Skice: 'Skizze', 'Standarta detaļas': 'Normteile', Izskats: 'Aussehen',
    Cietvielas: 'Volumenkörper', 'Lokšņu metāls': 'Blech', Faili: 'Dateien', 'Faili un tīkli': 'Dateien und Netze',
    Dokuments: 'Dokument', Iestatījumi: 'Einstellungen', Valodas: 'Sprachen', Lietotne: 'Anwendung',
  },
}

const uk: SelfTestDictionary = {
  intro: 'Перевіряє всі частини програми: кожну кнопку стрічки, елементи та розміри ескізу, стандартні деталі, заокруглення, фаски, нахил, листовий метал, розгортку та DXF, позиції складання, збереження кольору й розмірів ребер, формати файлів, цикл документа, налаштування та переклади.',
  run: 'Запустити тести',
  running: 'Триває перевірка…',
  again: 'Запустити знову',
  passed: 'пройдено',
  failed: 'не вдалося',
  copy: 'Копіювати результати',
  copied: 'Скопійовано',
  onlyFailed: 'Лише помилки',
  idle: 'Готово перевірити {{count}} тестів.',
  copyFailed: 'Копіювання недоступне',
  groups: {
    Pogas: 'Кнопки', Skice: 'Ескіз', 'Standarta detaļas': 'Стандартні деталі', Izskats: 'Вигляд',
    Cietvielas: 'Тіла', 'Lokšņu metāls': 'Листовий метал', Faili: 'Файли', 'Faili un tīkli': 'Файли та сітки',
    Dokuments: 'Документ', Iestatījumi: 'Налаштування', Valodas: 'Мови', Lietotne: 'Програма',
  },
}

const lt: SelfTestDictionary = {
  intro: 'Tikrina visas programos dalis: kiekvieną juostos mygtuką, eskizo elementus ir matmenis, standartines detales, suapvalinimus, nuožulnas, nuolydį, lakštinį metalą, išklotinę ir DXF, surinkimo padėtis, spalvų ir briaunų matmenų išsaugojimą, failų formatus, dokumento ciklą, nustatymus ir vertimus.',
  run: 'Paleisti testus',
  running: 'Tikrinama…',
  again: 'Paleisti dar kartą',
  passed: 'išlaikyta',
  failed: 'nepavyko',
  copy: 'Kopijuoti rezultatus',
  copied: 'Nukopijuota',
  onlyFailed: 'Tik klaidos',
  idle: 'Paruošta patikrinti {{count}} testus.',
  copyFailed: 'Kopijuoti negalima',
  groups: {
    Pogas: 'Mygtukai', Skice: 'Eskizas', 'Standarta detaļas': 'Standartinės detalės', Izskats: 'Išvaizda',
    Cietvielas: 'Kūnai', 'Lokšņu metāls': 'Lakštinis metalas', Faili: 'Failai', 'Faili un tīkli': 'Failai ir tinklai',
    Dokuments: 'Dokumentas', Iestatījumi: 'Nustatymai', Valodas: 'Kalbos', Lietotne: 'Programa',
  },
}

const et: SelfTestDictionary = {
  intro: 'Kontrollib programmi kõiki osi: iga lindil olevat nuppu, visandi elemente ja mõõtmeid, standarddetaile, ümardusi, faase, kallet, plekki, laotust ja DXF-i, koostu asukohti, värvi ja servamõõtude salvestumist, failivorminguid, dokumendi tsüklit, seadeid ja tõlkeid.',
  run: 'Käivita testid',
  running: 'Kontroll käib…',
  again: 'Käivita uuesti',
  passed: 'läbitud',
  failed: 'ebaõnnestus',
  copy: 'Kopeeri tulemused',
  copied: 'Kopeeritud',
  onlyFailed: 'Ainult vead',
  idle: 'Valmis kontrollima {{count}} testi.',
  copyFailed: 'Kopeerimine pole saadaval',
  groups: {
    Pogas: 'Nupud', Skice: 'Visand', 'Standarta detaļas': 'Standarddetailid', Izskats: 'Välimus',
    Cietvielas: 'Kehad', 'Lokšņu metāls': 'Plekk', Faili: 'Failid', 'Faili un tīkli': 'Failid ja võrgud',
    Dokuments: 'Dokument', Iestatījumi: 'Seaded', Valodas: 'Keeled', Lietotne: 'Rakendus',
  },
}

const kk: SelfTestDictionary = {
  intro: 'Бағдарламаның барлық бөліктерін тексереді: әр таспа батырмасын, эскиз элементтері мен өлшемдерін, стандартты бөлшектерді, дөңгелектеулерді, фаскаларды, көлбеуді, қаңылтырды, жайманы және DXF-ті, құрастыру орындарын, түс пен шет өлшемдерінің сақталуын, файл форматтарын, құжат циклін, параметрлерді және аудармаларды.',
  run: 'Тесттерді іске қосу',
  running: 'Тексеру жүріп жатыр…',
  again: 'Қайта іске қосу',
  passed: 'өтті',
  failed: 'сәтсіз',
  copy: 'Нәтижелерді көшіру',
  copied: 'Көшірілді',
  onlyFailed: 'Тек қателер',
  idle: '{{count}} тестті тексеруге дайын.',
  copyFailed: 'Көшіру қолжетімсіз',
  groups: {
    Pogas: 'Батырмалар', Skice: 'Эскиз', 'Standarta detaļas': 'Стандартты бөлшектер', Izskats: 'Көрініс',
    Cietvielas: 'Денелер', 'Lokšņu metāls': 'Қаңылтыр', Faili: 'Файлдар', 'Faili un tīkli': 'Файлдар мен торлар',
    Dokuments: 'Құжат', Iestatījumi: 'Параметрлер', Valodas: 'Тілдер', Lietotne: 'Қолданба',
  },
}

export const SELF_TEST_TEXT: Record<SelfTestLanguage, SelfTestDictionary> = { lv, en, ru, de, uk, lt, et, kk }

export function selfTestText(language: string): SelfTestDictionary {
  const code = String(language || 'lv').slice(0, 2) as SelfTestLanguage
  return SELF_TEST_TEXT[code] ?? SELF_TEST_TEXT.lv
}
