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
REGISTRY_AUTH_ENABLED="${SERVER01_K8S_REGISTRY_AUTH_ENABLED:-false}"
CONTAINER_TOOL="${SERVER01_K8S_CONTAINER_TOOL:-podman}"
REGISTRY_TLS_VERIFY="${SERVER01_K8S_REGISTRY_TLS_VERIFY:-false}"
CONTAINER_GLOBAL_ARGS=()
PUSH_ARGS=()

if [[ "${CONTAINER_TOOL}" == "podman" ]]; then
  PODMAN_ROOT="${SERVER01_K8S_PODMAN_ROOT:-/mnt/podman-vibe-work/root}"
  PODMAN_RUNROOT="${SERVER01_K8S_PODMAN_RUNROOT:-/mnt/podman-vibe-work/run}"
  mkdir -p "${PODMAN_ROOT}" "${PODMAN_RUNROOT}"
  CONTAINER_GLOBAL_ARGS+=(--root "${PODMAN_ROOT}" --runroot "${PODMAN_RUNROOT}")
  if [[ "${REGISTRY_TLS_VERIFY}" == "false" ]]; then
    PUSH_ARGS+=(--tls-verify=false)
  fi
fi

container() {
  "${CONTAINER_TOOL}" "${CONTAINER_GLOBAL_ARGS[@]}" "$@"
}

if [[ "${REGISTRY_AUTH_ENABLED}" == "true" ]]; then
  : "${ACR_USERNAME:?ACR_USERNAME is required when SERVER01_K8S_REGISTRY_AUTH_ENABLED=true}"
  : "${ACR_PASSWORD:?ACR_PASSWORD is required when SERVER01_K8S_REGISTRY_AUTH_ENABLED=true}"
fi

TAG="${LOCAL_K8S_IMAGE_TAG:-server01-k8s}"
BUILD_PULL_POLICY="${SERVER01_K8S_BUILD_PULL_POLICY:-missing}"
BUILD_NETWORK="${SERVER01_K8S_BUILD_NETWORK:-host}"
NPM_CONFIG_REGISTRY="${SERVER01_K8S_NPM_CONFIG_REGISTRY:-https://registry.npmmirror.com}"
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

if [[ "${REGISTRY_AUTH_ENABLED}" == "true" ]]; then
  printf '%s' "${ACR_PASSWORD}" | container login "${PUSH_ARGS[@]}" --username "${ACR_USERNAME}" --password-stdin "${ACR_REGISTRY}"
fi

BUILD_ARGS=(--build-arg "NPM_CONFIG_REGISTRY=${NPM_CONFIG_REGISTRY}")
BUILD_OPTIONS=()
if [[ -n "${BUILD_NETWORK}" ]]; then
  BUILD_OPTIONS+=(--network="${BUILD_NETWORK}")
fi
for proxy_var in HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY http_proxy https_proxy all_proxy no_proxy; do
  if [[ -n "${!proxy_var:-}" ]]; then
    BUILD_ARGS+=(--build-arg "${proxy_var}=${!proxy_var}")
  fi
done

retry container build --pull="${BUILD_PULL_POLICY}" "${BUILD_OPTIONS[@]}" "${BUILD_ARGS[@]}" -f "${ROOT_DIR}/deploy/control-plane.Dockerfile" -t "${CONTROL_PLANE_IMAGE}" "${ROOT_DIR}"
retry container build --pull="${BUILD_PULL_POLICY}" "${BUILD_OPTIONS[@]}" "${BUILD_ARGS[@]}" -f "${ROOT_DIR}/deploy/web.Dockerfile" -t "${WEB_IMAGE}" "${ROOT_DIR}"
retry container build --pull="${BUILD_PULL_POLICY}" "${BUILD_OPTIONS[@]}" "${BUILD_ARGS[@]}" -f "${ROOT_DIR}/deploy/opensandbox/agent-dialog-code-interpreter.Dockerfile" -t "${AGENT_DIALOG_IMAGE_FULL}" "${ROOT_DIR}"

retry container push "${PUSH_ARGS[@]}" "${CONTROL_PLANE_IMAGE}"
retry container push "${PUSH_ARGS[@]}" "${WEB_IMAGE}"
retry container push "${PUSH_ARGS[@]}" "${AGENT_DIALOG_IMAGE_FULL}"

echo "Pushed:"
echo "  ${CONTROL_PLANE_IMAGE}"
echo "  ${WEB_IMAGE}"
echo "  ${AGENT_DIALOG_IMAGE_FULL}"
