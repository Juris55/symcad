<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**A local-first parametric CAD workspace**

Sketch, solid, mesh and sheet-metal tools, an illustrated manual and eight interface
languages — one desktop application, no cloud and no subscription.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | [Deutsch](README.de.md) | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="800" alt="SymCad with an imported Oshkosh M-ATV model">

<a href="https://www.youtube.com/watch?v=xlqm5sjsy74"><img src="docs/screenshots/demo.gif" width="800" alt="SymCad demo video: from a sketch to an accurate 3D model, parameters that rebuild the model, and a finished part ready to export"></a>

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

## What's new in 0.13.77

- **Rust/WASM FEA kernel.** Part strength analysis now runs in a Rust kernel compiled to a WebAssembly module: voxelization, stiffness-matrix assembly and the system solve. The TypeScript solver stays as a fallback path, and both paths return the same numbers.
- **Rust/WASM mesh kernel.** The `rust/mesh-core` module performs vertex welding, T-junction splitting, triangle orientation, the `isClean` check, duplicate-face cancellation (`cancelDuplicateFaces`), small-hole filling (`fillSmallHoles`) and two-edge slit closing (`closeTwoEdgeSlits`) in export repair. `isClean` is 10–13.5× faster, and the result is identical. Full `repairForExport` is 2–4× faster.
- **Faster computation.** On demo parts at the highest resolution 16, Rust/WASM FEA is 3–4× faster than TypeScript (for example, the box body 66.7 ms → 16.8 ms).
- **Checks.** New tests compare both paths and verify that the generated WASM files match the Rust source. CI no longer ignores typecheck and test failures.
- **Assembly tree panel.** The top of the left panel shows the assembly tree with the root, components and nested subassemblies. Subassemblies can be collapsed, renamed with the pencil button and moved by dragging: a component onto another group or the root, a group onto another group or the root.
- **Smaller bundle and download.** The tutorial model's STL files (~37 MB) are no longer included in the bundle. They are downloaded on demand one part at a time in a loading dialog with a progress bar and percentages, and kept in a local cache. If a download fails, the dialog shows a **Try again** button.
- **Precise AutoTrace.** When you add a sketch or drawing image, AutoTrace automatically recognises lines (including slanted ones), circular holes, corner intersections, endpoints and circle centres, and creates sketch geometry, key points and main dimensions. The panel shows a summary of the points, lines and circles found. The new texts are in all 8 languages.
- **STEP/IGES and the browser build.** STEP and IGES export/import have tests. `npm run build:web` builds a browser version into `out/web/` with a local file picker, downloads and `localStorage` storage. Checked in Chrome against `out/web/`: opening a `.symcad` file with a real file picker, `Ctrl+S` download, saving the library and restoring autosave after a reload.

Full list in `docs/release-0.13.77.md`.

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

## MCP server for AI agents

SymCad has a local MCP server (Model Context Protocol) in read-only mode. It uses only Node built-in modules and needs no extra packages:

```bash
npm run mcp
```

The server runs over standard input and output (JSON-RPC 2.0, one message per line) and offers three tools:

- `list_designs` — lists `.symcad` files in the `demo/` folder with their mesh names;
- `inspect_design` — shows the document name, version, sketch and mesh sizes;
- `check_mesh` — checks a mesh for export: open edges, non-manifold edges, degenerate triangles, dimensions in millimetres and volume.

Example MCP client configuration:

```json
{ "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
```

The server reads only `.symcad` files in the project folder and makes no network connections.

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

Both Rust/WASM kernels are already embedded in `src/renderer/features/analysis/feaCoreBinary.ts` and
`src/renderer/features/mesh/meshCoreBinary.ts`, so a normal build does not need Rust.
If you change the `rust/fea-core` or `rust/mesh-core` source, run `npm run build:fea-wasm` or
`npm run build:mesh-wasm` (requires `rustup target add wasm32-unknown-unknown`).
`npm run check:fea-wasm`, `npm run check:mesh-wasm` and the tests verify that the generated files are fresh.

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

**SymCad 0.13.77** · local-first CAD for the desktop
