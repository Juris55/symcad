import { describe, expect, it } from 'vitest'
import i18n from '../src/renderer/i18n'
import { SHEET_MATERIALS, cuttingSuggestion, laserPresetFor, panelMass, sheetMaterialById, sheetPrice } from '../src/renderer/features/manufacturing/materials'
import { TOOLS, drillForDiameter, toolById, toolChangeLines, toolsFor } from '../src/renderer/features/manufacturing/toolLibrary'
import { allFeatureOps, featureOps, opsBySetup } from '../src/renderer/features/manufacturing/furniture'
import { furniturePresetById, presetPart } from '../src/renderer/features/manufacturing/furnitureParts'
import { DEFAULT_MACHINE, buildFurnitureProgram } from '../src/renderer/features/manufacturing/toolpath'
import { addLaserOps, hatchFill, laserGcode, laserPreviewSvg, planLaser } from '../src/renderer/features/manufacturing/laser'
import { grayscaleFromRgba, imageToLaserOps } from '../src/renderer/features/manufacturing/laserImage'
import { SHEET_SIZES, cutListCsv, defaultNestConfig, nestPro, nestProDxf, nestProSvg, sheetStock } from '../src/renderer/features/manufacturing/nestPro'

describe('panel materials and laser presets', () => {
  it('ships a full material library with prices and machining data', () => {
    expect(SHEET_MATERIALS.length).toBeGreaterThanOrEqual(15)
    for (const material of SHEET_MATERIALS) {
      expect(material.thicknesses.length).toBeGreaterThan(1)
      expect(material.kerf).toBeGreaterThan(0)
      expect(material.labelKey.startsWith('ui.')).toBe(true)
    }
    const melamine = sheetMaterialById('melamine')
    expect(panelMass(melamine, 2440, 1220, 18)).toBeGreaterThan(20)
    expect(sheetPrice(melamine, 2440, 1220)).toBeGreaterThan(10)
  })

  it('raises laser power and slows down as the sheet gets thicker', () => {
    const thin = laserPresetFor('plywood', 3, 'cut')
    const thick = laserPresetFor('plywood', 18, 'cut')
    expect(thick.powerPct).toBeGreaterThanOrEqual(thin.powerPct)
    expect(thick.speed).toBeLessThan(thin.speed)
    expect(laserPresetFor('plywood', 18, 'engrave').speed).toBeGreaterThan(laserPresetFor('plywood', 18, 'cut').speed)
  })

  it('suggests a feed that respects the tool and material group', () => {
    const suggestion = cuttingSuggestion(sheetMaterialById('mdf'), toolById('t1-comp6'))
    expect(suggestion.feed).toBeGreaterThan(500)
    expect(suggestion.rpm).toBeGreaterThan(8000)
    expect(suggestion.stepdown).toBeGreaterThan(0)
  })
})

describe('tool library and tool changes', () => {
  it('numbers every tool and covers joinery diameters', () => {
    expect(TOOLS.length).toBeGreaterThanOrEqual(20)
    expect(new Set(TOOLS.map((tool) => tool.number)).size).toBe(TOOLS.length)
    expect(drillForDiameter(35).number).toBe(12)
    expect(drillForDiameter(5).kind).toBe('drill')
    expect(toolsFor('panel').length).toBeGreaterThan(5)
  })

  it('writes automatic, manual and single-tool changes', () => {
    const tool = toolById('t12-hinge35')
    const auto = toolChangeLines(tool, { mode: 'auto', safeZ: 20, warmup: 5 }, 'grbl').join('\n')
    expect(auto).toContain('M6')
    expect(auto).toContain('T12')
    const manual = toolChangeLines(tool, { mode: 'manual', safeZ: 20, warmup: 5 }, 'linuxcnc').join('\n')
    expect(manual).toContain('M0')
    const none = toolChangeLines(tool, { mode: 'none', safeZ: 20, warmup: 5 }, 'grbl').join('\n')
    expect(none).not.toContain('M6')
    expect(none).toContain('M3')
  })
})

