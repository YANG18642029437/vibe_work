#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JAR_PATH="${1:-${ROOT_DIR}/apps/control-plane-java/control-plane-app/target/control-plane-app-0.1.0.jar}"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env}"

if [[ ! -f "${JAR_PATH}" ]]; then
  echo "jar not found: ${JAR_PATH}" >&2
  echo "build first: mvn -pl control-plane-app -am -DskipTests package" >&2
  exit 1
fi

if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  set -a
  source "${ENV_FILE}"
  set +a
fi

JAVA_BIN="java"
if [[ -n "${JAVA_HOME:-}" ]]; then
  JAVA_BIN="${JAVA_HOME}/bin/java"
fi

exec "${JAVA_BIN}" -jar "${JAR_PATH}"
