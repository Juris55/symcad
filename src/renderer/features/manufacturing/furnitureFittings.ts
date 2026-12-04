import type { SupportedLanguage } from '../../i18n/resources'

/**
 * The shop's fittings catalogue.
 *
 * A cabinetmaker does not order "a hinge": the order says Blum CLIP top
 * BLUMOTION 71B3550 with a Ø35 cup, or a Häfele Metalla 510 with a 48/6
 * drilling pattern, or a GTV ZM-ECHC09 with soft close. The hardware options
 * in the project carry the drilling data, and this module puts the maker and
 * the article in front of the shop so the catalogue can show what is inside a
 * model and the printed list reads like an order.
 *
 * The model and the article are the maker's own and stay as they are; the
 * fitting type next to them is UI copy, so it is translated into all eight
 * languages. Sizes are language neutral and always use a decimal point, the
 * same as the model codes and the cut list.
 */
export type FittingBrand = 'Blum' | 'GTV' | 'Häfele' | 'Hettich' | 'Lamello' | 'Volpato'

/** What kind of fitting a row is; the translated name comes from here. */
export type FittingKind =
  | 'hingeSoft' | 'hinge' | 'hingeMini' | 'hingeAngle' | 'hingePlate'
  | 'runnerBall' | 'runnerConcealed' | 'drawerSystem'
  | 'lift'
  | 'connectorCam' | 'connectorCamDowel' | 'connectorRafix' | 'connectorPlate' | 'connectorCorner' | 'connectorScrew'
  | 'dowel' | 'shelfPin' | 'handleBar' | 'handleBow' | 'handleKnob' | 'handleProfile' | 'rail' | 'railHolder' | 'leg'
  | 'plinthCorner'
  | 'wallBracket'
  | 'slidingTop' | 'slidingBottom' | 'slidingGuide'

/** The project option that selects a model, so the list and the editor agree. */
export interface FittingSelect {
  kind: 'hinge' | 'drawer' | 'lift' | 'connector' | 'profile'
  id: string
}

export interface FittingModel {
  id: string
  /** The makers shipped here, plus any maker the shop adds itself. */
  brand: string
  kind: FittingKind
  /** Maker's family and article number, language neutral. */
  model: string
  /** Sizes, angle, drilling pattern or load, when the row has them. */
  size?: string
  /** The project option that chooses this model, where one exists. */
  select?: FittingSelect
  /** Handle lengths: centre distance and the maker's overall length. */
  lengths?: Array<{ spacing: number; length?: number }>
}

/** Latvian, Russian, English, German, Ukrainian, Lithuanian, Estonian, Kazakh. */
type KindRow = [string, string, string, string, string, string, string, string]

