# SymCad 0.13.72

## Galvenais labojums: atjauninājums paliek uz datora

Iepriekšējā 0.13.71 versija lejupielādēja pārnēsājamo (portable) EXE un
palaiž to no pagaidu mapes. Pēc programmas aizvēršanas un atkārtotas
palaišanas no ikonas atkal atvērās vecā instalētā versija.

Tagad atjauninājums tiek uzstādīts īstajā programmas mapē:

- Instalēta Windows versija lejupielādē `SymCad-0.13.72-win.zip`, izpako to
  `<userData>/updates` mapē un pēc SymCad aizvēršanas ar palīgkopiju aizstāj
  failus instalācijas mapē.
- Pārnēsājamā (portable) versija aizstāj savu EXE failu.
- Jauna versija tiek palaista uzreiz pēc “Restartēt un instalēt”, un
  atjauninājums tiek uzstādīts arī tad, ja lietotājs vienkārši aizver
  programmu ar pogu “Iziet no SymCad” vai loga X.
- Vecākām 0.13.71 būvēm izlaidumā ir pievienots arī `setup` instalators, ko
  tās izvēlas pašas un uzstāda virs vecās versijas.

## Atjauninājumi tiek pārbaudīti uzreiz

- Pārbaude notiek uzreiz pēc starta (pēc ~1,5 sekundēm), nevis pēc 6 stundām.
- Turpmāk pārbaude notiek ik pēc 15 minūtēm un arī tad, kad logs atgūst
  fokusu (ne biežāk kā reizi 90 sekundēs).
- Iestatījumu poga “Pārbaudīt atjauninājumus” uzreiz arī lejupielādē jauno
  versiju, nevis tikai parāda saiti.
- Jauna versija tiek lejupielādēta fonā un parādīta joslā virs darbvietas.

## Droša iziešana no programmas

- Ātrajā izvēlnē (⋮) apakšā ir sarkana poga **“Iziet no SymCad”**.
- Tā saglabā loga izmēru un pozīciju, pabeidz gatavo atjauninājumu un tikai
  tad aizver programmu — tāpat kā loga X, bet skaidri atrodama.

## Pārbaudītas Skices un Dizaina pogas

- Pārlūkā (Chrome + Vite app-harness) noklikšķinātas visas 46 Dizaina cilnes
  pogas: katra aktivizē savu rīku vai atver savu dialogu.
- Katrs zīmēšanas rīks reāli uzzīmē elementu: līnija, aplis, aplis no centra,
  aplis ar 3 punktiem, loks, loks no centra, taisnstūris, taisnstūris no
  centra, kvadrāts, kvadrāts no centra, daudzstūris, gropveida sprauga,
  elipse, splains, polilīnija, punkts, teksts un zobrats.
- Pārbaudīts lineārais izmērs un skices noapaļošana uz reāla taisnstūra.
- Dziļākas pārbaudes (izspiest, griezt, vilkt, savienot, caurumu dialogs,
  apaļveida raksts) palaistas ar Electron e2e skriptiem.

## Pārbaudes

- `npm run typecheck` — tīrs.
- `npm test` — 233 testi / 54 faili izturēti.
- `node scripts/e2e/probe-sketch-buttons-browser.mjs` — visas Dizaina pogas
  un zīmēšanas rīki pārlūkā.
- `node scripts/e2e/probe-design-buttons-browser.mjs` — 46/46 pogas bez
  “Drīzumā” paziņojumiem.

## Lejupielādes

Release `v0.13.72` satur visas platformas:

- Windows: `SymCad-0.13.72-setup-x64.exe`,
  `SymCad-0.13.72-portable-x64.exe`, `SymCad-0.13.72-win.zip`
- Linux: `SymCad-0.13.72-x86_64.AppImage`, `SymCad-0.13.72-amd64.deb`,
  `SymCad-0.13.72-linux-x64-portable.tar.gz`
- macOS: `SymCad-0.13.72-arm64.dmg` (Apple Silicon),
  `SymCad-0.13.72-x64.dmg` (Intel)

Iestatījumi → Atjauninājumi pēc noklusējuma lasa
`github:Juris55/symcad-downloads`.
