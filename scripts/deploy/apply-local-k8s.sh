#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

kubectl apply -k "${ROOT_DIR}/deploy/k8s/local-prod"
kubectl -n "${NAMESPACE}" rollout status statefulset/postgres --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/control-plane --timeout=180s
kubectl -n "${NAMESPACE}" rollout status deployment/web --timeout=180s