describe('furniture joinery', () => {
  const part = { width: 700, height: 400, thickness: 18, material: 'mdf' }

  it('expands a hinge cup into the cup and its two screws', () => {
    const ops = allFeatureOps([{ id: 'cup', kind: 'hingeCup', x: 22, y: 100 }], part)
    expect(ops).toHaveLength(3)
    expect(ops[0].diameter).toBe(35)
    expect(ops[0].setup).toBe('top')
    expect(ops[1].diameter).toBe(3)
    expect(ops[0].depth).toBeLessThanOrEqual(part.thickness - 1)
  })

  it('bores horizontally from an edge and vertically from the top', () => {
    const horizontal = allFeatureOps([{ id: 'plate', kind: 'hingePlate', x: 22, y: 100, setup: 'side-front' }], part)
    expect(horizontal.length).toBe(2)
    expect(horizontal.every((op) => op.setup === 'side-front' && op.orientation === 'horizontal')).toBe(true)
    const vertical = allFeatureOps([{ id: 'pin', kind: 'shelfPin', x: 37, y: 200, count: 5 }], part)
    expect(vertical).toHaveLength(5)
    expect(vertical.every((op) => op.orientation === 'vertical')).toBe(true)
    expect(vertical[4].y - vertical[0].y).toBe(128)
  })

  it('cuts grooves, flutes and decorative patterns', () => {
    const groove = featureOps({ id: 'g', kind: 'groove', x: 0, y: 380, length: 700, angle: 90 }, part)[0]
    expect(groove.kind).toBe('groove')
    expect(groove.length).toBe(700)
    const flutes = featureOps({ id: 'f', kind: 'flutePattern', x: 20, y: 40, count: 6, spacing: 180 }, part)
    expect(flutes).toHaveLength(6)
    const waves = featureOps({ id: 'w', kind: 'wavePattern', x: 20, y: 20, count: 4, spacing: 120 }, part)
    expect(waves.every((op) => op.kind === 'engrave')).toBe(true)
    const chevron = featureOps({ id: 'c', kind: 'chevronPattern', x: 0, y: 0, count: 3, angle: 60 }, part)
    expect(chevron[0].angle).toBe(60)
  })

  it('groups operations into separate setups', () => {
    const door = furniturePresetById('door')
    const ops = allFeatureOps(door.features, presetPart(door))
    const groups = opsBySetup(ops)
    expect(groups.map((group) => group.setup)).toEqual(['top', 'side-front'])
    expect(groups[0].ops.length).toBeGreaterThan(groups[1].ops.length)
  })
})

describe('furniture G-code', () => {
  const door = furniturePresetById('door')

  it('writes a complete multi-setup program with a tool change', () => {
    const ops = allFeatureOps(door.features, presetPart(door))
    const program = buildFurnitureProgram('Door', door.material, ops, DEFAULT_MACHINE)
    expect(program.text).toContain('G21')
    expect(program.text).toContain('M6')
    expect(program.text).toContain(String(i18n.t('ui.furn_setup_front')))
    expect(program.text.trim().endsWith('M30')).toBe(true)
    expect(program.tools.length).toBeGreaterThan(1)
    expect(program.toolChanges).toBeGreaterThan(0)
    expect(program.setups.map((setup) => setup.setup)).toEqual(['top', 'side-front'])
    expect(program.minutes).toBeGreaterThan(0)
  })

  it('pauses instead of changing tools on a manual machine', () => {
    const ops = allFeatureOps(door.features, presetPart(door))
    const program = buildFurnitureProgram('Door', door.material, ops, { ...DEFAULT_MACHINE, toolChange: 'manual', post: 'linuxcnc' })
    expect(program.text).toContain('M0')
    expect(program.text).not.toContain('M6')
  })
})

