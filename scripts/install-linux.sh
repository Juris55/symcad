#!/usr/bin/env bash
# Installs the packaged Linux build as a normal application with a launcher.
#
#   npm run build:linux
#   npm run install:linux
#
# The AppImage is copied to ~/.local/bin, the icon to the icon theme and a
# .desktop entry is written, so SymCad appears in the application menu with its
# logo and can be pinned to the dock.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APPIMAGE="$(ls -1 "$ROOT"/dist/*.AppImage 2>/dev/null | head -n 1 || true)"
if [[ -z "$APPIMAGE" ]]; then
  echo "No AppImage found in dist/. Run: npm run build:linux" >&2
  exit 1
fi

BIN_DIR="$HOME/.local/bin"
ICON_DIR="$HOME/.local/share/icons/hicolor/512x512/apps"
APP_DIR="$HOME/.local/share/applications"
mkdir -p "$BIN_DIR" "$ICON_DIR" "$APP_DIR"

install -m 755 "$APPIMAGE" "$BIN_DIR/symcad.AppImage"
install -m 644 "$ROOT/build/icon.png" "$ICON_DIR/symcad.png"

cat > "$APP_DIR/symcad.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=SymCad
GenericName=CAD workspace
Comment=Local parametric CAD workspace
Exec=symcad.AppImage --no-sandbox %F
Icon=symcad
Terminal=false
Categories=Graphics;Engineering;3DGraphics;
MimeType=application/x-symcad;
StartupWMClass=SymCad
DESKTOP
chmod 644 "$APP_DIR/symcad.desktop"

update-desktop-database "$APP_DIR" >/dev/null 2>&1 || true
gtk-update-icon-cache "$HOME/.local/share/icons/hicolor" >/dev/null 2>&1 || true

echo "SymCad installed for this user:"
echo "  launcher : $BIN_DIR/symcad.AppImage"
echo "  menu     : $APP_DIR/symcad.desktop (search for SymCad)"
echo "Start it from the application menu or run: symcad.AppImage"
