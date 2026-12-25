<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Eine lokale parametrische CAD-Umgebung**

Skizzen, Volumenkörper, Netze und Blech, ein illustriertes Handbuch und acht
Oberflächensprachen — ein Desktop-Programm, keine Cloud und kein Abonnement.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | **Deutsch** | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="800" alt="SymCad mit importiertem Oshkosh-M-ATV-Modell">

<a href="https://www.youtube.com/watch?v=xlqm5sjsy74"><img src="docs/screenshots/demo.gif" width="800" alt="SymCad-Demovideo: von der Skizze zum präzisen 3D-Modell, Parameter, die das Modell neu aufbauen, und ein fertiges Bauteil für den Export"></a>

</div>

## Was es ist

SymCad ist eine Desktop-CAD-Umgebung für mechanische Bauteile und die tägliche
Konstruktion: ein Fusion-artiges Menüband, ein Feature-Baum, ein 3D-Viewport und
ein Eigenschaftenfenster, dazu vollständige Einstellungen, farbige Befehlssymbole
und ein illustriertes Handbuch in jeder unterstützten Sprache.

Das Programm arbeitet **lokal**. Entwürfe, Einstellungen, Icon-Pakete und die
Wiederherstellungsgeschichte bleiben auf deinem Rechner. Die einzige
Netzwerkanfrage ist die von dir konfigurierte AI-Anfrage — und nur, wenn du einen
AI-Befehl verwendest.

## Status

SymCad ist jetzt in der Beta-Phase. Es ist für echte Arbeit nutzbar, aber noch Beta:

- Die Geometrie ist parametrisch und netzbasiert. Ein echter B-Rep-Kern,
  STEP/IGES-Austausch und PDF-Zeichnungen sind **noch nicht umgesetzt**.
- Das Dokumentformat kann sich zwischen Versionen ändern; sichere wichtige
  `.symcad`-Dateien regelmäßig.
- Builds sind nicht signiert. Windows zeigt eventuell SmartScreen, macOS verlangt
  beim ersten Start right-click → **Open**.

## Funktionen

- **Arbeitsbereich** — Design, Solid, Surface, Mesh, Sheet Metal, Tools, Inspect
  und Insert; andockbare Panels; Layout-Presets; Befehlspalette (`Ctrl+K`).
- **Skizzieren** — Linien, Bögen, Kreise, Ellipsen, Splines, Vielecke, Nuten,
  Text, Randbedingungen, Maße und Konstruktionsgeometrie.
- **Volumenkörper** — Extrude, Revolve, Sweep, Loft, Fillet, Chamfer, Shell,
  Bohrungen, Muster, Spiegeln, Boolesche Operationen und Grundkörper.
- **Netze** — STL/OBJ-Import und -Export, Bearbeiten von Position, Drehung und
  Maßstab.
- **Prüfen** — Abstands- und Dreipunktwinkelmessung, Shaded-, Wireframe- und
  Ghost-Modus, Screenshots.
- **Oberfläche** — helles und dunkles Theme, eigene Paletten, Icon-Pakete,
  Oberflächenskalierung, konfigurierbare Panels und Mauszuordnung.
- **Wiederherstellung** — Autosave-Verlauf, zuletzt verwendete Entwürfe und
  Wiederherstellung aus den Einstellungen.
- **AI (optional)** — Bild-/Zeichnungsanalyse und Text-to-CAD über einen beliebigen
  OpenAI-kompatiblen Endpoint, den du konfigurierst.
- **Sprachen** — Lettisch, Russisch, Englisch, Ukrainisch, Deutsch, Litauisch,
  Estnisch und Kasachisch.

## Neu in 0.13.77

- **Rust/WASM-FEA-Kernel.** Die Festigkeitsanalyse von Bauteilen läuft jetzt in einem nach WebAssembly kompilierten Rust-Kernel: Voxelisierung, Aufbau der Steifigkeitsmatrix und Lösung des Gleichungssystems. Der TypeScript-Solver bleibt als Rückfallweg erhalten, und beide Wege liefern dieselben Zahlen.
- **Rust/WASM-Netzkernel.** Das Modul `rust/mesh-core` übernimmt beim Export-Reparaturlauf das Verschweißen von Eckpunkten, das Teilen von T-Verbindungen (T-Junctions), die Dreiecksorientierung, die Reinheitsprüfung `isClean`, das Aufheben doppelter Flächen `cancelDuplicateFaces`, das Füllen kleiner Löcher `fillSmallHoles` und das Schließen von Zwei-Kanten-Schlitzen `closeTwoEdgeSlits`. `isClean` ist 10–13,5× schneller, das Ergebnis ist identisch. Das vollständige `repairForExport` ist 2–4× schneller.
- **Schnellere Berechnung.** Bei Demo-Teilen in der höchsten Auflösung 16 ist die Rust/WASM-FEA 3–4× schneller als TypeScript (zum Beispiel Gehäusekörper 66,7 ms → 16,8 ms).
- **Prüfungen.** Neue Tests vergleichen beide Wege und prüfen, ob die erzeugten WASM-Dateien zum Rust-Quellcode passen. CI ignoriert Typecheck- und Testfehler nicht mehr.
- **Montagebaum-Panel.** Oben im linken Panel erscheint der Montagebaum mit Wurzel, Komponenten und verschachtelten Unterbaugruppen. Unterbaugruppen lassen sich einklappen, mit der Stift-Schaltfläche umbenennen und per Drag-and-drop verschieben: eine Komponente in eine andere Gruppe oder an die Wurzel, eine Gruppe in eine andere Gruppe oder an die Wurzel.
- **Kleineres Paket und Download.** Die STL-Dateien des Lernmodells (~37 MB) sind nicht mehr im Paket enthalten. Sie werden bei Bedarf Teil für Teil in einem Ladedialog mit Fortschrittsbalken und Prozenten heruntergeladen und im lokalen Cache gespeichert. Schlägt ein Download fehl, zeigt der Dialog die Schaltfläche **Erneut versuchen**.
- **Präzises AutoTrace.** Beim Hinzufügen eines Skizzen- oder Zeichnungsbildes erkennt AutoTrace automatisch Linien (auch schräge), runde Bohrungen, Eckenschnittpunkte, Endpunkte und Kreismittelpunkte und erzeugt daraus Skizzengeometrie, Schlüsselpunkte und Hauptmaße. Das Panel zeigt eine Zusammenfassung der gefundenen Punkte, Linien und Kreise. Die neuen Texte sind in allen 8 Sprachen verfügbar.
- **STEP/IGES und Browser-Build.** STEP- und IGES-Export/Import sind durch Tests abgesichert. `npm run build:web` baut eine Browser-Version nach `out/web/` mit lokalem Dateiauswähler, Downloads und `localStorage`-Speicher. In Chrome gegen `out/web/` geprüft: Öffnen einer `.symcad`-Datei mit echtem Dateiauswähler, `Ctrl+S`-Download, Speichern der Bibliothek und Wiederherstellung des Autosaves nach einem Neuladen.