describe('laser cutting', () => {
  const square = (size: number, x = 0, y = 0) => [
    [x, y], [x + size, y], [x + size, y + size], [x, y + size],
  ] as Array<[number, number]>

  it('compensates the kerf and cuts holes before the outline', () => {
    const job = planLaser([{ outer: square(100), holes: [square(20, 40, 40)] }], { material: 'plywood', thickness: 6, mode: 'cut', kerf: 0.2 })
    expect(job.ops).toHaveLength(2)
    const xs = job.ops[0].points.map(([x]) => x)
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(19.8, 1)
    const outerXs = job.ops[1].points.map(([x]) => x)
    expect(Math.max(...outerXs) - Math.min(...outerXs)).toBeCloseTo(100.2, 1)
    expect(job.stats.pierces).toBe(2)
  })

  it('breaks a cut into holding tabs and adds a lead-in', () => {
    const job = planLaser([{ outer: square(120) }], { material: 'mdf', thickness: 6, mode: 'cut', tabs: 4, tabWidth: 3, leadIn: 2 })
    expect(job.ops.length).toBeGreaterThan(1)
    expect(job.stats.kerf).toBeGreaterThan(0)
  })

  it('hatches the engraving instead of a single outline', () => {
    const job = planLaser([{ outer: square(50) }], { material: 'acrylic', thickness: 3, mode: 'engrave', hatchSpacing: 1 })
    expect(job.ops.length).toBeGreaterThan(10)
    expect(job.ops.every((op) => op.mode === 'engrave')).toBe(true)
    expect(job.stats.cutLength).toBe(0)
    expect(job.stats.engraveLength).toBeGreaterThan(1000)
    expect(hatchFill(square(10), 2).length).toBeGreaterThan(2)
  })

  it('writes GRBL laser G-code with scaled power and previews it', () => {
    const job = planLaser([{ outer: square(60) }], { material: 'plywood', thickness: 3, mode: 'cut', powerPct: 80, speed: 900, powerScale: 255 })
    const gcode = laserGcode(job, 'Laser', 'grbl')
    expect(gcode.text).toContain('M4 S204')
    expect(gcode.text).toContain('F900')
    expect(gcode.text).toContain('M30')
    expect(gcode.minutes).toBeGreaterThan(0)
    expect(laserPreviewSvg(job)).toContain('<svg')
  })
})

describe('laser picture engraving', () => {
  const gray = new Uint8Array(8 * 4)
  for (let y = 0; y < 4; y += 1) {
    for (let x = 0; x < 8; x += 1) gray[y * 8 + x] = y < 2 ? 0 : 255
  }
  const options = { widthMm: 80, heightMm: 40, lineSpacing: 10, threshold: 128, powerPct: 60, speed: 1000 }

  it('turns the dark rows into powered scan lines', () => {
    const result = imageToLaserOps(gray, 8, 4, options)
    expect(result.ops).toHaveLength(2)
    expect(result.ops.every((op) => op.mode === 'engrave')).toBe(true)
    expect(result.ops.every((op) => op.powerPct === 60)).toBe(true)
    expect(result.ops[0].points[0][0]).toBe(0)
    expect(result.ops[0].points[1][0]).toBeCloseTo(80)
    // The first image row is the top of the picture, so its machine Y is high.
    expect(result.ops[0].points[0][1]).toBeGreaterThan(20)
    expect(result.ops[1].points[0][1]).toBeLessThan(result.ops[0].points[0][1])
  })

  it('treats transparent pixels as paper and inverts white artwork', () => {
    const pixels = grayscaleFromRgba(new Uint8ClampedArray([0, 0, 0, 0, 0, 0, 0, 255]), 2, 1)
    expect(pixels[0]).toBe(255)
    expect(pixels[1]).toBe(0)
    const result = imageToLaserOps(pixels, 2, 1, { ...options, heightMm: 1, lineSpacing: 1, invert: true, powerPct: 50, speed: 500 })
    expect(result.runs).toBe(1)
    expect(result.ops[0].points[0][0]).toBe(0)
  })

  it('marks a picture instead of engraving it when asked', () => {
    const result = imageToLaserOps(gray, 8, 4, { ...options, mode: 'mark' })
    expect(result.ops.every((op) => op.mode === 'mark')).toBe(true)
  })

  it('appends the picture passes to the job and updates the statistics', () => {
    const outline: Array<[number, number]> = [[0, 0], [40, 0], [40, 40], [0, 40]]
    const job = planLaser([{ outer: outline }], { material: 'plywood', thickness: 3, mode: 'cut' })
    const extra = imageToLaserOps(gray, 8, 4, options).ops
    const combined = addLaserOps(job, extra)
    expect(combined.ops).toHaveLength(job.ops.length + extra.length)
    expect(combined.stats.engraveLength).toBeGreaterThan(job.stats.engraveLength)
    expect(combined.stats.pierces).toBe(combined.ops.length)
    expect(combined.stats.minutes).toBeGreaterThan(0)
    expect(laserPreviewSvg(combined, true)).toContain('background:#f8fafc')
  })
})

