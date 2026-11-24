/**
 * Cost estimation for a machined or laser-cut part.
 *
 * Deliberately transparent: material by mass (or stock by volume), machine time
 * at an hourly rate, laser cutting by metre, a setup charge per batch and a
 * margin. Every line is returned so the estimate can be checked and corrected
 * in the dialog instead of being an opaque number.
 */
export interface MaterialPrice {
  id: string
  labelKey: string
  /** € per kilogram. */
  pricePerKg: number
  /** g/cm³, matching the rest of the renderer. */
  density: number
}

export const MATERIAL_PRICES: MaterialPrice[] = [
  { id: 'steel', labelKey: 'ui.mat_steel', pricePerKg: 2.4, density: 7.85 },
  { id: 'stainless', labelKey: 'ui.mat_stainless', pricePerKg: 6.5, density: 7.9 },
  { id: 'aluminum', labelKey: 'ui.mat_aluminum', pricePerKg: 4.2, density: 2.7 },
  { id: 'brass', labelKey: 'ui.mat_brass', pricePerKg: 11, density: 8.5 },
  { id: 'copper', labelKey: 'ui.mat_copper', pricePerKg: 9.5, density: 8.96 },
  { id: 'plastic', labelKey: 'ui.mat_plastic', pricePerKg: 3.2, density: 1.2 },
]

export interface Rates {
  /** € per hour of spindle time. */
  machinePerHour: number
  /** € per metre of laser cut. */
  laserPerMetre: number
  /** € per hour of setup. */
  setupPerHour: number
  /** Percent added on top of the cost. */
  margin: number
}

export const DEFAULT_RATES: Rates = { machinePerHour: 45, laserPerMetre: 1.8, setupPerHour: 55, margin: 20 }

export interface QuoteInput {
  material: string
  /** Finished part mass, kg. */
  massKg: number
  /** Stock mass when known, kg; defaults to the finished mass plus 15 % waste. */
  stockMassKg?: number
  /** CAM time from the toolpath, minutes. */
  camMinutes: number
  /** Laser cut length, metres. */
  laserMetres: number
  quantity: number
  /** Setup minutes per batch. */
  setupMinutes: number
  rates?: Partial<Rates>
}

export interface QuoteLine { labelKey: string; amount: number }
export interface Quote {
  quantity: number
  materialCost: number
  machineCost: number
  laserCost: number
  setupCost: number
  margin: number
  unitCost: number
  total: number
  lines: QuoteLine[]
}

const round = (value: number) => Math.round(value * 100) / 100

export function estimateQuote(input: QuoteInput): Quote {
  const material = MATERIAL_PRICES.find((entry) => entry.id === input.material) ?? MATERIAL_PRICES[0]
  const rates: Rates = { ...DEFAULT_RATES, ...(input.rates ?? {}) }
  const quantity = Math.max(1, Math.round(input.quantity))
  const stockMass = Math.max(0, input.stockMassKg ?? input.massKg * 1.15)
  const materialCost = stockMass * material.pricePerKg * quantity
  const machineCost = (Math.max(0, input.camMinutes) / 60) * rates.machinePerHour * quantity
  const laserCost = Math.max(0, input.laserMetres) * rates.laserPerMetre * quantity
  const setupCost = (Math.max(0, input.setupMinutes) / 60) * rates.setupPerHour
  const base = materialCost + machineCost + laserCost + setupCost
  const margin = (base * Math.max(0, rates.margin)) / 100
  const total = base + margin
  return {
    quantity,
    materialCost: round(materialCost),
    machineCost: round(machineCost),
    laserCost: round(laserCost),
    setupCost: round(setupCost),
    margin: round(margin),
    unitCost: round(total / quantity),
    total: round(total),
    lines: [
      { labelKey: 'ui.cost_material', amount: round(materialCost) },
      { labelKey: 'ui.cost_machine', amount: round(machineCost) },
      { labelKey: 'ui.cost_laser', amount: round(laserCost) },
      { labelKey: 'ui.cost_setup', amount: round(setupCost) },
      { labelKey: 'ui.cost_margin', amount: round(margin) },
    ],
  }
}

/** Mass of a stock block, kg, from its millimetre dimensions. */
export function stockMass(width: number, depth: number, height: number, material: string): number {
  const entry = MATERIAL_PRICES.find((candidate) => candidate.id === material) ?? MATERIAL_PRICES[0]
  const volumeCm3 = (Math.max(0, width) * Math.max(0, depth) * Math.max(0, height)) / 1000
  return Math.round((volumeCm3 * entry.density) / 1000 * 10000) / 10000
}
