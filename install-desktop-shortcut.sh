#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
ICON_DIR="${XDG_DATA_HOME:-$HOME/.local/share}/icons"

chmod +x "$SCRIPT_DIR/launch.sh" 2>/dev/null || true
mkdir -p "$APP_DIR" "$ICON_DIR"

ICON_PATH="$ICON_DIR/prepstream-local.svg"
cat > "$ICON_PATH" <<'SVG'
<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="28" fill="#0B0D10"/>
  <rect x="18" y="18" width="92" height="92" rx="22" fill="#13161C" stroke="#252B36" stroke-width="2"/>
  <circle cx="64" cy="64" r="28" fill="#3B82F6"/>
  <path d="M56 49.5 L82 64 L56 78.5 Z" fill="#F3F4F6"/>
</svg>
SVG

DESKTOP_FILE="$APP_DIR/prepstream-local.desktop"
cat > "$DESKTOP_FILE" <<EOF
[Desktop Entry]
Type=Application
Name=PrepStream Local
Comment=Offline YouTube-style LMS for exam preparation
Exec="$SCRIPT_DIR/launch.sh"
Icon=$ICON_PATH
Terminal=false
Categories=Education;AudioVideo;Video;
StartupNotify=true
EOF

chmod +x "$DESKTOP_FILE"
if command -v update-desktop-database >/dev/null 2>&1; then
  update-desktop-database "$APP_DIR" >/dev/null 2>&1 || true
fi

echo "Installed desktop shortcut: $DESKTOP_FILE"
echo "Icon: $ICON_PATH"
