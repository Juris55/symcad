import { BoxGeometry } from 'three'
import { describe, expect, it } from 'vitest'
import { exportUrdf } from '../src/renderer/features/exchange/urdf'
import { advancedCommandResources } from '../src/renderer/i18n/advancedCommands'
import { advancedCoreResources } from '../src/renderer/i18n/advancedCore'

const languages = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('URDF assembly export', () => {
  it('writes one link and one fixed joint per visible body in metres', () => {
    const text = exportUrdf([
      {
        name: 'Base Plate',
        geometry: new BoxGeometry(20, 10, 30),
        position: [100, 50, 0],
        rotation: [0, 0, 90],
      },
      { name: 'Hidden', geometry: new BoxGeometry(5, 5, 5), visible: false },
    ], { name: 'My Assembly', density: 1_000_000 })

    expect(text).toContain('<robot name="My Assembly">')
    expect(text).toContain('<link name="base_link"/>')
    expect(text).toContain('<link name="Base_Plate">')
    expect(text).not.toContain('Hidden')
    expect(text).toContain('<joint name="Base_Plate_joint" type="fixed">')
    expect(text).toContain('<parent link="base_link"/>')
    expect(text).toContain('<child link="Base_Plate"/>')
    expect(text).toContain('<origin xyz="0.1 0.05 0" rpy="0 0 1.570796"/>')
    expect(text).toContain('<geometry><box size="0.02 0.01 0.03"/></geometry>')
    expect(text).toContain('<mass value="6"/>')
    expect(text).toContain('<inertia ixx="0.0005" ixy="0" ixz="0" iyy="0.00065" iyz="0" izz="0.00025"/>')
    expect(text.match(/<link /g)?.length).toBe(2)
    expect(text.match(/<joint /g)?.length).toBe(1)
  })

  it('keeps link names unique, valid and XML-safe', () => {
    const text = exportUrdf([
      { name: 'A & B', geometry: new BoxGeometry(10, 10, 10) },
      { name: 'A & B', geometry: new BoxGeometry(10, 10, 10) },
      { name: '2nd part', geometry: new BoxGeometry(10, 10, 10) },
      { name: '', geometry: new BoxGeometry(10, 10, 10) },
    ])

    expect(text).toContain('<link name="A___B">')
    expect(text).toContain('<link name="A___B_2">')
    expect(text).toContain('<link name="part_2nd_part">')
    expect(text).toContain('<link name="body">')
    expect(text).not.toContain('A & B')
    const names = [...text.matchAll(/<link name="([^"]+)"/g)].map((match) => match[1])
    expect(new Set(names).size).toBe(names.length)
  })

  it('fails when there is nothing to export', () => {
    expect(() => exportUrdf([])).toThrow(/no solid geometry/i)
    expect(() => exportUrdf([{ name: 'Hidden', geometry: new BoxGeometry(1, 1, 1), visible: false }])).toThrow(/no solid geometry/i)
  })

  it('has the URDF command and dialog text in all eight languages', () => {
    for (const language of languages) {
      expect(advancedCommandResources[language].exportUrdf?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_export_urdf?.trim().length, language).toBeGreaterThan(1)
      expect(advancedCoreResources[language].adv_export_urdf_note?.trim().length, language).toBeGreaterThan(10)
    }
    expect(advancedCoreResources.lv.adv_export_urdf).toBe('Eksportēt URDF')
    expect(advancedCoreResources.en.adv_export_urdf).toBe('Export URDF')
  })
})
