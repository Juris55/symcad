import { describe, expect, it } from 'vitest'
import { ASSEMBLY_KITS, assemblyKitById, type AssemblyKitPart } from '../src/renderer/features/assembly/kits'
import { buildGeneratedPart } from '../src/renderer/features/geometry/standardParts'
import { mergedResources } from '../src/renderer/i18n'

const LANGUAGES = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

const EXPECTED_PARTS: Record<string, number> = {
  boxLid: 2,
  boxScrews: 4,
  bracketScrews: 5,
  boltNut: 2,
  boltWasherNut: 4,
  gearPair: 2,
  pulleyShaft: 2,
  table: 5,
  shelf: 7,
  microphone: 5,
  tripod: 11,
  universalHandle: 3,
}

function geometryOf(part: AssemblyKitPart) {
  if (part.spec) return buildGeneratedPart(part.spec.kind, part.spec.params, part.spec.meta ?? {})
  if (part.geometry) return part.geometry
  throw new Error('part has no geometry or spec')
}

describe('assembly kits', () => {
  it('offers the expected ready-made assemblies with all parameters defaulted', () => {
    expect(ASSEMBLY_KITS.map((kit) => kit.id).sort()).toEqual(Object.keys(EXPECTED_PARTS).sort())
    for (const kit of ASSEMBLY_KITS) {
      for (const param of kit.params) {
        const value = kit.defaults[param.key]
        expect(value, `${kit.id}.${param.key}`).toBeTypeOf('number')
        expect(value, `${kit.id}.${param.key}`).toBeGreaterThanOrEqual(param.min)
        expect(value, `${kit.id}.${param.key}`).toBeLessThanOrEqual(param.max)
      }
    }
  })

  it('builds every kit into the right number of valid, non-overlapping components', () => {
    for (const kit of ASSEMBLY_KITS) {
      const parts = kit.build(kit.defaults)
      expect(parts.length, kit.id).toBe(EXPECTED_PARTS[kit.id])
      const placements = new Set<string>()
      for (const part of parts) {
        const geometry = geometryOf(part)
        expect(geometry.getAttribute('position')?.count ?? 0, `${kit.id}:${part.labelKey}`).toBeGreaterThan(0)
        expect(part.offset.every((value) => Number.isFinite(value)), `${kit.id}:${part.labelKey}`).toBe(true)
        placements.add(part.offset.map((value) => value.toFixed(2)).join(','))
      }
      expect(placements.size, `${kit.id} unique placements`).toBe(parts.length)
    }
  })

  it('keeps every kit component parametric or explicitly geometric', () => {
    for (const kit of ASSEMBLY_KITS) {
      for (const part of kit.build(kit.defaults)) {
        expect(Boolean(part.spec || part.geometry), `${kit.id}:${part.labelKey}`).toBe(true)
      }
    }
  })

  it('spaces the gear pair by the module centre distance and phases the second gear', () => {
    const kit = assemblyKitById('gearPair')!
    const [gearA, gearB] = kit.build({ teethA: 20, teethB: 24, module: 2, thickness: 8, bore: 8 })
    expect(gearB.offset[0] - gearA.offset[0]).toBeCloseTo((2 * (20 + 24)) / 2, 5)
    expect(gearB.rotation?.[1]).toBeCloseTo(180 / 24, 5)
    expect(gearA.labelKey).not.toBe(gearB.labelKey)
  })

  it('translates every kit, parameter, part and message in all eight languages', () => {
    const keys = new Set<string>([
      'asm_title', 'asm_subtitle', 'asm_categories', 'asm_params', 'asm_parts',
      'asm_options', 'asm_replace_scene', 'asm_replace_help', 'asm_create', 'asm_cancel',
      'asm_created_toast', 'asm_open', 'asm_count', 'asm_hint',
    ])
    for (const kit of ASSEMBLY_KITS) {
      keys.add(kit.labelKey.replace(/^ui\./, ''))
      keys.add(kit.noteKey.replace(/^ui\./, ''))
      keys.add(kit.categoryKey.replace(/^ui\./, ''))
      for (const param of kit.params) {
        if (param.labelKey.startsWith('ui.')) keys.add(param.labelKey.slice(3))
      }
      for (const part of kit.build(kit.defaults)) keys.add(part.labelKey.replace(/^ui\./, ''))
    }
    for (const language of LANGUAGES) {
      const ui = mergedResources[language].translation.ui as unknown as Record<string, string>
      for (const key of keys) {
        expect(ui[key]?.trim(), `${language}:ui.${key}`).toBeTruthy()
      }
      for (const [placeKey, placeholders] of [
        ['asm_created_toast', ['name', 'count']],
        ['asm_count', ['count']],
      ] as const) {
        for (const placeholder of placeholders) {
          expect(ui[placeKey], `${language}:${placeKey}`).toContain(`{{${placeholder}}}`)
        }
      }
    }
  })
})