const KIND_ROWS: Record<FittingKind, KindRow> = {
  hingeSoft: ['Eņģe ar mīksto aizvēršanu', 'Петля с доводчиком', 'Hinge with soft close', 'Scharnier mit Dämpfung', 'Петля з доводчиком', 'Vyriai su pritraukimu', 'Hing koos sulguriga', 'Жұмсақ жабылатын ілмек'],
  hinge: ['Eņģe', 'Петля', 'Hinge', 'Scharnier', 'Петля', 'Vyriai', 'Hing', 'Ілмек'],
  hingeMini: ['Mini eņģe', 'Мини-петля', 'Mini hinge', 'Mini-Scharnier', 'Міні-петля', 'Mini vyriai', 'Mini hing', 'Мини ілмек'],
  hingeAngle: ['Leņķa eņģe', 'Угловая петля', 'Angled hinge', 'Eckscharnier', 'Кутова петля', 'Kampiniai vyriai', 'Nurgahing', 'Бұрыштық ілмек'],
  hingePlate: ['Eņģu pamatne', 'Ответная планка', 'Mounting plate', 'Montageplatte', 'Відповідна планка', 'Vyrių plokštelė', 'Hingeplaat', 'Ілмек тақтасы'],
  runnerBall: ['Lodīšu vadotne, pilna izbīde', 'Шариковая направляющая, полное выдвижение', 'Ball bearing runner, full extension', 'Kugelauszug, Vollauszug', 'Кулькова напрямна, повне висування', 'Rutulinės kreiptuvės, pilnas ištraukimas', 'Kuulsiin, täisväljatõmme', 'Шарикті бағыттағыш, толық шығу'],
  runnerConcealed: ['Slēptā vadotne ar mīksto aizvēršanu', 'Скрытая направляющая с доводчиком', 'Concealed runner with soft close', 'Verdeckter Auszug mit Dämpfung', 'Прихована напрямна з доводчиком', 'Paslėptos kreiptuvės su pritraukimu', 'Peidetud siin koos sulguriga', 'Жасырын бағыттағыш, жұмсақ жабылатын'],
  drawerSystem: ['Atvilktņu sistēma', 'Ящичная система', 'Drawer system', 'Schubladensystem', 'Шухлядна система', 'Stalčių sistema', 'Sahtlisüsteem', 'Жәшік жүйесі'],
  lift: ['Pacelšanas mehānisms', 'Механизм подъёма', 'Lift mechanism', 'Klappenbeschlag', 'Механізм підйому', 'Kėlimo mechanizmas', 'Tõstemehhanism', 'Көтеру механизмі'],
  connectorCam: ['Ekscentra savilcējs', 'Эксцентриковая стяжка', 'Cam connector', 'Exzenterverbinder', 'Ексцентрикова стяжка', 'Ekscentrinė jungtis', 'Ekstsentrikühendus', 'Эксцентрлік қосқыш'],
  connectorCamDowel: ['Ekscentrs ar koka dībeli', 'Эксцентр со шкантом', 'Cam and dowel connector', 'Exzenter mit Holzdübel', 'Ексцентр зі шкантом', 'Ekscentras su kaiščiu', 'Ekstsentrik tüübliga', 'Эксцентр және шкант'],
  connectorRafix: ['Ekscentra savilcējs Rafix', 'Эксцентриковая стяжка Rafix', 'Rafix cam connector', 'Rafix-Exzenterverbinder', 'Ексцентрикова стяжка Rafix', 'Rafix ekscentrinė jungtis', 'Rafix ekstsentrikühendus', 'Rafix эксцентрлік қосқышы'],
  connectorPlate: ['Savilcējs ar rievu plāksni', 'Стяжка с пластиной', 'Plate connector', 'Plattenverbinder', 'Стяжка з пластиною', 'Jungtis su plokšte', 'Plaadiga ühendus', 'Пластиналы қосқыш'],
  connectorCorner: ['Stūra savilcējs', 'Угловая стяжка', 'Corner connector', 'Eckverbinder', 'Кутова стяжка', 'Kampinė jungtis', 'Nurgauhendus', 'Бұрыштық қосқыш'],
  connectorScrew: ['Skrūvsavilcējs', 'Конфирмат', 'Confirmat screw', 'Confirmat-Schraube', 'Конфірмат', 'Konfirmatas', 'Konfirmat kruvi', 'Конфирмат'],
  dowel: ['Koka dībelis', 'Шкант', 'Wooden dowel', 'Holzdübel', 'Шкант', 'Medinis kaištis', 'Puidust tüübel', 'Ағаш шкант'],
  shelfPin: ['Plaukta tapa', 'Полкодержатель', 'Shelf support', 'Regalbodenträger', 'Полкодержатель', 'Lentynos laikiklis', 'Riiulitugi', 'Сөре тірегі'],
  handleBar: ['Stieņa rokturis', 'Рукоятка-рейлинг', 'Bar handle', 'Stangengriff', 'Рукоятка-рейлінг', 'Strypo rankena', 'Varbkäepide', 'Штангалы тұтқа'],
  handleBow: ['Loka rokturis', 'Ручка-скоба', 'Bow handle', 'Bügelgriff', 'Ручка-скоба', 'Lenkta rankena', 'Kaarkäepide', 'Иілген тұтқа'],
  handleKnob: ['Poga', 'Кнопка', 'Knob', 'Möbelknopf', 'Кнопка', 'Mygtukas', 'Nupp', 'Батырма'],
  handleProfile: ['Roktura profils', 'Профиль-ручка', 'Handle profile', 'Griffprofil', 'Профіль-ручка', 'Rankenos profilis', 'Käepideme profiil', 'Тұтқа профилі'],
  rail: ['Apģērbu stienis', 'Штанга для одежды', 'Wardrobe rail', 'Kleiderstange', 'Штанга для одягу', 'Drabužių karnizas', 'Riidepuutoru', 'Киім ілгіші'],
  // The GTV F466 holder is the bought flange with three screws that carries the
  // 25 mm tube; the rail row above is the tube itself.
  railHolder: ['Štangas turētājs', 'Держатель штанги', 'Wardrobe rail holder', 'Kleiderstangenträger', 'Тримач штанги', 'Karnizo laikiklis', 'Riidepuutoru hoidik', 'Киім ілгіші ұстағышы'],
  leg: ['Regulējama kāja', 'Регулируемая опора', 'Adjustable leg', 'Verstellfuß', 'Регульована опора', 'Reguliuojama kojelė', 'Reguleeritav jalg', 'Реттелетін аяқ'],
  plinthCorner: ['Cokola stūra savienojums', 'Угловое соединение цоколя', 'Plinth corner connector', 'Sockel-Eckverbinder', 'Кутове з\'єднання цоколя', 'Cokolio kampo jungtis', 'Sokli nurgauhendus', 'Цоколь бұрыштық қосқышы'],
  wallBracket: ['Skapīšu uzkare', 'Навес для шкафа', 'Cabinet hanger', 'Schrankaufhänger', 'Навіс для шафи', 'Spintelės pakaba', 'Kapi riputus', 'Шкаф ілгіші'],
  // Sliding-door running gear: two top fixators and two bottom rollers per
  // leaf, and one 3 m aluminium guide rail per 3 m of opening.
  slidingTop: ['Bīdāmo durvju augšējais fiksators', 'Верхний фиксатор раздвижных дверей', 'Sliding door top fixator', 'Schiebetür-Oberführung', 'Верхній фіксатор розсувних дверей', 'Stumdomų durų viršutinis fiksatorius', 'Lükandukse ülemine fiksator', 'Жылжымалы есіктің жоғарғы бекіткіші'],
  slidingBottom: ['Bīdāmo durvju apakšējais rullītis', 'Нижний ролик раздвижных дверей', 'Sliding door bottom roller', 'Schiebetür-Unterrolle', 'Нижній ролик розсувних дверей', 'Stumdomų durų apatinis ritinėlis', 'Lükandukse alumine rull', 'Жылжымалы есіктің төменгі ролигі'],
  slidingGuide: ['Bīdāmo durvju vadotne', 'Направляющая раздвижных дверей', 'Sliding door guide rail', 'Schiebetür-Schiene', 'Напрямна розсувних дверей', 'Stumdomų durų kreipiamoji', 'Lükandukse siin', 'Жылжымалы есік бағыттағышы'],
}

