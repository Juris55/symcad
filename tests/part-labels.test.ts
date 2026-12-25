import { describe, expect, it } from 'vitest'
import { buildFurnitureProject } from '../src/renderer/features/manufacturing/furnitureProjects'
import { labelPrintHtml, labelSheetHtml, type LabelTexts } from '../src/renderer/features/manufacturing/partLabels'
import i18n from '../src/renderer/i18n'
import { APP_VERSION } from '../src/renderer/utils/appVersion'

const texts: LabelTexts = {
  projectTitle: 'Skapis', part: 'Detaļa', size: 'Izmērs', material: 'Materiāls',
  edgeBanding: 'ABS maliņas', holes: 'Urbumi', milling: 'Frezējumi',
  qrHint: 'Noskenē QR', quantity: 'Skaits', abs: 'ABS',
  edges: { front: 'Priekša', back: 'Aizmugure', left: 'Kreisā', right: 'Labā' },
}

describe('label printing', () => {
  it('prints one label on a page the size the shop set', async () => {
    const part = buildFurnitureProject('cabinet').parts[0]
    const html = await labelPrintHtml(part, 'Kreisais sāns', texts, { width: 70, height: 40, showEdges: true, showQr: true })
    expect(html).toContain('@page { size: 70mm 40mm; margin: 0; }')
    expect(html).toContain(part.code)
    expect(html).toContain('--label-w:70mm')
    expect(html).toContain('--label-h:40mm')
    expect(html).toContain('<svg')
  })

  it('omits the QR block when the shop turns it off', async () => {
    const part = buildFurnitureProject('cabinet').parts[0]
    const html = await labelPrintHtml(part, 'Kreisais sāns', texts, { width: 90, height: 55, showEdges: true, showQr: false })
    expect(html).not.toContain('class="qr"')
    expect(html).toContain('@page { size: 90mm 55mm; margin: 0; }')
  })

  it('uses the interface language and current version in the printed page', async () => {
    const project = buildFurnitureProject('cabinet')
    const part = project.parts[0]
    await i18n.changeLanguage('de')
    try {
      const single = await labelPrintHtml(part, 'Linke Seite', texts)
      const sheet = await labelSheetHtml(project, { [part.code]: 'Linke Seite' }, texts)
      expect(single).toContain('<html lang="de">')
      expect(sheet).toContain('<html lang="de">')
      expect(single).toContain(`SymCad ${APP_VERSION}`)
      expect(sheet).toContain(`SymCad ${APP_VERSION}`)
    } finally {
      await i18n.changeLanguage('en')
    }
  })
})
