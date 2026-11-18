# SymCad

SymCad is a local-first desktop CAD workspace for Windows: a Fusion 360-style
ribbon, feature tree, 3D viewport and properties panel, a complete settings
surface, colourful command icons, eight UI languages and optional AI for reading
drawings and turning text into a parametric part.

Everything runs locally. The only network request is the one you configure under
**Settings › AI**, and only when you use an AI command.

## Start it with one click

SymCad builds itself on first start, so you only need Node.js 22 or newer.

1. Double-click **`SymCad.bat`**. It checks dependencies, rebuilds the app when
   the sources changed, and then opens it.
2. After the first start, SymCad creates a **SymCad** shortcut with the logo on
   the Desktop, in the Start menu, or in the project's `data` folder. Use that
   shortcut from then on.

Other ways to start it:

- Double-click **`SymCad.vbs`** for a silent start with no console window. It
  starts the existing build; run `SymCad.bat` first after changing sources.
- Inside the app: the rocket button in the title bar, the quick menu, or
  **Settings › Windows integration › One-click launcher**.
- `npm start` runs the built `out/` directly; `npm run dev` starts Vite with
  hot reload.

> **The shortcut target matters.** Development shortcuts must point at
> `SymCad.bat` through `cmd.exe`, not at `electron.exe`; otherwise a shortcut
> keeps starting the previous build. SymCad checks its existing shortcuts on
> start and rewrites only a stale one.
>
> **If nothing opens**, run `SymCad.bat` and read the console; it prints the
> failing step and pauses. The most common causes are a missing Node.js install,
> no internet during the first `npm install`, or `npm run build` reporting a
> code error.
>
> **If a window opens and stays blank**, run the app with DevTools (`F12` after
> enabling **Settings › Advanced › DevTools**) and check
> `data\profile\symcad-app.log`; both show the renderer error.
>
> **If the app closes instantly with `GPU process launch failed`** (exit code
> `-2147483645`), this machine cannot start Chromium's GPU or child processes
> (virtual machine, restricted account or antivirus). SymCad tries three modes in
> order: `hardware` → `software` (SwiftShader) → `single` (one process, UI without
> the 3D canvas). The working mode is stored in `data\profile\gpu-mode.txt`;
> delete that file to start again from hardware.
>
> **Windows build note:** esbuild's scratch files are pointed at `.tmp/` in this
> project (`electron.vite.config.ts` and `scripts/build.cmd`) and the renderer is
> built without minification. That works around a Windows failure where deleting
> `%LOCALAPPDATA%\Temp\esbuild-*` is denied. Always build through `SymCad.bat` or
> `scripts\build.cmd`; a plain `npm run build` also picks up the temp folder from
> the config.

A packaged build (`npm run build:win`) adds the installer, file association and
its own shortcuts, so none of the scripts above are needed afterwards.

## Installers and supported systems

| System | Command | Output |
| --- | --- | --- |
| Windows 10/11 x64 | `npm run build:win` | `dist/SymCad-<version>-portable-x64.exe` (single-file launch button with the logo) and `dist/SymCad-<version>-x64.zip` |
| Windows installer | `npm run build:win:installer` | `dist/SymCad-<version>-setup-x64.exe` (desktop and Start-menu shortcut, `.symcad` association) |
| Linux x64 | `npm run build:linux` (build on Linux) | `dist/SymCad-<version>-x86_64.AppImage`, `.deb` |
| macOS | `npm run build:mac` (build on macOS) | `dist/SymCad-<version>-<arch>.dmg`, `.zip` |

The portable exe is the recommended Windows "launch button": it carries the
SymCad logo, needs no installation and can be put on the Desktop or a USB stick.
The NSIS installer uses electron-builder's uninstaller step, which compiles and
runs a temporary installer; on a locked-down build machine that step can be
blocked (it waits for a hidden prompt), in which case the portable and ZIP
builds are unaffected. Build the installer on a normal Windows 10/11 machine or
in CI.

### Install the packaged build (recommended on Windows)

```bat
npm run build:win
npm run install:local
```

`install:local` copies the packaged app to
`%LOCALAPPDATA%\Programs\SymCad`, fixes the Windows file-integrity level and
creates **SymCad** shortcuts on the Desktop and in the Start menu (with the
logo). Double-click the shortcut from then on; it survives project rebuilds.

