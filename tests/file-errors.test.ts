import { describe, expect, it } from 'vitest'
import { FileError, fileError, fileErrorMessage, fileErrorResources } from '../src/renderer/i18n/fileErrors'
import { parseMeshFile } from '../src/renderer/features/mesh/meshIo'
import { exportPlyText, parsePly } from '../src/renderer/features/mesh/ply'
import { export3mfBase64 } from '../src/renderer/features/mesh/threeMf'
import { exportStep, importStep } from '../src/renderer/features/exchange/step'
import { exportIges, importIges } from '../src/renderer/features/exchange/iges'
import { exportUrdf } from '../src/renderer/features/exchange/urdf'

// A binary STL header with a triangle count of zero.
const emptyStl = new Uint8Array(84)
const LANGS = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const
const KEYS = [
  'file_err_unsupported_type', 'file_err_only_formats', 'file_err_stl_no_triangles',
  'file_err_obj_no_triangles', 'file_err_gltf_no_triangles', 'file_err_3mf_no_triangles',
  'file_err_nothing_to_export', 'file_err_glb_no_data', 'file_err_no_solid_to_export',
  'file_err_step_no_data', 'file_err_step_no_geometry', 'file_err_iges_empty',
  'file_err_iges_no_params', 'file_err_iges_no_paths', 'file_err_empty_geometry',
  'file_err_empty_assembly', 'file_err_unsupported_sketch',
  'file_err_ply_incomplete', 'file_err_ply_big_endian', 'file_err_ply_no_vertices',
  'fea_err_no_geometry', 'fea_err_no_triangles', 'fea_err_invalid_input', 'fea_err_rejected', 'fea_err_voxelise',
]

function translateFor(language: (typeof LANGS)[number]) {
  const dict = fileErrorResources[language] as Record<string, string>
  return (key: string, options?: { defaultValue?: string }) => {
    if (key.startsWith('ui.')) key = key.slice(3)
    let text = dict[key] ?? options?.defaultValue ?? key
    if (options) {
      for (const [name, value] of Object.entries(options)) {
        if (name !== 'defaultValue') text = text.replace(`{{${name}}}`, String(value))
      }
    }
    return text
  }
}

describe('file error messages', () => {
  it('has every file error key in all 8 languages with the same placeholders', () => {
    for (const language of LANGS) {
      const dict = fileErrorResources[language] as Record<string, string>
      for (const key of KEYS) expect(dict[key], `${language}.${key}`).toBeTruthy()
      expect(Object.keys(dict).sort()).toEqual([...KEYS].sort())
    }
    const placeholder = (text: string) => [...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',')
    for (const key of KEYS) {
      const base = placeholder(fileErrorResources.en[key])
      for (const language of LANGS) expect(placeholder(fileErrorResources[language][key]), `${language}.${key}`).toBe(base)
    }
  })

  it('keeps English messages for thrown errors', () => {
    expect(() => parseMeshFile('empty.stl', emptyStl)).toThrow('The STL file contains no triangles.')
    expect(() => parseMeshFile('notes.txt', new Uint8Array())).toThrow('Only STL, OBJ, PLY, GLB, glTF and 3MF files can be imported.')
    expect(() => exportPlyText([])).toThrow('There is nothing to export.')
    expect(() => export3mfBase64([])).toThrow('The 3MF file contains no triangles.')
    expect(() => exportStep([])).toThrow('There is no solid geometry to export.')
    expect(() => exportIges([])).toThrow('There is no solid geometry to export.')
    expect(() => exportUrdf([])).toThrow('There is no solid geometry to export.')
    expect(() => importStep('not a step file')).toThrow('The STEP file has no DATA section.')
    expect(() => importIges('')).toThrow('The IGES file is empty or not an IGES file.')
    expect(() => parsePly(new TextEncoder().encode('ply\nformat ASCII'))).toThrow('The PLY header is incomplete.')
    expect(() => parsePly(new TextEncoder().encode('ply\nformat binary_big_endian 1.0\nend_header\n'))).toThrow('Big-endian PLY files are not supported.')
    expect(() => parsePly(new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 0\nproperty float x\nend_header\n'))).toThrow('The PLY file contains no vertices.')
  })

  it('throws FileError objects that carry the translation key', () => {
    expect(() => parseMeshFile('empty.stl', emptyStl)).toThrow(FileError)
    try {
      parseMeshFile('empty.stl', emptyStl)
    } catch (error) {
      expect(error).toBeInstanceOf(FileError)
      expect((error as FileError).key).toBe('file_err_stl_no_triangles')
    }
    // A plain error keeps its own text.
    expect(fileErrorMessage(new Error('plain'), translateFor('lv'))).toBe('plain')
  })

  it('shows localized messages in every language', () => {
    for (const language of LANGS) {
      const t = translateFor(language)
      const dict = fileErrorResources[language] as Record<string, string>
      try {
        parseMeshFile('empty.stl', emptyStl)
      } catch (error) {
        expect(fileErrorMessage(error, t)).toBe(dict.file_err_stl_no_triangles)
        if (language !== 'en') expect(fileErrorMessage(error, t)).not.toBe('The STL file contains no triangles.')
      }
      expect(fileErrorMessage(fileError('file_err_unsupported_type', { name: 'part.pdf' }), t))
        .toBe(dict.file_err_unsupported_type.replace('{{name}}', 'part.pdf'))
      expect(fileErrorMessage(fileError('file_err_no_solid_to_export'), t)).toBe(dict.file_err_no_solid_to_export)
    }
  })
})
