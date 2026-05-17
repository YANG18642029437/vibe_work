#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

exec bash "${SCRIPT_DIR}/with-env.sh" web bash -lc '
  export VITE_AGENT_DIALOG_BASE_URL="${VITE_AGENT_DIALOG_BASE_URL:-http://127.0.0.1:${AGENT_DIALOG_PORT:-8787}}"
  exec pnpm --dir "$1/apps/web" dev --host "${WEB_HOST:-127.0.0.1}" --port "${WEB_PORT:-5173}" "${@:2}"
' start-web "${ROOT_DIR}" "$@"
