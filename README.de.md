<div align="center">

<img src="build/icon.png" width="112" alt="SymCad">

# SymCad

**Eine lokale parametrische CAD-Umgebung**

Skizzen, Volumenkörper, Netze und Blech, ein illustriertes Handbuch und acht
Oberflächensprachen — ein Desktop-Programm, keine Cloud und kein Abonnement.

[English](README.md) | [Latviešu](README.lv.md) | [Русский](README.ru.md) | [Українська](README.uk.md) | **Deutsch** | [Lietuvių](README.lt.md) | [Eesti](README.et.md) | [Қазақша](README.kk.md)

<img src="SymCad-1.png" width="900" alt="SymCad mit importiertem Oshkosh-M-ATV-Modell">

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

## Neu in 0.13.76

- **16 professionelle Funktionen.** Benannte Parameter, Parameter-Sweep und Variantenvergleich, benannte Ansichten, Einstellungsprofile, Ansichtseinstellungen, Schnittebene und Deckkraft, lokale Materialbibliothek, Messungen und Masse, Gleichungskurven, Skizzen-Import und -Export DXF/SVG, AutoTrace-Steuerung, umbelegbare Tastenkürzel, Design-Eigenschaften, Vorlage für Exportdateinamen und lokalisierte Icon-Namen.
- **Simulation.** Bauteilfestigkeit (linear-elastische FEA), Baugruppenbewegung mit Gelenken und Kollisionsprüfung, Funktionsprüfung und HTML-Bericht.
- **Sechs neue Werkzeuge.** Rippe und Rohr im Teile-Editor, die Registerkarte „Prüfen“ (Inspect), URDF-Export, Sichtbarkeit der Konstruktionsgeometrie und die Vorschau für Rundungen mit vielen Kanten.
- **Beta-Kanal und Lokalisierung.** Beta-Update-Kanal, Dialoge und Menüs des Hauptprozesses in 8 Sprachen, Unicode- und mehrseitige PDF-Zeichnungen, 3MF-Export und STL-Einheitenskalierung.
- **Prüfungen.** 825 Tests bestanden (4 übersprungen), Audits in 8 Sprachen und ein 200-Befehle-Audit ohne Fehler.

Vollständige Liste in `docs/release-0.13.76.md`.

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

**SymCad 0.13.76** · lokale CAD-Umgebung
