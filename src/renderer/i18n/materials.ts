import type { SupportedLanguage } from './resources'

/** Material presets and part colour labels (ui.* namespace). */
export type MaterialDict = Record<string, string>

const en: MaterialDict = {
  mat_steel: 'Steel', mat_stainless: 'Stainless steel', mat_aluminum: 'Aluminium', mat_brass: 'Brass',
  mat_copper: 'Copper', mat_titanium: 'Titanium', mat_wood: 'Wood', mat_plastic: 'Plastic', mat_rubber: 'Rubber',
  mat_default: 'Default',
  part_color: 'Colour',
}
const lv: MaterialDict = {
  mat_steel: 'Tērauds', mat_stainless: 'Nerūsošais tērauds', mat_aluminum: 'Alumīnijs', mat_brass: 'Misiņš',
  mat_copper: 'Varš', mat_titanium: 'Titāns', mat_wood: 'Koks', mat_plastic: 'Plastmasa', mat_rubber: 'Guma',
  mat_default: 'Noklusējums',
  part_color: 'Krāsa',
}
const ru: MaterialDict = {
  mat_steel: 'Сталь', mat_stainless: 'Нержавеющая сталь', mat_aluminum: 'Алюминий', mat_brass: 'Латунь',
  mat_copper: 'Медь', mat_titanium: 'Титан', mat_wood: 'Дерево', mat_plastic: 'Пластик', mat_rubber: 'Резина',
  mat_default: 'По умолчанию',
  part_color: 'Цвет',
}
const de: MaterialDict = {
  mat_steel: 'Stahl', mat_stainless: 'Edelstahl', mat_aluminum: 'Aluminium', mat_brass: 'Messing',
  mat_copper: 'Kupfer', mat_titanium: 'Titan', mat_wood: 'Holz', mat_plastic: 'Kunststoff', mat_rubber: 'Gummi',
  mat_default: 'Standard',
  part_color: 'Farbe',
}
const uk: MaterialDict = {
  mat_steel: 'Сталь', mat_stainless: 'Нержавіюча сталь', mat_aluminum: 'Алюміній', mat_brass: 'Латунь',
  mat_copper: 'Мідь', mat_titanium: 'Титан', mat_wood: 'Дерево', mat_plastic: 'Пластик', mat_rubber: 'Гума',
  mat_default: 'За замовчуванням',
  part_color: 'Колір',
}
const lt: MaterialDict = {
  mat_steel: 'Plienas', mat_stainless: 'Nerūdijantis plienas', mat_aluminum: 'Aliuminis', mat_brass: 'Žalvaris',
  mat_copper: 'Varis', mat_titanium: 'Titanas', mat_wood: 'Medis', mat_plastic: 'Plastikas', mat_rubber: 'Guma',
  mat_default: 'Numatytasis',
  part_color: 'Spalva',
}
const et: MaterialDict = {
  mat_steel: 'Teras', mat_stainless: 'Roostevaba teras', mat_aluminum: 'Alumiinium', mat_brass: 'Messing',
  mat_copper: 'Vask', mat_titanium: 'Titaan', mat_wood: 'Puit', mat_plastic: 'Plast', mat_rubber: 'Kummi',
  mat_default: 'Vaikimisi',
  part_color: 'Värv',
}
const kk: MaterialDict = {
  mat_steel: 'Болат', mat_stainless: 'Тот баспайтын болат', mat_aluminum: 'Алюминий', mat_brass: 'Жез',
  mat_copper: 'Мыс', mat_titanium: 'Титан', mat_wood: 'Ағаш', mat_plastic: 'Пластик', mat_rubber: 'Резеңке',
  mat_default: 'Әдепкі',
  part_color: 'Түс',
}

export const materialResources: Record<SupportedLanguage, MaterialDict> = { lv, ru, en, de, uk, lt, et, kk }
