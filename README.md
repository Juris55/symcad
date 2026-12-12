<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**A local-first parametric CAD workspace**

Sketch, solid, mesh and sheet-metal tools, an illustrated manual and eight interface
languages — one desktop application, no cloud and no subscription.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="900" alt="SymCad with an imported Oshkosh M-ATV model">

</div>

## What it is

SymCad is a desktop CAD workspace for mechanical parts and everyday design work:
a Fusion-style ribbon, a feature tree, a 3D viewport and a properties panel, with
a complete settings surface, colourful command icons and an illustrated manual in
every supported language.

The program is **local-first**. Designs, settings, icon packs and recovery
history stay on your computer. The only network request is the AI request you
configure yourself, and only when you use an AI command.

## Status

A development build. SymCad is usable for real work, but it is still an alpha:

- The geometry is parametric and mesh based. A true B-Rep kernel, STEP/IGES
  exchange and PDF drawings are **not implemented yet**.
- The document format can change between versions; keep backups of important
  `.symcad` files.
- Builds are not code-signed. Windows may show SmartScreen, and macOS asks for
  right-click → **Open** on the first launch.

## Features

- **Workspace** — Design, Solid, Surface, Mesh, Sheet Metal, Tools, Inspect and
  Insert workspaces; dockable panels; layout presets; command palette (`Ctrl+K`).
- **Sketching** — lines, arcs, circles, ellipses, splines, polygons, slots, text,
  constraints, dimensions and construction geometry.
- **Solid tools** — extrude, revolve, sweep, loft, fillet, chamfer, shell, holes,
  patterns, mirror, booleans and the basic primitives.
- **Mesh** — STL/OBJ import and export, position, rotation and scale editing.
- **Inspect** — distance and three-point angle measurement, shaded, wireframe and
  ghost modes, screenshots.
- **Interface** — light and dark themes, custom palettes, icon packs, interface
  scale, configurable panels and mouse mapping.
- **Recovery** — autosave history, recent designs and restore from settings.
- **AI (optional)** — image/drawing analysis and text-to-CAD through any
  OpenAI-compatible endpoint that you configure.
- **Languages** — Latvian, Russian, English, Ukrainian, German, Lithuanian,
  Estonian and Kazakh.

## What is new in 0.13.74

- **No more white, frozen window.** After 6 seconds a small "SymCad is working" panel appears. After 45 seconds you can reload the window and keep your design.
- **An installer without administrator rights.** The new single-user NSIS installer writes only to your profile, so it looks like a normal application to antivirus software.
- **Start height for extrusions.** A second body can begin above the sketch plane. For example, a 110 × 40 × 10 mm base and an 80 × 40 × 20 mm block on top give one part 30 mm high.
- **Safer first launch on Windows.** A script adds the SymCad folder and `electron.exe` / `SymCad.exe` to Microsoft Defender exclusions.

The full list is in `docs/release-0.13.74.md`.

## Download

When builds are published, they are attached to **[GitHub Releases](https://github.com/Juris55/symcad-downloads/releases)**.

| System | Package |
| --- | --- |
| Windows 10/11 x64 | portable EXE or ZIP |
| Linux x64 (glibc 2.35+) | AppImage or DEB |
| macOS 12+ | DMG for Apple Silicon or Intel |

The portable Windows EXE needs no installation. Linux packages are a single
AppImage or a normal DEB. macOS builds are unsigned, so on the first launch use
right-click → **Open** → **Open**.

## Build from source

Requires Node.js 22 or newer.

```bash
npm ci
npm run build          # production bundle in out/
npm run build:win      # Windows portable + ZIP + installer
npm run build:linux    # Linux AppImage + DEB (on Linux or CI)
npm run build:mac:both # macOS DMG for arm64 and x64 (on macOS or CI)
```

The GitHub Actions workflow in `.github/workflows/release.yml` builds all three
systems and uploads the installers as artefacts. A version tag also creates a
GitHub Release.

## Languages

The interface and the illustrated manual are available in eight languages:
Latviešu, Русский, English, Українська, Deutsch, Lietuvių, Eesti and Қазақша.
The language can be changed at any time in **Settings → General**.

## Third-party notices

SymCad bundles Electron, React, three.js and other open-source components. Their
licences are listed in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Links

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Report a problem: [WhatsApp group](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Report a problem: [Telegram group](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.74** · local-first CAD for the desktop
