#!/usr/bin/env bash
set -euo pipefail

CONTROL_PLANE_BASE_URL="${CONTROL_PLANE_BASE_URL:-http://127.0.0.1:8080}"
PROVIDER="${PROVIDER:-codex}"
WORKSPACE_FIXTURE="${WORKSPACE_FIXTURE:-/tmp/vibe-work-smoke-workspace}"
REQUIRE_PREVIEW_READY="${REQUIRE_PREVIEW_READY:-false}"
REQUIRE_RUNTIME_TOKEN="${REQUIRE_RUNTIME_TOKEN:-false}"
REQUIRE_APPROVAL="${REQUIRE_APPROVAL:-false}"
TIMEOUT_SECONDS="${TIMEOUT_SECONDS:-25}"
REQUIRE_FAKE_MODE="${REQUIRE_FAKE_MODE:-false}"

PROJECT_NAME="${PROJECT_NAME:-Workbench Runtime Smoke $(date +%s)}"
BROWSER_CLIENT_ID="browser_smoke_$(date +%s)"
RUN_DIR="$(mktemp -d "${TMPDIR:-/tmp}/vibe-work-workbench-smoke.XXXXXX")"
STREAM_FILE="${RUN_DIR}/events.sse"
STREAM_PID=""
FIXTURE_REL_PATH="src/smoke-fixture.txt"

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
  if [[ -n "${STREAM_PID}" ]] && kill -0 "${STREAM_PID}" 2>/dev/null; then
    kill "${STREAM_PID}" 2>/dev/null || true
    wait "${STREAM_PID}" 2>/dev/null || true
  fi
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

json_try_get() {
  local path="$1"
  node -e '
const path = process.argv[1].split(".");
const input = require("node:fs").readFileSync(0, "utf8");
const json = JSON.parse(input);
let value = json;
for (const key of path) value = value?.[key];
if (value === undefined || value === null) process.exit(0);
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
  return 1
}

echo "[0/10] 准备工作区 fixture: ${WORKSPACE_FIXTURE}"
SANDBOX_MODE="$(resolve_sandbox_mode)"
echo "sandboxMode=${SANDBOX_MODE}"
if [[ "${REQUIRE_FAKE_MODE}" == "true" ]] && [[ "${SANDBOX_MODE}" != "fakeSandbox" ]]; then
  echo "ERROR: REQUIRE_FAKE_MODE=true，但当前 sandboxMode=${SANDBOX_MODE}"
  exit 1
fi

mkdir -p "${WORKSPACE_FIXTURE}/src"
printf 'export const smokeFixture = "ok"\n' > "${WORKSPACE_FIXTURE}/${FIXTURE_REL_PATH}"

echo "[1/10] 创建项目"
create_project_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects" \
    -H "content-type: application/json" \
    -d "{\"name\":\"${PROJECT_NAME}\",\"description\":\"workbench runtime smoke\",\"provider\":\"${PROVIDER}\"}"
)"
PROJECT_ID="$(printf '%s' "${create_project_response}" | json_get "data.projectId")"
echo "projectId=${PROJECT_ID}"

echo "[2/10] 创建/恢复 session"
create_session_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects/${PROJECT_ID}/session" \
    -H "content-type: application/json" \
    -d "{\"browserClientId\":\"${BROWSER_CLIENT_ID}\",\"workspacePath\":\"${WORKSPACE_FIXTURE}\"}"
)"
AGENT_DIALOG_BASE_URL="$(printf '%s' "${create_session_response}" | json_get "data.sandbox.agentDialogPublicBaseUrl")"
AGENT_DIALOG_SESSION_ID="$(printf '%s' "${create_session_response}" | json_get "data.session.agentDialogSessionId")"
RUNTIME_AUTH_MODE="$(printf '%s' "${create_session_response}" | json_get "data.runtimeAccess.authMode")"
RUNTIME_ACCESS_TOKEN="$(printf '%s' "${create_session_response}" | json_try_get "data.runtimeAccess.accessToken")"
echo "agentDialogBaseUrl=${AGENT_DIALOG_BASE_URL}"
echo "agentDialogSessionId=${AGENT_DIALOG_SESSION_ID}"
echo "runtimeAccess.authMode=${RUNTIME_AUTH_MODE}"

if [[ "${REQUIRE_RUNTIME_TOKEN}" == "true" ]]; then
  if [[ "${RUNTIME_AUTH_MODE}" != "bearer" ]] || [[ -z "${RUNTIME_ACCESS_TOKEN}" ]]; then
    echo "ERROR: 要求 runtime token，但当前 authMode=${RUNTIME_AUTH_MODE} accessToken=${RUNTIME_ACCESS_TOKEN:-<empty>}"
    exit 1
  fi
fi

runtime_curl() {
  if [[ -n "${RUNTIME_ACCESS_TOKEN}" ]]; then
    curl -fsS -H "authorization: Bearer ${RUNTIME_ACCESS_TOKEN}" "$@"
  else
    curl -fsS "$@"
  fi
}

echo "[3/10] 读取 workspace 文件树"
file_list_response="$(
  runtime_curl "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/workspace/files"
)"
ENTRY_COUNT="$(printf '%s' "${file_list_response}" | node -e 'const j=JSON.parse(require("fs").readFileSync(0,"utf8")); process.stdout.write(String(j.entries?.length ?? 0));')"
echo "workspace entries=${ENTRY_COUNT}"

