import type { SupportedLanguage } from './resources'

/**
 * Wood colour controls for furniture projects and wooden bodies in the Design
 * workspace. Every key is present in all eight languages.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  wood_colors_title: 'Koku krāsas',
  wood_colors_note: 'Visām koka daļām var uzreiz uzklāt vienu krāsu vai katrai koka daļai izvēlēties savu krāsu.',
  wood_color_mode: 'Krāsas režīms',
  wood_color_mode_material: 'Pēc materiāla',
  wood_color_mode_single: 'Viena krāsa visām',
  wood_color_mode_perpart: 'Katrai daļai sava',
  wood_color_all: 'Visu koka daļu krāsa',
  wood_color_reset: 'Atjaunot materiāla krāsas',
  wood_color_parts: 'Koka daļas',
  wood_color_body_all: 'Krāsa visiem koka korpusiem',
})

define('en', {
  wood_colors_title: 'Wood colors',
  wood_colors_note: 'Apply one color to every wooden part at once, or give each wooden part its own color.',
  wood_color_mode: 'Color mode',
  wood_color_mode_material: 'By material',
  wood_color_mode_single: 'One color for all',
  wood_color_mode_perpart: 'Color per part',
  wood_color_all: 'Color for all wooden parts',
  wood_color_reset: 'Restore material colors',
  wood_color_parts: 'Wooden parts',
  wood_color_body_all: 'Color for all wooden bodies',
})

define('ru', {
  wood_colors_title: 'Цвета дерева',
  wood_colors_note: 'Задайте один цвет для всех деревянных деталей сразу или выберите свой цвет для каждой деревянной детали.',
  wood_color_mode: 'Режим цвета',
  wood_color_mode_material: 'По материалу',
  wood_color_mode_single: 'Один цвет для всех',
  wood_color_mode_perpart: 'Цвет для каждой детали',
  wood_color_all: 'Цвет всех деревянных деталей',
  wood_color_reset: 'Вернуть цвета материалов',
  wood_color_parts: 'Деревянные детали',
  wood_color_body_all: 'Цвет всех деревянных тел',
})

define('de', {
  wood_colors_title: 'Holzfarben',
  wood_colors_note: 'Weisen Sie allen Holzteilen auf einmal eine Farbe zu oder geben Sie jedem Holzteil eine eigene Farbe.',
  wood_color_mode: 'Farbmodus',
  wood_color_mode_material: 'Nach Material',
  wood_color_mode_single: 'Eine Farbe für alle',
  wood_color_mode_perpart: 'Farbe pro Teil',
  wood_color_all: 'Farbe für alle Holzteile',
  wood_color_reset: 'Materialfarben wiederherstellen',
  wood_color_parts: 'Holzteile',
  wood_color_body_all: 'Farbe für alle Holzkörper',
})

define('uk', {
  wood_colors_title: 'Кольори деревини',
  wood_colors_note: 'Призначте один колір усім дерев’яним деталям одразу або виберіть власний колір для кожної деталі з деревини.',
  wood_color_mode: 'Режим кольору',
  wood_color_mode_material: 'За матеріалом',
  wood_color_mode_single: 'Один колір для всіх',
  wood_color_mode_perpart: 'Колір для кожної деталі',
  wood_color_all: 'Колір усіх деталей з деревини',
  wood_color_reset: 'Відновити кольори матеріалів',
  wood_color_parts: 'Деталі з деревини',
  wood_color_body_all: 'Колір усіх дерев’яних тіл',
})

define('lt', {
  wood_colors_title: 'Medienos spalvos',
  wood_colors_note: 'Visiems medienos detalėms iš karto priskirkite vieną spalvą arba kiekvienai medienos detalei pasirinkite savą spalvą.',
  wood_color_mode: 'Spalvos režimas',
  wood_color_mode_material: 'Pagal medžiagą',
  wood_color_mode_single: 'Viena spalva visiems',
  wood_color_mode_perpart: 'Spalva kiekvienai detalei',
  wood_color_all: 'Visų medienos detalių spalva',
  wood_color_reset: 'Atkurti medžiagų spalvas',
  wood_color_parts: 'Medienos detalės',
  wood_color_body_all: 'Visų medienos korpusų spalva',
})

define('et', {
  wood_colors_title: 'Puidu värvid',
  wood_colors_note: 'Määra kõigile puidust osadele korraga üks värv või vali igale puidust osale oma värv.',
  wood_color_mode: 'Värvirežiim',
  wood_color_mode_material: 'Materjali järgi',
  wood_color_mode_single: 'Üks värv kõigile',
  wood_color_mode_perpart: 'Värv iga osa jaoks',
  wood_color_all: 'Kõigi puidust osade värv',
  wood_color_reset: 'Taasta materjalide värvid',
  wood_color_parts: 'Puidust osad',
  wood_color_body_all: 'Kõigi puidust kerede värv',
})

define('kk', {
  wood_colors_title: 'Ағаш түстері',
  wood_colors_note: 'Барлық ағаш бөлшектерге бір түсті бірден қолдану немесе әр ағаш бөлшекке өз түсін таңдау.',
  wood_color_mode: 'Түс режимі',
  wood_color_mode_material: 'Материал бойынша',
  wood_color_mode_single: 'Барлығына бір түс',
  wood_color_mode_perpart: 'Әр бөлшекке түс',
  wood_color_all: 'Барлық ағаш бөлшектердің түсі',
  wood_color_reset: 'Материал түстерін қалпына келтіру',
  wood_color_parts: 'Ағаш бөлшектер',
  wood_color_body_all: 'Барлық ағаш денелердің түсі',
})

export const woodColorResources = dictionaries as Record<SupportedLanguage, Dict>
