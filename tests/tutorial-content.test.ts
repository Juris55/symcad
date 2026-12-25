import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  TUTORIAL_GALLERY, TUTORIAL_GROUPS, TUTORIAL_IMAGE_KEYS, TUTORIAL_TOPICS,
} from '../src/renderer/features/tutorial/topics'
import { tutorialResources } from '../src/renderer/i18n/tutorial'
import { STEP_KEYS } from '../src/renderer/features/tutorial/tutorialSteps'
import firstTutorial from '../src/shared/tutorial/firstTutorial.json'
import whatsNew1375 from '../src/shared/tutorial/whatsNew1375.json'
import whatsNew1376 from '../src/shared/tutorial/whatsNew1376.json'
import whatsNew1377 from '../src/shared/tutorial/whatsNew1377.json'
import new1376 from '../src/shared/tutorial/new1376.json'
import { partResources } from '../src/renderer/i18n/parts'

const languages = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('illustrated manual', () => {
  it('has 120 topics in eleven groups, each with a gallery', () => {
    expect(TUTORIAL_TOPICS).toHaveLength(120)
    expect(TUTORIAL_GROUPS).toHaveLength(11)
    for (const topic of TUTORIAL_TOPICS) {
      expect(TUTORIAL_GALLERY[topic.id]?.length, topic.id).toBeGreaterThan(0)
    }
  })

  it('shows a unique, duplicate-free picture set for every topic', () => {
    const seen = new Set<string>()
    for (const topic of TUTORIAL_TOPICS) {
      const gallery = TUTORIAL_GALLERY[topic.id]
      expect(new Set(gallery).size, topic.id).toBe(gallery.length)
      const signature = gallery.join('|')
      expect(seen.has(signature), topic.id).toBe(false)
      seen.add(signature)
    }
    // The new workflow chapters have their own captures.
    for (const id of ['box-lid', 'box-from-sketches', 'universal-handle', 'curved-bodies', 'sheet-holes', 'hole-placement', 'hole-thread', 'sketch-corners', 'sketch-pattern', 'many-holes']) {
      const topic = TUTORIAL_TOPICS.find((entry) => entry.id === id)
      expect(topic, id).toBeTruthy()
      expect(topic!.detailKey, id).toBeTruthy()
      expect(TUTORIAL_GALLERY[id].length, id).toBeGreaterThanOrEqual(2)
    }
  })

  it('keeps the shared first-tutorial source in sync in all eight languages', () => {
    const keys = [
      's_first', 's_reference', 'detail_reference', 'detail_whats_new',
      ...Array.from({ length: 7 }, (_, index) => `st_ref_${index + 1}`),
      ...Array.from({ length: 43 }, (_, index) => `st_first_${index + 1}`),
    ].sort()
    for (const language of languages) {
      const shared = (firstTutorial as Record<string, Record<string, string>>)[language]
      expect(Object.keys(shared).sort(), language).toEqual(keys)
      for (const key of keys) {
        expect(shared[key].trim().length, `${language}.${key}`).toBeGreaterThan(3)
        expect(tutorialResources[language][key], `${language}.${key}`).toBe(shared[key])
      }
    }
    expect(STEP_KEYS.first, 'first steps').toHaveLength(43)
  })

  it('has the shared 24-step 0.13.75 chapter in all eight languages', () => {
    const expected = ['t_whats_new', 's_whatsNew', 'detail_whats_new_01375', ...Array.from({ length: 24 }, (_, i) => `st_whats_${i + 1}`)].sort()
    for (const language of languages) {
      const shared = (whatsNew1375 as Record<string, Record<string, string>>)[language]
      expect(Object.keys(shared).sort(), language).toEqual(expected)
      for (const key of expected) {
        expect(shared[key].trim().length, `${language}.${key}`).toBeGreaterThan(3)
        expect(tutorialResources[language][key], `${language}.${key}`).toBe(shared[key])
      }
    }
    expect(STEP_KEYS.whatsNew, 'whats-new steps').toHaveLength(24)
  })

  it('has the shared 16-step 0.13.76 chapter in all eight languages with localized pictures', () => {
    const expected = ['t_whats_new_01376', 's_whatsNew_01376', 'detail_whats_new_01376', ...Array.from({ length: 16 }, (_, i) => `st_pro_${i + 1}`)].sort()
    for (const language of languages) {
      const shared = (whatsNew1376 as Record<string, Record<string, string>>)[language]
      expect(Object.keys(shared).sort(), language).toEqual(expected)
      for (const key of expected) {
        expect(shared[key].trim().length, `${language}.${key}`).toBeGreaterThan(3)
        expect(tutorialResources[language][key], `${language}.${key}`).toBe(shared[key])
      }
    }
    expect(STEP_KEYS.whatsNew1376, 'whats-new-01376 steps').toHaveLength(16)
    const topic = TUTORIAL_TOPICS.find((entry) => entry.id === 'whats-new-01376')
    expect(topic?.kind).toBe('whatsNew1376')
    expect(topic?.detailKey).toBe('detail_whats_new_01376')
    expect(TUTORIAL_GALLERY['whats-new-01376']).toHaveLength(10)
    expect(TUTORIAL_GALLERY['first-steps']).toHaveLength(30)
    for (const key of ['pro-measure.png', 'pro-parameters.png', 'pro-views.png', 'pro-shortcuts.png', 'pro-settings-view.png', 'pro-profiles.png', 'pro-materials.png', 'pro-docprops.png', 'pro-equation.png', 'pro-autotrace.png']) {
      expect(TUTORIAL_IMAGE_KEYS[key], key).toBe(key.replace(/\.png$/, ''))
      expect(TUTORIAL_GALLERY['whats-new-01376'], key).toContain(key)
      expect(TUTORIAL_GALLERY['first-steps'], key).toContain(key)
    }
  })

  it('has the shared 9-step 0.13.77 chapter in all eight languages with localized pictures', () => {
    const expected = ['t_whats_new_01377', 's_whatsNew_01377', 'detail_whats_new_01377', ...Array.from({ length: 9 }, (_, i) => `st_v77_${i + 1}`)].sort()
    for (const language of languages) {
      const shared = (whatsNew1377 as Record<string, Record<string, string>>)[language]
      expect(Object.keys(shared).sort(), language).toEqual(expected)
      for (const key of expected) {
        expect(shared[key].trim().length, `${language}.${key}`).toBeGreaterThan(3)
        expect(tutorialResources[language][key], `${language}.${key}`).toBe(shared[key])
      }
    }
    expect(STEP_KEYS.whatsNew1377, 'whats-new-01377 steps').toHaveLength(9)
    const topic = TUTORIAL_TOPICS.find((entry) => entry.id === 'whats-new-01377')
    expect(topic?.kind).toBe('whatsNew1377')
    expect(topic?.detailKey).toBe('detail_whats_new_01377')
    expect(TUTORIAL_GALLERY['whats-new-01377']).toHaveLength(6)
    for (const key of ['v77-assembly-tree.png', 'v77-model-download.png', 'v77-fea.png', 'v77-mesh.png', 'v77-autotrace-ocr.png', 'v77-browser.png']) {
      expect(TUTORIAL_IMAGE_KEYS[key], key).toBe(key.replace(/\.png$/, ''))
      expect(TUTORIAL_GALLERY['whats-new-01377'], key).toContain(key)
    }
    // AutoTrace OCR reads labels but does not change the scale; 1:1 is manual.
    const ocr = {
      en: { noChange: 'not change', manual: /manual/i, cal: 'Calibration', known: 'Known (mm)' },
      lv: { noChange: 'nemaina', manual: /manuāl/i, cal: 'Kalibrēšana', known: 'Zināmais (mm)' },
      ru: { noChange: 'не мен', manual: /ручн/i, cal: 'Калибровка', known: 'Известный (мм)' },
      de: { noChange: 'ändert', manual: /manuell/i, cal: 'Kalibrierung', known: 'Bekannt (mm)' },
      uk: { noChange: 'не змін', manual: /ручн/i, cal: 'Калібрування', known: 'Відомий (мм)' },
      lt: { noChange: 'nekeičia', manual: /rank/i, cal: 'Kalibravimas', known: 'Žinomas (mm)' },
      et: { noChange: 'ei muuda', manual: /käsitsi/i, cal: 'Kalibreerimine', known: 'Teadaolev (mm)' },
      kk: { noChange: 'өзгертпейді', manual: /қолмен/i, cal: 'Калибрлеу', known: 'Белгілі (мм)' },
    }
    for (const language of languages) {
      const shared = (whatsNew1377 as Record<string, Record<string, string>>)[language]
      const markers = ocr[language]
      for (const key of ['s_whatsNew_01377', 'detail_whats_new_01377', 'st_v77_5']) {
        expect(shared[key], `${language}.${key} 1:1`).toContain('1:1')
        expect(shared[key], `${language}.${key} manual`).toMatch(markers.manual)
      }
      for (const key of ['detail_whats_new_01377', 'st_v77_5']) {
        expect(shared[key], `${language}.${key} no scale change`).toContain(markers.noChange)
      }
      expect(shared.st_v77_5, `${language}.st_v77_5 calibration`).toContain(markers.cal)
      expect(shared.st_v77_5, `${language}.st_v77_5 known size`).toContain(markers.known)
    }
  })

  it('has the shared 6-step new-tools 0.13.76 chapter in all eight languages with localized pictures', () => {
    const expected = ['t_new_1376', 's_new_1376', 'detail_new_01376', ...Array.from({ length: 6 }, (_, i) => `st_new_${i + 1}`)].sort()
    for (const language of languages) {
      const shared = (new1376 as Record<string, Record<string, string>>)[language]
      expect(Object.keys(shared).sort(), language).toEqual(expected)
      for (const key of expected) {
        expect(shared[key].trim().length, `${language}.${key}`).toBeGreaterThan(3)
        expect(tutorialResources[language][key], `${language}.${key}`).toBe(shared[key])
      }
    }
    expect(STEP_KEYS.new1376, 'new-01376 steps').toHaveLength(6)
    const topic = TUTORIAL_TOPICS.find((entry) => entry.id === 'new-01376')
    expect(topic?.kind).toBe('new1376')
    expect(topic?.detailKey).toBe('detail_new_01376')
    expect(TUTORIAL_GALLERY['new-01376']).toHaveLength(6)
    for (const key of ['new-rib.png', 'new-pipe.png', 'new-inspect.png', 'new-urdf.png', 'new-construction.png', 'new-edge-preview.png']) {
      expect(TUTORIAL_IMAGE_KEYS[key], key).toBe(key.replace(/\.png$/, ''))
      expect(TUTORIAL_GALLERY['new-01376'], key).toContain(key)
      expect(TUTORIAL_GALLERY['first-steps'], key).toContain(key)
    }
  })

  it('has a non-empty translated step list for every topic in all eight languages', () => {
    for (const topic of TUTORIAL_TOPICS) {
      const keys = STEP_KEYS[topic.kind]
      expect(keys.length, topic.id).toBeGreaterThan(0)
      for (const language of languages) {
        const dictionary = tutorialResources[language] as Record<string, string>
        for (const key of keys) {
          const value = dictionary[key]
          const label = `${language}/${topic.id}/${key}`
          expect(typeof value, label).toBe('string')
          expect(value.trim().length, label).toBeGreaterThan(4)
          expect(value, label).not.toMatch(/^(?:tutorial\.)?st_[a-z0-9_]+$/i)
          expect(value, label).not.toMatch(/\b(?:undefined|NaN|null)\b/)
          const placeholders = [...value.matchAll(/\{\{([^}]+)\}\}/g)].map((match) => match[1])
          expect(placeholders.every((name) => name === 'command' || name === 'tab'), label).toBe(true)
        }
      }
    }
  })

  it('has the long-form insight paragraph in all eight languages', () => {
    for (const language of languages) {
      const dictionary = tutorialResources[language]
      expect(dictionary.good_to_know.length, language).toBeGreaterThan(3)
      expect(dictionary.good_to_know, language).not.toContain('?')
      expect(dictionary.zoom_hint.length, language).toBeGreaterThan(3)
      expect(dictionary.zoom_hint, language).not.toContain('?')
      const details = Object.keys(dictionary).filter((key) => key.startsWith('detail_'))
      expect(details.length, language).toBe(94)
      for (const key of details) expect(dictionary[key].length, `${language}.${key}`).toBeGreaterThan(60)
    }
  })

  it('has intact library badges and feature-tree labels', () => {
    const keys = ['ft_badge', 'ft_cylinder', 'ft_grooves', 'ft_gear_base', 'p_gear_type', 'p_start_y', 'ft_convert', 'ft_converted', 'ft_convert_unsupported'] as const
    for (const language of languages) {
      for (const key of keys) {
        expect(partResources[language][key], `${language}.${key}`).not.toContain('?')
      }
    }
  })

  it('has a localized screenshot for every gallery image and language', () => {
    const keys = new Set(
      Object.values(TUTORIAL_GALLERY).flat().map((key) => TUTORIAL_IMAGE_KEYS[key]),
    )
    for (const language of languages) {
      for (const key of keys) {
        // box.png intentionally reuses the workspace screen; every other key
        // has its own localized capture.
        const file = join(process.cwd(), 'assets', 'tutorial', `loc-${language}-${key}.png`)
        expect(existsSync(file), file).toBe(true)
      }
    }
  })
})
