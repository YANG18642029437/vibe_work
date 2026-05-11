#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

if [[ ! -f "${ROOT_DIR}/.env" ]]; then
  echo "[start-agent-dialog] .env not found; running with process environment only." >&2
fi

exec bash "${ROOT_DIR}/scripts/with-env.sh" pnpm --dir apps/agent-dialog dev "$@"