describe('professional nesting', () => {
  const parts = [
    { id: 'side', name: 'Side', width: 2000, depth: 560, quantity: 2 },
    { id: 'shelf', name: 'Shelf', width: 560, depth: 500, quantity: 4 },
    { id: 'door', name: 'Door', width: 700, depth: 400, quantity: 2, grain: true },
  ]
  const config = defaultNestConfig(sheetStock(SHEET_SIZES[0], 'melamine', 18))
  const plan = nestPro(parts, config)

  it('places every part without overlap inside the sheet', () => {
    expect(plan.placements).toHaveLength(8)
    expect(plan.unplaced).toHaveLength(0)
    for (const placement of plan.placements) {
      expect(placement.x).toBeGreaterThanOrEqual(config.margin + config.trim - 0.001)
      expect(placement.x + placement.width).toBeLessThanOrEqual(config.sheet.width)
      expect(placement.y + placement.depth).toBeLessThanOrEqual(config.sheet.depth)
    }
    const items = plan.placements
    for (let first = 0; first < items.length; first += 1) {
      for (let second = first + 1; second < items.length; second += 1) {
        if (items[first].sheet !== items[second].sheet) continue
        const a = items[first]
        const b = items[second]
        const overlap = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.depth && b.y < a.y + a.depth
        expect(overlap).toBe(false)
      }
    }
  })

  it('keeps the grain of a veneered door and reports offcuts and cost', () => {
    expect(plan.placements.filter((placement) => placement.grain).every((placement) => !placement.rotated)).toBe(true)
    expect(plan.utilisation).toBeGreaterThan(0.5)
    expect(plan.sheets[0].offcuts.every((offcut) => offcut.width >= config.minOffcut && offcut.depth >= config.minOffcut)).toBe(true)
    expect(plan.price).toBeGreaterThan(0)
    expect(plan.mass).toBeGreaterThan(0)
  })

  it('exports a cut list and a DXF with every sheet', () => {
    const materialName = (id: string) => (id === config.sheet.material ? 'Melamīns' : id)
    const csv = cutListCsv(plan, config, {
      sheet: 'Loksne', pos: 'Pozīcija', part: 'Detaļa', length: 'Garums', width: 'Platums', rotated: 'Pagriezts',
      grain: 'Grauds', banding: 'Malu līmēšana', material: 'Materiāls', thickness: 'Biezums', yes: 'jā', no: 'nē',
    }, materialName)
    // UTF-8 BOM keeps the Latvian names readable; `;` and a decimal comma make
    // the sizes numbers in a Latvian Excel instead of text. X and Y stay as is.
    expect(csv.startsWith('\uFEFFLoksne;Pozīcija;Detaļa;Garums;Platums;Pagriezts;Grauds;Malu līmēšana;Materiāls;Biezums;X;Y\r\n')).toBe(true)
    expect(csv).not.toContain('sep=')
    // A rectangular table: every line has the same 12 fields and the file ends
    // after the last part, so table parsers do not see it as broken.
    const lines = csv.replace('\uFEFF', '').trim().split('\r\n')
    expect(lines).toHaveLength(plan.placements.length + 1)
    expect(lines.every((line) => line.split(';').length === 12)).toBe(true)
    // The material column carries the readable name, not the internal id.
    expect(lines.slice(1).every((line) => line.split(';')[8] === 'Melamīns')).toBe(true)
    expect(csv).not.toContain(`;${config.sheet.material};`)
    expect(csv).not.toContain('Price EUR')
    const dxf = nestProDxf(plan, config)
    expect(dxf).toContain('SHEET')
    expect(dxf).toContain('CUT')
    expect(dxf).toContain('OFFCUT')
    expect(nestProSvg(plan, config)).toContain('<svg')
  })

  it('adds a sheet when the parts do not fit and flags impossible ones', () => {
    const many = nestPro([{ id: 'a', name: 'A', width: 1200, depth: 600, quantity: 12 }], config)
    expect(many.sheets.length).toBeGreaterThan(1)
    const tooBig = nestPro([{ id: 'x', name: 'Too big', width: 3000, depth: 3000, quantity: 1 }], config)
    expect(tooBig.unplaced).toEqual(['Too big'])
  })
})
