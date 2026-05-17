#!/usr/bin/env bash
set -euo pipefail

CONTROL_PLANE_BASE_URL="${CONTROL_PLANE_BASE_URL:-http://127.0.0.1:8080}"
PROVIDER="${PROVIDER:-codex}"
PROJECT_NAME="${PROJECT_NAME:-OpenSandbox Smoke $(date +%s)}"
BROWSER_CLIENT_ID="${BROWSER_CLIENT_ID:-browser_smoke_$(date +%s)}"
REQUIRE_AGENT_DIALOG="${REQUIRE_AGENT_DIALOG:-false}"
RUNTIME_READY_TIMEOUT_SECONDS="${RUNTIME_READY_TIMEOUT_SECONDS:-300}"
RUNTIME_POLL_INTERVAL_SECONDS="${RUNTIME_POLL_INTERVAL_SECONDS:-10}"

if [[ "${1:-}" == "--require-agent-dialog" ]]; then
  REQUIRE_AGENT_DIALOG=true
fi

resolve_sandbox_mode() {
  if [[ -n "${VIBE_WORK_SANDBOX_MODE:-}" ]]; then
    printf '%s' "${VIBE_WORK_SANDBOX_MODE}"
    return 0
  fi
  if [[ "${VIBE_WORK_FAKE_SANDBOX:-true}" == "true" ]]; then
    printf '%s' "fakeSandbox"
  else
    printf '%s' "openSandbox"
  fi
}

SANDBOX_MODE="$(resolve_sandbox_mode)"
echo "sandboxMode=${SANDBOX_MODE}"

if [[ "${SANDBOX_MODE}" == "fakeSandbox" ]]; then
  echo "ERROR: 当前 sandboxMode=fakeSandbox，请切到 openSandbox。"
  exit 1
fi

if [[ "${SANDBOX_MODE}" != "openSandbox" ]] && [[ "${SANDBOX_MODE}" != "dockerOpenSandbox" ]] && [[ "${SANDBOX_MODE}" != "kubernetesOpenSandbox" ]]; then
  echo "ERROR: 不支持的 sandboxMode=${SANDBOX_MODE}，期望 openSandbox。"
  exit 1
fi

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

json_get_optional() {
  local path="$1"
  json_get "${path}" || true
}

create_or_get_runtime() {
  curl -sS -w '\nHTTP_STATUS:%{http_code}\n' -X POST "${CONTROL_PLANE_BASE_URL}/projects/${project_id}/runtime" \
    -H 'content-type: application/json' \
    -d "{\"browserClientId\":\"${BROWSER_CLIENT_ID}\"}"
}

echo "[1/4] 创建项目: ${PROJECT_NAME}"
create_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects" \
    -H 'content-type: application/json' \
    -d "{\"name\":\"${PROJECT_NAME}\",\"description\":\"smoke\",\"provider\":\"${PROVIDER}\"}"
)"
project_id="$(printf '%s' "${create_response}" | json_get "data.projectId")"
echo "projectId=${project_id}"

echo "[2/4] 创建/恢复 runtime 与 sandbox"
runtime_started_at="$(date +%s)"
runtime_attempt=0
runtime_response=""
sandbox_id=""
agent_dialog_base_url=""
sandbox_status=""

while true; do
  runtime_attempt=$((runtime_attempt + 1))
  runtime_response_with_status="$(create_or_get_runtime)"
  runtime_status_code="$(printf '%s' "${runtime_response_with_status}" | awk -F: '/^HTTP_STATUS:/{print $2}' | tail -n 1)"
  runtime_response="$(printf '%s' "${runtime_response_with_status}" | sed '/^HTTP_STATUS:/d')"
  if [[ "${runtime_status_code}" != "200" ]]; then
    echo "ERROR: create runtime failed (HTTP ${runtime_status_code})"
    echo "${runtime_response}"
    exit 1
  fi

  sandbox_id="$(printf '%s' "${runtime_response}" | json_get "data.sandbox.opensandboxId")"
  sandbox_status="$(printf '%s' "${runtime_response}" | json_get "data.sandbox.sandboxStatus")"
  agent_dialog_base_url="$(printf '%s' "${runtime_response}" | json_get_optional "data.sandbox.agentDialogPublicBaseUrl")"

  if [[ "${sandbox_id}" == fake-sandbox-* ]]; then
    echo "ERROR: 仍返回 fake sandbox id: ${sandbox_id}"
    exit 1
  fi

  if [[ "${sandbox_status}" == "ready" ]]; then
    break
  fi

  if [[ "${sandbox_status}" == "failed" || "${sandbox_status}" == "error" || "${sandbox_status}" == "deleted" ]]; then
    echo "ERROR: sandboxStatus=${sandbox_status}"
    echo "${runtime_response}"
    exit 1
  fi

  elapsed_seconds=$(( $(date +%s) - runtime_started_at ))
  if (( elapsed_seconds >= RUNTIME_READY_TIMEOUT_SECONDS )); then
    echo "ERROR: sandboxStatus=${sandbox_status}, 等待 ${elapsed_seconds}s 后仍未 ready"
    echo "${runtime_response}"
    exit 1
  fi

  echo "sandboxStatus=${sandbox_status}, 等待 ready... attempt=${runtime_attempt}"
  sleep "${RUNTIME_POLL_INTERVAL_SECONDS}"
done

echo "opensandboxId=${sandbox_id}"
echo "agentDialogPublicBaseUrl=${agent_dialog_base_url}"

if [[ "${REQUIRE_AGENT_DIALOG}" == "true" ]]; then
  echo "[3/4] 检查 agent-dialog /healthz"
  health_response="$(curl -fsS "${agent_dialog_base_url}/healthz")"
  health_status="$(printf '%s' "${health_response}" | json_get "status")"
  if [[ "${health_status}" != "ok" ]]; then
    echo "ERROR: agent-dialog 健康检查失败: ${health_response}"
    exit 1
  fi
else
  echo "[3/4] 跳过 agent-dialog /healthz（当前默认 sandbox 镜像只验证 OpenSandbox lifecycle）"
fi

echo "[4/4] Smoke 通过"
echo "runtime API 已返回真实 opensandboxId 与 sandbox endpoint。"
