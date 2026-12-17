import { describe, expect, it } from 'vitest'
import { hasSelfTestDetail, selfTestDetail, selfTestDetailKey } from '../src/renderer/i18n/selfTestDetails'

/** Every measured line of the Run-Tests panel must reach the chosen language. */
describe('Run-Tests detail translation', () => {
  it('keeps the numbers of the measured line', () => {
    const latin = 'tilpums 12 → 34 mm³'
    expect(selfTestDetailKey(latin)).toBe('tilpums {n} → {n} mm³')
    expect(selfTestDetail('en', latin)).toBe('volume 12 → 34 mm³')
    expect(selfTestDetail('de', latin)).toBe('Volumen 12 → 34 mm³')
    expect(selfTestDetail('lv', latin)).toBe(latin)
  })

  it('translates the groups of every step', () => {
    const samples = [
      '3 cilnes ar komandām',
      'garums tagad 75.00 mm',
      '5 galviņu veidi, visi atšķirīgi',
      '8 krāsas, visas derīgas',
      'atrastas 12 malas',
      'izklājuma garums 148.4 mm',
      'STL 84 baiti',
      'platums 120 mm saglabājās',
      '3 iestatījumi saglabājas',
      '8 valodas ar pilnu atslēgu sarakstu',
      'veco failu nolasa un pārceļ uz formātu 2',
    ]
    for (const sample of samples) {
      for (const language of ['ru', 'en', 'de', 'uk', 'lt', 'et', 'kk']) {
        expect(hasSelfTestDetail(sample), `${language}: ${sample}`).toBe(true)
        const shown = selfTestDetail(language, sample)
        const numbers = sample.match(/-?\d+(?:[.,]\d+)?/g) ?? []
        for (const number of numbers) expect(shown).toContain(number)
      }
    }
  })
})
