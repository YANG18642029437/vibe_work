#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

kubectl apply -k "${SCRIPT_DIR}/k8s"
kubectl -n "${NAMESPACE}" rollout status statefulset/postgres --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/control-plane --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/web --timeout=180s
