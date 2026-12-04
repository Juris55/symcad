import type { SupportedLanguage } from './resources'

/**
 * Wall-cabinet hanging brackets, left and right. A wall unit hangs on a pair
 * of hangers (Blum 48N0510.03 / .04 or the shop's own model), so the hardware
 * list names both halves and the 3D look draws a metal body at each corner.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  hw_wall_bracket_left: 'Skapīšu uzkare, kreisā',
  hw_wall_bracket_right: 'Skapīšu uzkare, labā',
})

define('en', {
  hw_wall_bracket_left: 'Cabinet hanger, left',
  hw_wall_bracket_right: 'Cabinet hanger, right',
})

define('ru', {
  hw_wall_bracket_left: 'Навес для шкафа, левый',
  hw_wall_bracket_right: 'Навес для шкафа, правый',
})

define('de', {
  hw_wall_bracket_left: 'Schrankaufhänger, links',
  hw_wall_bracket_right: 'Schrankaufhänger, rechts',
})

define('uk', {
  hw_wall_bracket_left: 'Навіс для шафи, лівий',
  hw_wall_bracket_right: 'Навіс для шафи, правий',
})

define('lt', {
  hw_wall_bracket_left: 'Spintelės pakaba, kairė',
  hw_wall_bracket_right: 'Spintelės pakaba, dešinė',
})

define('et', {
  hw_wall_bracket_left: 'Kapi riputus, vasak',
  hw_wall_bracket_right: 'Kapi riputus, parem',
})

define('kk', {
  hw_wall_bracket_left: 'Шкаф ілгіші, сол',
  hw_wall_bracket_right: 'Шкаф ілгіші, оң',
})

export const manufacturing12Resources = {
  lv: dictionaries.lv, en: dictionaries.en, ru: dictionaries.ru, de: dictionaries.de,
  uk: dictionaries.uk, lt: dictionaries.lt, et: dictionaries.et, kk: dictionaries.kk,
} as Record<SupportedLanguage, Dict>
