#!/usr/bin/env bash
set -euo pipefail

cat >&2 <<'MESSAGE'
build-push-images.sh has been retired.
Use Dagger image publish and GitOps promotion instead:
  dagger call publish-local-k-8-s --source=. --registry="${ACR_REGISTRY}" --namespace="${ACR_NAMESPACE}" --tag="${IMAGE_TAG}" --registry-username="${ACR_USERNAME}" --registry-password=env://ACR_PASSWORD --services=agent-dialog
  ACR_REGISTRY="${ACR_REGISTRY}" ACR_NAMESPACE="${ACR_NAMESPACE}" IMAGE_TAG="${IMAGE_TAG}" SERVICES=agent-dialog ./deploy/local-k8s/promote-images.sh
MESSAGE

exit 2
