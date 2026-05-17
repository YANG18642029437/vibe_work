#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"
CONTROL_PLANE_PORT="${LOCAL_K8S_CONTROL_PLANE_PORT:-18080}"
WEB_PORT="${LOCAL_K8S_WEB_PORT:-15173}"

cleanup() {
  jobs -p | xargs -r kill
}
trap cleanup EXIT

kubectl -n "${NAMESPACE}" get pods
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=postgres --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=control-plane --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=web --timeout=180s

kubectl -n "${NAMESPACE}" port-forward svc/control-plane "${CONTROL_PLANE_PORT}:8080" >/tmp/vibe-work-control-plane-port-forward.log 2>&1 &
kubectl -n "${NAMESPACE}" port-forward svc/web "${WEB_PORT}:80" >/tmp/vibe-work-web-port-forward.log 2>&1 &
sleep 3

curl -fsS "http://127.0.0.1:${CONTROL_PLANE_PORT}/healthz"
curl -fsS "http://127.0.0.1:${WEB_PORT}/" >/dev/null

echo
echo "Smoke passed:"
echo "  control-plane: http://127.0.0.1:${CONTROL_PLANE_PORT}"
echo "  web:           http://127.0.0.1:${WEB_PORT}"
