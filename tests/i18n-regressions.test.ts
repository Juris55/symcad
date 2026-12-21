import { describe, expect, it } from 'vitest'
import { mergedResources } from '../src/renderer/i18n'
import { commandResources } from '../src/renderer/i18n/commands'
import { sketchResources } from '../src/renderer/i18n/sketch'
import { advancedToolsResources } from '../src/renderer/i18n/advancedTools'
import { startResources } from '../src/renderer/i18n/start'
import { uiResources } from '../src/renderer/i18n/ui'
import { tutorialResources } from '../src/renderer/i18n/tutorial'
import { manufacturing18Resources } from '../src/renderer/i18n/manufacturing18'
import { manufacturing9Resources } from '../src/renderer/i18n/manufacturing9'
import { RELEASE_PAGE_NOTES_FALLBACK } from '../src/shared/update'
import firstTutorial from '../src/shared/tutorial/firstTutorial.json'
import type { SupportedLanguage } from '../src/renderer/i18n/resources'

const languages: SupportedLanguage[] = ['lv', 'ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']

describe('translation regressions', () => {
  it('uses the same Text on body term in Estonian command, title and help', () => {
    expect(commandResources.et.textOnBody).toBe('Tekst kehal')
    expect(uiResources.et.textonbody_title).toBe('Tekst kehal')
  })

  it('keeps the Latvian undo hint pointing at the Properties panel', () => {
    expect(startResources.lv.tutorial_step5).toContain('noņemt no Parametru paneļa')
    expect(startResources.lv.tutorial_step5).not.toContain('Properties panelī')
  })

  it('describes the freeform surface tool with the standardized terms', () => {
    expect(advancedToolsResources.et.adv_surf_help).toContain('Üleminekuga vormitud käepide')
    expect(advancedToolsResources.de.adv_surf_help).toContain('Freiform-Griffschale')
    expect(advancedToolsResources.lt.adv_surf_help).toContain('Perėjimu suformuota rankena')
    expect(advancedToolsResources.lv.adv_surf_help).toContain('Profilu savienojumā veidots rokturis')
  })

  it('keeps ribbon and sketch operation names aligned in every language', () => {
    expect(commandResources.lt.extrudeCut).toBe('Išstumti su išpjova')
    expect(sketchResources.lt.sk_op_extrude).toBe('Išstumti')
    expect(sketchResources.lt.sk_op_extrudeCut).toBe('Išstumti su išpjova')
    expect(sketchResources.lt.sk_op_revolve).toBe('Sukti')
    expect(sketchResources.lt.sk_op_revolveCut).toBe('Sukti su išpjova')
    expect(commandResources.lt.sweep).toBe('Braukimas')
    expect(sketchResources.lt.sk_op_sweep).toBe('Braukimas')
    expect(sketchResources.lt.sk_op_sweepCut).toBe('Braukimas su išpjova')
    expect(sketchResources.lt.sk_op_loft).toBe('Perėjimas')

    expect(sketchResources.ru.sk_op_sweep).toBe('Сдвиг')
    expect(sketchResources.ru.sk_op_loft).toBe('Лофт')
    expect(sketchResources.uk.sk_op_sweep).toBe('Зсув')
    expect(sketchResources.uk.sk_op_sweepCut).toBe('Зсув з вирізом')
    expect(commandResources.uk.sweepCut).toBe('Зсув з вирізом')
    expect(sketchResources.et.sk_op_extrude).toBe('Tõmba')
    expect(sketchResources.et.sk_op_revolve).toBe('Pöördepind')
    expect(sketchResources.et.sk_op_sweep).toBe('Lohistus')
    expect(sketchResources.kk.sk_op_sweep).toBe('Сүйреу')
    expect(sketchResources.kk.sk_op_sweepCut).toBe('Сүйреу арқылы кесу')
    expect(commandResources.kk.sweepCut).toBe('Сүйреу арқылы кесу')
    expect(sketchResources.kk.sk_op_loft).toBe('Лофт')
  })

  it('uses one nesting term per language in script examples and the manual', () => {
    expect(advancedToolsResources.lv.adv_script_example_4).toBe('Izklājums un izklāšana')
    expect(advancedToolsResources.lt.adv_script_example_4).toBe('Išklotinė ir išdėstymas')
    expect(advancedToolsResources.et.adv_script_example_4).toBe('Laiend ja paigutus')
    expect(advancedToolsResources.kk.adv_script_example_4).toBe('Жайма және орналастыру')

    expect(firstTutorial.kk.st_first_18).toContain('Орналастыру')
    expect(firstTutorial.kk.st_first_18).not.toContain('Гнездолау')
    expect(tutorialResources.kk.st_first_18).toBe(firstTutorial.kk.st_first_18)
    expect(tutorialResources.lv.st_first_18).toContain('Izklāšana')
    expect(tutorialResources.lt.st_first_18).toContain('Išdėstymas')
    expect(tutorialResources.et.st_first_18).toContain('Paigutus')
    expect(manufacturing18Resources.et.nest_gcode_done).toBe('Paigutuse G-kood on valmis')
    expect(manufacturing9Resources.et.part_post).toBe('Püstik')
  })

  it('does not reintroduce the old nesting words in the standard modules', () => {
    const lv = JSON.stringify([tutorialResources.lv, advancedToolsResources.lv, manufacturing18Resources.lv])
    const lt = JSON.stringify([tutorialResources.lt, advancedToolsResources.lt, manufacturing18Resources.lt])
    const et = JSON.stringify([tutorialResources.et, advancedToolsResources.et, manufacturing18Resources.et])
    const kk = JSON.stringify([tutorialResources.kk, advancedToolsResources.kk, manufacturing18Resources.kk])
    expect(lv).not.toMatch(/ligzdošan/i)
    expect(lt).not.toMatch(/lizdavim/i)
    expect(et).not.toMatch(/pesastam/i)
    expect(kk).not.toMatch(/гнездолау/i)
  })

  it('localizes the release-page fallback note in all eight languages', () => {
    const englishCatalog = mergedResources.en.translation as { ui: Record<string, string> }
    expect(RELEASE_PAGE_NOTES_FALLBACK).toBe(englishCatalog.ui.upd_notes_on_page)
    for (const language of languages) {
      const catalog = mergedResources[language].translation as { ui: Record<string, string> }
      expect(catalog.ui.upd_notes_on_page, language).toBeTruthy()
      if (language !== 'en') expect(catalog.ui.upd_notes_on_page, language).not.toBe(RELEASE_PAGE_NOTES_FALLBACK)
    }
  })
})
