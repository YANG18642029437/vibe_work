#!/usr/bin/env bash
set -euo pipefail

CONTROL_PLANE_BASE_URL="${CONTROL_PLANE_BASE_URL:-http://127.0.0.1:8080}"
PROVIDER="${PROVIDER:-codex}"
PROJECT_NAME="${PROJECT_NAME:-OpenSandbox Smoke $(date +%s)}"
BROWSER_CLIENT_ID="${BROWSER_CLIENT_ID:-browser_smoke_$(date +%s)}"
REQUIRE_AGENT_DIALOG="${REQUIRE_AGENT_DIALOG:-false}"

if [[ "${1:-}" == "--require-agent-dialog" ]]; then
  REQUIRE_AGENT_DIALOG=true
fi

if [[ "${VIBE_WORK_FAKE_SANDBOX:-true}" == "true" ]]; then
  echo "ERROR: VIBE_WORK_FAKE_SANDBOX=true, 请先改为 false 再执行真实 OpenSandbox smoke。"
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

echo "[1/4] 创建项目: ${PROJECT_NAME}"
create_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects" \
    -H 'content-type: application/json' \
    -d "{\"name\":\"${PROJECT_NAME}\",\"description\":\"smoke\",\"provider\":\"${PROVIDER}\"}"
)"
project_id="$(printf '%s' "${create_response}" | json_get "projectId")"
echo "projectId=${project_id}"

echo "[2/4] 创建/恢复 session 与 sandbox"
session_response="$(
  curl -fsS -X POST "${CONTROL_PLANE_BASE_URL}/projects/${project_id}/session" \
    -H 'content-type: application/json' \
    -d "{\"browserClientId\":\"${BROWSER_CLIENT_ID}\"}"
)"
sandbox_id="$(printf '%s' "${session_response}" | json_get "sandbox.opensandboxId")"
agent_dialog_base_url="$(printf '%s' "${session_response}" | json_get "sandbox.agentDialogPublicBaseUrl")"
sandbox_status="$(printf '%s' "${session_response}" | json_get "sandbox.sandboxStatus")"

if [[ "${sandbox_id}" == fake-sandbox-* ]]; then
  echo "ERROR: 仍返回 fake sandbox id: ${sandbox_id}"
  exit 1
fi

if [[ "${sandbox_status}" != "ready" ]]; then
  echo "ERROR: sandboxStatus=${sandbox_status}, 期望 ready"
  exit 1
fi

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
echo "session API 已返回真实 opensandboxId 与 sandbox endpoint。"
