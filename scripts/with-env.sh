#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

if [[ -f "${ROOT_DIR}/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "${ROOT_DIR}/.env"
  set +a
fi

DEFAULT_JAVA_21_HOME="/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home"
if [[ -n "${VIBE_WORK_JAVA_HOME:-}" ]]; then
  export JAVA_HOME="${VIBE_WORK_JAVA_HOME}"
elif [[ -x "${DEFAULT_JAVA_21_HOME}/bin/java" ]]; then
  export JAVA_HOME="${DEFAULT_JAVA_21_HOME}"
fi

if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

exec "$@"
