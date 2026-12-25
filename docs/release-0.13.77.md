# SymCad 0.13.77 — Beta: Rust/WASM FEA and mesh kernels

**SymCad 0.13.77 Beta** adds two Rust kernels compiled to WebAssembly. The FEA kernel (`rust/fea-core`) performs voxelization, stiffness-matrix assembly and the linear solve. The mesh kernel (`rust/mesh-core`) performs export repair: vertex welding, T-junction splitting, orientation, the cleanliness check, duplicate-face cancellation, small-hole filling and two-edge slit closing. The TypeScript paths remain as fallbacks. The numbers do not change, while FEA analysis becomes 3–4× faster and `repairForExport` becomes 2–4× faster. The assembly tree now supports nested subassemblies, renaming and drag-and-drop moving. The tutorial model downloads with a progress dialog and a retry button on failure. There is also a browser build with local storage for files and the library.

## Downloads

### Windows
**Windows 10/11 · x64**
- [Portable EXE · x64 — `SymCad-0.13.77-portable-x64.exe`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-portable-x64.exe)
- [Portable ZIP · x64 — `SymCad-0.13.77-win.zip`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-win.zip)

### Linux
**glibc 2.35+ · x64**
- [AppImage · x86_64 — `SymCad-0.13.77-x86_64.AppImage`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-x86_64.AppImage)
- [DEB package · amd64 — `SymCad-0.13.77-amd64.deb`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-amd64.deb)