echo "[4/10] 读取 fixture 文件"
file_read_response="$(
  runtime_curl "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/workspace/files/read?path=${FIXTURE_REL_PATH}"
)"
FILE_PATH="$(printf '%s' "${file_read_response}" | json_get "path")"
if [[ "${FILE_PATH}" != "${FIXTURE_REL_PATH}" ]]; then
  echo "ERROR: file read path mismatch: ${FILE_PATH}"
  exit 1
fi

echo "[5/10] 获取 preview descriptor"
preview_response="$(
  curl -fsS "${CONTROL_PLANE_BASE_URL}/projects/${PROJECT_ID}/preview"
)"
PREVIEW_STATUS="$(printf '%s' "${preview_response}" | json_get "data.status")"
PREVIEW_URL="$(printf '%s' "${preview_response}" | json_try_get "data.url")"
echo "preview.status=${PREVIEW_STATUS} preview.url=${PREVIEW_URL:-<none>}"
if [[ "${REQUIRE_PREVIEW_READY}" == "true" ]] && [[ "${PREVIEW_STATUS}" != "ready" ]]; then
  echo "ERROR: 要求 preview ready，当前 status=${PREVIEW_STATUS}"
  exit 1
fi

echo "[6/10] 建立 SSE 连接"
SSE_URL="${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/events/stream?browserClientId=${BROWSER_CLIENT_ID}"
if [[ -n "${RUNTIME_ACCESS_TOKEN}" ]]; then
  SSE_URL="${SSE_URL}&accessToken=${RUNTIME_ACCESS_TOKEN}"
fi
curl -sS -N --http1.1 "${SSE_URL}" > "${STREAM_FILE}" 2> "${STREAM_FILE}.err" &
STREAM_PID="$!"
if ! wait_for_pattern "${STREAM_FILE}" '^event: connected$' "sse connected" "${TIMEOUT_SECONDS}"; then
  echo "ERROR: SSE 连接超时"
  tail -n 40 "${STREAM_FILE}" || true
  tail -n 40 "${STREAM_FILE}.err" || true
  exit 1
fi

echo "[7/10] 发送 /approve-demo 消息"
approval_message_payload="$(BROWSER_CLIENT_ID="${BROWSER_CLIENT_ID}" node -e '
const payload = {
  input: { text: "/approve-demo", attachments: [] },
  client: { browserClientId: process.env.BROWSER_CLIENT_ID }
};
process.stdout.write(JSON.stringify(payload));
')"
send_response="$(
  runtime_curl -X POST "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/messages" \
    -H "content-type: application/json" \
    -d "${approval_message_payload}"
)"
ACCEPTED="$(printf '%s' "${send_response}" | json_get "accepted")"
if [[ "${ACCEPTED}" != "true" ]]; then
  echo "ERROR: 消息未被接受: ${send_response}"
  exit 1
fi

echo "[8/10] 处理 approval（如存在）"
APPROVAL_ID=""
if wait_for_pattern "${STREAM_FILE}" '^event: approval.requested$' "approval requested" 8; then
  approval_event_data="$(awk '
    BEGIN { flag=0 }
    /^event: approval.requested$/ { flag=1; next }
    flag==1 && /^data: / { sub(/^data: /, ""); print; exit }
  ' "${STREAM_FILE}")"
  APPROVAL_ID="$(printf '%s' "${approval_event_data}" | json_get "payload.approvalId")"
  resolve_payload="$(BROWSER_CLIENT_ID="${BROWSER_CLIENT_ID}" node -e '
const payload = {
  decision: "approved",
  comment: "smoke-approved",
  client: { browserClientId: process.env.BROWSER_CLIENT_ID }
};
process.stdout.write(JSON.stringify(payload));
')"
  runtime_curl -X POST "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/approvals/${APPROVAL_ID}" \
    -H "content-type: application/json" \
    -d "${resolve_payload}" >/dev/null
  echo "approvalId=${APPROVAL_ID} resolved=approved"
else
  if [[ "${REQUIRE_APPROVAL}" == "true" ]]; then
    echo "ERROR: 未收到 approval.requested 事件"
    tail -n 80 "${STREAM_FILE}" || true
    exit 1
  fi
  echo "WARN: 当前 provider 未触发 approval.requested，跳过 resolve。"
fi

echo "[9/10] 拉取 transcript"
transcript_response="$(
  runtime_curl "${AGENT_DIALOG_BASE_URL}/v1/sessions/${AGENT_DIALOG_SESSION_ID}/transcript?afterSeq=0&limit=500"
)"
LATEST_SEQ="$(printf '%s' "${transcript_response}" | json_get "latestSeq")"
echo "transcript.latestSeq=${LATEST_SEQ}"

echo "[10/10] 通过 control-plane 再次创建 session，校验恢复同一 agent-dialog session"
session_restore_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects/${PROJECT_ID}/session" \
    -H "content-type: application/json" \
    -d "{\"browserClientId\":\"${BROWSER_CLIENT_ID}\",\"workspacePath\":\"${WORKSPACE_FIXTURE}\"}"
)"
RESTORED_AGENT_DIALOG_SESSION_ID="$(printf '%s' "${session_restore_response}" | json_get "data.session.agentDialogSessionId")"
if [[ "${RESTORED_AGENT_DIALOG_SESSION_ID}" != "${AGENT_DIALOG_SESSION_ID}" ]]; then
  echo "ERROR: restore 后 agentDialogSessionId 不一致: ${RESTORED_AGENT_DIALOG_SESSION_ID} != ${AGENT_DIALOG_SESSION_ID}"
  exit 1
fi

echo "PASS: smoke-workbench-runtime 完成"
echo "projectId=${PROJECT_ID}"
echo "logDir=${RUN_DIR}"
