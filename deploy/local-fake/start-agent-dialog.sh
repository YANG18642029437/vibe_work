#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

if [[ ! -f "${SCRIPT_DIR}/.env.agent-dialog" ]]; then
  echo "[start-agent-dialog] deploy/local-fake/.env.agent-dialog not found; running with process environment only." >&2
fi

"${SCRIPT_DIR}/fix-node-pty-permissions.sh" apps/agent-dialog

exec bash "${SCRIPT_DIR}/with-env.sh" agent-dialog pnpm --dir "${ROOT_DIR}/apps/agent-dialog" dev "$@"
