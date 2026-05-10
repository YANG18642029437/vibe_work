#!/usr/bin/env bash
set -euo pipefail

CONTROL_PLANE_BASE_URL="${CONTROL_PLANE_BASE_URL:-http://127.0.0.1:8080}"
PROVIDER="${PROVIDER:-codex}"
PROJECT_NAME="${PROJECT_NAME:-Session Runtime Smoke $(date +%s)}"
MESSAGE_ONE="${MESSAGE_ONE:-请回复 OK。}"
MESSAGE_TWO="${MESSAGE_TWO:-请再回复 DONE。}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-40}"
REQUIRE_SUCCESSFUL_ASSISTANT="${REQUIRE_SUCCESSFUL_ASSISTANT:-false}"
REQUIRE_FAKE_MODE="${REQUIRE_FAKE_MODE:-false}"

BROWSER_A="browser_smoke_a_$(date +%s)"
BROWSER_B="browser_smoke_b_$(date +%s)"
RUN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/vibe-work-session-smoke.XXXXXX")"
STREAM_A_FILE="${RUN_DIR}/stream_a.sse"
STREAM_RECONNECT_FILE="${RUN_DIR}/stream_reconnect.sse"
STREAM_B_FILE="${RUN_DIR}/stream_b.sse"

STREAM_A_PID=""
STREAM_RECONNECT_PID=""
STREAM_B_PID=""

resolve_sandbox_mode() {
  if [[ -n "${VIBE_WORK_SANDBOX_MODE:-}" ]]; then
    printf '%s' "${VIBE_WORK_SANDBOX_MODE}"
    return 0
  fi
  if [[ "${VIBE_WORK_FAKE_SANDBOX:-true}" == "true" ]]; then
    printf '%s' "fakeSandbox"
  else
    printf '%s' "dockerOpenSandbox"
  fi
}

cleanup() {
  for pid in "${STREAM_A_PID}" "${STREAM_RECONNECT_PID}" "${STREAM_B_PID}"; do
    if [[ -n "${pid}" ]] && kill -0 "${pid}" 2>/dev/null; then
      kill "${pid}" 2>/dev/null || true
      wait "${pid}" 2>/dev/null || true
    fi
  done
}

trap cleanup EXIT

json_get() {
  local path="$1"
  node -e '
const path = process.argv[1].split(".");
const input = require("node:fs").readFileSync(0, "utf8");
const json = JSON.parse(input);
let value = json;
for (const key of path) value = value?.[key];
if (value === undefined || value === null) process.exit(2);
process.stdout.write(String(value));
' "$path"
}

wait_for_pattern() {
  local file="$1"
  local pattern="$2"
  local label="$3"
  local timeout="$4"
  local waited=0
  while (( waited < timeout )); do
    if [[ -f "${file}" ]] && grep -qE "${pattern}" "${file}"; then
      return 0
    fi
    sleep 1
    waited=$((waited + 1))
  done

  echo "ERROR: 等待超时 (${label})，${timeout}s 内未命中 pattern=${pattern}"
  if [[ -f "${file}" ]]; then
    echo "---- ${file} (tail) ----"
    tail -n 80 "${file}" || true
  fi
  if [[ -f "${file}.err" ]]; then
    echo "---- ${file}.err (tail) ----"
    tail -n 80 "${file}.err" || true
  fi
  exit 1
}

start_stream() {
  local browser_client_id="$1"
  local output_file="$2"
  local last_event_id="${3:-}"
  local url="${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/events/stream?browserClientId=${browser_client_id}"

  if [[ -n "${last_event_id}" ]]; then
    curl -sS -N --http1.1 -H "Last-Event-ID: ${last_event_id}" "${url}" >"${output_file}" 2>"${output_file}.err" &
  else
    curl -sS -N --http1.1 "${url}" >"${output_file}" 2>"${output_file}.err" &
  fi
  echo "$!"
}

send_message() {
  local browser_client_id="$1"
  local message_id="$2"
  local text="$3"

  local payload
  payload="$(MESSAGE_ID="${message_id}" BROWSER_CLIENT_ID="${browser_client_id}" MESSAGE_TEXT="${text}" node -e '
const payload = {
  messageId: process.env.MESSAGE_ID,
  input: { text: process.env.MESSAGE_TEXT, attachments: [] },
  client: { browserClientId: process.env.BROWSER_CLIENT_ID }
};
process.stdout.write(JSON.stringify(payload));
')"

  local response
  response="$(
    curl -fsS -X POST "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/messages" \
      -H "content-type: application/json" \
      -d "${payload}"
  )"

  local accepted
  accepted="$(printf '%s' "${response}" | json_get "accepted")"
  if [[ "${accepted}" != "true" ]]; then
    echo "ERROR: 消息未被接受: ${response}"
    exit 1
  fi
}

echo "[1/8] 创建项目: ${PROJECT_NAME}"
SANDBOX_MODE="$(resolve_sandbox_mode)"
echo "sandboxMode=${SANDBOX_MODE}"
if [[ "${REQUIRE_FAKE_MODE}" == "true" ]] && [[ "${SANDBOX_MODE}" != "fakeSandbox" ]]; then
  echo "ERROR: REQUIRE_FAKE_MODE=true，但当前 sandboxMode=${SANDBOX_MODE}"
  exit 1
