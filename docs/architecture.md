# SymCad architecture

SymCad is a local-first CAD workbench built as an Electron application with a
React renderer. This document describes how the pieces fit together and where
new work belongs.

## Processes

| Process | Location | Responsibility |
|---|---|---|
| Main | `src/main` | Window lifecycle, native dialogs, file I/O, autosave, shortcuts, log file |
| Preload | `src/preload/index.ts` | Narrow `window.symcad` bridge (context isolation on, Node off) |
| Renderer | `src/renderer` | Workbench UI, stores, viewport, themes, icons, AI dialogs |

The renderer never touches Node APIs. Everything native is an explicit method on
`SymCadBridge` in `src/shared/ipc.ts`, implemented in `src/main/index.ts`.

## Renderer modules

- `components/ribbon` — command catalogue (`commands.ts`), ribbon rendering,
  tool buttons. The catalogue is the single source of truth for command ids,
  labels, icon ids and grouping.
- `components/settings` — settings shell with section search, control primitives,
  icon manager, recovery and recent-design lists.
- `components/palette/CommandPalette.tsx` — Ctrl+K search over commands,
  settings, layout presets and recent designs.
- `components/shortcuts/ShortcutsDialog.tsx` — keyboard reference sheet.
- `components/layout/Viewport.tsx` — react-three-fiber canvas, orbit controls,
  viewport modes, background, FPS reporter, distance/angle measurement overlay,
  imported meshes.
- `features/geometry` — parametric part model, validation, CSG build, undo/redo.
- `features/mesh/meshIo.ts` — STL/OBJ parsing, scene export, scene-unit scaling.
- `features/ai` — OpenAI-compatible orchestrator and the vision/text dialog.
- `store/useAppStore.ts` — all persisted preferences (zustand + localStorage).
- `store/useToolStore.ts` — session tool state, measure mode/picks, imported
  meshes, scene registry, viewport canvas and FPS.
- `themes` — light/dark palettes, custom palette application, icon accent.
- `icons/registry.ts` — sanitising SVG loader for packaged and user icon packs.
- `i18n` — base `app.*` catalog plus `ui.*`, `ai.*` and workspace `ui.*` strings.

## Settings and persistence

`useAppStore` is persisted under `symcad-settings`. It holds general, appearance,
layout, icon, view, geometry, AI, file and diagnostics preferences, plus recent
designs. Defaults live in `defaultSettings`, which is also what "Restore defaults"
reapplies. The UI scale is clamped in the store's `set` action.

Layout arrangements are additionally exportable as JSON
(`format: "symcad-layout"`) through the settings dialog; older installs keep
their panel widths because state merges over defaults.

The main process stores `window-state.json` (size, position, maximised) in the
app data folder, and autosaves under `autosave/` with copies in
`autosave/history/auto-<timestamp>.symcad`. `autosave:list` feeds the recovery
list; `autosave:read` can read a named copy, validated against a safe filename.

## Launcher and Windows integration

Three launchers sit in the project root, all logging to `symcad-launch.log`:

- `SymCad.cmd` — visible bootstrap: finds Node (including a default install that
  is missing from `PATH`), runs `npm install` when Electron is absent, draws the
  icon, builds the current sources and starts Electron. `--fast` skips the build;
  `--debug` keeps the console attached with `ELECTRON_ENABLE_LOGGING=1`.
- `SymCad.vbs` — same flow without a console, rebuilding only when files under
  `src/` are newer than `out/renderer/index.html`. Failures open a message box
  and the log.
- `Create SymCad shortcut.vbs` — generates `build/icon.ico` if needed and writes
  `SymCad.lnk` (project folder, Desktop, Start menu) with
  `wscript.exe "…\SymCad.vbs"` as the target and the icon set via
  `IconLocation`. Windows cannot attach an icon to a `.cmd` file itself, which is
  why the shortcut exists.

Inside the app, the launcher button and **Settings › Windows integration** write a
shortcut with `shell.writeShortcutLink`: packaged builds point at the installed
executable, development runs at the Electron runtime with the project path and the
generated icon (falling back to `SymCad.cmd` when no build exists). The main
process sets the AppUserModelID, uses the icon on the window, and shows a short
branded splash window while the workspace loads.

`fileAssociations` in `package.json` registers `.symcad`; the main process reads
the file path from the command line and hands it to the renderer through
`document:take-pending`.

## Graphics fallback

Some Windows machines cannot start Chromium's GPU or utility child processes
(`GPU process launch failed: error_code=…`, then `GPU process isn't usable`, exit
code `0x80000003`), and the window dies immediately. The app always runs with
`--no-sandbox` and `--disable-gpu-sandbox` (it loads only local content, keeps
context isolation and never exposes Node to the page) and picks one of three
graphics modes:

