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

SymCad is now in beta. It is usable for real work, but it is still a beta:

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

## What's new in 0.13.76

- **16 professional features.** Named parameters, parameter sweep and variant compare, named views, settings profiles, view settings, section plane and opacity, local material library, measurements and mass, equation curves, sketch DXF/SVG import and export, AutoTrace controls, rebindable shortcuts, design properties, export file name template and localized icon names.
- **Simulation.** Part strength (linear-elastic FEA), assembly motion with joints and interference checks, operation check and an HTML report.
- **Six new tools.** Rib and Pipe in the part builder, the Inspect tab, URDF export, construction geometry visibility and the many-edge fillet preview.
- **Beta channel and localization.** Beta update channel, main-process dialogs and menus in 8 languages, Unicode and multi-page PDF drawings, 3MF export and STL unit scaling.
- **Checks.** 825 tests pass (4 skipped), 8-language audits and a 200-command button audit pass.

Full list in `docs/release-0.13.76.md`.

## Download

When builds are published, they are attached to **[GitHub Releases](https://github.com/Juris55/symcad/releases)**.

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

## License

SymCad is released under the GNU General Public License v3.0. See [LICENSE](LICENSE).

## Third-party notices

SymCad bundles Electron, React, three.js and other open-source components. Their
licences are listed in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Links

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Report a problem: [WhatsApp group](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Report a problem: [Telegram group](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.76** · local-first CAD for the desktop
