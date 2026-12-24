#!/bin/bash
set -eu
cd "$(dirname "$0")"
command -v node >/dev/null || { echo 'Install Node.js 22 or later first.'; exit 1; }
node -e 'if(parseInt(process.versions.node)<22){console.error("Node 22 or later is required");process.exit(1)}'
if ! node -e 'require("express");require("better-sqlite3")(":memory:").close()' 2>/dev/null; then
  npm ci
fi
export PORT="${PORT:-4000}"
if curl --silent --output /dev/null "http://127.0.0.1:$PORT"; then
 echo "Port $PORT is in use. Try PORT=4100 bash start-mac.command"; exit 1
fi
( for attempt in {1..45}; do
 if curl -fs "http://127.0.0.1:$PORT/api/health" | grep -q '"version":"7.0"'; then
  open "http://localhost:$PORT"; break
 fi
 sleep 1
done ) &
exec npm start
