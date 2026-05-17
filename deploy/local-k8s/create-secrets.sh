#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_USERNAME:?ACR_USERNAME is required}"
: "${ACR_PASSWORD:?ACR_PASSWORD is required}"
: "${CONTROL_PLANE_DB_PASSWORD:?CONTROL_PLANE_DB_PASSWORD is required}"
: "${OPEN_SANDBOX_API_KEY:?OPEN_SANDBOX_API_KEY is required}"
: "${VIBE_WORK_LLM_GATEWAY_API_KEY:?VIBE_WORK_LLM_GATEWAY_API_KEY is required}"
: "${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID:?VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID is required}"
: "${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET:?VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET is required}"

kubectl create namespace "${NAMESPACE}" --dry-run=client -o yaml | kubectl apply -f -

kubectl -n "${NAMESPACE}" create secret docker-registry vibe-work-image-pull \
  --docker-server="${ACR_REGISTRY}" \
  --docker-username="${ACR_USERNAME}" \
  --docker-password="${ACR_PASSWORD}" \
  --dry-run=client -o yaml | kubectl apply -f -

kubectl -n "${NAMESPACE}" create secret generic vibe-work-control-plane-secret \
  --from-literal=CONTROL_PLANE_DB_PASSWORD="${CONTROL_PLANE_DB_PASSWORD}" \
  --from-literal=OPEN_SANDBOX_API_KEY="${OPEN_SANDBOX_API_KEY:-}" \
  --from-literal=VIBE_WORK_LLM_GATEWAY_API_KEY="${VIBE_WORK_LLM_GATEWAY_API_KEY}" \
  --from-literal=AGENT_DIALOG_TOKEN="${AGENT_DIALOG_TOKEN:-}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID}" \
  --from-literal=VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET="${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET}" \
  --dry-run=client -o yaml | kubectl apply -f -
