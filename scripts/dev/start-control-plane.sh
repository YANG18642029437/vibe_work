#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

exec bash "${ROOT_DIR}/scripts/with-env.sh" control-plane \
  mvn -f apps/control-plane/pom.xml -pl control-plane-app -am spring-boot:run "$@"