### macOS
**macOS 12+ · Apple Silicon / Intel**
- [Disk image · Apple Silicon — `SymCad-0.13.77-arm64.dmg`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-arm64.dmg)
- [Disk image · Intel — `SymCad-0.13.77-x64.dmg`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-x64.dmg)
- [ZIP archive · Apple Silicon — `SymCad-0.13.77-arm64.zip`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-arm64.zip)
- [ZIP archive · Intel — `SymCad-0.13.77-x64.zip`](https://github.com/Juris55/symcad/releases/download/v0.13.77/SymCad-0.13.77-x64.zip)

## 1. Rust/WASM FEA kernel

- **New Rust crate `rust/fea-core`.** No external dependencies. It compiles to `wasm32-unknown-unknown`, and the result is `fea_core.wasm` (42.4 KiB, no imports). The Rust side needs no extra loader code.
- **Voxelization on the Rust side.** `symcad_voxelize` converts a triangle mesh into a voxel grid with the same rules as the TypeScript version: the same cell selection, the same 24,000-cell limit and the same thin-wall rule.
- **Matrix for free degrees of freedom only.** `symcad_solve_static` builds the stiffness matrix only for nodes that are not fixed and solves the system with a Jacobi-preconditioned conjugate gradient. Fixed rows and columns are not counted.
- **TypeScript fallback path.** If WASM is unavailable or returns an error, `analyzeStatic` automatically switches to the TypeScript solver. Both paths return the same numbers.
- **Single element matrix.** On the TypeScript side, `buildMatrix` now computes the element stiffness matrix once for all elements instead of per element. The TypeScript path is therefore ~1.4–1.9× faster, making the comparison with Rust fairer.
- **Loading.** The kernel is loaded at application start (`main.tsx`) and used automatically afterwards. The module is embedded in the generated `src/renderer/features/analysis/feaCoreBinary.ts` as base64. This works in Electron, where the page is loaded from `file://` and `fetch` to a `.wasm` file does not work, as well as in the Vite build and Node tests.
- **Where users see it.** Tools → Advanced tools → FEA, Simulation → Part strength and the manufacturing report with load cases use the same `analyzeStatic` function. The interface is unchanged.

### Mesh kernel (`rust/mesh-core`)

- **New Rust crate `rust/mesh-core`.** No external dependencies. It compiles to `wasm32-unknown-unknown`, and the result is `mesh_core.wasm` (79.0 KiB with no imports; 108.5 KiB after adding hole and slit passes).
- **Vertex welding.** `symcad_weld_vertices` merges vertices that share one position using spatial hashing. The rules match the TypeScript `weldByPosition`.
- **Fast cleanliness check (`isClean`).** `symcad_is_clean` checks whether the mesh is already repair-free: no degenerate triangles, no duplicate faces and exactly two uses per edge. `repairForExport` calls it before repair unless `force` is `true`. It is 10–13.5× faster than the TypeScript version (see section 2). Indexed and non-indexed meshes are supported.
- **Duplicate-face cancellation (`cancelDuplicateFaces`).** `symcad_cancel_duplicate_faces` cancels coincident duplicate faces: opposite-facing copies remove each other, same-facing copies keep one. The order matches the TypeScript version. In each repair cycle it is 2.7–3.6× faster (see section 2).
- **T-junction splitting and orientation.** `symcad_split_tjunctions` splits long edges at points that lie on them, and `symcad_orient_triangles` gives every closed shell a consistent direction. Both mirror the TypeScript functions `splitTJunctions` and `orientTrianglesConsistently`.
- **Hole filling and slit closing.** `symcad_fill_small_holes` and `symcad_close_two_edge_slits` mirror the TypeScript functions `fillSmallHoles` and `closeTwoEdgeSlits`, including hole-contour triangulation with ear clipping. The TypeScript path remains as a fallback. Results are identical on both synthetic meshes and demo parts.
- **`repairForExport` becomes 2–4× faster.** Export repair (`src/renderer/features/mesh/repair.ts`) now uses the Rust kernel for vertex welding, T-junction splitting and triangle orientation. The remaining repair steps are still TypeScript. If WASM is unavailable, the old TypeScript path remains.
- **Loading.** The kernel is loaded at application start (`main.tsx`) together with the FEA kernel. The loading and fallback code is shared by both kernels (`utils/wasmKernel.ts`).

## 2. Speed measurements

Measured on real demo parts at the highest resolution 16 (median of 5 runs, Windows, Node 25). Both paths produce identical results: elements, nodes, iterations, stress and deformation.

| Demo part | Elements | TypeScript | Rust/WASM | Speed-up |
| --- | --- | --- | --- | --- |
| Box body (`Kastite_ar_vacinu`) | 275 | 66.7 ms | 16.8 ms | 3.98× |
| Canister lid | 265 | 54.7 ms | 13.8 ms | 3.95× |
| Universal handle | 214 | 49.0 ms | 13.7 ms | 3.58× |
| Microphone stand body | 85 | 38.5 ms | 10.9 ms | 3.54× |
| Microphone holder | 72 | 14.7 ms | 4.7 ms | 3.09× |

At resolution 10 the gain is 4.1–6.3×. Larger parts with more elements gain more, because matrix assembly and the solve are the heaviest steps.

**`repairForExport` (median of 5 runs).** The result is identical: vertex difference 0, open edges 0.

| Demo part | Triangles | TypeScript | Rust/WASM | Speed-up |
| --- | --- | --- | --- | --- |
| Box body | 18,800 | 260.6 ms | 95.7 ms | 2.72× |
| Canister lid | 15,736 | 265.8 ms | 64.2 ms | 4.14× |
| Microphone stand bracket | 6,436 | 163.3 ms | 79.1 ms | 2.06× |

After moving T-junction splitting and orientation (another run, median of 5): Box body 163.4 → 43.7 ms (3.74×), Canister lid 145.9 → 59.3 ms (2.46×), Stand bracket 148.3 → 56.8 ms (2.61×).

**`isClean` (median of 7 runs, TS → WASM).** Both paths agree in every case.

| Demo part | Triangles | TypeScript | Rust/WASM | Speed-up |
| --- | --- | --- | --- | --- |
| Box body | 18,800 | 106.8 ms | 10.7 ms | 10.0× |
| Canister lid | 15,736 | 97.2 ms | 9.1 ms | 10.7× |
| Microphone stand bracket | 6,436 | 31.5 ms | 2.7 ms | 11.5× |

After repair (full cycle to completion): Box body 129.1 → 9.6 ms (13.5×), Canister lid 110.0 → 8.5 ms (12.9×), Stand bracket 40.8 → 3.9 ms (10.6×).

**`cancelDuplicateFaces` (median of 7 runs, TS → WASM).** The result is identical. Duplicate faces were added to the demo part triangles so both cancellation paths are exercised.

| Demo part | Triangles (input → output) | TypeScript | Rust/WASM | Speed-up |
| --- | --- | --- | --- | --- |
| Box body | 18,950 → 18,800 | 11.7 ms | 3.22 ms | 3.62× |
| Canister lid | 15,886 → 15,736 | 8.5 ms | 2.52 ms | 3.38× |
| Microphone stand bracket | 6,586 → 6,436 | 3.7 ms | 1.41 ms | 2.65× |

Full `repairForExport` after moving this step (median of 5 runs): Box body 195.5 → 46.8 ms (4.18×), Canister lid 176.7 → 56.9 ms (3.11×), Stand bracket 146.8 → 55.9 ms (2.63×).

After moving holes and slits (median of 3 runs, Windows, Node 25): Box body 212.4 → 67.1 ms (3.17×), Canister lid 95.8 → 24.0 ms (3.99×), Microphone stand bracket 102.2 → 37.5 ms (2.72×), Pop filter holder 94.7 → 45.6 ms (2.07×). Both paths produce identical results.

**`fillSmallHoles` directly (median of 7 runs, demo parts with cut faces).** Input meshes are pre-repaired demo parts with 120–200 faces cut out so genuine hole contours appear. Added triangle counts and their order match in both paths (e.g. Body 211/211).

| Demo part | Triangles | TypeScript | Rust/WASM | Speed-up |
| --- | --- | --- | --- | --- |
| Box body | 18,600 | 4.96 ms | 3.93 ms | 1.26× |
| Canister lid | 8,170 | 2.78 ms | 1.75 ms | 1.59× |
| Microphone stand bracket | 7,578 | 1.55 ms | 1.19 ms | 1.31× |

## 3. Building and checks

- **`npm run build:fea-wasm`** rebuilds `rust/fea-core` to WebAssembly and rewrites `feaCoreBinary.ts`. **`npm run build:mesh-wasm`** does the same for `rust/mesh-core` and `meshCoreBinary.ts`. `npm run build:wasm` builds both kernels at once. Rust tooling with the `wasm32-unknown-unknown` target is required (`rustup target add wasm32-unknown-unknown`). The crates have no dependencies, so the build works offline. Both build scripts share `scripts/build-wasm.mjs`.
- **`npm run check:fea-wasm` and `npm run check:mesh-wasm`** verify that `feaCoreBinary.ts` and `meshCoreBinary.ts` match the current Rust source. Tests check the same automatically. If Rust code is changed without rebuilding, the check fails with a message asking to run the corresponding `npm run build:*-wasm`.
- **CI needs no Rust.** The generated `feaCoreBinary.ts` and `meshCoreBinary.ts` are committed, so GitHub Actions builds only the JavaScript side.
- **Version in exports and reports.** STEP, IGES, B-Rep, drawings, the simulation report, part label printing and the combined G-code now take the version from `package.json` (`src/renderer/utils/appVersion.ts`), so they no longer contain hard-coded `0.13.76` strings.
- **CI error handling.** `.github/workflows/release.yml` no longer ignores typecheck and test failures (`continue-on-error` removed). A broken build now stops the release. After typecheck and unit tests, the workflow runs `npm run test:web` before building installers, so a release cannot ship with broken browser file exchange.
- **Tests.** `tests/fea-wasm.test.ts` compares the Rust and TypeScript paths on a box and on a real demo part at resolution 16. `tests/mesh-wasm.test.ts` compares export repair, `isClean`, `cancelDuplicateFaces`, T-junction splitting, hole filling (including a demo part with cut faces) and slit closing on synthetic meshes and real demo parts (including indexed meshes), and verifies the generated file hash. New tests: `tests/assembly-tree.test.ts` (nested tree, cycle prevention), `tests/advanced-tools.test.ts` (STEP and IGES export/import), `npm run test:assembly-tree-model` (browser e2e for the assembly tree and model download with progress and retry). `npm run typecheck`, `npm run build`, `npm run build:web` and `npm run test:web` pass; `npm run test:web` checks Chrome, Edge and Firefox (if Edge or Firefox is not installed, that step is skipped).

## 4. MCP server for AI agents

- **Local MCP server.** `scripts/symcad-mcp.mjs` (`npm run mcp`) speaks JSON-RPC 2.0 over standard input and output. It has no extra packages and opens no network connections.
- **Three tools.** `list_designs` lists `.symcad` files in the `demo/` folder; `inspect_design` shows the document name, version, sketches and mesh sizes; `check_mesh` checks a mesh for export (open edges, non-manifold edges, degenerate triangles, dimensions in millimetres, volume).
- **Security.** The server reads only `.symcad` files inside the project folder. Paths outside it are rejected.
- **Tests.** `tests/mcp-server.test.ts` launches the server and checks the tool list, a demo file inspection, mesh checking and path rejection.

## 5. Assembly tree panel

- **Visible assembly tree.** A **Assembly tree** panel sits at the top of the left overview panel. It shows the assembly root, components and nested subassemblies with their components.
- **Nested subassemblies.** A subassembly may be inside another subassembly (`subassembly.parentId`). The tree is built by `src/renderer/features/assembly/tree.ts`; a missing or cyclic parent moves the group to the root so it is not lost.
- **Renaming.** Every subassembly has a pencil button. It opens an input with the current name and renames all components in the group.
- **Drag-and-drop moving.** A component can be dragged onto another subassembly or onto the root. A subassembly can be dragged onto another subassembly (becoming a nested group) or onto the root. Cycles are rejected.
- **Model synchronization.** The tree is built from the same `assemblyInfo.subassembly` data used by assembly tools. Creating, renaming, moving or dissolving a subassembly updates the tree immediately.
- **Click selects a component.** Clicking a component selects it and opens the Properties panel. The eye button shows or hides the component.
- **Component.** `src/renderer/components/assembly/AssemblyTreePanel.tsx`. E2E check: `npm run test:assembly-tree-model`.

## 6. Downloadable tutorial model

- **STL files are no longer in the bundle.** The 6 STL files of the Oshkosh M-ATV tutorial model (~37 MB total) moved from `assets/models/truck/` to `content/models/truck/`. They are not loaded into the Vite build, so the renderer bundle is ~37 MB smaller.
- **Download on demand.** When the user inserts the model from the library, the main process fetches the files from the release assets (`github.com/Juris55/symcad-downloads/releases/download/v<version>/model-truck-<part>.stl`). Assets are uploaded by `scripts/publish-release.mjs` and the GitHub Actions release workflow.
- **Cache.** Downloaded files are stored in `<userData>/models/truck/`. The next insertion works offline. If a download fails, the user sees an error message.
- **Development mode.** When the application is unpacked (`app.isPackaged` is not `true`), the main process reads files from `content/models/truck/`, so the model also works without a release.
- **Progress and retry.** The renderer loads parts one by one in a separate loading dialog (`TruckLoadDialog`) with a part counter "Loading model… 1/6 … 6/6", percentages and a progress bar. If a part fails, the dialog shows the error and **Try again** and **Close** buttons; retry starts loading again, and already cached parts return immediately.
- **Code and tests.** `src/main/tutorialModels.ts` contains the download, cache and path logic. `tests/tutorial-models.test.ts` tests path construction, unknown-part rejection, the development folder, download, cache and errors. The renderer uses `window.symcad.loadTutorialModel`. The browser e2e checks progress and retry: `npm run test:assembly-tree-model`.

## 7. File exchange and the browser build

- **STEP and IGES.** Export and import are in Advanced tools: STEP writes faceted B-Rep (AP214, `FACETED_BREP` with `POLY_LOOP`), IGES writes type 106 paths. Both read triangles back. Tests: `tests/advanced-tools.test.ts`.
- **Browser build.** `npm run build:web` builds the renderer to `out/web/` with `vite.web.config.ts`; `npm run preview:web` shows it. Without the Electron preload bridge, `src/renderer/webBridge.ts` installs a `window.symcad` replacement with an `isWeb: true` flag: file open via file picker, save via download, library and autosave in `localStorage`, model cache in Cache Storage, external links via `window.open`. The renderer detects browser mode via `isWeb` and hides or disables actions that need the main process (opening folders, shortcuts, icon pack import, problem report sending, update check) with the explanation "This action is available only in the SymCad desktop version."; if such a function is called directly, the bridge returns a readable failure. The browser bridge is not installed in the Electron build.
- **Browser autosave history.** In the browser build, each autosave copy is stored once under the key `symcad-web-autosave-copy:<file>`. The history index `symcad-web-autosave-history` contains only references with a time (`{ file, savedAt }`), while the latest copy key `symcad-web-autosave` references that copy (`{ file, savedAt }`). If `historyLimit` is `0`, the latest content is stored directly under `symcad-web-autosave`. The rules match the main process: `historyLimit` 0–50 (default 10), copy file name `auto-<time>.symcad`, oldest copies are deleted above the limit, `readAutosave(file)` reads a copy by file name, and `listAutosaves()` returns copies with time and size in bytes. If `localStorage` is full, the oldest copies are deleted to save the new one; if there is not enough room even for one copy, the latest content stays as the only autosave. The Settings "Recovery copies" section lists and restores these copies. The browser `localStorage` quota limits capacity.
- **Persistent browser check (`npm run test:web`).** The command runs `npm run build:web` and then runs `node scripts/e2e/web-build-check.mjs` three times: with `chrome`, `edge` and `firefox`. The script serves `out/web/` with a small `node:http` static server on `127.0.0.1` and checks the production build without a window. Chrome and Edge use CDP (`scripts/e2e/cdp.mjs`), while Firefox uses the built-in WebDriver BiDi protocol (`scripts/e2e/bidi.mjs`), so file open and download are compared across two engines. The browser can be selected with `chrome`, `edge` or `firefox` or with `SYMCAD_WEB_BROWSER`; paths can be set with `CHROME_PATH`, `EDGE_PATH` and `FIREFOX_PATH`. If Edge or Firefox is not found, that step prints `SKIP` and exits successfully; missing Chrome is an error.
  - `window.symcad` is installed and returns the version from `package.json` (`0.13.77`).
  - A category `WebTestCat` added through the Library dialog is saved in `localStorage`, found by `loadLibrary` and visible in the dialog again after page reload.
  - A real `.symcad` file (`Web Open Test`) opens with `Ctrl+O` and the file picker; the file name appears in the document title.
  - Cancelling the file picker (`cancel`) leaves the open document unchanged and does not block the next open.
  - A corrupted `.symcad` file is rejected with the message "The file is corrupted: it is not valid JSON.", and the open document remains unchanged.
  - In `openMeshFile`, the file picker accepts `.stl, .obj, .3mf, .ply, .glb, .gltf, .step, .stp, .iges, .igs`; the test reads a `.step` and `.iges` file and checks their contents (`dataBase64`).
  - `Ctrl+S` downloads `Web Open Test.symcad` with valid `format: symcad` JSON.
  - `exportFile` with `encoding: 'base64'` downloads exact bytes (`Hello WEB`), and invalid file-name characters are replaced with `-` (`A/B:C*D?.bin` → `A-B-C-D-.bin`).
  - Autosave is empty at start; `saveAutosave` returns `true`, `readAutosave` returns the latest content. With `historyLimit: 2` the two newest history copies remain (B and C), the older copy is deleted; `historyLimit: 0` stores the latest content directly in `symcad-web-autosave` and leaves the history index unchanged. Copies can be read by file name and have a size in bytes. The history index holds only `{ file, savedAt }`, and each copy is stored once under `symcad-web-autosave-copy:<file>`.
  - With a small simulated `localStorage` quota, older copies are deleted, the new autosave is stored, and it is stored once with a reference in the latest key.
  - After page reload the application restores the autosaved document automatically (`Web Autosave Test`).
  - The Settings "Recovery copies" section lists both saved copies with date, size and a Restore button; the older copy's button restores the selected copy (`Web Autosave B`).
  - Settings checks that browser-only unavailable actions are hidden or disabled with the explanation "This action is available only in the SymCad desktop version.": folder buttons, Windows integration shortcuts, report test button, update check and icon pack import, folder opening and reload. The problem report dialog shows the explanation, while WhatsApp, email and copy buttons are disabled.
  - After a second reload the library category `WebTestCat` is still visible in the library dialog.
  - The check works in Google Chrome, Microsoft Edge and Mozilla Firefox; in all browsers file open, cancel, corrupted-file rejection, STEP/IGES selection, `Ctrl+S` download and `exportFile` file-name cleaning behave identically.
  - Sketch AutoTrace panel and image upload: the button is disabled before an image; after uploading a small test PNG (120 × 90, black rectangle outline) the image appears on the canvas, AutoTrace enables automatically and finds geometry (4 points, 4 lines, 0 circles, 2 dimensions), and the button disables it and re-enables it with the same result.
  - There are no console or page errors (noise such as `favicon` 404 is ignored).
  - Run on 23.12.2026 with `npm run test:web`: Google Chrome 159.0.8154.113, Microsoft Edge 159.0.4402.70 and Mozilla Firefox 148.0.2 — 43 check points in each browser, `ALL CHECKS PASSED`. `npm run typecheck` also passed.

### Precise AutoTrace sketch

- **Automatic recognition after adding an image.** In Design → Create sketch → AutoTrace, selecting a sketch or drawing image immediately runs precise AutoTrace. It finds lines (including slanted ones), circular holes, endpoints, corner intersections and circle centres, and creates sketch geometry, key points and main dimensions from them.
- **Cleaner lines.** The image is converted to a black-and-white grid and thinned to one-pixel centre lines, so thick outlines do not produce double lines. Hough line search finds horizontal, vertical and slanted edges; nearby near-horizontal/vertical lines are straightened. Line ends are snapped to precise corner intersections.
- **Circles and holes.** Circle outlines are recognised by radius/centre voting and perimeter checking. Each found circle creates a `circle` element, a centre point and a diameter dimension.
- **Key points and dimensions.** Each line endpoint, corner, line intersection, circle centre and point where a line ends on a circle outline becomes a `point` element. Overall width and height linear dimensions are added automatically (attached to edge points if any) along with each circle's diameter dimension. The largest found dimension is chosen automatically for calibration.
- **Drawing dimension recognition (OCR).** After adding an image, AutoTrace also reads drawing dimension labels (for example `90`, `12.5`, `Ø18`, `R5`) from a separate sharper raster (up to 1000 px) and shows them in the panel and in a notification. Digits and prefixes are recognised with built-in templates, and labels are grouped into horizontal and vertical (including 90°-rotated) texts. 5×7 OCR does not change the image scale automatically, because it can misread handwritten or slanted text. Set the sketch to 1:1 with manual calibration by entering a known dimension, or with the width in millimetres field `Width (mm)` in the panel.
- **Re-running and cleanup.** Turning AutoTrace off, removing the image or changing the width removes previously generated lines, points, circles and dimensions so the sketch does not keep duplicates. The panel shows a summary: how many points, lines, circles and dimensions were found.
- **Localization.** The new messages, summary and AutoTrace panel hint are translated into all 8 application languages (`lv, ru, en, de, uk, lt, et, kk`).
- **Checked with a real drawing.** AutoTrace was checked with a hand-drawn plate (90 × 60 mm, two Ø18 mm holes) and a technical drawing with dimension lines, centre lines and text. Corners of thick lines are no longer treated as small circles, thin outline lines survive even after scaling between pixel centres, and dimension lines and text are excluded from geometry. The panel no longer inherits the sketch canvas SVG size, so icons, the button and the summary stay in place in all 8 languages; the vertical dimension label is placed in the upper quarter so it does not cover the hole diameter labels.
- **Checked in the production browser build (23.12.2026).** The AutoTrace panel and image upload are part of the persistent check `npm run test:web` (`scripts/e2e/web-build-check.mjs`). It generates a small PNG image with a rectangle outline, uploads it in the sketch panel and verifies that the button is disabled before the image, the image appears on the canvas after upload, AutoTrace enables automatically and finds 4 points, 4 lines and 2 dimensions, and the button disables and re-enables it with the same result.
- **Tests.** `tests/sketch-extras.test.ts` checks a rectangle drawing's corners, lines and width/height, a round hole's centre, radius and diameter, an empty image and skipping already recognised geometry. The old `traceImageToLines` path and its tests are also kept.

## 7.1 Tutorial and start screen

- **"What's new in 0.13.77".** The start screen button, side menu and toolbar star now open the new chapter `whats-new-01377`. It describes the 0.13.77 changes with nine steps and six localized screenshots in all 8 languages (`lv, ru, en, de, uk, lt, et, kk`).
- **Shared source.** The chapter text is in `src/shared/tutorial/whatsNew1377.json` (title, summary, long description and 9 steps in each language). `tests/tutorial-content.test.ts` checks key equality, translation presence and that every gallery image has a localized file `assets/tutorial/loc-<language>-v77-*.png`.
- **Images.** New images: `v77-assembly-tree.png`, `v77-model-download.png`, `v77-fea.png`, `v77-mesh.png`, `v77-autotrace-ocr.png`, `v77-browser.png` — each in 8 languages, plus base copies.
- **Updated AutoTrace OCR text and images (23.12.2026).** The summary, long description and step `st_v77_5` in all 8 languages now say that OCR reads dimension labels but does not change the scale; 1:1 is set manually with "Known (mm)" or "Width (mm)". The screenshots `v77-autotrace-ocr.png` and `loc-<language>-v77-autotrace-ocr.png` were retaken (`scripts/e2e/localized-autotrace-ocr-shots.mjs`): they show a loaded drawing, recognised dimensions and manual calibration. `tests/tutorial-content.test.ts` checks these texts in all 8 languages.

## 8. Limitations and release readiness

- FEA is still a voxel hexahedral mesh with linear elastic analysis. It is a fast check tool, not a certified simulation.
- The Rust kernels currently cover FEA and mesh vertex welding, T-junction splitting, orientation, `isClean`, duplicate-face cancellation, hole filling and two-edge slit closing. Short-defect collapse, boundary clamping and edge rounding remain JavaScript. The geometry core is still mesh-based.
- The MCP server is read-only. It does not create or modify models.
- The assembly tree supports nested subassemblies, but the new-subassembly creation dialog still creates only one group; nesting is done by dragging in the tree.
- AutoTrace reads drawing dimension texts (digits 0–9, `Ø`, `R`, dot and comma) and shows them as a suggestion, but does not change the scale automatically. It works with printed, straight (including 90°-rotated) green/technical inscriptions on a light background. It may miss handwritten, blurred, too small or foreign-language lettering. Always set the scale manually: with a known dimension in the calibration section or with the image width in millimetres in the `Width (mm)` field.
- The browser version does not include installer updates, folder opening, shortcut creation, icon pack import or problem report sending. The interface hides or disables these actions and explains that they are available only in the desktop version. Desktop window controls (minimise, maximise, close), the start screen Close button and the Settings "Recovery copies", "Start maximised" and "Confirm before closing" options are still shown in the browser but do nothing or have limited effect. Large models and the library are limited by browser storage space; downloading from GitHub in the browser may be blocked by CORS depending on the asset server.
- The publisher must do the following before a paid release: code signing (Windows Authenticode, Apple Developer ID), installer checks on real Linux and macOS systems, legal name and email in the privacy policy, and confirming the rights to the tutorial model and icons. These cannot be done from the code repository alone.
- The tutorial model can be inserted with an internet connection the first time. After that, files are cached and work offline. A real download from the GitHub release has not yet been verified before the assets are published.

## 9. Updating

0.13.77 Beta is available on the [download page](https://symcad.id.lv/lv/download/) and in the GitHub releases:

- [Juris55/symcad releases](https://github.com/Juris55/symcad/releases/tag/v0.13.77)
- [Juris55/symcad-downloads releases](https://github.com/Juris55/symcad-downloads/releases/tag/v0.13.77)

Windows: `SymCad-0.13.77-portable-x64.exe` and `SymCad-0.13.77-win.zip`. Linux: `SymCad-0.13.77-x86_64.AppImage` and `SymCad-0.13.77-amd64.deb`. macOS: `SymCad-0.13.77-arm64.dmg`, `SymCad-0.13.77-x64.dmg` and the matching ZIP files.
