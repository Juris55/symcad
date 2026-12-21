// Checks that the live website First tutorial (43 steps), the 0.13.75 chapter
// (24 steps), the 0.13.76 chapter (16 steps) and the new-tools chapter (6 steps)
// match the shared sources in this app, in all 8 languages.
//
//   node scripts/e2e/verify-tutorial-parity.mjs
import fs from 'node:fs'
import path from 'node:path'
import { root } from './lib.mjs'

const ORIGIN = process.env.SYMCAD_ORIGIN || 'https://symcad.id.lv'
const LANGS = ['lv', 'en', 'ru', 'de', 'uk', 'lt', 'et', 'kk']
const shared = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/tutorial/firstTutorial.json'), 'utf8'))
const whatsNew = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/tutorial/whatsNew1375.json'), 'utf8'))
const whatsNew1376 = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/tutorial/whatsNew1376.json'), 'utf8'))
const new1376 = JSON.parse(fs.readFileSync(path.join(root, 'src/shared/tutorial/new1376.json'), 'utf8'))
const decode = (text) => text
  .replace(/<[^>]+>/g, '')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#x27;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/\s+/g, ' ').trim()

let failed = 0
for (const lang of LANGS) {
  const response = await fetch(`${ORIGIN}/${lang}/tutorial/first-steps`)
  const html = await response.text()
  const page = html.match(/<ol class="steps-list">([\s\S]*?)<\/ol>/)?.[1] ?? ''
  const liveSteps = [...page.matchAll(/<li[\s\S]*?<p>([\s\S]*?)<\/p><\/li>/g)].map((match) => decode(match[1]))
  const expectedSteps = Array.from({ length: 43 }, (_, index) => shared[lang]?.[`st_first_${index + 1}`] ?? '')
  const stepDiff = expectedSteps.findIndex((step, index) => !step || step !== liveSteps[index])
  const ok = response.status === 200 && liveSteps.length === 43 && stepDiff === -1
  console.log(`${ok ? 'PASS' : 'FAIL'} ${lang}: status=${response.status} steps=${liveSteps.length}/43 textParity=${stepDiff === -1 ? 'yes' : `diff at ${stepDiff + 1}`}`)
  if (stepDiff !== -1) console.log(`  source: ${expectedSteps[stepDiff]}\n  web: ${liveSteps[stepDiff]}`)
  if (!ok) failed++
}

// The dedicated 0.13.75 chapter is published from the same shared source.
for (const lang of LANGS) {
  const response = await fetch(`${ORIGIN}/${lang}/tutorial/whats-new`)
  const html = await response.text()
  const page = html.match(/<ol class="steps-list">([\s\S]*?)<\/ol>/)?.[1] ?? ''
  const liveSteps = [...page.matchAll(/<li[\s\S]*?<p>([\s\S]*?)<\/p><\/li>/g)].map((match) => decode(match[1]))
  const expectedSteps = Array.from({ length: 24 }, (_, index) => whatsNew[lang]?.[`st_whats_${index + 1}`] ?? '')
  const stepDiff = expectedSteps.findIndex((step, index) => !step || step !== liveSteps[index])
  const imageUrls = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((match) => match[1])
    .filter((url) => url.startsWith('/uploads/tutorial') || url.startsWith('/assets/tutorial/'))
  const imageResponses = await Promise.all(imageUrls.map((url) => fetch(new URL(url, ORIGIN), { method: 'HEAD' })))
  const imagesOk = imageResponses.every((answer) => answer.ok)
  const topicCard = (await (await fetch(`${ORIGIN}/${lang}/tutorial`)).text()).includes(`/${lang}/tutorial/whats-new`)
  const ok = response.status === 200 && liveSteps.length === 24 && stepDiff === -1 && imagesOk && topicCard
  console.log(`${ok ? 'PASS' : 'FAIL'} ${lang}: what's-new status=${response.status} steps=${liveSteps.length}/24 textParity=${stepDiff === -1 ? 'yes' : `diff at ${stepDiff + 1}`} images=${imageUrls.length} loaded=${imagesOk} card=${topicCard}`)
  if (stepDiff !== -1) console.log(`  source: ${expectedSteps[stepDiff]}\n  web: ${liveSteps[stepDiff]}`)
  if (!ok) failed++
}

