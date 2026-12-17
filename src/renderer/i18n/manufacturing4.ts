import type { SupportedLanguage } from './resources'

/**
 * Manufacturing strings, part four: the furniture preset groups, the buttons
 * that open the machine simulation and the export gate that keeps a program
 * locked until the operator has actually watched it.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  furn_preset_group_carcass: 'Korpuss', furn_preset_group_doors: 'Durtiņas',
  furn_preset_group_shelves: 'Plaukti', furn_preset_group_other: 'Citi',
  furn_simulate: 'Simulēt darbu', laser_simulate: 'Simulēt lāzeru',
  sim_process: 'Process', sim_process_drill: 'Urbšana', sim_process_mill: 'Frēzēšana', sim_process_all: 'Visi', sim_process_laser: 'Lāzers',
  sim_required: 'Vispirms apskatiet simulāciju.',
  sim_verified: 'Pārbaudīts', sim_mark_verified: 'Atzīmēt kā pārbaudītu',
  sim_gate_note: 'Eksports bloķēts, līdz simulācija ir apskatīta un atzīmēta.',
  sim_elapsed: 'Pagājis', sim_remaining: 'Atlicis', sim_legend_rapid: 'Ātrā pārvietošana',
  settings_require_sim: 'Pieprasīt simulāciju pirms eksporta',
  settings_require_sim_note: 'Kad ieslēgts, G-koda eksports ir bloķēts, līdz attiecīgā programma ir apskatīta simulācijā un atzīmēta kā pārbaudīta.',
})

define('en', {
  furn_preset_group_carcass: 'Carcass', furn_preset_group_doors: 'Doors',
  furn_preset_group_shelves: 'Shelves', furn_preset_group_other: 'Other',
  furn_simulate: 'Simulate the job', laser_simulate: 'Simulate the laser',
  sim_process: 'Process', sim_process_drill: 'Drilling', sim_process_mill: 'Milling', sim_process_all: 'All', sim_process_laser: 'Laser',
  sim_required: 'Watch the simulation first.',
  sim_verified: 'Checked', sim_mark_verified: 'Mark as checked',
  sim_gate_note: 'Export is locked until the simulation has been watched and marked.',
  sim_elapsed: 'Elapsed', sim_remaining: 'Remaining', sim_legend_rapid: 'Rapid move',
  settings_require_sim: 'Require the simulation before export',
  settings_require_sim_note: 'When on, G-code export stays locked until that program has been watched in the simulation and marked as checked.',
})

define('ru', {
  furn_preset_group_carcass: 'Корпус', furn_preset_group_doors: 'Двери',
  furn_preset_group_shelves: 'Полки', furn_preset_group_other: 'Прочее',
  furn_simulate: 'Симулировать работу', laser_simulate: 'Симулировать лазер',
  sim_process: 'Процесс', sim_process_drill: 'Сверление', sim_process_mill: 'Фрезерование', sim_process_all: 'Все', sim_process_laser: 'Лазер',
  sim_required: 'Сначала посмотрите симуляцию.',
  sim_verified: 'Проверено', sim_mark_verified: 'Отметить как проверенное',
  sim_gate_note: 'Экспорт заблокирован, пока симуляция не просмотрена и не отмечена.',
  sim_elapsed: 'Прошло', sim_remaining: 'Осталось', sim_legend_rapid: 'Быстрое перемещение',
  settings_require_sim: 'Требовать симуляцию перед экспортом',
  settings_require_sim_note: 'Если включено, экспорт G-кода блокируется, пока программа не просмотрена в симуляции и не отмечена как проверенная.',
})

define('de', {
  furn_preset_group_carcass: 'Korpus', furn_preset_group_doors: 'Türen',
  furn_preset_group_shelves: 'Böden', furn_preset_group_other: 'Sonstiges',
  furn_simulate: 'Arbeit simulieren', laser_simulate: 'Laser simulieren',
  sim_process: 'Prozess', sim_process_drill: 'Bohren', sim_process_mill: 'Fräsen', sim_process_all: 'Alle', sim_process_laser: 'Laser',
  sim_required: 'Sehen Sie zuerst die Simulation an.',
  sim_verified: 'Geprüft', sim_mark_verified: 'Als geprüft markieren',
  sim_gate_note: 'Der Export bleibt gesperrt, bis die Simulation angesehen und markiert wurde.',
  sim_elapsed: 'Vergangen', sim_remaining: 'Verbleibend', sim_legend_rapid: 'Eilgang',
  settings_require_sim: 'Simulation vor dem Export verlangen',
  settings_require_sim_note: 'Wenn aktiv, bleibt der G-Code-Export gesperrt, bis das Programm in der Simulation angesehen und als geprüft markiert wurde.',
})

define('uk', {
  furn_preset_group_carcass: 'Корпус', furn_preset_group_doors: 'Дверцята',
  furn_preset_group_shelves: 'Полиці', furn_preset_group_other: 'Інше',
  furn_simulate: 'Симулювати роботу', laser_simulate: 'Симулювати лазер',
  sim_process: 'Процес', sim_process_drill: 'Свердління', sim_process_mill: 'Фрезерування', sim_process_all: 'Усі', sim_process_laser: 'Лазер',
  sim_required: 'Спочатку перегляньте симуляцію.',
  sim_verified: 'Перевірено', sim_mark_verified: 'Позначити як перевірене',
  sim_gate_note: 'Експорт заблоковано, доки симуляцію не переглянуто й не позначено.',
  sim_elapsed: 'Минуло', sim_remaining: 'Залишилось', sim_legend_rapid: 'Швидке переміщення',
  settings_require_sim: 'Вимагати симуляцію перед експортом',
  settings_require_sim_note: 'Коли ввімкнено, експорт G-коду блокується, доки програму не переглянуто в симуляції й не позначено як перевірену.',
})

define('lt', {
  furn_preset_group_carcass: 'Korpusas', furn_preset_group_doors: 'Durelės',
  furn_preset_group_shelves: 'Lentynos', furn_preset_group_other: 'Kita',
  furn_simulate: 'Simuliuoti darbą', laser_simulate: 'Simuliuoti lazerį',
  sim_process: 'Procesas', sim_process_drill: 'Gręžimas', sim_process_mill: 'Frezavimas', sim_process_all: 'Visi', sim_process_laser: 'Lazeris',
  sim_required: 'Pirmiausia peržiūrėkite simuliaciją.',
  sim_verified: 'Patikrinta', sim_mark_verified: 'Pažymėti kaip patikrintą',
  sim_gate_note: 'Eksportas užblokuotas, kol simuliacija neperžiūrėta ir nepažymėta.',
  sim_elapsed: 'Praėjo', sim_remaining: 'Liko', sim_legend_rapid: 'Greitasis judėjimas',
  settings_require_sim: 'Reikalauti simuliacijos prieš eksportą',
  settings_require_sim_note: 'Kai įjungta, G kodo eksportas užblokuotas, kol programa neperžiūrėta simuliacijoje ir nepažymėta kaip patikrinta.',
})

define('et', {
  furn_preset_group_carcass: 'Korpus', furn_preset_group_doors: 'Uksed',
  furn_preset_group_shelves: 'Riiulid', furn_preset_group_other: 'Muu',
  furn_simulate: 'Simuleeri tööd', laser_simulate: 'Simuleeri laserit',
  sim_process: 'Protsess', sim_process_drill: 'Puurimine', sim_process_mill: 'Freesimine', sim_process_all: 'Kõik', sim_process_laser: 'Laser',
  sim_required: 'Vaadake esmalt simulatsiooni.',
  sim_verified: 'Kontrollitud', sim_mark_verified: 'Märgi kontrollituks',
  sim_gate_note: 'Eksport on lukus, kuni simulatsioon on vaadatud ja märgitud.',
  sim_elapsed: 'Möödunud', sim_remaining: 'Jäänud', sim_legend_rapid: 'Kiirliikumine',
  settings_require_sim: 'Nõua enne eksporti simulatsiooni',
  settings_require_sim_note: 'Kui sees, on G-koodi eksport lukus, kuni programm on simulatsioonis vaadatud ja kontrollituks märgitud.',
})

define('kk', {
  furn_preset_group_carcass: 'Корпус', furn_preset_group_doors: 'Есіктер',
  furn_preset_group_shelves: 'Сөрелер', furn_preset_group_other: 'Басқа',
  furn_simulate: 'Жұмысты симуляциялау', laser_simulate: 'Лазерді симуляциялау',
  sim_process: 'Процесс', sim_process_drill: 'Бұрғылау', sim_process_mill: 'Фрезерлеу', sim_process_all: 'Барлығы', sim_process_laser: 'Лазер',
  sim_required: 'Алдымен симуляцияны қарап шығыңыз.',
  sim_verified: 'Тексерілді', sim_mark_verified: 'Тексерілген деп белгілеу',
  sim_gate_note: 'Симуляция қаралмайынша және белгіленбейінше экспорт бұғатталған.',
  sim_elapsed: 'Өтті', sim_remaining: 'Қалды', sim_legend_rapid: 'Жылдам жылжу',
  settings_require_sim: 'Экспорт алдында симуляцияны талап ету',
  settings_require_sim_note: 'Қосылған кезде G-код экспорты бағдарлама симуляцияда қаралып, тексерілген деп белгіленбейінше бұғатталады.',
})

export const manufacturing4Resources = {
  lv: dictionaries.lv, en: dictionaries.en, ru: dictionaries.ru, de: dictionaries.de,
  uk: dictionaries.uk, lt: dictionaries.lt, et: dictionaries.et, kk: dictionaries.kk,
} as Record<SupportedLanguage, Dict>
