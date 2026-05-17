#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

exec bash "${SCRIPT_DIR}/with-env.sh" control-plane \
  mvn -f "${ROOT_DIR}/apps/control-plane/pom.xml" -pl control-plane-app -am spring-boot:run "$@"