// The dedicated 0.13.76 chapter is published from the same shared source.
for (const lang of LANGS) {
  const response = await fetch(`${ORIGIN}/${lang}/tutorial/whats-new-01376`)
  const html = await response.text()
  const page = html.match(/<ol class="steps-list">([\s\S]*?)<\/ol>/)?.[1] ?? ''
  const liveSteps = [...page.matchAll(/<li[\s\S]*?<p>([\s\S]*?)<\/p><\/li>/g)].map((match) => decode(match[1]))
  const expectedSteps = Array.from({ length: 16 }, (_, index) => whatsNew1376[lang]?.[`st_pro_${index + 1}`] ?? '')
  const stepDiff = expectedSteps.findIndex((step, index) => !step || step !== liveSteps[index])
  const imageUrls = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((match) => match[1])
    .filter((url) => url.startsWith('/uploads/tutorial') || url.startsWith('/assets/tutorial/'))
  const imageResponses = await Promise.all(imageUrls.map((url) => fetch(new URL(url, ORIGIN), { method: 'HEAD' })))
  const imagesOk = imageResponses.every((answer) => answer.ok)
  const topicCard = (await (await fetch(`${ORIGIN}/${lang}/tutorial`)).text()).includes(`/${lang}/tutorial/whats-new-01376`)
  const ok = response.status === 200 && liveSteps.length === 16 && stepDiff === -1 && imageUrls.length === 10 && imagesOk && topicCard
  console.log(`${ok ? 'PASS' : 'FAIL'} ${lang}: what's-new-01376 status=${response.status} steps=${liveSteps.length}/16 textParity=${stepDiff === -1 ? 'yes' : `diff at ${stepDiff + 1}`} images=${imageUrls.length} loaded=${imagesOk} card=${topicCard}`)
  if (stepDiff !== -1) console.log(`  source: ${expectedSteps[stepDiff]}\n  web: ${liveSteps[stepDiff]}`)
  if (!ok) failed++
}

// The new-tools 0.13.76 chapter is published from the same shared source.
for (const lang of LANGS) {
  const response = await fetch(`${ORIGIN}/${lang}/tutorial/new-01376`)
  const html = await response.text()
  const page = html.match(/<ol class="steps-list">([\s\S]*?)<\/ol>/)?.[1] ?? ''
  const liveSteps = [...page.matchAll(/<li[\s\S]*?<p>([\s\S]*?)<\/p><\/li>/g)].map((match) => decode(match[1]))
  const expectedSteps = Array.from({ length: 6 }, (_, index) => new1376[lang]?.[`st_new_${index + 1}`] ?? '')
  const stepDiff = expectedSteps.findIndex((step, index) => !step || step !== liveSteps[index])
  const imageUrls = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map((match) => match[1])
    .filter((url) => url.startsWith('/uploads/tutorial') || url.startsWith('/assets/tutorial/'))
  const imageResponses = await Promise.all(imageUrls.map((url) => fetch(new URL(url, ORIGIN), { method: 'HEAD' })))
  const imagesOk = imageResponses.every((answer) => answer.ok)
  const topicCard = (await (await fetch(`${ORIGIN}/${lang}/tutorial`)).text()).includes(`/${lang}/tutorial/new-01376`)
  const ok = response.status === 200 && liveSteps.length === 6 && stepDiff === -1 && imageUrls.length === 6 && imagesOk && topicCard
  console.log(`${ok ? 'PASS' : 'FAIL'} ${lang}: new-01376 status=${response.status} steps=${liveSteps.length}/6 textParity=${stepDiff === -1 ? 'yes' : `diff at ${stepDiff + 1}`} images=${imageUrls.length} loaded=${imagesOk} card=${topicCard}`)
  if (stepDiff !== -1) console.log(`  source: ${expectedSteps[stepDiff]}\n  web: ${liveSteps[stepDiff]}`)
  if (!ok) failed++
}
console.log(failed ? `${failed} FAILED` : 'ALL PASS')
process.exit(failed ? 1 : 0)
