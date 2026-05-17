#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_NAMESPACE:?ACR_NAMESPACE is required}"
: "${ACR_USERNAME:?ACR_USERNAME is required}"
: "${ACR_PASSWORD:?ACR_PASSWORD is required}"

TAG="${LOCAL_K8S_IMAGE_TAG:-local-k8s}"
CONTROL_PLANE_REPO="${CONTROL_PLANE_IMAGE_REPOSITORY:-control-plane}"
WEB_REPO="${WEB_IMAGE_REPOSITORY:-web}"
AGENT_DIALOG_REPO="${AGENT_DIALOG_IMAGE_REPOSITORY:-agent-dialog}"

CONTROL_PLANE_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/${CONTROL_PLANE_REPO}:${TAG}"
WEB_IMAGE="${ACR_REGISTRY}/${ACR_NAMESPACE}/${WEB_REPO}:${TAG}"
AGENT_DIALOG_IMAGE_FULL="${ACR_REGISTRY}/${ACR_NAMESPACE}/${AGENT_DIALOG_REPO}:${TAG}"

retry() {
  local attempt=1
  local max_attempts="${LOCAL_K8S_DOCKER_RETRY_ATTEMPTS:-3}"
  local delay_seconds="${LOCAL_K8S_DOCKER_RETRY_DELAY_SECONDS:-5}"

  until "$@"; do
    if (( attempt >= max_attempts )); then
      return 1
    fi
    echo "Command failed, retrying in ${delay_seconds}s (${attempt}/${max_attempts}): $*"
    sleep "${delay_seconds}"
    attempt=$((attempt + 1))
  done
}

printf '%s' "${ACR_PASSWORD}" | docker login --username "${ACR_USERNAME}" --password-stdin "${ACR_REGISTRY}"

retry docker build --pull=false -f "${ROOT_DIR}/deploy/control-plane.Dockerfile" -t "${CONTROL_PLANE_IMAGE}" "${ROOT_DIR}"
retry docker build --pull=false -f "${ROOT_DIR}/deploy/web.Dockerfile" -t "${WEB_IMAGE}" "${ROOT_DIR}"
retry docker build --pull=false -f "${ROOT_DIR}/deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile" -t "${AGENT_DIALOG_IMAGE_FULL}" "${ROOT_DIR}"

retry docker push "${CONTROL_PLANE_IMAGE}"
retry docker push "${WEB_IMAGE}"
retry docker push "${AGENT_DIALOG_IMAGE_FULL}"

echo "Pushed:"
echo "  ${CONTROL_PLANE_IMAGE}"
echo "  ${WEB_IMAGE}"
echo "  ${AGENT_DIALOG_IMAGE_FULL}"