> **If `SymCad.exe` closes instantly (nothing appears):** the file was marked
> *Low integrity* by a sandbox, download tool or archive manager. Chromium then
> cannot start its sandbox and exits before drawing a window. Run
> `npm run install:local` (or `node scripts/fix-windows-integrity.mjs`) to set
> the normal Medium level — do not disable the sandbox or the antivirus.

### Linux and macOS launch buttons

Both packages carry the SymCad logo and install a normal application entry:

```bash
# Linux (build on Linux or in CI)
npm run build:linux        # dist/SymCad-<version>-x86_64.AppImage + .deb
npm run install:linux      # AppImage to ~/.local/bin + menu entry with the icon

# macOS (build on macOS or in CI)
npm run build:mac          # dist/SymCad-<version>-<arch>.dmg + .zip
npm run install:mac        # copies SymCad.app to /Applications
```

The AppImage is itself a double-clickable launch button; `install:linux` also
adds **SymCad** to the application menu and the icon theme so it can be pinned
to the dock. On macOS the `.app` inside the DMG is the launch button — drag it to
Applications (or run `install:mac`). Builds are unsigned, so the first start asks
for *right-click → Open* on macOS and shows SmartScreen on Windows; code-sign
them for public distribution.

### Publishing an update

The app checks the version you put in a feed; it never phones home by itself.
The flow when you add features:

1. Bump `version` in `package.json` (for example `0.13.70`).
2. Build the installers for the systems you support — locally with
   `npm run build:win` / `build:linux` / `build:mac`, or push a version tag and
   let `.github/workflows/release.yml` build all three in CI:
   ```bash
   git tag v0.13.70
   git push origin v0.13.70
   ```
3. Upload the installers somewhere and either
   - **GitHub Releases**: use the feed `github:owner/repo` in
     **Settings → Updates** — no manifest file is needed, or
   - **any static host**: create the manifest and upload it next to the files:
     ```bash
     npm run release:manifest -- --url https://example.com/SymCad-0.13.70-setup-x64.exe --notes "New hole tools, faster booleans"
     # writes dist/latest.json: { "version": "0.13.70", "url": "…", "notes": "…" }
     ```
     and enter `https://example.com/latest.json` as the feed.
4. In the installed app: **Settings → Updates → Check for updates** shows the
   new version, its notes and **Open download**. The user downloads and runs the
   new installer (or replaces the portable/ZIP build). Their designs live in the
   data folder and are not touched by the update.

The feed address is stored with the other settings, so it only has to be entered
once per machine.

## Towards a paid beta

`docs/beta-checklist.md` tracks the remaining work between the current alpha and
a paid public beta: save-format migration (done), crash screen (done), e2e
save/reopen and stress tests, signed builds on all three systems, support channel
and payments. Drafts for the legal side are in `docs/EULA-draft.md` and
`docs/PRIVACY-draft.md`; `THIRD_PARTY_NOTICES.txt` lists every bundled package and
its permissive licence (MIT/ISC/Apache-2.0/BSD), so commercial distribution is
allowed with the notices kept.

Problem reports go to the public support group
(`https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q`) from **Help → Report a
problem**: the dialog saves the bundle, copies the report text and opens the
group. The group link can be replaced in **Settings → Reports**. The hidden
e-mail relay is kept only as a fallback — it delivers only after the mailbox
owner confirms FormSubmit's activation message.

`docs/towards-solidcraft.md` compares SymCad with the SolidCraft benchmark
(B-Rep kernel, STEP, browser build, MCP) and lays out the phased path from beta to
that level.

The installer and the portable build carry the SymCad logo (`build/icon.ico`,
`build/icon.png`, generated by `npm run icons`), and the installer creates the
desktop/Start-menu launch button itself.

> **Windows 7 is not supported.** SymCad runs on Electron 38, and Electron dropped
> Windows 7/8 support after version 22; there is no supported Chromium build for
> it. Windows 10 1809 or newer (x64) is required. Linux and macOS builds use the
> same renderer, so all features behave identically there.

## Update check

**Settings › Updates** (also in the search palette and the quick menu) asks the
version the running build reports and compares it with a feed you control:

- a JSON manifest: `{ "version": "0.14.0", "url": "https://…/SymCad-0.14.0-setup-x64.exe", "notes": "What changed" }`
- or `github:owner/repo`, which reads that repository's newest GitHub release.

