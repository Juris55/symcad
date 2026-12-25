import type { SupportedLanguage } from './resources'

/**
 * Manufacturing strings, part twenty: comments written into generated G-code.
 * Every comment follows the active interface language so the operator reads
 * the program in the same language as the dialog.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  gcode_program_furniture: 'SymCad mēbeļu programma — {{name}}',
  gcode_program_laser: 'SymCad lāzera programma — {{name}}',
  gcode_material_label: 'Materiāls',
  gcode_operations: 'operācijas',
  gcode_post: 'Postprocesors',
  gcode_tool_change: 'Instrumentu nomaiņa',
  gcode_setup: 'Uzstādījums',
  gcode_layer: 'Slānis',
  gcode_rotate_part: 'Pagrieziet daļu par {{angle}}° un nostipriniet to uz malas balsta',
  gcode_horizontal_holes: 'Horizontālā urbšana: {{count}} urbumi',
  gcode_tool_stays: 'Darbarīks {{tool}} paliek vārpstā',
  gcode_tool_change_line: 'Instrumentu nomaiņa: T{{number}} {{tool}}',
  gcode_load_tool: 'Ielieciet T{{number}} {{tool}} un nospiediet cikla sākšanu',
  gcode_kerf: 'Griezuma platums',
  gcode_part: 'Daļa {{number}}',
})
define('ru', {
  gcode_program_furniture: 'Программа мебели SymCad — {{name}}',
  gcode_program_laser: 'Лазерная программа SymCad — {{name}}',
  gcode_material_label: 'Материал',
  gcode_operations: 'операции',
  gcode_post: 'Постпроцессор',
  gcode_tool_change: 'Смена инструмента',
  gcode_setup: 'Установка',
  gcode_layer: 'Слой',
  gcode_rotate_part: 'Поверните деталь на {{angle}}° и зажмите её на краевой опоре',
  gcode_horizontal_holes: 'Горизонтальное сверление: {{count}} отверстий',
  gcode_tool_stays: 'Инструмент {{tool}} остаётся в шпинделе',
  gcode_tool_change_line: 'Смена инструмента: T{{number}} {{tool}}',
  gcode_load_tool: 'Установите T{{number}} {{tool}} и нажмите запуск цикла',
  gcode_kerf: 'Ширина реза',
  gcode_part: 'Деталь {{number}}',
})
define('en', {
  gcode_program_furniture: 'SymCad furniture program — {{name}}',
  gcode_program_laser: 'SymCad laser program — {{name}}',
  gcode_material_label: 'Material',
  gcode_operations: 'operations',
  gcode_post: 'Post-processor',
  gcode_tool_change: 'Tool change',
  gcode_setup: 'Setup',
  gcode_layer: 'Layer',
  gcode_rotate_part: 'rotate the part {{angle}}° and clamp it on the edge fixture',
  gcode_horizontal_holes: 'horizontal drilling: {{count}} holes',
  gcode_tool_stays: 'tool {{tool}} stays in the spindle',
  gcode_tool_change_line: 'tool change: T{{number}} {{tool}}',
  gcode_load_tool: 'Load T{{number}} {{tool}}, then press cycle start',
  gcode_kerf: 'kerf',
  gcode_part: 'Part {{number}}',
})
define('de', {
  gcode_program_furniture: 'SymCad Möbelprogramm — {{name}}',
  gcode_program_laser: 'SymCad Laserprogramm — {{name}}',
  gcode_material_label: 'Werkstoff',
  gcode_operations: 'Operationen',
  gcode_post: 'Postprozessor',
  gcode_tool_change: 'Werkzeugwechsel',
  gcode_setup: 'Aufspannung',
  gcode_layer: 'Ebene',
  gcode_rotate_part: 'Teil um {{angle}}° drehen und auf der Kantenaufnahme spannen',
  gcode_horizontal_holes: 'Horizontalbohren: {{count}} Bohrungen',
  gcode_tool_stays: 'Werkzeug {{tool}} bleibt in der Spindel',
  gcode_tool_change_line: 'Werkzeugwechsel: T{{number}} {{tool}}',
  gcode_load_tool: 'T{{number}} {{tool}} laden und dann Zyklusstart drücken',
  gcode_kerf: 'Schnittfuge',
  gcode_part: 'Teil {{number}}',
})
define('uk', {
  gcode_program_furniture: 'Програма меблів SymCad — {{name}}',
  gcode_program_laser: 'Лазерна програма SymCad — {{name}}',
  gcode_material_label: 'Матеріал',
  gcode_operations: 'операції',
  gcode_post: 'Постпроцесор',
  gcode_tool_change: 'Зміна інструмента',
  gcode_setup: 'Установка',
  gcode_layer: 'Шар',
  gcode_rotate_part: 'Поверніть деталь на {{angle}}° і затисніть її на крайовій опорі',
  gcode_horizontal_holes: 'Горизонтальне свердління: {{count}} отворів',
  gcode_tool_stays: 'Інструмент {{tool}} залишається в шпинделі',
  gcode_tool_change_line: 'Зміна інструмента: T{{number}} {{tool}}',
  gcode_load_tool: 'Встановіть T{{number}} {{tool}} і натисніть запуск циклу',
  gcode_kerf: 'Ширина різу',
  gcode_part: 'Деталь {{number}}',
})
define('lt', {
  gcode_program_furniture: 'SymCad baldų programa — {{name}}',
  gcode_program_laser: 'SymCad lazerio programa — {{name}}',
  gcode_material_label: 'Medžiaga',
  gcode_operations: 'operacijos',
  gcode_post: 'Postprocesorius',
  gcode_tool_change: 'Įrankių keitimas',
  gcode_setup: 'Nustatymas',
  gcode_layer: 'Sluoksnis',
  gcode_rotate_part: 'Pasukite detalę {{angle}}° ir užfiksuokite ją ant briaunos atramos',
  gcode_horizontal_holes: 'Horizontalus gręžimas: {{count}} skylės',
  gcode_tool_stays: 'Įrankis {{tool}} lieka suklioje',
  gcode_tool_change_line: 'Įrankių keitimas: T{{number}} {{tool}}',
  gcode_load_tool: 'Įdėkite T{{number}} {{tool}} ir paspauskite ciklo pradžią',
  gcode_kerf: 'Pjūvio plotis',
  gcode_part: 'Dalis {{number}}',
})
define('et', {
  gcode_program_furniture: 'SymCad mööbliprogramm — {{name}}',
  gcode_program_laser: 'SymCad laserprogramm — {{name}}',
  gcode_material_label: 'Materjal',
  gcode_operations: 'operatsioonid',
  gcode_post: 'Postprotsessor',
  gcode_tool_change: 'Tööriista vahetus',
  gcode_setup: 'Seadistus',
  gcode_layer: 'Kiht',
  gcode_rotate_part: 'Pöörake osa {{angle}}° ja kinnitage see servatoele',
  gcode_horizontal_holes: 'Horisontaalne puurimine: {{count}} auku',
  gcode_tool_stays: 'Tööriist {{tool}} jääb spindlisse',
  gcode_tool_change_line: 'Tööriista vahetus: T{{number}} {{tool}}',
  gcode_load_tool: 'Asetage T{{number}} {{tool}} ja vajutage tsükli algusele',
  gcode_kerf: 'Lõikejoone laius',
  gcode_part: 'Osa {{number}}',
})
define('kk', {
  gcode_program_furniture: 'SymCad жиһаз бағдарламасы — {{name}}',
  gcode_program_laser: 'SymCad лазер бағдарламасы — {{name}}',
  gcode_material_label: 'Материал',
  gcode_operations: 'операциялар',
  gcode_post: 'Постпроцессор',
  gcode_tool_change: 'Құрал ауыстыру',
  gcode_setup: 'Орнату',
  gcode_layer: 'Қабат',
  gcode_rotate_part: 'Бөлшекті {{angle}}° бұрып, шеткі тірекке бекітіңіз',
  gcode_horizontal_holes: 'Көлденең бұрғылау: {{count}} тесік',
  gcode_tool_stays: '{{tool}} құралы шпиндельде қалады',
  gcode_tool_change_line: 'Құрал ауыстыру: T{{number}} {{tool}}',
  gcode_load_tool: 'T{{number}} {{tool}} орнатып, циклді бастауды басыңыз',
  gcode_kerf: 'Кесу ені',
  gcode_part: 'Бөлшек {{number}}',
})

export const manufacturing20Resources = dictionaries as Record<SupportedLanguage, Dict>
