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

## Koda paraksts: izvēle

Bez paraksta Avast un SmartScreen brīdina gandrīz vienmēr. Paraksts ir
obligāts solis, nevis vēlams papildinājums.

| Veids | Cena (2026) | Kur der |
| --- | --- | --- |
| Azure Artifact Signing (agrāk Trusted Signing) | ap 10 USD/mēnesī | Uzņēmumiem ES, arī Latvijā. Privātpersonām tikai ASV un Kanādā. |
| OV sertifikāts (SSL.com, Certum) | ap 130–210 EUR/gadā | Privātpersonām un uzņēmumiem visā pasaulē. |
| EV sertifikāts | 350 EUR/gadā un vairāk | Kopš 2024. gada SmartScreen vairs neuzticas uzreiz. Nav tā vērts tikai reputācijai. |
| Nav paraksta | 0 | Avast un SmartScreen brīdina. Neiesaka publiskai izplatīšanai. |

Svarīgi: SmartScreen reputācija veidojas tikai tad, ja **katru reizi paraksta
ar vienu un to pašu identitāti** (viens nosaukums, viens sertifikāts).

### Ceļš A: Azure Artifact Signing (ja ir uzņēmums ES)

1. Atver Azure portālu un izveido **Artifact Signing** kontu un
   **Public Trust** sertifikāta profilu. Izvēlies sev tuvāko reģionu, piem.,
   `https://weu.codesigning.azure.net/`.
2. Aizpildi identitātes pārbaudi. Tā parasti aizņem 1–20 darba dienas.
   Vajag uzņēmuma datus un e-pastu uzņēmuma domēnā.
3. Izveido **App registration** un klienta noslēpumu. Piešķir tai lomu
   *Artifact Signing Certificate Profile Signer* savā kontā.
4. GitHub repozitorijā ievieto **secrets**:
   `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`.
5. GitHub repozitorijā ievieto **variables**:
   `AZURE_PUBLISHER_NAME` (precīzi sertifikāta `CN=...` nosaukums),
   `AZURE_ENDPOINT`, `AZURE_CODE_SIGNING_ACCOUNT`,
   `AZURE_CERTIFICATE_PROFILE`, `WINDOWS_SIGN_MODE=azure`.
6. Lokāli vai izlaidumā palaid `npm run build:win:azure`. Skripts lasa
   vides mainīgos no `electron-builder.azure.js`; nekas privāts netiek
   saglabāts repozitorijā.
7. Pārbaudi ar `npm run check:signature`. Visiem failiem jābūt `Valid`.

### Ceļš B: OV sertifikāts ar `.pfx`

1. Pērc OV sertifikātu (piem., SSL.com vai Certum). Palūdz, lai izsniedz
   lejupielādējamu `.pfx` failu ar paroli. Daudzi CA mūsdienās dod tikai
   mākoņa vai tokena parakstīšanu — tad izmanto CA rīku vai Ceļu A.
2. Glabā `.pfx` **ārpus projekta mapes**. Nekad nepievieno to repozitorijam.
3. Pārbaudi lokāli:

   ```
   set CSC_LINK=C:\cert\symcad.pfx
   set CSC_KEY_PASSWORD=parole
   npm run build:win
   npm run check:signature
   ```

4. Izlaidumam pievieno repozitorija noslēpumus `WINDOWS_CSC_LINK` (base64 no
   `.pfx` vai https saite) un `WINDOWS_CSC_KEY_PASSWORD`.
   `.github/workflows/release.yml` tos izmanto automātiski.

`check:signature` pārbauda instalatoru, portatīvo EXE, `SymCad.exe` un
atinstalatoru. Ja statuss nav `Valid`, paraksts nav izdevies.

## Instalators

Portatīvais EXE katrā palaišanā izpako sevi `%TEMP%` mapē. Tā ir viena no
biežākajām antivīrusu brīdinājumu pazīmēm. Tāpēc galvenajai lejupielādei
jābūt **NSIS instalatoram**, nevis portatīvajam EXE.

Projekts jau veido šādu instalatoru:

- uz vienu lietotāju, bez administratora tiesībām (`perMachine: false`);
- raksta tikai `%LOCALAPPDATA%\Programs\SymCad`;
- `requestedExecutionLevel: asInvoker`, bez UAC paaugstināšanas;
- paraksta instalatoru, `SymCad.exe` un atinstalatoru, ja paraksts ir
  konfigurēts.