const LANGUAGE_INDEX: Record<SupportedLanguage, number> = { lv: 0, ru: 1, en: 2, de: 3, uk: 4, lt: 5, et: 6, kk: 7 }

/** Every type the catalogue can name, in the order the rows are declared. */
export const FITTING_KINDS = Object.keys(KIND_ROWS) as FittingKind[]

/** The translated fitting type, e.g. "Eņģe ar mīksto aizvēršanu". */
export function fittingKindName(kind: FittingKind, language: string): string {
  const row = KIND_ROWS[kind]
  return row[LANGUAGE_INDEX[language as SupportedLanguage] ?? LANGUAGE_INDEX.en]
}

/**
 * The models the workshop can put on a piece. Articles and sizes are the
 * makers' published values; the select on the right keeps the drilled holes
 * and the list in step with what the shop picked. Rows without a size carry
 * their dimension in the model, and rows without a select are counted from the
 * parts (dowels, shelf pins, rails, legs).
 */
export const FITTING_MODELS: FittingModel[] = [
  // Hinges
  { id: 'blum-cliptop-71b3550', brand: 'Blum', kind: 'hingeSoft', model: 'CLIP top BLUMOTION 71B3550', size: 'Ø35 × 13 · 110° · 37/32', select: { kind: 'hinge', id: 'clipTop110' } },
  { id: 'blum-cliptop-71b7550', brand: 'Blum', kind: 'hinge', model: 'CLIP top 71B7550', size: 'Ø35 × 12.5 · 107° · 37/32', select: { kind: 'hinge', id: 'clipTop71B' } },
  { id: 'blum-cliptop-mini', brand: 'Blum', kind: 'hingeMini', model: 'CLIP top Mini', size: 'Ø26 × 12.5 · 105° · 37/32', select: { kind: 'hinge', id: 'mini26' } },
  { id: 'blum-cliptop-45', brand: 'Blum', kind: 'hingeAngle', model: 'CLIP top 45°', size: 'Ø35 × 13 · 45° · 37/32', select: { kind: 'hinge', id: 'angled45' } },
  // Häfele sells the damping for the Metalla as a separate part, so only the
  // Blum BLUMOTION rows above claim a soft close.
  { id: 'hafele-metalla-510', brand: 'Häfele', kind: 'hinge', model: 'Metalla 510 A/SM', size: 'Ø35 × 12.5 · 110° · 48/6', select: { kind: 'hinge', id: 'metalla510' } },
  { id: 'gtv-echc09', brand: 'GTV', kind: 'hingeSoft', model: 'ZM-ECHC09BEO', size: 'Ø35 × 12 · 110° · clip-on', select: { kind: 'hinge', id: 'gtvEchc09' } },

  // Mounting plates: a hinge and its plate are ordered together, so the plate
  // row follows the hinge family the shop picked.
  { id: 'blum-plate-173h7100', brand: 'Blum', kind: 'hingePlate', model: 'CLIP 173H7100', size: '37/32 · Ø5 × 12 · H 10.5' },
  { id: 'blum-plate-173l8100', brand: 'Blum', kind: 'hingePlate', model: 'CLIP 173L8100', size: '37/32 · Ø5 × 12 · H 12.5' },
  { id: 'hafele-plate-metalla510', brand: 'Häfele', kind: 'hingePlate', model: 'Metalla 510 cross plate', size: 'Ø5 × 12 · H 9.5' },
  { id: 'gtv-plate-echc09', brand: 'GTV', kind: 'hingePlate', model: 'ZM-ECHC09 mounting plate', size: 'Ø5 × 12 · H 9.5' },

  // Drawer runners and drawer systems
  { id: 'hafele-matrix-bb-a45', brand: 'Häfele', kind: 'runnerBall', model: 'Matrix Runner BB A45', size: '432.21.971 · 45 kg', select: { kind: 'drawer', id: 'ballBearing' } },
  { id: 'blum-tandem-560h', brand: 'Blum', kind: 'runnerConcealed', model: 'TANDEM plus BLUMOTION 560H', size: '30 kg', select: { kind: 'drawer', id: 'tandem' } },
  { id: 'blum-movento-760h', brand: 'Blum', kind: 'runnerConcealed', model: 'MOVENTO 760H', size: '40 kg', select: { kind: 'drawer', id: 'movento' } },
  { id: 'blum-legrabox', brand: 'Blum', kind: 'drawerSystem', model: 'LEGRABOX pure', size: '40 kg', select: { kind: 'drawer', id: 'legrabox' } },
  { id: 'blum-metabox', brand: 'Blum', kind: 'drawerSystem', model: 'METABOX 320', size: '25 kg', select: { kind: 'drawer', id: 'metabox' } },
  { id: 'blum-tandembox', brand: 'Blum', kind: 'drawerSystem', model: 'TANDEMBOX antaro', size: '30 kg', select: { kind: 'drawer', id: 'tandembox' } },
  { id: 'hafele-matrixbox-p', brand: 'Häfele', kind: 'drawerSystem', model: 'Matrix Box P', size: '551.50.543 · 35 kg', select: { kind: 'drawer', id: 'matrixBoxP' } },
  { id: 'hettich-merivobox', brand: 'Hettich', kind: 'drawerSystem', model: 'MERIVOBOX', size: '40 kg', select: { kind: 'drawer', id: 'merivobox' } },
  { id: 'gtv-qshx', brand: 'GTV', kind: 'runnerConcealed', model: 'Q runner PB-QSHX', size: 'PB-QSHX500-H · 20 kg', select: { kind: 'drawer', id: 'gtvQshx' } },

  // Lift-up mechanisms: arms bolted with Ø5 × 12 screws on a 37 mm pattern.
  { id: 'blum-aventos-hf', brand: 'Blum', kind: 'lift', model: 'AVENTOS HF', size: 'Ø5 × 12 · 37', select: { kind: 'lift', id: 'aventosHF' } },
  { id: 'blum-aventos-hl', brand: 'Blum', kind: 'lift', model: 'AVENTOS HL', size: 'Ø5 × 12 · 37', select: { kind: 'lift', id: 'aventosHL' } },
  { id: 'blum-aventos-hk', brand: 'Blum', kind: 'lift', model: 'AVENTOS HK', size: 'Ø5 × 12 · 37', select: { kind: 'lift', id: 'aventosHK' } },

  // Connectors and dowels
  { id: 'hafele-minifix-15', brand: 'Häfele', kind: 'connectorCam', model: 'Minifix 15', size: '262.26.034 · Ø15 × 13.5', select: { kind: 'connector', id: 'minifix' } },
  { id: 'hafele-minifix-dowel', brand: 'Häfele', kind: 'connectorCamDowel', model: 'Minifix 15 + Ø8', size: 'Ø15 × 13.5 · Ø8 × 30', select: { kind: 'connector', id: 'dowelMinifix' } },
  { id: 'hafele-rafix-20', brand: 'Häfele', kind: 'connectorRafix', model: 'Rafix 20', size: 'Ø20 × 12.5 · Ø8', select: { kind: 'connector', id: 'rafix' } },
  { id: 'hafele-genifix', brand: 'Häfele', kind: 'connectorPlate', model: 'Genifix', size: '60 × 12 × 10 · Ø15 × 13.5', select: { kind: 'connector', id: 'genifix' } },
  { id: 'lamello-cabineo', brand: 'Lamello', kind: 'connectorCorner', model: 'Cabineo 8/35', size: '34 × 17 × 11 · Ø5', select: { kind: 'connector', id: 'cabineo' } },
  { id: 'hafele-confirmat', brand: 'Häfele', kind: 'connectorScrew', model: 'Confirmat', size: 'Ø7 × 50', select: { kind: 'connector', id: 'confirmat' } },
  { id: 'hafele-dowel-8', brand: 'Häfele', kind: 'dowel', model: 'Ø8 × 30', select: { kind: 'connector', id: 'dowel' } },
  { id: 'hafele-shelf-pin-5', brand: 'Häfele', kind: 'shelfPin', model: 'Ø5 × 12' },

  // Bar and bow handles: the shop picks the family and then the length, and
  // the two Ø5 holes are drilled at the hole centres of that length.
  { id: 'hafele-bayswater', brand: 'Häfele', kind: 'handleBar', model: 'Bayswater', size: 'L 158–222 · 108.64.001–003', lengths: [{ spacing: 128, length: 158 }, { spacing: 160, length: 190 }, { spacing: 192, length: 222 }] },
  // Short pulls for narrow drawers and small fronts, below the 158 mm Bayswater.
  { id: 'hafele-como', brand: 'Häfele', kind: 'handleBar', model: 'Como', size: 'L 96–144 · 108.66.001–003', lengths: [{ spacing: 64, length: 96 }, { spacing: 96, length: 120 }, { spacing: 128, length: 144 }] },
  { id: 'hafele-cora', brand: 'Häfele', kind: 'handleBar', model: 'Cora', size: 'L 128–150 · 108.67.001–002', lengths: [{ spacing: 96, length: 128 }, { spacing: 128, length: 150 }] },
  { id: 'gtv-vega', brand: 'GTV', kind: 'handleBow', model: 'VEGA', size: 'L 120–150 · UZ-VEGA', lengths: [{ spacing: 96, length: 120 }, { spacing: 128, length: 150 }] },
  { id: 'gtv-nova', brand: 'GTV', kind: 'handleBar', model: 'NOVA', size: 'L 108–144 · UZ-NOVA', lengths: [{ spacing: 64, length: 108 }, { spacing: 96, length: 128 }, { spacing: 128, length: 144 }] },
  // Medium and long pulls above the 222 mm Bayswater, for wide drawer banks and doors.
  { id: 'hafele-atrio', brand: 'Häfele', kind: 'handleBar', model: 'Atrio', size: 'L 240–320 · 108.68.001–003', lengths: [{ spacing: 192, length: 240 }, { spacing: 256, length: 288 }, { spacing: 288, length: 320 }] },
  { id: 'hafele-linio', brand: 'Häfele', kind: 'handleBar', model: 'Linio', size: 'L 234–298 · 108.69.001–003', lengths: [{ spacing: 192, length: 234 }, { spacing: 224, length: 266 }, { spacing: 256, length: 298 }] },
  { id: 'gtv-largo', brand: 'GTV', kind: 'handleBar', model: 'LARGO', size: 'L 256–384 · UZ-LARGO', lengths: [{ spacing: 224, length: 256 }, { spacing: 288, length: 320 }, { spacing: 352, length: 384 }] },
  { id: 'gtv-tess', brand: 'GTV', kind: 'handleBow', model: 'TESS', size: 'L 240–352 · UZ-TESS', lengths: [{ spacing: 192, length: 240 }, { spacing: 256, length: 304 }, { spacing: 320, length: 352 }] },
  { id: 'hafele-boros', brand: 'Häfele', kind: 'handleBar', model: 'Boros', size: 'L 170–298 · 108.63.001–004', lengths: [{ spacing: 128, length: 170 }, { spacing: 160, length: 202 }, { spacing: 192, length: 234 }, { spacing: 256, length: 298 }] },
  { id: 'hafele-india', brand: 'Häfele', kind: 'handleBar', model: 'India', size: 'Ø20 · L 188–220 · 107.64.002–003', lengths: [{ spacing: 128, length: 188 }, { spacing: 160, length: 220 }] },
  { id: 'hafele-bioko', brand: 'Häfele', kind: 'handleBar', model: 'Bioko pull', size: 'L 256–352 · 111.64.234–237', lengths: [{ spacing: 192, length: 256 }, { spacing: 288, length: 352 }] },
  { id: 'gtv-ray', brand: 'GTV', kind: 'handleBar', model: 'RAY', size: '13 × 25.5 · L 145 · UZ-RAY', lengths: [{ spacing: 128, length: 145 }] },
  { id: 'gtv-g1', brand: 'GTV', kind: 'handleBar', model: 'G1', size: '22 × 26 · L 142–288 · UZ-G1', lengths: [{ spacing: 128, length: 142 }, { spacing: 160 }, { spacing: 192 }, { spacing: 224 }, { spacing: 256 }, { spacing: 288 }] },
  { id: 'gtv-capri', brand: 'GTV', kind: 'handleBow', model: 'CAPRI', size: '76 × 27.5 · L 138 · UZ-CAPRI', lengths: [{ spacing: 128, length: 138 }, { spacing: 160 }, { spacing: 192 }, { spacing: 256 }, { spacing: 320 }] },
  { id: 'gtv-b311', brand: 'GTV', kind: 'handleBar', model: 'B311', size: '15.5 × 30.5 · L 148–500 · UA-B311', lengths: [{ spacing: 96 }, { spacing: 128, length: 148 }, { spacing: 160 }, { spacing: 192 }, { spacing: 224 }, { spacing: 256 }, { spacing: 288 }, { spacing: 320 }, { spacing: 480 }] },
  // Long surface-mounted pulls for tall larder and wardrobe doors: a 480–640 mm
  // hole spacing puts the pull at a reachable height even on a 2.4 m front, where
  // a routed profile at the far edge would be out of reach.
  { id: 'hafele-boros-xl', brand: 'Häfele', kind: 'handleBar', model: 'Boros XL', size: 'L 520–680 · 108.63.010–012', lengths: [{ spacing: 480, length: 520 }, { spacing: 600, length: 640 }, { spacing: 640, length: 680 }] },
  { id: 'gtv-g1-xl', brand: 'GTV', kind: 'handleBar', model: 'G1 XL', size: '22 × 26 · L 520–680 · UZ-G1', lengths: [{ spacing: 480, length: 520 }, { spacing: 600, length: 640 }, { spacing: 640, length: 680 }] },
  { id: 'gtv-b311-xl', brand: 'GTV', kind: 'handleBar', model: 'B311 XL', size: '15.5 × 30.5 · L 480–640 · UA-B311', lengths: [{ spacing: 480, length: 520 }, { spacing: 600, length: 640 }, { spacing: 640, length: 680 }] },

  // Knobs: the whole front is opened from one Ø5 screw, so the size is the
  // diameter the hand finds.
  { id: 'hafele-jude-knob', brand: 'Häfele', kind: 'handleKnob', model: 'Jude', size: 'Ø30 × 26 · 110.35.100' },
  { id: 'hafele-deco-trend', brand: 'Häfele', kind: 'handleKnob', model: 'Déco Trend', size: 'Ø30 × 22 · 155.02.241' },
  { id: 'hafele-deco-traditional', brand: 'Häfele', kind: 'handleKnob', model: 'Déco Traditional', size: 'Ø29 × 23 · 155.00.100' },
  { id: 'gtv-terni', brand: 'GTV', kind: 'handleKnob', model: 'TERNI', size: 'Ø30 × 29 · GZ-TERNI-1-05' },
  { id: 'gtv-dune', brand: 'GTV', kind: 'handleKnob', model: 'DUNE', size: 'Ø33.5 × 26 · GZ-DUNE-1-20M' },
  { id: 'gtv-linea', brand: 'GTV', kind: 'handleKnob', model: 'LINEA', size: 'Ø20 × 30 · GA-LINEA-1-06' },

  // Routed profile handles, the wardrobe rail and the adjustable leg
  { id: 'hafele-profile-l49', brand: 'Häfele', kind: 'handleProfile', model: '126.00.535', size: '23 × 49.3', select: { kind: 'profile', id: 'l49' } },
  { id: 'hafele-profile-l53', brand: 'Häfele', kind: 'handleProfile', model: '126.00.532', size: '23 × 50.8', select: { kind: 'profile', id: 'l53' } },
  { id: 'hafele-profile-c70', brand: 'Häfele', kind: 'handleProfile', model: '126.00.572', size: '23 × 70', select: { kind: 'profile', id: 'c70' } },
  { id: 'hafele-rail-25', brand: 'Häfele', kind: 'rail', model: 'Ø25 × 1.0' },
  // The real GTV 25 mm pipe holder with fixing (art. F466), sold for the same
  // Ø25 tube: a chrome flange and collar, screwed to the side or partition.
  { id: 'gtv-rail-holder-f466', brand: 'GTV', kind: 'railHolder', model: 'F466', size: '25 mm · chrome' },
  { id: 'hafele-leg-50', brand: 'Häfele', kind: 'leg', model: 'Ø50' },
  // The kitchen leg every base unit stands on: a black Ø30 plastic foot with a
  // threaded stem, adjustable +15 mm and supplied in 80–150 mm lengths, so the
  // shop orders the length that matches the plinth.
  { id: 'hafele-leg-30-80', brand: 'Häfele', kind: 'leg', model: '637.45.308', size: 'Ø30 · 80 mm · +15 mm' },
  // The elastic corner that joins two plinth boards in a run, inner or outer.
  { id: 'volpato-plinth-corner-100', brand: 'Volpato', kind: 'plinthCorner', model: '702.100.91.310', size: '100 mm · 12–14 mm' },
  // Wall cabinet hangers, sold as a left/right pair: the Blum 48N0510 carries
  // 130 kg per pair and adjusts ±3D (height, depth, tilt) after the cabinet is
  // on the wall, which is why a wall unit needs one of each, not two identical.
  { id: 'blum-uzkar-48n0510-03', brand: 'Blum', kind: 'wallBracket', model: '48N0510.03', size: '130 kg · left · 3D' },
  { id: 'blum-uzkar-48n0510-04', brand: 'Blum', kind: 'wallBracket', model: '48N0510.04', size: '130 kg · right · 3D' },

  // Sliding wardrobe and cabinet fronts: the Häfele 12 kg running set. A leaf
  // hangs on two top fixators and rolls on two bottom rollers, and the track is
  // the 3 m aluminium guide rail cut to the opening.
  { id: 'hafele-sliding-top-40419320', brand: 'Häfele', kind: 'slidingTop', model: '404.19.320', size: 'basic 12 kg · grey' },
  { id: 'hafele-sliding-bottom-40420340', brand: 'Häfele', kind: 'slidingBottom', model: '404.20.340', size: 'basic 12 kg · grey' },
  { id: 'hafele-sliding-guide-4041431', brand: 'Häfele', kind: 'slidingGuide', model: '404.14.31x', size: '3000 mm · 12 × 10 mm' },
]