| Mode | Switches | Effect |
|---|---|---|
| `hardware` | — | normal GPU rendering |
| `software` | `disableHardwareAcceleration`, `disable-gpu-compositing`, `enable-unsafe-swiftshader`, `use-angle=swiftshader` | SwiftShader, 3D available but slow |
| `single` | `no-sandbox`, `single-process`, `disable-gpu`, `disable-gpu-compositing` | one process, UI works, 3D canvas shows the fallback panel |

The mode comes from `--hardware` / `--safe-mode` / `--single-process-ui`, otherwise
from `<userData>/gpu-mode.txt` (legacy `safe-mode.flag` maps to `software`). A GPU
`child-process-gone` escalates the stored mode (hardware → software → single), and
a successful renderer load (`did-finish-load`) stores the working mode.

The launcher tries `hardware`, `software`, then `single`, five seconds each. If all
close, it starts Electron in the foreground with `ELECTRON_ENABLE_LOGGING=1` so
the console shows the real failure and the app log. The splash window is only
created in `hardware` mode: frameless always-on-top windows are a known source of
Chromium CHECK crashes when compositing is disabled. The renderer sandbox is off
while `contextIsolation` stays on and Node remains unavailable to the page. If
WebGL is unavailable, the viewport shows an explanatory panel instead of a blank
window.

## Geometry

The current engine builds a parametric plate (box minus two cylinders) with
`three-bvh-csg` and scales it by `1/25`, so one scene unit is 25 mm. Measurement
readouts and imported meshes convert with `MILLIMETRES_PER_UNIT`.

Imported meshes can be combined with the same library
(`features/mesh/boolean.ts`): each mesh's transform is baked into its geometry,
then `Evaluator` runs union, subtraction or intersection over the list and the
result replaces them as one mesh with an identity transform. The section view is
a renderer-level clipping plane (`gl.clippingPlanes`, normal pointing down,
constant = height in scene units) driven by `sectionEnabled`/`sectionOffset`.

This is a mesh prototype, not a B-Rep kernel. `features/geometry` is the seam
where an OpenCascade/Replicad worker would plug in: keep callers talking in
millimetres and returning triangle geometry plus a feature record.

## Icons

Bundled artwork is imported as raw SVG (`icon-themes/<category>/<name>.svg`) and
rendered through `CommandGlyph`, which replaces the cyan accent with the active
role colour. User packs live in `<userData>/icon-themes/<pack>/` with
`theme.json` and `mapping.json`; the main process validates and reads them, the
renderer sanitises the markup before injection.

Command order and visibility are preferences (`iconOrder`, `hiddenCommands`) and
are applied inside each ribbon group, so hiding a command hides it everywhere it
appears.

## AI

`features/ai/aiClient.ts` calls any OpenAI-compatible `chat/completions`
endpoint (local llama.cpp/Ollama or a remote provider), asks for a single JSON
object, validates it and maps dimensions onto the parametric part. Warnings are
returned as i18n keys. Nothing leaves the machine except the request to the
configured endpoint.

## Build and packaging

- `SymCad.cmd` / `SymCad.vbs` — bootstrap and launch; both build through
  `scripts/build.cmd`.
- `scripts/build.cmd` — sets `TEMP`/`TMP` to the project's `.tmp` folder and runs
  `npm run build`. Windows can deny esbuild the removal of its temp file in
  `%LOCALAPPDATA%\Temp` (antivirus, folder rights), which fails the final
  `vite:esbuild-transpile` step with `Access is denied`; the local temp folder
  avoids it.
- The renderer build uses `target: 'esnext'` and `minify: false` for the same
  reason: Electron 38 already runs a current Chromium, and skipping the final
  minify pass removes the failing esbuild call. Re-enable minification once the
  temp-file issue is gone.
- `npm run dev` — electron-vite dev server with HMR.
- `npm start` — runs the built app from `out/`.
- `npm run typecheck` — `tsc --noEmit`.
- `npm run icons` — regenerates `build/icon.ico`, `build/icon.png` and
  `assets/icons/symcad-*.png` from `scripts/generate-icons.mjs`.
- `npm run build:win` — icons, electron-vite build, then electron-builder
  (NSIS + portable, desktop and Start menu shortcuts, `.symcad` association).

## Known gaps

- B-Rep/OpenCascade, STEP/IGES import/export, sketch solver and PDF drawings.
- Free-floating dockable panels (current docking is left/right with resizing).
- Exit confirmation is a stored preference but not enforced on window close.
- Radius/diameter measurement (distance and three-point angle are implemented).
- AI applies parameters to the parametric model; it does not emit B-Rep code.
- Windows installer output has not been built or verified on a Windows 11 machine
  from this working copy.
