import { describe, expect, it } from 'vitest'
import { partResources } from '../src/renderer/i18n/parts'
import { solidResources } from '../src/renderer/i18n/solid'
import { sketchResources } from '../src/renderer/i18n/sketch'
import { commandResources } from '../src/renderer/i18n/commands'
import { tutorialResources } from '../src/renderer/i18n/tutorial'
import { uiResources } from '../src/renderer/i18n/ui'

/** Latvian must spell "šķautne/šķautņot" with š, in every panel and dialog. */
describe('Latvian spelling', () => {
  it('never writes ķautne with a plain s', () => {
    const dictionaries = [uiResources.lv, partResources.lv, solidResources.lv, sketchResources.lv, commandResources.lv, tutorialResources.lv]
    for (const dictionary of dictionaries) {
      for (const [key, value] of Object.entries(dictionary)) {
        if (typeof value !== 'string') continue
        expect(value, key).not.toMatch(/[Ss]ķaut/)
      }
    }
  })
})
