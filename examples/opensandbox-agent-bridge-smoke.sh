#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${AGENT_BRIDGE_SMOKE_PORT:-18787}"
BASE_URL="http://127.0.0.1:${PORT}"
LOG_FILE="${ROOT_DIR}/tmp/agent-bridge-smoke.log"
REAL_CODEX_SMOKE="${REAL_CODEX_SMOKE:-false}"

mkdir -p "${ROOT_DIR}/tmp"

bash "${ROOT_DIR}/scripts/with-env.sh" pnpm --filter @vibe-work/agent-bridge build >/dev/null

if curl -fsS "${BASE_URL}/healthz" >/dev/null 2>&1; then
  echo "${BASE_URL} is already serving healthz; set AGENT_BRIDGE_SMOKE_PORT to a free port or stop the existing server" >&2
  exit 1
fi

(
  cd "${ROOT_DIR}"
  AGENT_BRIDGE_PORT="${PORT}" \
  AGENT_BRIDGE_HOST="127.0.0.1" \
  AGENT_BRIDGE_WORKSPACE_PATH="${ROOT_DIR}" \
  AGENT_BRIDGE_DEFAULT_PROVIDER="codex" \
  bash ./scripts/with-env.sh pnpm --filter @vibe-work/agent-bridge start
) >"${LOG_FILE}" 2>&1 &
SERVER_PID=$!

cleanup() {
  kill "${SERVER_PID}" >/dev/null 2>&1 || true
  wait "${SERVER_PID}" >/dev/null 2>&1 || true
}
trap cleanup EXIT

for _ in {1..60}; do
  if ! kill -0 "${SERVER_PID}" >/dev/null 2>&1; then
    echo "agent-bridge server exited before health check" >&2
    tail -n 120 "${LOG_FILE}" >&2 || true
    exit 1
  fi
  if curl -fsS "${BASE_URL}/healthz" >/dev/null 2>&1; then
    break
  fi
  sleep 0.2
done

curl -fsS "${BASE_URL}/healthz" | grep -q '"ok":true'
SESSION_JSON="$(curl -fsS -X POST "${BASE_URL}/v1/sessions" \
  -H 'content-type: application/json' \
  -d '{"provider":"codex"}')"
SESSION_ID="$(SESSION_JSON="${SESSION_JSON}" node -e 'const data = JSON.parse(process.env.SESSION_JSON); process.stdout.write(data.bridgeSessionId)')"

if [[ -z "${SESSION_ID}" ]]; then
  echo "failed to create bridge session" >&2
  exit 1
fi

if [[ "${REAL_CODEX_SMOKE}" == "true" ]]; then
  if [[ -z "${OPENAI_API_KEY:-}" ]]; then
    echo "REAL_CODEX_SMOKE=true requires OPENAI_API_KEY" >&2
    exit 1
  fi
  curl -fsS -X POST "${BASE_URL}/v1/sessions/${SESSION_ID}/messages" \
    -H 'content-type: application/json' \
    -d '{"messageId":"smoke-1","text":"Say hello in one short sentence."}' >/dev/null
  STREAM_LOG="${ROOT_DIR}/tmp/agent-bridge-smoke-stream.log"
  : >"${STREAM_LOG}"
  curl -fsS -N "${BASE_URL}/v1/sessions/${SESSION_ID}/events/stream" >"${STREAM_LOG}" &
  STREAM_PID=$!
  STREAM_DEADLINE=$((SECONDS + 60))
  STREAM_RESULT=""
  while (( SECONDS < STREAM_DEADLINE )); do
    if grep -q "event: complete" "${STREAM_LOG}"; then
      STREAM_RESULT="complete"
      kill "${STREAM_PID}" >/dev/null 2>&1 || true
      wait "${STREAM_PID}" >/dev/null 2>&1 || true
      break
    fi
    if grep -q "event: error" "${STREAM_LOG}"; then
      STREAM_RESULT="error"
      kill "${STREAM_PID}" >/dev/null 2>&1 || true
      wait "${STREAM_PID}" >/dev/null 2>&1 || true
      break
    fi
    if ! kill -0 "${STREAM_PID}" >/dev/null 2>&1; then
      wait "${STREAM_PID}"
      echo "SSE stream exited before event: complete" >&2
      tail -n 80 "${STREAM_LOG}" >&2 || true
      exit 1
    fi
    sleep 0.2
  done
  if [[ "${STREAM_RESULT}" == "error" ]]; then
    echo "agent bridge emitted error event" >&2
    tail -n 80 "${STREAM_LOG}" >&2 || true
    exit 1
  fi
  if [[ "${STREAM_RESULT}" != "complete" ]]; then
    kill "${STREAM_PID}" >/dev/null 2>&1 || true
    wait "${STREAM_PID}" >/dev/null 2>&1 || true
    echo "timed out waiting for event: complete" >&2
    tail -n 80 "${STREAM_LOG}" >&2 || true
    exit 1
  fi
fi

echo "agent-bridge smoke passed: ${SESSION_ID}"