const BY_ID = new Map(FITTING_MODELS.map((model) => [model.id, model]))

export function fittingById(id: string): FittingModel | undefined {
  return BY_ID.get(id)
}

/** The model a project option points at; the editor and the list share it. */
export function fittingFor(kind: FittingSelect['kind'], id: string): FittingModel | undefined {
  return FITTING_MODELS.find((model) => model.select?.kind === kind && model.select.id === id)
}

/**
 * The plate that goes with each hinge family. A Blum CLIP top takes a CLIP
 * plate, the Metalla takes Häfele's own cross plate, the GTV hinge a GTV plate;
 * the mini cup sits on the taller CLIP plate.
 */
const PLATE_BY_HINGE: Record<string, string> = {
  clipTop110: 'blum-plate-173h7100',
  clipTop71B: 'blum-plate-173h7100',
  mini26: 'blum-plate-173l8100',
  angled45: 'blum-plate-173h7100',
  metalla510: 'hafele-plate-metalla510',
  gtvEchc09: 'gtv-plate-echc09',
}

/** The mounting plate the chosen hinge orders with, if the family has one. */
export function plateModelFor(hingeId: string | undefined): FittingModel | undefined {
  const id = hingeId ? PLATE_BY_HINGE[hingeId] : undefined
  return id ? fittingById(id) : undefined
}