Komanda: `npm run build:win`. Fails: `dist\SymCad-<versija>-setup-x64.exe`.
Izlaiduma workflow tagad pievieno arī `SHA256SUMS.txt`; tā ir pierādījums, ka
lejupielādētais fails nav mainīts.

### Ja būve apstājas pie setup faila

`electron-builder` izveido instalatoru, tad palaiž to īsi, lai izvilktu
atinstalatoru. Ja Avast šajā brīdī nogalina failu, būve beidzas ar
`ERR_ELECTRON_BUILDER_CANNOT_EXECUTE`, un `dist` mapē paliek mazs (~200 KB)
setup fails, kas nav īsts instalators.

Ko darīt:

1. Pievieno Avast izņēmumiem projekta mapi un `dist` mapi (vai izslēdz
   reāllaika aizsardzību uz būves laiku).
2. Palaid `npm run build:win` vēlreiz.
3. Pārbaudi, ka setup fails ir liels (ap 200 MB), nevis 200 KB.

Alternatīva: GitHub Actions būvē uz tīra Windows datora bez Avast, tāpēc
tur instalators izveidojas normāli.

## Avast: ko iesniegt un kur

Paraksts samazina brīdinājumus, bet jaunu failu Avast dažreiz joprojām atzīmē.
Tad failu iesniedz Threat Labs pārbaudei. Divi ceļi:

1. **Kļūdainā brīdinājuma forma** — vienam failam uzreiz.
   `https://www.avast.com/submit-a-sample` → *False positive* → *File*.
   Nepieciešams: e-pasts, **detection name**, **Alert ID** (abas ir Avast
   paziņojumā), fails un īss apraksts.
   Noteikumi: līdz 500 MB; **viens fails ZIP arhīvā**; arhīvs bez paroles;
   tikai faili, ko Avast tiešām atzīmēja.
2. **Whitelisting Program** — nākamajiem izlaidumiem.
   `https://www.avast.com/whitelist-program-registration`.
   Forma pieņem vienu failu līdz 60 MB. Pēc apstiprināšanas saņem SFTP
   piekļuvi: `whitelisting.avast.com`, ports 22, mape `data`. Augšupielāde
   parasti tiek apstrādāta 24 stundu laikā. Atbildi parasti nesaņem.
   Pakalpojums ir bez maksas un attiecas uz Avast, AVG, Norton un Avira.

### Sagatavo iesniegšanas mapi

Pēc būves palaid:

```
npm run prepare:avast -- -Detection "Win32:Malware-gen" -AlertId "W123456789" -Email "tavs@epasts.lv"
```

Skripts `scripts/prepare-avast-submission.ps1`:

- izvēlas jaunāko `dist\SymCad-*-setup-*.exe` (vai portatīvo, ja instalatora nav);
- pārbauda parakstu un izdrukā SHA-256;
- izveido `dist\avast-submission\<fails>.zip` ar **vienu** failu iekšā;
- ieraksta `README.txt` ar detekcijas datiem un programmas aprakstu;
- ieraksta `SUBMIT.txt` ar precīziem soļiem un saitēm.

Neko neaugšupielādē. Augšupielādi veic pats, jo Avast formā jāievada
captcha un jāapstiprina sava identitāte.

### Ko rakstīt aprakstā

Īsi un patiesi. Piemērs:

> SymCad is a local CAD program for Windows. It creates and edits 3D parts
> and exports STL, OBJ, PLY and GLB. It needs no account and no network for
> its main work. It can check for updates on GitHub. The AI helper is
> optional and off by default. It writes only to its own folder, the chosen
> document folder and the user profile. It is a normal Electron application:
> no hidden files, no background service and no system changes.

### Pēc iesniegšanas

1. Atjaunini Avast vīrusu definīcijas un pārskenē failu.
2. Ja brīdinājums paliek, iesniedz to pašu failu vēlreiz un pievieno
   iepriekšējā pieteikuma datus.
3. Katru jaunu izlaidumu iesniedz ar **to pašu paraksta identitāti**.
   Tikai tad reputācija aug.

Līdz apstiprinājumam lietotājs var atļaut programmu savā datorā (skatīt
sadaļu augstāk). Tas palīdz vienam datoram, nevis visiem lietotājiem.
