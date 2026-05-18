#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"
WORK_DIR="${TMPDIR:-/tmp}/vibe-work-opensandbox-chart"
REPO_DIR="${WORK_DIR}/OpenSandbox"

rm -rf "${WORK_DIR}"
mkdir -p "${WORK_DIR}"
git clone --depth 1 https://github.com/alibaba/opensandbox.git "${REPO_DIR}"

helm dependency build "${REPO_DIR}/kubernetes/charts/opensandbox"
helm upgrade --install opensandbox "${REPO_DIR}/kubernetes/charts/opensandbox" \
  --namespace "${NAMESPACE}" \
  --create-namespace \
  -f "${ROOT_DIR}/deploy/gitops/local-k8s/k8s/opensandbox-values.yaml"

kubectl -n "${NAMESPACE}" rollout status deployment/opensandbox-controller-manager --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/opensandbox-server --timeout=180s
