import type { SupportedLanguage } from './resources'

/**
 * Solid part colour controls on the Design page and the Solid tab.
 * One colour for every solid tree in the part, or a colour per solid tree.
 * Every key is present in all eight languages.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  solid_colors_title: 'Cietvielu daļas krāsas',
  solid_colors_note: 'Detaļa sastāv no skiču kokiem un cietvielu kokiem. Uzreiz nomaini krāsu visiem cietvielu kokiem vai izvēlies krāsu katram cietvielu kokam atsevišķi.',
  solid_color_mode: 'Krāsas režīms',
  solid_color_mode_single: 'Viena krāsa visiem',
  solid_color_mode_perpart: 'Katram cietvielu kokam sava',
  solid_color_all: 'Krāsa visiem cietvielu kokiem',
  solid_color_bodies: 'Cietvielu koki',
  solid_color_click_hint: 'Noklikšķini uz cietvielas 3D skatā vai sarakstā, tad izvēlies tās krāsu.',
  solid_color_reset: 'Atjaunot sākotnējās krāsas',
  solid_colors_tree_summary: 'Detaļā: {{solids}} cietvielu koki, {{sketches}} skiču koki',
  solid_colors_empty: 'Nav cietvielu koku. Izveido cietvielu no skices, tad maini krāsu.',
  solid_colors_close: 'Aizvērt',
})

define('en', {
  solid_colors_title: 'Solid part colors',
  solid_colors_note: 'The part is made of sketch trees and solid trees. Change the color of all solid trees at once, or pick a color for each solid tree.',
  solid_color_mode: 'Color mode',
  solid_color_mode_single: 'One color for all',
  solid_color_mode_perpart: 'Color per solid tree',
  solid_color_all: 'Color for all solid trees',
  solid_color_bodies: 'Solid trees',
  solid_color_click_hint: 'Click a solid part in the 3D view or in the list, then choose its color.',
  solid_color_reset: 'Restore default colors',
  solid_colors_tree_summary: 'Part: {{solids}} solid trees, {{sketches}} sketch trees',
  solid_colors_empty: 'No solid trees yet. Create a solid from a sketch, then change the color.',
  solid_colors_close: 'Close',
})

define('ru', {
  solid_colors_title: 'Цвета тел детали',
  solid_colors_note: 'Деталь состоит из деревьев эскизов и деревьев тел. Сразу измените цвет всех деревьев тел или выберите цвет для каждого дерева тела отдельно.',
  solid_color_mode: 'Режим цвета',
  solid_color_mode_single: 'Один цвет для всех',
  solid_color_mode_perpart: 'Цвет для каждого дерева тела',
  solid_color_all: 'Цвет всех деревьев тел',
  solid_color_bodies: 'Деревья тел',
  solid_color_click_hint: 'Щёлкните тело в 3D-виде или в списке, затем выберите его цвет.',
  solid_color_reset: 'Вернуть исходные цвета',
  solid_colors_tree_summary: 'В детали: {{solids}} деревьев тел, {{sketches}} деревьев эскизов',
  solid_colors_empty: 'Пока нет деревьев тел. Создайте тело из эскиза, затем измените цвет.',
  solid_colors_close: 'Закрыть',
})

define('de', {
  solid_colors_title: 'Farben der Volumenkörper-Teile',
  solid_colors_note: 'Das Teil besteht aus Skizzenbäumen und Körperbäumen. Ändere die Farbe aller Körperbäume auf einmal oder wähle eine Farbe für jeden Körperbaum.',
  solid_color_mode: 'Farbmodus',
  solid_color_mode_single: 'Eine Farbe für alle',
  solid_color_mode_perpart: 'Farbe pro Körperbaum',
  solid_color_all: 'Farbe für alle Körperbäume',
  solid_color_bodies: 'Körperbäume',
  solid_color_click_hint: 'Klicke einen Körper in der 3D-Ansicht oder in der Liste an und wähle dann seine Farbe.',
  solid_color_reset: 'Standardfarben wiederherstellen',
  solid_colors_tree_summary: 'Teil: {{solids}} Körperbäume, {{sketches}} Skizzenbäume',
  solid_colors_empty: 'Noch keine Körperbäume. Erzeuge einen Körper aus einer Skizze und ändere dann die Farbe.',
  solid_colors_close: 'Schließen',
})

define('uk', {
  solid_colors_title: 'Кольори тіл деталі',
  solid_colors_note: 'Деталь складається з дерев ескізів і дерев тіл. Одразу змініть колір усіх дерев тіл або виберіть колір для кожного дерева тіла окремо.',
  solid_color_mode: 'Режим кольору',
  solid_color_mode_single: 'Один колір для всіх',
  solid_color_mode_perpart: 'Колір для кожного дерева тіла',
  solid_color_all: 'Колір усіх дерев тіл',
  solid_color_bodies: 'Дерева тіл',
  solid_color_click_hint: 'Клацніть тіло в 3D-вигляді або у списку, потім виберіть його колір.',
  solid_color_reset: 'Відновити початкові кольори',
  solid_colors_tree_summary: 'У деталі: {{solids}} дерев тіл, {{sketches}} дерев ескізів',
  solid_colors_empty: 'Ще немає дерев тіл. Створіть тіло з ескізу, потім змініть колір.',
  solid_colors_close: 'Закрити',
})

define('lt', {
  solid_colors_title: 'Kietųjų dalių spalvos',
  solid_colors_note: 'Dalis sudaryta iš eskizų medžių ir kietųjų kūnų medžių. Iš karto pakeiskite visų kietųjų kūnų medžių spalvą arba pasirinkite spalvą kiekvienam kietojo kūno medžiui atskirai.',
  solid_color_mode: 'Spalvos režimas',
  solid_color_mode_single: 'Viena spalva visiems',
  solid_color_mode_perpart: 'Spalva kiekvienam kietojo kūno medžiui',
  solid_color_all: 'Visų kietųjų kūnų medžių spalva',
  solid_color_bodies: 'Kietųjų kūnų medžiai',
  solid_color_click_hint: 'Spustelėkite kūną 3D vaizde arba sąraše, tada pasirinkite jo spalvą.',
  solid_color_reset: 'Atkurti pradines spalvas',
  solid_colors_tree_summary: 'Dalį sudaro: {{solids}} kietųjų kūnų medžių, {{sketches}} eskizų medžių',
  solid_colors_empty: 'Kietųjų kūnų medžių dar nėra. Sukurkite kietąjį kūną iš eskizo, tada pakeiskite spalvą.',
  solid_colors_close: 'Uždaryti',
})

define('et', {
  solid_colors_title: 'Tahkete osade värvid',
  solid_colors_note: 'Osa koosneb visandipuudest ja tahkete kehade puudest. Muuda kõigi tahkete kehade puude värvi korraga või vali igale tahke keha puule oma värv.',
  solid_color_mode: 'Värvirežiim',
  solid_color_mode_single: 'Üks värv kõigile',
  solid_color_mode_perpart: 'Värv igale tahke keha puule',
  solid_color_all: 'Kõigi tahkete kehade puude värv',
  solid_color_bodies: 'Tahkete kehade puud',
  solid_color_click_hint: 'Klõpsa keha 3D-vaates või loendis, seejärel vali selle värv.',
  solid_color_reset: 'Taasta algvärvid',
  solid_colors_tree_summary: 'Osa: {{solids}} tahkete kehade puud, {{sketches}} visandipuud',
  solid_colors_empty: 'Tahkete kehade puid veel pole. Loo visandist tahke keha ja muuda siis värvi.',
  solid_colors_close: 'Sulge',
})

define('kk', {
  solid_colors_title: 'Қатты дене бөлшектерінің түстері',
  solid_colors_note: 'Бөлшек эскиз ағаштары мен қатты дене ағаштарынан тұрады. Барлық қатты дене ағаштарының түсін бірден өзгертіңіз немесе әр қатты дене ағашына жеке түс таңдаңыз.',
  solid_color_mode: 'Түс режимі',
  solid_color_mode_single: 'Барлығына бір түс',
  solid_color_mode_perpart: 'Әр қатты дене ағашына түс',
  solid_color_all: 'Барлық қатты дене ағаштарының түсі',
  solid_color_bodies: 'Қатты дене ағаштары',
  solid_color_click_hint: '3D көріністе немесе тізімде денеге басыңыз, содан кейін түсін таңдаңыз.',
  solid_color_reset: 'Бастапқы түстерді қалпына келтіру',
  solid_colors_tree_summary: 'Бөлшек: {{solids}} қатты дене ағашы, {{sketches}} эскиз ағашы',
  solid_colors_empty: 'Қатты дене ағаштары әлі жоқ. Эскизден қатты дене жасап, содан кейін түсін өзгертіңіз.',
  solid_colors_close: 'Жабу',
})

export const solidColorResources = dictionaries as Record<SupportedLanguage, Dict>
