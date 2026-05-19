#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TEMPLATE="${ROOT_DIR}/deploy/gitops/local-k8s/application.template.yaml"
CONTEXT="${LOCAL_K8S_CONTEXT:-docker-desktop}"

require_tool() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "$1 is required" >&2
    exit 2
  fi
}

require_tool envsubst
require_tool git
require_tool kubectl

current_context="$(kubectl config current-context)"
if [[ "${current_context}" != "${CONTEXT}" ]]; then
  echo "Expected kubectl context ${CONTEXT}, got ${current_context}" >&2
  exit 2
fi

remote_url="${VIBE_WORK_GIT_REMOTE_URL:-$(git -C "${ROOT_DIR}" config --get remote.origin.url || true)}"
target_revision="${VIBE_WORK_GIT_TARGET_REVISION:-$(git -C "${ROOT_DIR}" rev-parse --abbrev-ref HEAD)}"
argocd_ssh_key_file="${VIBE_WORK_ARGOCD_SSH_PRIVATE_KEY_FILE:-${HOME}/.ssh/id_ed25519_github}"

if [[ -z "${remote_url}" ]]; then
  echo "VIBE_WORK_GIT_REMOTE_URL or git remote origin is required" >&2
  exit 2
fi

if [[ "${remote_url}" == git@github.com:* ]]; then
  remote_url="ssh://git@ssh.github.com:443/${remote_url#git@github.com:}"
fi

kubectl create namespace argocd --dry-run=client -o yaml | kubectl apply -f -

if ! kubectl -n argocd get deployment argocd-server >/dev/null 2>&1; then
  kubectl apply -n argocd -f https://raw.githubusercontent.com/argoproj/argo-cd/stable/manifests/install.yaml
fi

kubectl -n argocd rollout status deployment/argocd-server --timeout=240s
kubectl -n argocd rollout status deployment/argocd-repo-server --timeout=240s
kubectl -n argocd rollout status statefulset/argocd-application-controller --timeout=240s

if [[ "${remote_url}" == ssh://* ]]; then
  if [[ ! -f "${argocd_ssh_key_file}" ]]; then
    echo "Argo CD SSH repo ${remote_url} requires VIBE_WORK_ARGOCD_SSH_PRIVATE_KEY_FILE, default ${argocd_ssh_key_file} not found" >&2
    exit 2
  fi

  kubectl -n argocd create secret generic vibe-work-repo \
    --from-literal=type=git \
    --from-literal=url="${remote_url}" \
    --from-file=sshPrivateKey="${argocd_ssh_key_file}" \
    --dry-run=client -o yaml \
    | kubectl label --local -f - argocd.argoproj.io/secret-type=repository -o yaml \
    | kubectl apply -f -
fi

rendered="$(mktemp "${TMPDIR:-/tmp}/vibe-work-argocd-app.XXXXXX.yaml")"
trap 'rm -f "${rendered}"' EXIT

VIBE_WORK_GIT_REMOTE_URL="${remote_url}" \
VIBE_WORK_GIT_TARGET_REVISION="${target_revision}" \
envsubst < "${TEMPLATE}" > "${rendered}"

if grep -q '\${' "${rendered}"; then
  echo "Rendered Argo CD Application still contains template variables" >&2
  exit 2
fi

kubectl apply -f "${rendered}"
kubectl -n argocd get application vibe-work-local-k8s
