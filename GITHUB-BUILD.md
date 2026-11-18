# GitHub build — SymCad 0.13.69

Šis projekts ir sagatavots GitHub Actions būvēšanai. Workflow atrodas
`.github/workflows/release.yml` un būvē:

- Windows — portable EXE + ZIP
- Linux — AppImage + DEB
- macOS — **DMG abām arhitektūrām** (Apple Silicon un Intel)

## 1. Izveido tukšu repozitoriju GitHub

1. Atver https://github.com/new
2. Nosaukums, piemēram, `symcad`
3. **Private** vai **Public**
4. **Neatzīmē** “Add a README”, “Add .gitignore” vai “Choose a license” —
   repozitorijam jābūt tukšam.
5. Create repository.

## 2. Augšupielādē projektu

Šajā mapē jau ir izveidots git repo ar pirmo commit.

Atver termināli mapē `SymCad` un palaid:

```bat
git remote add origin https://github.com/TAVS_VARDS/symcad.git
git push -u origin main
```

Ja Git prasa pieteikties, izmanto GitHub kontu pārlūkā.

> `node_modules`, `dist`, `out` un `.cloud-attachments` ir izslēgti no git.
> Repo izmērs ir ap 117 MB.

## 3. Palaid build

1. GitHub repozitorijā atver **Actions**.
2. Kreisajā pusē izvēlies **Build and release**.
3. Spied **Run workflow** → **Run workflow**.
4. Gaidi, līdz darbs ir zaļš (aptuveni 10–20 min).
5. Atver pabeigto darbu un lejupielādē artefaktus:
   - `symcad-Windows`
   - `symcad-Linux`
   - `symcad-macOS`

## 4. macOS DMG

Artefaktā `symcad-macOS` būs:

- `SymCad-0.13.69-arm64.dmg`
- `SymCad-0.13.69-x64.dmg`

Ieliec tos:

- `Google ielādes\5. macOS - Apple Silicon DMG\`
- `Google ielādes\6. macOS - Intel DMG\`

DMG nav parakstīts ar Apple sertifikātu, tāpēc pirmajā palaišanā macOS var
prasīt: right-click uz aplikācijas → **Open** → **Open**.

## 5. Ja gribi release

Workflow izveido arī GitHub Release, ja pusho tagu:

```bat
git tag v0.13.69
git push origin v0.13.69
```

Tad instalieri būs redzami repozitorija **Releases** sadaļā.
