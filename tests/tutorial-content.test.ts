import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  TUTORIAL_GALLERY, TUTORIAL_GROUPS, TUTORIAL_IMAGE_KEYS, TUTORIAL_TOPICS,
} from '../src/renderer/features/tutorial/topics'
import { tutorialResources } from '../src/renderer/i18n/tutorial'
import { partResources } from '../src/renderer/i18n/parts'

const languages = ['en', 'lv', 'ru', 'de', 'uk', 'lt', 'et', 'kk'] as const

describe('illustrated manual', () => {
  it('has 114 topics in eleven groups, each with a gallery', () => {
    expect(TUTORIAL_TOPICS).toHaveLength(114)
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
    for (const id of ['box-lid', 'curved-bodies', 'sheet-holes', 'hole-placement', 'hole-thread', 'sketch-corners', 'sketch-pattern', 'many-holes']) {
      const topic = TUTORIAL_TOPICS.find((entry) => entry.id === id)
      expect(topic, id).toBeTruthy()
      expect(topic!.detailKey, id).toBeTruthy()
      expect(TUTORIAL_GALLERY[id].length, id).toBeGreaterThanOrEqual(2)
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
      expect(details.length, language).toBe(85)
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


