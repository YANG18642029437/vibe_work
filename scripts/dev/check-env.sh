#!/usr/bin/env bash
set -euo pipefail

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "missing: $1"
    exit 1
  fi
}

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
