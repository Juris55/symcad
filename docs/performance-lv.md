# Ātrums: ko es izmērīju

Mērījums ar `node scripts/e2e/startup-timing.mjs 5 <ports>`: cik ilgi paiet no
`electron.exe` palaišanas līdz brīdim, kad darbvieta ir redzama.

| Brīdis | Laiks |
| --- | --- |
| Electron gatavs (`app ready`) | ~200 ms |
| Logs izveidots | ~340 ms |
| Renderer ielādēts | ~1 000 ms |
| Darbvieta redzama | ~2 000 ms |

Pirms izmaiņām: mediāna **2 001 ms** (5 palaišanas).
Pēc izmaiņām: mediāna **2 001 ms** (5 palaišanas).

## Kas tika izdarīts

- TutorialCenter, AdvancedToolsDialog un ManufacturingDialog tagad ielādējas
  tikai pirmajā atvēršanā (`React.lazy`). Renderera sākuma fails saruka no
  4,6 MB uz 4,0 MB.
- Pārbaudes skripts: `scripts/e2e/startup-timing.mjs`.

## Kāpēc 2–3× ātrums netika sasniegts

Sākuma laiks nav tikai JavaScript. Apmēram 340 ms aizņem Electron process un
loga izveide, vēl apmēram 650 ms — lapas ielāde. Tikai atlikušie ~1 000 ms ir
React pirmā renderēšana (trīsstūru skats, panelis, ikonas). Pat ja šo daļu
saīsinātu uz pusi, kopējais laiks samazinātos tikai par ~25 %.

Lai iegūtu 2–3×, būtu jāmaina arhitektūra: jārāda tukšs logs uzreiz un
jāielādē trīsstūru skats pēc pirmās uzzīmēšanas, kā arī jāsamazina i18n
vārdnīcu apjoms sākumā. Tas ir atsevišķs darbs ar saviem riskiem.
