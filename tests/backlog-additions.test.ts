import { describe, expect, it } from 'vitest'
import { BoxGeometry, Mesh } from 'three'
import { exportStlBase64, fromBase64, toPrintOrientation } from '../src/renderer/features/mesh/meshIo'
import { export3mfBase64 } from '../src/renderer/features/mesh/threeMf'
import { explainAiError } from '../src/renderer/features/ai/errorHelp'
import { SCRIPT_EXAMPLES, runScript } from '../src/renderer/features/scripting/scripting'
import { autoConstrain, sketchDefinition } from '../src/renderer/features/sketch/constraints'
import { defaultPart, parseSymCadDocument, serializeSymCadDocument } from '../src/renderer/features/geometry/model'
import { readUpdateFeed } from '../src/main/updateFeed'
import type { SketchEntity } from '../src/renderer/features/sketch/types'

function maxCoordinate(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const triangles = view.getUint32(80, true)
  let max = 0
  for (let index = 0; index < triangles; index += 1) {
    const base = 84 + index * 50 + 12
    for (let vertex = 0; vertex < 3; vertex += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        max = Math.max(max, Math.abs(view.getFloat32(base + vertex * 12 + axis * 4, true)))
      }
    }
  }
  return max
}

describe('backlog additions', () => {
  it('explains AI errors in plain Latvian with steps', () => {
    const help = explainAiError('ai.httpError:401', 'lv')
    expect(help.title).toContain('API atslēga')
    expect(help.steps.length).toBeGreaterThanOrEqual(3)
    expect(explainAiError('ai.timeout', 'en').steps.length).toBeGreaterThan(1)
    expect(explainAiError('ai.httpError:503', 'lv').title).toContain('servera kļūda')
  })

  it('explains AI errors in all eight interface languages', () => {
    const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
    const english = explainAiError('ai.httpError:401', 'en')
    const seen = new Set([english.title])
    for (const language of languages) {
      for (const code of ['ai.noEndpoint', 'ai.httpError:401', 'ai.httpError:500', 'ai.timeout', 'ai.buildFailed', 'ai.csv']) {
        const help = explainAiError(code, language)
        expect(help.title.trim().length, `${language}:${code}`).toBeGreaterThan(2)
        expect(help.explanation.trim().length, `${language}:${code}`).toBeGreaterThan(10)
        expect(help.steps.length, `${language}:${code}`).toBeGreaterThanOrEqual(2)
      }
      const localized = explainAiError('ai.httpError:401', language)
      if (language !== 'en') {
        expect(localized.title, language).not.toBe(english.title)
        expect(localized.steps, language).not.toEqual(english.steps)
        seen.add(localized.title)
      }
    }
    expect(seen.size).toBe(languages.length)
  })

  it('runs every script library example without errors', () => {
    expect(SCRIPT_EXAMPLES.length).toBeGreaterThanOrEqual(4)
    for (const example of SCRIPT_EXAMPLES) {
      const result = runScript(example.code)
      expect(result.error, example.id).toBeUndefined()
      expect(result.meshes.length + result.files.length, example.id).toBeGreaterThan(0)
    }
  })

  it('recognises automatic sketch constraints and the definition state', () => {
    const line: SketchEntity = { id: 'l1', kind: 'line', a: { x: 0, y: 0 }, b: { x: 50, y: 0.4 } }
    const result = autoConstrain([line])
    expect(result.applied).toBeGreaterThanOrEqual(1)
    const fixed = result.entities[0]
    expect(fixed.kind).toBe('line')
    if (fixed.kind === 'line') expect(fixed.a.y).toBeCloseTo(fixed.b.y, 5)
    expect(sketchDefinition([line], []).status).toBe('under')
    expect(sketchDefinition([line], [{}, {}, {}]).status).toBe('fully')
    expect(sketchDefinition([line], [{}, {}, {}, {}, {}]).status).toBe('over')
    expect(sketchDefinition([], []).status).toBe('empty')
    // A second pass has nothing left to snap and must not report applied work.
    expect(autoConstrain(result.entities).applied).toBe(0)
  })

  it('scales STL export to the chosen unit', () => {
    const objects = [new Mesh(new BoxGeometry(10, 10, 10))]
    const mm = maxCoordinate(fromBase64(exportStlBase64(objects, 'xz', 'mm')))
    const cm = maxCoordinate(fromBase64(exportStlBase64(objects, 'xz', 'cm')))
    const inch = maxCoordinate(fromBase64(exportStlBase64(objects, 'xz', 'in')))
    expect(mm).toBeGreaterThan(100)
    expect(cm).toBeCloseTo(mm / 10, 1)
    expect(inch).toBeCloseTo(mm / 25.4, 1)
    expect(toPrintOrientation(objects, 'xy', 'm')).toBeTruthy()
  })

  it('writes a 3MF package with model XML and triangles', () => {
    const text = Buffer.from(export3mfBase64([new Mesh(new BoxGeometry(2, 2, 2))]), 'base64').toString('latin1')
    expect(text.startsWith('PK')).toBe(true)
    expect(text).toContain('[Content_Types].xml')
    expect(text).toContain('3D/3dmodel.model')
    expect(text).toContain('<model unit="millimeter"')
    expect(text).toContain('<triangle v1="0"')
  })

  it('stores document units and decimals in the saved file', () => {
    const saved = serializeSymCadDocument({
      name: 'Units', part: defaultPart, units: { measurementUnit: 'in', decimals: 3, angleDecimals: 2 },
    })
    const parsed = parseSymCadDocument(saved)
    expect(parsed.units).toEqual({ measurementUnit: 'in', decimals: 3, angleDecimals: 2 })
    const bad = parseSymCadDocument(JSON.stringify({ format: 'symcad', version: 1, name: 'Bad', part: defaultPart, units: { measurementUnit: 'km', decimals: 99 } }))
    expect(bad.units).toBeUndefined()
  })

  it('reads pre-releases when the beta update channel is selected', async () => {
    const fetch = async (url: string) => ({
      ok: true,
      status: 200,
      text: async () => '',
      json: async () => url.includes('/releases?')
        ? [
            { tag_name: 'v0.14.0-beta.2', prerelease: true, assets: [] },
            { tag_name: 'v0.13.0', prerelease: false, assets: [] },
          ]
        : { tag_name: 'v0.13.0', assets: [] },
    })
    const beta = await readUpdateFeed('github:owner/repo', { channel: 'beta', fetch, cacheFile: null })
    expect(beta.latest).toBe('0.14.0-beta.2')
    const stable = await readUpdateFeed('github:owner/repo', { channel: 'stable', fetch, cacheFile: null })
    expect(stable.latest).toBe('0.13.0')
  })
})
