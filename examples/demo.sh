#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ENV_FILE:-${ROOT_DIR}/.env}"
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  set -a
  source "${ENV_FILE}"
  set +a
fi

CONTROL_PLANE_URL="${CONTROL_PLANE_URL:-http://127.0.0.1:8317}"
RUNTIME_IMAGE="${RUNTIME_IMAGE:-vibe-work-runtime-agent:local}"
SANDBOX_ID=""

extract_sandbox_id() {
  grep -o '"sandboxId"[[:space:]]*:[[:space:]]*"[^"]*"' | head -n 1 | sed -E 's/.*"sandboxId"[[:space:]]*:[[:space:]]*"([^"]*)".*/\1/'
}

cleanup() {
  if [[ -n "${SANDBOX_ID}" ]]; then
    echo "[cleanup] delete sandbox: ${SANDBOX_ID}"
    curl -sS -X DELETE "${CONTROL_PLANE_URL}/sandboxes/${SANDBOX_ID}" >/dev/null || true
  fi
}
trap cleanup EXIT

echo "[1/5] create sandbox"
CREATE_RESP="$(curl -sS -X POST "${CONTROL_PLANE_URL}/sandboxes" \
  -H "content-type: application/json" \
  -d "{\"image\":\"${RUNTIME_IMAGE}\"}")"
SANDBOX_ID="$(printf '%s' "${CREATE_RESP}" | extract_sandbox_id)"
if [[ -z "${SANDBOX_ID}" ]]; then
  echo "failed to parse sandboxId"
  echo "${CREATE_RESP}"
  exit 1
fi
echo "sandboxId=${SANDBOX_ID}"

echo "[2/5] write file"
curl -sS -X POST "${CONTROL_PLANE_URL}/sandboxes/${SANDBOX_ID}/files/write" \
  -H "content-type: application/json" \
  -d '{"path":"/workspace/hello.txt","content":"hello vibe work"}'
echo

echo "[3/5] exec command"
curl -sS -X POST "${CONTROL_PLANE_URL}/sandboxes/${SANDBOX_ID}/exec" \
  -H "content-type: application/json" \
  -d '{"command":"cat /workspace/hello.txt"}'
echo

echo "[4/5] read logs"
curl -sS "${CONTROL_PLANE_URL}/sandboxes/${SANDBOX_ID}/logs?limit=20"
echo

echo "[5/5] delete sandbox"
curl -sS -X DELETE "${CONTROL_PLANE_URL}/sandboxes/${SANDBOX_ID}"
echo
SANDBOX_ID=""
