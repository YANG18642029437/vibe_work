#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

set -a
[[ -f "${SCRIPT_DIR}/.env.control-plane" ]] && source "${SCRIPT_DIR}/.env.control-plane"
[[ -f "${SCRIPT_DIR}/.env.agent-dialog" ]] && source "${SCRIPT_DIR}/.env.agent-dialog"
set +a

NAMESPACE="${LOCAL_K8S_NAMESPACE:-vibe-work}"

is_port_free() {
  ! (exec 3<>"/dev/tcp/127.0.0.1/$1") >/dev/null 2>&1
}

pick_port() {
  local port="$1"
  while ! is_port_free "${port}"; do
    port="$((port + 1))"
  done
  echo "${port}"
}

CONTROL_PLANE_PORT="${LOCAL_K8S_CONTROL_PLANE_PORT:-$(pick_port 18080)}"
WEB_PORT="${LOCAL_K8S_WEB_PORT:-$(pick_port 15173)}"

cleanup() {
  local job
  for job in $(jobs -pr); do
    kill "${job}" 2>/dev/null || true
    wait "${job}" 2>/dev/null || true
  done
  [[ -n "${control_plane_log:-}" ]] && rm -f "${control_plane_log}"
  [[ -n "${web_log:-}" ]] && rm -f "${web_log}"
}
trap cleanup EXIT

wait_for_url() {
  local url="$1"
  local log_file="$2"
  local attempts="${3:-20}"

  for _ in $(seq 1 "${attempts}"); do
    if curl -fsS "${url}" >/dev/null 2>&1; then
      return 0
    fi
    sleep 1
  done

  echo "Timed out waiting for ${url}" >&2
  cat "${log_file}" >&2 || true
  return 1
}

kubectl -n "${NAMESPACE}" get pods
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=postgres --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=control-plane --timeout=180s
kubectl -n "${NAMESPACE}" wait --for=condition=ready pod -l app=web --timeout=180s

control_plane_log="$(mktemp "${TMPDIR:-/tmp}/vibe-work-control-plane-port-forward.XXXXXX.log")"
web_log="$(mktemp "${TMPDIR:-/tmp}/vibe-work-web-port-forward.XXXXXX.log")"

kubectl -n "${NAMESPACE}" port-forward svc/control-plane "${CONTROL_PLANE_PORT}:8080" >"${control_plane_log}" 2>&1 &
kubectl -n "${NAMESPACE}" port-forward svc/web "${WEB_PORT}:31080" >"${web_log}" 2>&1 &

wait_for_url "http://127.0.0.1:${CONTROL_PLANE_PORT}/healthz" "${control_plane_log}"
wait_for_url "http://127.0.0.1:${WEB_PORT}/" "${web_log}"

curl -fsS "http://127.0.0.1:${CONTROL_PLANE_PORT}/healthz"

echo
echo "Smoke passed:"
echo "  control-plane: http://127.0.0.1:${CONTROL_PLANE_PORT}"
echo "  web:           http://127.0.0.1:${WEB_PORT}"