The check runs only when the button is pressed; nothing is sent anywhere on
start-up. When a newer version exists the page shows its notes and an
**Open download** button. The feed address is saved with the other settings.

## Source code and distribution

The installer ships only the built application: `out/` (bundled, minified
renderer) and `package.json`, packed into `app.asar`. The `src/`, `tests/`,
`scripts/`, `assets/` and `node_modules/` folders are **not** included, so
someone who installs SymCad cannot read or edit the TypeScript sources — they
can only launch the program. Editing the project stays limited to whoever has
the source folder (this machine); keep that folder private and do not publish it
with the installers. Packaged code can still be reverse-engineered by a
determined person (as with any Electron app); the packaging removes the source,
not the possibility of decompiling the bundle.

## Development

```bash
npm run dev
```

Checks and builds:

```bash
npm run typecheck   # TypeScript, no emit
npm start           # run the built app (out/)
npm run build       # electron-vite production bundle
npm run icons       # regenerate build/icon.ico + PNG exports
npm run build:win   # icons + bundle + NSIS installer and portable build
```

## What you can do today

- **Workspace** — ribbon with eight workspaces (Design, Solid, Surface, Mesh,
  Sheet metal, Tools, Inspect, Insert), feature tree, viewport, properties and
  status bar. Panels resize by dragging or with the arrow keys, dock left or
  right, and hide/show independently.
- **Command palette (Ctrl+K)** — every command, settings section, layout preset
  and recent design in one searchable list, with arrow-key navigation.
- **Layouts** — presets (Default, Compact, AI focused, Inspection), reset, and
  layout export/import as JSON. Window size, position and maximisation are
  remembered between launches.
- **Icons** — bundled colourful SymCad pack (or Lucide line icons or your own
  pack), colour mode, icon/text/mixed labels, icon size, per-command ordering and
  hiding, all in **Settings › Icons**.
- **Themes** — light, dark and an editable custom palette with live preview and
  JSON import/export.
- **Settings** — General, Appearance, Layout, Icons, View, Geometry, AI, Files,
  Windows integration and Advanced, with a search box, interface scale (Ctrl +/−,
  Ctrl+0), viewport background, FPS counter and mouse-button mapping.
- **Geometry** — parametric mounting plate with validated dimensions and
  undo/redo; imported STL/OBJ meshes with position, rotation and scale editing.
- **Tools** — STL/OBJ import, STL/OBJ export, viewport screenshot, distance and
  three-point angle measurement, shaded/wireframe/ghost modes, grid, axes,
  orientation gizmo and view cube.
- **Recovery** — autosave history with configurable copy count, restore from
  **Settings › Files**, recent designs list, and automatic recovery on launch.
- **AI (optional)** — drawing analysis from an image and text-to-CAD, both using
  any OpenAI-compatible endpoint you configure. Each skill has its own toggle.
- **Saving** — `.symcad` project files; opening a `.symcad` from Explorer loads it.

Keyboard: `Ctrl+N/O/S`, `Ctrl+Z` / `Ctrl+Shift+Z`, `Ctrl+K` (palette),
`Ctrl+I` (import), `F` (fit), `M` (measure), `Delete` (remove selected mesh).

## Icon packs

Bundled artwork lives in `icon-themes/` and is compiled into the app. To add your
own pack, create `<pack>/theme.json`, `<pack>/mapping.json` and
`<pack>/icons/*.svg`, then use **Settings → Icons → Add icon pack** and pick that
folder. SymCad validates the pack, copies it into the app data folder
(`%APPDATA%/SymCad/icon-themes`), selects it and offers the same artwork in the
icon-pack list from then on. **Open icon folder** shows the installed packs and
**Reload packs** re-reads the folder after manual changes.
Packs are validated before an icon is used.

## Project layout

- `src/main` — Electron main process, dialogs, file I/O, shortcuts, window state
- `src/preload` — the `window.symcad` context bridge
- `src/renderer` — React workbench, stores, viewport, themes, icons, AI
- `src/shared` — IPC contracts
- `scripts` — icon generator and build helpers
- `docs/architecture.md` — module map, data flow and known gaps
- `SymCad.md` — full development plan and progress checklist

## Status

Phases 0–7 of the plan are implemented at prototype depth. A real B-Rep kernel
(OpenCascade), STEP/IGES, PDF drawings, sketch solving and free-floating dockable
panels are not implemented — see `docs/architecture.md` for the exact gaps.
