import type { SupportedLanguage } from './resources'

/**
 * Material choice for the furniture project tab, and the finish shown under a
 * catalogue model — eight languages.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  project_carcass_material: 'Korpusa materiāls',
  project_door_material: 'Fasāžu materiāls',
  project_worktop_material: 'Darba virsmas materiāls',
  catalog_finish: 'Apdare',
  catalog_materials_note: 'Katras mēbeles korpusu, fasādes un darba virsmu var nomainīt pret jebkuru materiālu no saraksta; izmēri, urbumi un frezējumi paliek rediģējami.',
})

define('en', {
  project_carcass_material: 'Carcass material',
  project_door_material: 'Front material',
  project_worktop_material: 'Worktop material',
  catalog_finish: 'Finish',
  catalog_materials_note: 'The carcass, fronts and worktop of every model can be changed to any material in the list; the sizes, holes and milling stay editable.',
})

define('ru', {
  project_carcass_material: 'Материал корпуса',
  project_door_material: 'Материал фасадов',
  project_worktop_material: 'Материал столешницы',
  catalog_finish: 'Отделка',
  catalog_materials_note: 'Корпус, фасады и столешницу любой модели можно заменить на любой материал из списка; размеры, отверстия и фрезеровка остаются редактируемыми.',
})

define('de', {
  project_carcass_material: 'Korpusmaterial',
  project_door_material: 'Frontmaterial',
  project_worktop_material: 'Arbeitsplattenmaterial',
  catalog_finish: 'Ausführung',
  catalog_materials_note: 'Korpus, Fronten und Arbeitsplatte jedes Modells lassen sich gegen jedes Material der Liste tauschen; Maße, Bohrungen und Fräsungen bleiben editierbar.',
})

define('uk', {
  project_carcass_material: 'Матеріал корпусу',
  project_door_material: 'Матеріал фасадів',
  project_worktop_material: 'Матеріал стільниці',
  catalog_finish: 'Оздоблення',
  catalog_materials_note: 'Корпус, фасади та стільницю будь-якої моделі можна замінити на будь-який матеріал зі списку; розміри, отвори та фрезерування залишаються редагованими.',
})

define('lt', {
  project_carcass_material: 'Korpuso medžiaga',
  project_door_material: 'Fasadų medžiaga',
  project_worktop_material: 'Stalviršio medžiaga',
  catalog_finish: 'Apdaila',
  catalog_materials_note: 'Bet kurio modelio korpusą, fasadus ir stalviršį galima pakeisti bet kuria sąrašo medžiaga; matmenys, angos ir frezavimas lieka redaguojami.',
})

define('et', {
  project_carcass_material: 'Korpuse materjal',
  project_door_material: 'Fassaadi materjal',
  project_worktop_material: 'Tööpinna materjal',
  catalog_finish: 'Viimistlus',
  catalog_materials_note: 'Iga mudeli korpuse, fassaadid ja tööpinna saab vahetada mõne loendis oleva materjali vastu; mõõdud, augud ja freesimine jäävad muudetavaks.',
})

define('kk', {
  project_carcass_material: 'Корпус материалы',
  project_door_material: 'Фасад материалы',
  project_worktop_material: 'Үстел үсті материалы',
  catalog_finish: 'Өңдеу',
  catalog_materials_note: 'Кез келген модельдің корпусын, фасадтарын және үстел үстін тізімдегі кез келген материалға ауыстыруға болады; өлшемдер, тесіктер және фрезерлеу өңделетін күйінде қалады.',
})

export const manufacturing10Resources = {
  lv: dictionaries.lv, en: dictionaries.en, ru: dictionaries.ru, de: dictionaries.de,
  uk: dictionaries.uk, lt: dictionaries.lt, et: dictionaries.et, kk: dictionaries.kk,
} as Record<SupportedLanguage, Dict>
