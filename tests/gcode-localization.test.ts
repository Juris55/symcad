import { describe, expect, it } from 'vitest'
import i18n from '../src/renderer/i18n'
import { allFeatureOps } from '../src/renderer/features/manufacturing/furniture'
import { furniturePresetById, presetPart } from '../src/renderer/features/manufacturing/furnitureParts'
import { DEFAULT_MACHINE, buildFurnitureProgram } from '../src/renderer/features/manufacturing/toolpath'
import { toolById, toolChangeLines } from '../src/renderer/features/manufacturing/toolLibrary'
import { laserGcode, planLaser } from '../src/renderer/features/manufacturing/laser'
import { nestContourJob } from '../src/renderer/features/manufacturing/cncGcode'
import { toGcode } from '../src/renderer/features/manufacturing/cam'

const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const square = (size: number): Array<[number, number]> => [[0, 0], [size, 0], [size, size], [0, size]]

describe('G-code comments follow the active interface language', () => {
  it('translates the furniture, laser and CAM comments in all eight languages', async () => {
    const door = furniturePresetById('door')
    const ops = allFeatureOps(door.features, presetPart(door))
    const tool = toolById('t12-hinge35')
    try {
      for (const language of LANGS) {
        await i18n.changeLanguage(language)
        const t = (key: string, options: Record<string, unknown> = {}) => String(i18n.t(`ui.${key}`, options))

        const program = buildFurnitureProgram('Door', door.material, ops, { ...DEFAULT_MACHINE, toolChange: 'manual' })
        expect(program.text, language).toContain(t('gcode_program_furniture', { name: 'Door' }))
        expect(program.text, language).toContain(`${t('gcode_material_label')}:`)
        expect(program.text, language).toContain(t('gcode_operations'))
        expect(program.text, language).toContain(`${t('gcode_post')}:`)
        expect(program.text, language).toContain(`${t('gcode_tool_change')}:`)
        expect(program.text, language).toContain(`===== ${t('gcode_setup')}: ${t('furn_setup_front')} (90°) =====`)
        expect(program.text, language).toContain(t('gcode_rotate_part', { angle: 90 }))
        expect(program.text, language).toContain(t('gcode_horizontal_holes', { count: program.setups[1]?.ops ?? 0 }))

        const change = toolChangeLines(tool, { mode: 'manual', safeZ: 20, warmup: 5 }, 'linuxcnc').join('\n')
        expect(change, language).toContain(t('gcode_tool_change_line', { number: tool.number, tool: tool.name }))
        expect(change, language).toContain(t('gcode_load_tool', { number: tool.number, tool: tool.name }))
        const none = toolChangeLines(tool, { mode: 'none', safeZ: 20, warmup: 5 }, 'grbl').join('\n')
        expect(none, language).toContain(t('gcode_tool_stays', { tool: tool.name }))

        const laser = laserGcode(planLaser([{ outer: square(50) }], { material: 'plywood', thickness: 3, mode: 'cut' }), 'Laser', 'grbl')
        expect(laser.text, language).toContain(t('gcode_program_laser', { name: 'Laser' }))
        expect(laser.text, language).toContain(`${t('gcode_kerf')} `)
        expect(laser.text, language).toContain(`${t('gcode_layer')}: ${t('laser_mode_cut')}`)

        const cam = toGcode(nestContourJob(
          [{ x: 10, y: 10, width: 100, depth: 50, name: 'plate' }],
          { id: 'sheet', width: 300, depth: 200, material: 'steel', thickness: 3 },
          { toolId: 'd6', materialId: 'steel', post: 'grbl', stepdown: 1 },
        ), 'grbl', 'nesting')
        expect(cam.text, language).toContain(`${t('gcode_layer')}: ${t('man_contour')}`)

        if (language !== 'en') {
          const text = `${program.text}\n${laser.text}\n${cam.text}`
          for (const english of ['; material:', '; post:', 'tool change:', '; setup', '; layer', 'cut layer']) {
            expect(text, `${language}: ${english}`).not.toContain(english)
          }
        }
      }
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
