# Drošība: antivīruss un iesaldēšana

Šis dokuments saka, ko SymCad dara pats un kas jāizdara lietotājam, lai
antivīruss programmu nebloķētu un programma nekad neizskatītos "iekārta".

## Ko SymCad dara pats

- **Nav skriptu palaidēja.** `SymCad.bat` startē `electron.exe` tieši. Netiek
  izmantots `wscript.exe`, PowerShell vai `cmd.exe` čaula, ko antivīrusi bloķē
  visbiežāk.
- **Būve paliek projekta mapē.** `scripts/build.cmd` un `electron.vite.config.ts`
  liek `TEMP`/`TMP` uz projekta `.tmp` mapi, tāpēc esbuild nedzēš failus no
  `%LOCALAPPDATA%\Temp`, kur antivīruss var liegt dzēšanu.
- **Rakstīšana ar atkāpēm.** Ja drošības politika liedz rakstīt izvēlētajā mapē,
  eksports un bibliotēka nonāk projekta `data\` mapē, un programma parāda ceļu.
- **Palaidējs salabo tiesības.** `SymCad.bat` un `scripts/ensure-build.mjs` liek
  `electron.exe` integritātes līmeni uz `Medium`; `Low` līmenis liek Windows
  liegt rakstīšanu ārpus programmas mapes.
- **Iesaldēšanas uzraudzība** (`src/main/index.ts`, `guardAgainstFreezes`). Ja
  liela būve (skice, detaļa, montāža, mēbele, CNC ligzdošana) uz laiku bloķē
  logu, pēc 6 sekundēm parādās maziņš panelis "SymCad strādā". Pēc 45 sekundēm
  programma piedāvā pagaidīt vai pārlādēt logu; dizains jau ir automātiskajā
  kopijā. Windows logs tāpēc nepaliek balts bez paskaidrojuma.

## Ko dara lietotājs (Windows Defender)

Ja Defender skenēšana tur failus, kamēr SymCad strādā, palaid vienu reizi
PowerShell kā administrators:

```
powershell -ExecutionPolicy Bypass -File scripts\windows-allow-symcad.ps1
```

Skripts pievieno Defender izņēmumiem SymCad mapes (`SymCad_kodols`, `data`,
`out`, `node_modules\electron\dist`, instalēto kopiju `%LOCALAPPDATA%\Programs\SymCad`)
un procesus `electron.exe` un `SymCad.exe`. Neko citu tas nemaina.

## Ko dara lietotājs (Avast vai cits antivīruss)

1. Atver antivīrusa izņēmumus (Avast: *Aizsardzība → Ransomware Shield →
   Atļautās lietotnes*).
2. Pievieno mapi `C:\...\SymCad\SymCad_kodols` un failu
   `node_modules\electron\dist\electron.exe`.
3. Ja lieto Windows *Controlled folder access*, pievieno `electron.exe` arī tur
   (*Vīrusu un draudu aizsardzība → Pārvaldīt izspiešanas aizsardzību → Atļaut
   programmu*).

## Kas paliek: parakstīta būve

Neinstalējamais (portable) EXE katrā palaišanā izpako sevi `%TEMP%` mapē, un tas
ir viens no biežākajiem antivīrusu brīdinājumu cēloņiem. Tāpēc `npm run
build:win` tagad veido arī **NSIS instalatoru uz vienu lietotāju** (bez
administratora tiesībām, `perMachine: false`). Instalators raksta tikai profila
mapē, tāpēc tas izskatās pēc parastas programmas.

Pilnīgi bez brīdinājumiem var iztikt tikai ar **koda parakstu** (Windows
Authenticode sertifikāts). Bez tā Windows SmartScreen pirmajā palaišanā var
jautāt apstiprinājumu; tas nav antivīrusa bloķēšana, un poga *More info → Run
anyway* turpina darbu.