fi

create_project_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects" \
    -H "content-type: application/json" \
    -d "{\"name\":\"${PROJECT_NAME}\",\"description\":\"session runtime smoke\",\"provider\":\"${PROVIDER}\"}"
)"
PROJECT_ID="$(printf '%s' "${create_project_response}" | json_get "data.projectId")"
echo "projectId=${PROJECT_ID}"

echo "[2/8] 创建/恢复项目 session（browser A）"
create_session_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects/${PROJECT_ID}/session" \
    -H "content-type: application/json" \
    -d "{\"browserClientId\":\"${BROWSER_A}\"}"
)"
AGENT_DIALOG_BASE_URL="$(printf '%s' "${create_session_response}" | json_get "data.sandbox.agentDialogPublicBaseUrl")"
AGENT_DIALOG_SESSION_ID="$(printf '%s' "${create_session_response}" | json_get "data.session.agentDialogSessionId")"
SANDBOX_STATUS="$(printf '%s' "${create_session_response}" | json_get "data.sandbox.sandboxStatus")"

if [[ "${SANDBOX_STATUS}" != "ready" ]]; then
  echo "ERROR: sandboxStatus=${SANDBOX_STATUS}，期望 ready"
  exit 1
fi

echo "agentDialogBaseUrl=${AGENT_DIALOG_BASE_URL}"
echo "agentDialogSessionId=${AGENT_DIALOG_SESSION_ID}"

echo "[3/8] 建立 SSE 连接（browser A）"
STREAM_A_PID="$(start_stream "${BROWSER_A}" "${STREAM_A_FILE}")"
wait_for_pattern "${STREAM_A_FILE}" '^event: connected$' "browser A connected" "${TIMEOUT_SECONDS}"
CONNECTED_SEQ_A="$(awk '/^id: /{id=$2} /^event: connected$/{print id; exit}' "${STREAM_A_FILE}")"
if [[ -z "${CONNECTED_SEQ_A}" ]]; then
  echo "ERROR: 未提取到 browser A 的 connected seq"
  exit 1
fi

echo "[4/8] 发送第一条消息"
send_message "${BROWSER_A}" "msg_smoke_one" "${MESSAGE_ONE}"
wait_for_pattern "${STREAM_A_FILE}" '^event: message.user$' "message.user after first send" "${TIMEOUT_SECONDS}"
if [[ "${REQUIRE_SUCCESSFUL_ASSISTANT}" == "true" ]]; then
  wait_for_pattern "${STREAM_A_FILE}" '^event: assistant.message$' "assistant.message after first send" "${TIMEOUT_SECONDS}"
else
  wait_for_pattern "${STREAM_A_FILE}" '^event: turn.completed$' "turn.completed after first send" "${TIMEOUT_SECONDS}"
fi

echo "[5/8] 模拟断线重连（browser A with Last-Event-ID=${CONNECTED_SEQ_A}）"
if [[ -n "${STREAM_A_PID}" ]] && kill -0 "${STREAM_A_PID}" 2>/dev/null; then
  kill "${STREAM_A_PID}" 2>/dev/null || true
  wait "${STREAM_A_PID}" 2>/dev/null || true
fi
STREAM_A_PID=""
STREAM_RECONNECT_PID="$(start_stream "${BROWSER_A}" "${STREAM_RECONNECT_FILE}" "${CONNECTED_SEQ_A}")"
wait_for_pattern "${STREAM_RECONNECT_FILE}" '^event: connected$' "browser A reconnect connected" "${TIMEOUT_SECONDS}"
wait_for_pattern "${STREAM_RECONNECT_FILE}" '^event: message.user$' "browser A reconnect replay message.user" "${TIMEOUT_SECONDS}"

echo "[6/8] 建立第二个浏览器连接触发接管（browser B）"
STREAM_B_PID="$(start_stream "${BROWSER_B}" "${STREAM_B_FILE}")"
wait_for_pattern "${STREAM_B_FILE}" '^event: connected$' "browser B connected" "${TIMEOUT_SECONDS}"
wait_for_pattern "${STREAM_RECONNECT_FILE}" '^event: browser.takeover$' "browser A receive browser.takeover" "${TIMEOUT_SECONDS}"

echo "[7/8] 使用 browser B 再发一条消息，验证接管后可继续"
send_message "${BROWSER_B}" "msg_smoke_two" "${MESSAGE_TWO}"
wait_for_pattern "${STREAM_B_FILE}" '^event: message.user$' "browser B message.user" "${TIMEOUT_SECONDS}"
if [[ "${REQUIRE_SUCCESSFUL_ASSISTANT}" == "true" ]]; then
  wait_for_pattern "${STREAM_B_FILE}" '^event: assistant.message$' "browser B assistant.message" "${TIMEOUT_SECONDS}"
else
  wait_for_pattern "${STREAM_B_FILE}" '^event: turn.completed$' "browser B turn.completed" "${TIMEOUT_SECONDS}"
fi

echo "[8/8] Smoke 通过"
echo "日志目录: ${RUN_DIR}"
echo "  - ${STREAM_A_FILE}"
echo "  - ${STREAM_RECONNECT_FILE}"
echo "  - ${STREAM_B_FILE}"
