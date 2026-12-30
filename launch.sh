#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

PORT="${PORT:-3456}"
URL="http://localhost:${PORT}"
LOG_FILE="$SCRIPT_DIR/data/launch.log"

fail() {
  echo "[PrepStream] $*" >&2
  exit 1
}

check_health() {
  node -e "fetch(process.argv[1], { signal: AbortSignal.timeout(2000) }).then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" "$URL/api/health" >/dev/null 2>&1
}

open_browser() {
  if command -v xdg-open >/dev/null 2>&1; then
    xdg-open "$URL" >/dev/null 2>&1 || true
  elif command -v gio >/dev/null 2>&1; then
    gio open "$URL" >/dev/null 2>&1 || true
  else
    echo "[PrepStream] Open $URL in your browser."
  fi
}

command -v node >/dev/null 2>&1 || fail "Node.js 22 LTS is required. Install Node.js and try again."

if ! command -v ffmpeg >/dev/null 2>&1 || ! command -v ffprobe >/dev/null 2>&1; then
  echo "[PrepStream] Warning: ffmpeg/ffprobe not found. Thumbnails and codec fallback will be limited."
fi

if [ ! -d node_modules ] || [ ! -f server/dist/index.js ] || [ ! -f server/public/index.html ]; then
  echo "[PrepStream] Running first-time setup..."
  if [ ! -d node_modules ]; then
    npm install
  fi
  npm run setup
  npm run build
fi

if check_health; then
  echo "[PrepStream] Already running at $URL"
  open_browser
  exit 0
fi

mkdir -p "$SCRIPT_DIR/data"
NO_BROWSER=1 PORT="$PORT" nohup node server/dist/index.js >"$LOG_FILE" 2>&1 &
echo $! > "$SCRIPT_DIR/data/prepstream.pid"
echo "[PrepStream] Starting server..."

for _ in $(seq 1 60); do
  if check_health; then
    echo "[PrepStream] Ready at $URL"
    open_browser
    exit 0
  fi
  sleep 0.5
done

fail "Server did not become ready. Check $LOG_FILE"
