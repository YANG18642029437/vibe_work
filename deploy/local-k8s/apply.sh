#!/usr/bin/env bash
set -euo pipefail

cat >&2 <<'MESSAGE'
apply.sh has been retired.
Use Argo CD GitOps instead:
  ./deploy/local-k8s/bootstrap-argocd.sh
MESSAGE

exit 2
