import type { SupportedLanguage } from './resources'

/**
 * Adjustable clothes rails: the height and depth of the rod centre a shop can
 * set, and the real GTV 25 mm pipe holder with fixing (art. F466) that carries
 * the tube together with the CNC pilot holes printed on the panels.
 */
type Dict = Record<string, string>

const dictionaries: Record<string, Dict> = {}
const define = (code: string, dict: Dict) => { dictionaries[code] = dict }

define('lv', {
  rail_height: 'Štangas augstums no apakšas līdz centram, mm',
  rail_height_hint: 'Štangas centra augstums no korpusa apakšas. 0 = automātiski zem augšējā paneļa.',
  rail_depth: 'Štangas attālums no aizmugures līdz centram, mm',
  rail_depth_hint: 'Štangas centra attālums no korpusa aizmugures. 0 = automātiski korpusa vidū.',
  hw_rail_holder: 'Štangas turētājs',
  furn_rail_holder_hole: 'Štangas turētāja urbums',
})

define('en', {
  rail_height: 'Rail height from bottom to centre, mm',
  rail_height_hint: 'Height of the rail centre above the unit bottom. 0 = automatic, under the top panel.',
  rail_depth: 'Rail depth from back to centre, mm',
  rail_depth_hint: 'Distance from the cabinet back to the rail centre. 0 = automatic, in the middle.',
  hw_rail_holder: 'Wardrobe rail holder',
  furn_rail_holder_hole: 'Wardrobe rail holder pilot hole',
})

define('ru', {
  rail_height: 'Высота штанги от дна до центра, мм',
  rail_height_hint: 'Высота центра штанги от дна корпуса. 0 = автоматически под верхней панелью.',
  rail_depth: 'Отступ штанги от задней стенки до центра, мм',
  rail_depth_hint: 'Расстояние от задней стенки корпуса до центра штанги. 0 = автоматически по центру.',
  hw_rail_holder: 'Держатель штанги',
  furn_rail_holder_hole: 'Отверстие под держатель штанги',
})

define('de', {
  rail_height: 'Stangenhöhe von unten bis Mitte, mm',
  rail_height_hint: 'Höhe der Stangenmitte über der Korpusunterseite. 0 = automatisch unter dem Deckel.',
  rail_depth: 'Stangenabstand von hinten bis Mitte, mm',
  rail_depth_hint: 'Abstand von der Korpusrückwand bis zur Stangenmitte. 0 = automatisch in der Mitte.',
  hw_rail_holder: 'Kleiderstangenträger',
  furn_rail_holder_hole: 'Bohrung für Kleiderstangenträger',
})

define('uk', {
  rail_height: 'Висота штанги від дна до центра, мм',
  rail_height_hint: 'Висота центра штанги від дна корпусу. 0 = автоматично під верхньою панеллю.',
  rail_depth: 'Відступ штанги від задньої стінки до центра, мм',
  rail_depth_hint: 'Відстань від задньої стінки корпусу до центра штанги. 0 = автоматично по центру.',
  hw_rail_holder: 'Тримач штанги',
  furn_rail_holder_hole: 'Отвір під тримач штанги',
})

define('lt', {
  rail_height: 'Karnizo aukštis nuo apačios iki centro, mm',
  rail_height_hint: 'Karnizo centro aukštis nuo korpuso apačios. 0 = automatiškai po viršutine plokšte.',
  rail_depth: 'Karnizo atstumas nuo galo iki centro, mm',
  rail_depth_hint: 'Atstumas nuo korpuso galo iki karnizo centro. 0 = automatiškai per vidurį.',
  hw_rail_holder: 'Karnizo laikiklis',
  furn_rail_holder_hole: 'Karnizo laikiklio kiaurymė',
})

define('et', {
  rail_height: 'Riidepuutoru kõrgus põhjast keskpunktini, mm',
  rail_height_hint: 'Toru keskpunkti kõrgus korpuse põhjast. 0 = automaatselt ülemise paneeli all.',
  rail_depth: 'Toru kaugus tagaküljest keskpunktini, mm',
  rail_depth_hint: 'Kaugus korpuse tagaküljest toru keskpunktini. 0 = automaatselt keskel.',
  hw_rail_holder: 'Riidepuutoru hoidik',
  furn_rail_holder_hole: 'Riidepuutoru hoidiku ava',
})

define('kk', {
  rail_height: 'Штанга биіктігі түбінен ортасына дейін, мм',
  rail_height_hint: 'Штанга ортасының корпус түбінен биіктігі. 0 = автоматты түрде жоғарғы панель астында.',
  rail_depth: 'Штанга артқы жақтан ортасына дейінгі қашықтық, мм',
  rail_depth_hint: 'Корпус артқы жағынан штанга ортасына дейінгі қашықтық. 0 = автоматты түрде ортасында.',
  hw_rail_holder: 'Киім ілгіші ұстағышы',
  furn_rail_holder_hole: 'Киім ілгіші ұстағышының тесігі',
})

export const manufacturing15Resources = {
  lv: dictionaries.lv, en: dictionaries.en, ru: dictionaries.ru, de: dictionaries.de,
  uk: dictionaries.uk, lt: dictionaries.lt, et: dictionaries.et, kk: dictionaries.kk,
} as Record<SupportedLanguage, Dict>
