#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

if [[ ! -f "${ROOT_DIR}/.env.agent-dialog" && ! -f "${ROOT_DIR}/.env" ]]; then
  echo "[start-agent-dialog] .env.agent-dialog/.env not found; running with process environment only." >&2
fi

"${ROOT_DIR}/scripts/dev/fix-node-pty-permissions.sh" apps/agent-dialog

exec bash "${ROOT_DIR}/scripts/with-env.sh" agent-dialog pnpm --dir apps/agent-dialog dev "$@"
