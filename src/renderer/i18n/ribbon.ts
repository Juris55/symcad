import type { SupportedLanguage } from './resources'

/** Ribbon label placement option (appended to the `ui.*` namespace). */
export type RibbonDict = Record<string, string>

const en: RibbonDict = {
  appearance_ribbon_labels: 'Ribbon labels',
  appearance_ribbon_labels_help: 'Where command names sit relative to their icon.',
  appearance_labels_below: 'Below icon', appearance_labels_right: 'Beside icon',
  appearance_ribbon_show_labels: 'Show ribbon labels',
  appearance_ribbon_show_labels_help: 'Icons only fits every command; labels make the ribbon taller.',
  appearance_theme_default_name: 'My SymCad theme',
  integration_startmenu_shortcut: 'Start → SymCad',
}
const lv: RibbonDict = {
  appearance_ribbon_labels: 'Lentas etiķetes',
  appearance_ribbon_labels_help: 'Kur atrodas komandu nosaukumi attiecībā pret ikonu.',
  appearance_labels_below: 'Zem ikonas', appearance_labels_right: 'Blakus ikonai',
  appearance_ribbon_show_labels: 'Rādīt lentas etiķetes',
  appearance_ribbon_show_labels_help: 'Tikai ikonas ļauj redzēt visas komandas; etiķetes padara lentu augstāku.',
  appearance_theme_default_name: 'Mana SymCad tēma',
  integration_startmenu_shortcut: 'Sākums → SymCad',
}
const ru: RibbonDict = {
  appearance_ribbon_labels: 'Подписи на ленте',
  appearance_ribbon_labels_help: 'Где находятся названия команд относительно значка.',
  appearance_labels_below: 'Под значком', appearance_labels_right: 'Рядом со значком',
  appearance_ribbon_show_labels: 'Показывать подписи',
  appearance_ribbon_show_labels_help: 'Только значки вмещают все команды; подписи делают ленту выше.',
  appearance_theme_default_name: 'Моя тема SymCad',
  integration_startmenu_shortcut: 'Пуск → SymCad',
}
const de: RibbonDict = {
  appearance_ribbon_labels: 'Menüband-Beschriftungen',
  appearance_ribbon_labels_help: 'Wo die Befehlsnamen relativ zum Symbol stehen.',
  appearance_labels_below: 'Unter dem Symbol', appearance_labels_right: 'Neben dem Symbol',
  appearance_ribbon_show_labels: 'Menüband-Beschriftungen zeigen',
  appearance_ribbon_show_labels_help: 'Nur Symbole zeigen alle Befehle; Beschriftungen machen das Band höher.',
  appearance_theme_default_name: 'Mein SymCad-Design',
  integration_startmenu_shortcut: 'Start → SymCad',
}
const uk: RibbonDict = {
  appearance_ribbon_labels: 'Підписи на стрічці',
  appearance_ribbon_labels_help: 'Де розташовані назви команд щодо значка.',
  appearance_labels_below: 'Під значком', appearance_labels_right: 'Поруч зі значком',
  appearance_ribbon_show_labels: 'Показувати підписи',
  appearance_ribbon_show_labels_help: 'Лише значки вміщують усі команди; підписи роблять стрічку вищою.',
  appearance_theme_default_name: 'Моя тема SymCad',
  integration_startmenu_shortcut: 'Пуск → SymCad',
}
const lt: RibbonDict = {
  appearance_ribbon_labels: 'Juostos užrašai',
  appearance_ribbon_labels_help: 'Kur yra komandų pavadinimai piktogramos atžvilgiu.',
  appearance_labels_below: 'Po piktograma', appearance_labels_right: 'Šalia piktogramos',
  appearance_ribbon_show_labels: 'Rodyti juostos užrašus',
  appearance_ribbon_show_labels_help: 'Tik piktogramos talpina visas komandas; užrašai padidina juostą.',
  appearance_theme_default_name: 'Mano SymCad tema',
  integration_startmenu_shortcut: 'Pradėti → SymCad',
}
const et: RibbonDict = {
  appearance_ribbon_labels: 'Riba sildid',
  appearance_ribbon_labels_help: 'Kus asuvad käsunimed ikooni suhtes.',
  appearance_labels_below: 'Ikooni all', appearance_labels_right: 'Ikooni kõrval',
  appearance_ribbon_show_labels: 'Näita riba silte',
  appearance_ribbon_show_labels_help: 'Ainult ikoonid mahutavad kõik käsud; sildid teevad riba kõrgemaks.',
  appearance_theme_default_name: 'Minu SymCadi teema',
  integration_startmenu_shortcut: 'Start → SymCad',
}
const kk: RibbonDict = {
  appearance_ribbon_labels: 'Таспа белгілері',
  appearance_ribbon_labels_help: 'Команда атаулары белгішеге қатысты қайда орналасады.',
  appearance_labels_below: 'Белгіше астында', appearance_labels_right: 'Белгіше жанында',
  appearance_ribbon_show_labels: 'Таспа белгілерін көрсету',
  appearance_ribbon_show_labels_help: 'Тек белгішелер барлық командаларды сыйдырады; белгілер таспаны биіктетеді.',
  appearance_theme_default_name: 'Менің SymCad тақырыбым',
  integration_startmenu_shortcut: 'Бастау → SymCad',
}

export const ribbonResources: Record<SupportedLanguage, RibbonDict> = { lv, ru, en, de, uk, lt, et, kk }

/**
 * Names SymCad uses for an untouched custom theme, in every shipped language.
 * The Appearance field swaps these for the active language; a name the user
 * typed themselves never matches and is left alone.
 */
export const defaultThemeNames = new Set<string>([
  'My SymCad theme',
  ...Object.values(ribbonResources).map((dictionary) => dictionary.appearance_theme_default_name),
])
