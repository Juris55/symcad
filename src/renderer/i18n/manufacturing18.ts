import type { SupportedLanguage } from './resources'

/**
 * Manufacturing strings, part eighteen: laser G-code import, the G-code
 * generator for a nest, and the steel sheet materials.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  matf_steel: 'Tērauds', matf_stainless: 'Nerūsošais tērauds',
  laser_gcode: 'CNC lāzera G-kods',
  laser_gcode_note: 'Ielīmējiet vai ielādējiet esošu lāzera G-kodu. Programmu var apskatīt un simulēt pirms nosūtīšanas uz mašīnu.',
  laser_gcode_file: 'G-koda fails (.nc, .gcode, .tap)',
  laser_gcode_text: 'G-koda teksts',
  laser_gcode_parse: 'Pievienot G-kodu',
  laser_gcode_replace: 'Aizstāt darbu',
  laser_gcode_empty: 'G-kodā nav atrasta lāzera griešanas kustība.',
  laser_gcode_added: 'G-kods pievienots darbam',
  laser_gcode_stats: '{{lines}} rindas · {{motions}} kustības · {{minutes}} min',
  laser_gcode_hint: 'Atbalstīti G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S un F.',
  nest_gcode: 'Ģenerēt G-kodu',
  nest_gcode_done: 'Izklāšanas G-kods sagatavots',
})
define('ru', {
  matf_steel: 'Сталь', matf_stainless: 'Нержавеющая сталь',
  laser_gcode: 'G-код ЧПУ-лазера',
  laser_gcode_note: 'Вставьте или загрузите готовый G-код лазера. Программу можно рассмотреть и прогнать в симуляции до отправки на станок.',
  laser_gcode_file: 'Файл G-кода (.nc, .gcode, .tap)',
  laser_gcode_text: 'Текст G-кода',
  laser_gcode_parse: 'Добавить G-код',
  laser_gcode_replace: 'Заменить работу',
  laser_gcode_empty: 'В G-коде не найдено движения лазерной резки.',
  laser_gcode_added: 'G-код добавлен в работу',
  laser_gcode_stats: '{{lines}} строк · {{motions}} движений · {{minutes}} мин',
  laser_gcode_hint: 'Поддерживаются G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S и F.',
  nest_gcode: 'Создать G-код',
  nest_gcode_done: 'G-код раскроя готов',
})
define('en', {
  matf_steel: 'Steel', matf_stainless: 'Stainless steel',
  laser_gcode: 'CNC laser G-code',
  laser_gcode_note: 'Paste or load an existing laser G-code file. Check the path and run the simulation before the file goes to the machine.',
  laser_gcode_file: 'G-code file (.nc, .gcode, .tap)',
  laser_gcode_text: 'G-code text',
  laser_gcode_parse: 'Add G-code',
  laser_gcode_replace: 'Replace the job',
  laser_gcode_empty: 'No laser cutting motion was found in the G-code.',
  laser_gcode_added: 'G-code added to the job',
  laser_gcode_stats: '{{lines}} lines · {{motions}} moves · {{minutes}} min',
  laser_gcode_hint: 'Supports G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S and F.',
  nest_gcode: 'Generate G-code',
  nest_gcode_done: 'Nest G-code is ready',
})
define('de', {
  matf_steel: 'Stahl', matf_stainless: 'Edelstahl',
  laser_gcode: 'CNC-Laser-G-Code',
  laser_gcode_note: 'Fügen Sie einen vorhandenen Laser-G-Code ein oder laden Sie ihn. Prüfen Sie den Weg und starten Sie die Simulation, bevor die Datei zur Maschine geht.',
  laser_gcode_file: 'G-Code-Datei (.nc, .gcode, .tap)',
  laser_gcode_text: 'G-Code-Text',
  laser_gcode_parse: 'G-Code hinzufügen',
  laser_gcode_replace: 'Auftrag ersetzen',
  laser_gcode_empty: 'Im G-Code wurde keine Laserschneidbewegung gefunden.',
  laser_gcode_added: 'G-Code zum Auftrag hinzugefügt',
  laser_gcode_stats: '{{lines}} Zeilen · {{motions}} Wege · {{minutes}} min',
  laser_gcode_hint: 'Unterstützt G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S und F.',
  nest_gcode: 'G-Code erzeugen',
  nest_gcode_done: 'Verschachtelungs-G-Code ist bereit',
})
define('uk', {
  matf_steel: 'Сталь', matf_stainless: 'Нержавіюча сталь',
  laser_gcode: 'G-код ЧПК-лазера',
  laser_gcode_note: 'Вставте або завантажте наявний G-код лазера. Перегляньте траєкторію та запустіть симуляцію перед відправленням на верстат.',
  laser_gcode_file: 'Файл G-коду (.nc, .gcode, .tap)',
  laser_gcode_text: 'Текст G-коду',
  laser_gcode_parse: 'Додати G-код',
  laser_gcode_replace: 'Замінити роботу',
  laser_gcode_empty: 'У G-коді не знайдено руху лазерного різання.',
  laser_gcode_added: 'G-код додано до роботи',
  laser_gcode_stats: '{{lines}} рядків · {{motions}} рухів · {{minutes}} хв',
  laser_gcode_hint: 'Підтримуються G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S і F.',
  nest_gcode: 'Створити G-код',
  nest_gcode_done: 'G-код розкрою готовий',
})
define('lt', {
  matf_steel: 'Plienas', matf_stainless: 'Nerūdijantysis plienas',
  laser_gcode: 'CNC lazerio G kodas',
  laser_gcode_note: 'Įklijuokite arba įkelkite esamą lazerio G kodą. Prieš siųsdami į mašiną peržiūrėkite kelią ir paleiskite simuliaciją.',
  laser_gcode_file: 'G kodo failas (.nc, .gcode, .tap)',
  laser_gcode_text: 'G kodo tekstas',
  laser_gcode_parse: 'Pridėti G kodą',
  laser_gcode_replace: 'Pakeisti darbą',
  laser_gcode_empty: 'G kode nerasta lazerio pjovimo judesio.',
  laser_gcode_added: 'G kodas pridėtas prie darbo',
  laser_gcode_stats: '{{lines}} eilučių · {{motions}} judesių · {{minutes}} min',
  laser_gcode_hint: 'Palaikomi G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S ir F.',
  nest_gcode: 'Sukurti G kodą',
  nest_gcode_done: 'Išdėstymo G kodas paruoštas',
})
define('et', {
  matf_steel: 'Teras', matf_stainless: 'Roostevaba teras',
  laser_gcode: 'CNC laseri G-kood',
  laser_gcode_note: 'Kleepige või laadige olemasolev laseri G-kood. Enne masinasse saatmist vaadake rada üle ja käivitage simulatsioon.',
  laser_gcode_file: 'G-koodi fail (.nc, .gcode, .tap)',
  laser_gcode_text: 'G-koodi tekst',
  laser_gcode_parse: 'Lisa G-kood',
  laser_gcode_replace: 'Asenda töö',
  laser_gcode_empty: 'G-koodist ei leitud laseri lõikeliikumist.',
  laser_gcode_added: 'G-kood lisati tööle',
  laser_gcode_stats: '{{lines}} rida · {{motions}} liikumist · {{minutes}} min',
  laser_gcode_hint: 'Toetab G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S ja F.',
  nest_gcode: 'Loo G-kood',
  nest_gcode_done: 'Paigutuse G-kood on valmis',
})
define('kk', {
  matf_steel: 'Болат', matf_stainless: 'Тот баспайтын болат',
  laser_gcode: 'CNC лазерінің G-коды',
  laser_gcode_note: 'Дайын лазер G-кодын қойыңыз немесе жүктеңіз. Станокқа жібермес бұрын жолды қарап, симуляцияны іске қосыңыз.',
  laser_gcode_file: 'G-код файлы (.nc, .gcode, .tap)',
  laser_gcode_text: 'G-код мәтіні',
  laser_gcode_parse: 'G-код қосу',
  laser_gcode_replace: 'Жұмысты алмастыру',
  laser_gcode_empty: 'G-кодтан лазер кесу қозғалысы табылмады.',
  laser_gcode_added: 'G-код жұмысқа қосылды',
  laser_gcode_stats: '{{lines}} жол · {{motions}} қозғалыс · {{minutes}} мин',
  laser_gcode_hint: 'G0/G1, G2/G3, G20/G21, G90/G91, M3/M4/M5, S және F қолданылады.',
  nest_gcode: 'G-код жасау',
  nest_gcode_done: 'Орналастыру G-коды дайын',
})

export const manufacturing18Resources = dictionaries as Record<SupportedLanguage, Dict>
