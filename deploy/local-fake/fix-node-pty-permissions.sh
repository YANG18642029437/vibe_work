#!/usr/bin/env bash
set -euo pipefail

TARGET_DIR="${1:-apps/agent-dialog}"

if [[ "${TARGET_DIR}" != /* ]]; then
  ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
  TARGET_DIR="${ROOT_DIR}/${TARGET_DIR}"
fi

if [[ ! -d "${TARGET_DIR}/node_modules" ]]; then
  exit 0
fi

# node-pty relies on spawn-helper on macOS. Some pnpm installs can lose the
# executable bit in node_modules, which causes "posix_spawnp failed" when a
# terminal is created. Fix only local install artifacts and ignore non-macOS
# or missing helper paths.
find "${TARGET_DIR}/node_modules" \
  -path "*/node-pty/prebuilds/darwin-*/spawn-helper" \
  -type f \
  -exec chmod +x {} + 2>/dev/null || true