/** Bar and bow handles, in the order the editor lists them. */
export const HANDLE_BAR_MODELS = FITTING_MODELS.filter((model) => model.kind === 'handleBar' || model.kind === 'handleBow')

/** Knobs: no length, only the diameter the hand finds. */
export const HANDLE_KNOB_MODELS = FITTING_MODELS.filter((model) => model.kind === 'handleKnob')

/** Left and right cabinet hangers: a wall unit hangs on one of each. */
export const WALL_BRACKET_MODELS = FITTING_MODELS.filter((model) => model.kind === 'wallBracket')

export const DEFAULT_HANDLE_MODEL = 'hafele-bayswater'
export const DEFAULT_KNOB_MODEL = 'hafele-jude-knob'

/** The family the editor offers for a handle type, in list order. */
export function handleModelsFor(type: string | undefined): FittingModel[] {
  if (type === 'knob') return HANDLE_KNOB_MODELS
  if (type === 'bar') return HANDLE_BAR_MODELS
  return []
}

/** The family a project starts on when its type changes. */
export function defaultHandleModel(type: 'bar' | 'knob' = 'bar'): string {
  return type === 'knob' ? DEFAULT_KNOB_MODEL : DEFAULT_HANDLE_MODEL
}

/**
 * The handle a project actually orders: the saved family when it fits the
 * chosen type, otherwise the first family of that type. A missing field in an
 * older saved project therefore still names a real handle.
 */
export function handleModelFor(type: string | undefined, id?: string): FittingModel | undefined {
  const families = handleModelsFor(type)
  return families.find((model) => model.id === id) ?? families[0]
}

/** "Blum · CLIP top BLUMOTION 71B3550" for a table cell or an option. */
export function fittingCaption(model: FittingModel): string {
  return `${model.brand} · ${model.model}`
}
