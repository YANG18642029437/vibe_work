#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
GITOPS_DIR="${ROOT_DIR}/deploy/gitops/local-k8s/k8s"

: "${ACR_REGISTRY:?ACR_REGISTRY is required}"
: "${ACR_NAMESPACE:?ACR_NAMESPACE is required}"
: "${IMAGE_TAG:?IMAGE_TAG is required}"

SERVICES="${SERVICES:-all}"

require_tool() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "$1 is required" >&2
    exit 2
  fi
}

require_tool kustomize
require_tool yq

cd "${GITOPS_DIR}"

set_image() {
  local logical_name="$1"
  local repository="$2"
  kustomize edit set image "${logical_name}=${ACR_REGISTRY}/${ACR_NAMESPACE}/${repository}:${IMAGE_TAG}"
}

case ",${SERVICES}," in
  *,all,*)
    set_image vibe-work-control-plane control-plane
    set_image vibe-work-web web
    yq -i '.data.AGENT_DIALOG_IMAGE = strenv(ACR_REGISTRY) + "/" + strenv(ACR_NAMESPACE) + "/agent-dialog:" + strenv(IMAGE_TAG)' control-plane-configmap.yaml
    ;;
  *,control-plane,*)
    set_image vibe-work-control-plane control-plane
    ;;
esac

case ",${SERVICES}," in
  *,web,*)
    set_image vibe-work-web web
    ;;
esac

case ",${SERVICES}," in
  *,agent-dialog,*)
    yq -i '.data.AGENT_DIALOG_IMAGE = strenv(ACR_REGISTRY) + "/" + strenv(ACR_NAMESPACE) + "/agent-dialog:" + strenv(IMAGE_TAG)' control-plane-configmap.yaml
    ;;
esac