Vollständige Liste in `docs/release-0.13.77.md`.

## Download

Sobald Builds veröffentlicht sind, findest du sie unter **[GitHub Releases](https://github.com/Juris55/symcad/releases)**.

| System | Paket |
| --- | --- |
| Windows 10/11 x64 | portable EXE oder ZIP |
| Linux x64 (glibc 2.35+) | AppImage oder DEB |
| macOS 12+ | DMG für Apple Silicon oder Intel |

Die portable Windows-EXE muss nicht installiert werden. Linux-Pakete sind ein
einzelnes AppImage oder ein normales DEB. macOS-Builds sind nicht signiert; beim
ersten Start right-click → **Open** → **Open** verwenden.

## MCP-Server für KI-Agenten

SymCad hat einen lokalen MCP-Server (Model Context Protocol) im Nur-Lese-Modus. Er nutzt nur die eingebauten Node-Module und benötigt keine zusätzlichen Pakete:

```bash
npm run mcp
```

Der Server läuft über Standardein- und -ausgabe (JSON-RPC 2.0, eine Nachricht pro Zeile) und bietet drei Werkzeuge:

- `list_designs` — listet `.symcad`-Dateien im Ordner `demo/` mit ihren Netznamen auf;
- `inspect_design` — zeigt Dokumentname, Version sowie Skizzen- und Netzgrößen;
- `check_mesh` — prüft ein Netz für den Export: offene Kanten, Nicht-Mannigfaltigkeitskanten, entartete Dreiecke, Abmessungen in Millimetern und Volumen.

Beispiel für die MCP-Client-Konfiguration:

```json
{ "mcpServers": { "symcad": { "command": "node", "args": ["scripts/symcad-mcp.mjs"] } } }
```

Der Server liest nur `.symcad`-Dateien im Projektordner und stellt keine Netzwerkverbindungen her.

## Aus dem Quellcode bauen

Erfordert Node.js 22 oder neuer.

```bash
npm ci
npm run build          # Produktions-Bundle in out/
npm run build:win      # Windows portable + ZIP + Installer
npm run build:linux    # Linux AppImage + DEB (unter Linux oder CI)
npm run build:mac:both # macOS DMG für arm64 und x64 (unter macOS oder CI)
```

Der GitHub-Actions-Workflow in `.github/workflows/release.yml` baut alle drei
Systeme und lädt die Installer als Artefakte hoch. Ein Versions-Tag erstellt
zusätzlich ein GitHub Release.

Beide Rust/WASM-Kernel sind bereits in `src/renderer/features/analysis/feaCoreBinary.ts` und
`src/renderer/features/mesh/meshCoreBinary.ts` eingebettet, daher braucht ein normaler Build kein Rust.
Wenn du den Quellcode von `rust/fea-core` oder `rust/mesh-core` änderst, führe `npm run build:fea-wasm` oder
`npm run build:mesh-wasm` aus (erfordert `rustup target add wasm32-unknown-unknown`).
`npm run check:fea-wasm`, `npm run check:mesh-wasm` und die Tests prüfen, ob die erzeugten Dateien aktuell sind.

## Sprachen

Oberfläche und illustriertes Handbuch sind in acht Sprachen verfügbar: Lettisch,
Russisch, Englisch, Ukrainisch, Deutsch, Litauisch, Estnisch und Kasachisch. Die
Sprache lässt sich jederzeit unter **Settings → General** ändern.

## License

SymCad is released under the GNU General Public License v3.0. See [LICENSE](LICENSE).

## Hinweise zu Drittanbietern

SymCad enthält Electron, React, three.js und weitere Open-Source-Komponenten.
Ihre Lizenzen stehen in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Links

- GitHub: [Juris55/symcad](https://github.com/Juris55/symcad)
- Problem melden: [WhatsApp-Gruppe](https://chat.whatsapp.com/HkyARxgulJ4IDYx6qpba1Q)
- Problem melden: [Telegram-Gruppe](https://t.me/+bSep_eObQ-82MTk0)

---

**SymCad 0.13.77** · lokale CAD-Umgebung
