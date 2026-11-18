#!/usr/bin/env bash
# Copies the packaged macOS application to /Applications so it has the normal
# Dock/Launchpad launch button with the SymCad logo.
#
#   npm run build:mac
#   npm run install:mac
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
APP="$(find "$ROOT/dist" -maxdepth 3 -name 'SymCad.app' -type d 2>/dev/null | head -n 1 || true)"
if [[ -z "$APP" ]]; then
  echo "No SymCad.app found in dist/. Run: npm run build:mac" >&2
  exit 1
fi

TARGET="/Applications/SymCad.app"
rm -rf "$TARGET"
cp -R "$APP" "$TARGET"
# Remove the quarantine flag so the first start is not blocked by Gatekeeper when
# the build is unsigned; the app still shows the standard macOS warning.
xattr -dr com.apple.quarantine "$TARGET" 2>/dev/null || true

echo "SymCad installed: $TARGET"
echo "Launch it from Launchpad/Applications (the icon is the SymCad logo)."
