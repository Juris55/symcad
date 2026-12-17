# Indeksēšana — ko izlaboja 2026-12-10

Avots: Google Search Console → Lapu indeksēšana → „Visas zināmās lapas” (952 URL sitemapā).

## Kas tika labots `server.js`

1. **HTTP → HTTPS.** Ja nginx pārsūta `X-Forwarded-Proto: http`, serveris tagad atbild ar
   `301` uz to pašu adresi ar `https`. Iepriekš `http://symcad.id.lv/lv/` atbilda ar `200`,
   tāpēc katrai lapai bija otrs eksemplārs ar `http` (tie ir „alternatīva lapa ar kanonisko atzīmi”).
   Ja galvene nenāk, nekas nenotiek — lokāli cikla nav.
2. **Bez slīpsvītras beigās.** Noteikums izlaida adreses, kas beidzas ar punktu un burtiem
   (`\/lv\/blog\/symcad-0.13.73` izskatījās kā fails `.73`). Tagad slīpsvītru pārbauda pēc
   īsta faila paplašinājumu saraksta, tāpēc 16 bloga adreses atbild ar `301`.
3. **301 vietā 302.** `/about/`, `/download/` u.c. bez valodas prefiksa tagad novirza ar `301`
   (pastāvīgi), nevis `302`.

Pārbaudīts lokāli (port 8099): `301` uz `…/symcad-0.13.73/`, `301` uz `https://…` ar
`X-Forwarded-Proto: http`, `301` no `/about/`, `200` uz lapām un `/assets/`.

## Kas vēl jāizdara cilvēkam

1. **Restartēt Node** (aaPanel Node manager). Bez tā dzīvajā paliek vecais kods.
2. Ja pēc restarta `curl -sI http://symcad.id.lv/lv/` joprojām dod `200`, nginx 80. porta bloks
   nepārsūta galveni vai neveic novirzi. Tad 80. porta blokā liek:

   ```nginx
   server {
       listen 80;
       listen [::]:80;
       server_name symcad.id.lv www.symcad.id.lv;
       return 301 https://symcad.id.lv$request_uri;
   }
   ```

3. Search Console → „Lapu indeksēšana” → „Atrasta — pašlaik nav pievienota rādītājam”
   (112): pēc restarta nospiest „Pārbaudīt URL” sadaļu sitemapiem; `sitemap.xml` jau ir
   iesniegts un satur 24 apakškartes.

## Pārbaudes rezultāti (pirms labojumiem)

- Visi 952 sitemapa URL atbild `200` ar pareizu, pašu uz sevi vērstu `canonical`; `noindex` nav
  nevienā sitemapa lapā.
- Iekšējās saites: 1929; neviena neved uz `404` (tikai `/market/new/` → `302` uz login, tas ir
  pareizi).
- `http://` atbild `200` (kļūda), `/lv/blog/<slug>` bez slīpsvītras atbild `200` (kļūda),
  `/about/` atbild `302` (kļūda).
- TTFB 0,09–0,18 s — ātrums nav indeksēšanas iemesls.
- `noindex` (11) ir pieteikšanās, konts, maksājums, moderators u.c. privātās lapas — tā tam jābūt.
- `404` (2): `/lv/donate/` — ziedojumi ir izslēgti, tāpēc lapa apzināti atbild `404`.

Atkārtota pārbaude: `node .tmp/seo-crawl.mjs` (no `SymCad_kodols` mapes).
