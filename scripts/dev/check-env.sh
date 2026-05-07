#!/usr/bin/env bash
set -euo pipefail

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "missing: $1"
    exit 1
  fi
}

DEFAULT_JAVA_21_HOME="/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home"
if [[ -n "${VIBE_WORK_JAVA_HOME:-}" ]]; then
  export JAVA_HOME="${VIBE_WORK_JAVA_HOME}"
elif [[ -x "${DEFAULT_JAVA_21_HOME}/bin/java" ]]; then
  export JAVA_HOME="${DEFAULT_JAVA_21_HOME}"
fi

if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

need java
need mvn
need node
need pnpm
need docker

echo "java: $(java -version 2>&1 | head -n 1)"
echo "mvn: $(mvn -version | head -n 1)"
echo "node: $(node --version)"
echo "pnpm: $(pnpm --version)"
echo "docker: $(docker --version)"
echo "ok"
