# SymCad towards SolidCraft

SolidCraft (`solidcraft.io`, `app.solidcraft.io`) is a good benchmark: an
open-source parametric CAD with a Rust B-Rep kernel (SolidCore), sketcher with
constraints, feature timeline, assemblies/joints, STEP exchange, a browser build,
MCP agent access, signed installers and documentation. This page maps what SymCad
has, what it lacks, and the order that closes the gap without breaking the
stability work that a paid beta needs.

## Feature comparison

| Area | SolidCraft | SymCad today | Gap / plan |
| --- | --- | --- | --- |
| Geometry kernel | B-Rep (`SolidCore`, port of SMLib) | Mesh CSG (`three-bvh-csg`) | Largest gap. Exact fillets/booleans and STEP need a B-Rep kernel (OpenCascade via WASM or a Rust kernel). |
| Sketches | Dimensions + geometric constraints + splines | Drawing tools, dimensions, many constraints | Add a proper constraint solver state (degrees of freedom, driving dimensions) and named parameters. |
| Timeline / parameters | Editable feature history + named parameters driving rebuilds | Feature tree and stored bases; generators rebuild | Named parameters (width, thickness, height) and a dependency graph over the tree. |
| Solid tools | Extrude, revolve, fillet, timeline edits | Extrude/revolve, fillet/chamfer, shell, draft, holes (shapes, tilt), threads, booleans, gears, pulleys, sheet metal | Broad, but mesh-based; reliability work continues (see `docs/beta-checklist.md`). |
| Assemblies | Components, joints, configurations | Multiple bodies, hinge mount, bolts/nuts | Joints/grounding and configurations are missing. |
| File exchange | Editable designs, STEP, meshes | `.symcad` (versioned), STL/OBJ/PLY/GLB | STEP/IGES import/export needs the B-Rep kernel; DXF planned. |
| Browser app | Full browser build | Electron desktop (renderer is web tech) | A browser build is feasible by isolating the filesystem/IPC layer behind an adapter, then shipping the Vite renderer. |
| AI | MCP server for agents | Optional AI text/image → parts | An MCP server can wrap the existing command layer. |
| Distribution | Signed desktop apps, browser, docs site, Discord | Portable/ZIP + installer scripts, README, update check | Code signing, a docs site and a public support channel are pending. |
| Languages | English (docs) | 8 UI languages + illustrated manual | SymCad leads here. |

## Phased plan

1. **Beta (now).** Finish the stability checklist: threads/draft/shell round-trip,
   large-part soak, signed builds, diagnostics/support, EULA/privacy, payments.
2. **Release engineering.** Signed Windows/macOS builds via CI, Linux AppImage/deb,
   in-app download with progress, changelog and a docs site.
3. **Parametric depth.** Named parameters, sketch constraint solver feedback,
   assemblies with joints/configurations, DXF export.
4. **B-Rep kernel.** Integrate an exact kernel (OpenCascade WASM is the shortest
   path; a Rust kernel is the long-term one). Route fillet/chamfer/boolean/STEP
   through it while keeping the mesh path as a fallback for imported models.
5. **Browser + agents.** Abstract storage/IPC behind an adapter for a browser
   build, then expose commands through an MCP server.

## Honest estimate

Matching SolidCraft's geometry quality and exchange formats is a multi-month
effort dominated by the B-Rep kernel and STEP, not by UI work. The stability,
packaging and support work already done is what makes a paid beta possible in the
meantime; the feature comparison above should drive the roadmap after 1.0.
