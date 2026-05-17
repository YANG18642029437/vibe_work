#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

payload="$(
  ZADIG_PROJECT_KEY=vibe-work \
  ZADIG_WORKFLOW_KEY=server01-build-deploy \
  ZADIG_BUILD_JOB_NAME=build-images \
  ZADIG_DEPLOY_JOB_NAME=deploy-server01 \
  ZADIG_IMAGE_TAG=server01-k8s \
  ZADIG_REGISTRY=crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com \
  ZADIG_CODEHOST_NAME=github \
  ZADIG_REPO_NAMESPACE=yangyongxiang \
  ZADIG_REPO_NAME=vibe_work \
  ZADIG_BRANCH=main \
  node "${SCRIPT_DIR}/build-server01-build-deploy-payload.mjs"
)"

printf '%s' "${payload}" | node -e '
const fs = require("node:fs");
const payload = JSON.parse(fs.readFileSync(0, "utf8"));
const assert = (condition, message) => {
  if (!condition) {
    console.error(message);
    process.exit(1);
  }
};

assert(payload.project_key === "vibe-work", "project_key mismatch");
assert(payload.workflow_key === "server01-build-deploy", "workflow_key mismatch");
assert(payload.parameters.some((item) => item.name === "IMAGE_TAG" && item.value === "server01-k8s"), "IMAGE_TAG missing");

const build = payload.inputs.find((item) => item.job_name === "build-images");
assert(build?.job_type === "zadig-build", "build job missing");
assert(build.parameters.registry === "crpi-vh9uvgyjoqa1hlek.cn-beijing.personal.cr.aliyuncs.com", "registry mismatch");

const modules = build.parameters.service_list.map((item) => item.service_module).sort();
assert(JSON.stringify(modules) === JSON.stringify(["agent-dialog", "control-plane", "web"]), "service modules mismatch");

const deploy = payload.inputs.find((item) => item.job_name === "deploy-server01");
assert(deploy?.job_type === "freestyle", "deploy job missing");
assert(deploy.parameters.kv.some((item) => item.key === "IMAGE_TAG" && item.value === "server01-k8s"), "deploy IMAGE_TAG missing");
'

DRY_RUN=1 \
ZADIG_BASE_URL=http://zadig.example.com \
ZADIG_TOKEN=dummy \
ZADIG_PROJECT_KEY=vibe-work \
ZADIG_WORKFLOW_KEY=server01-build-deploy \
ZADIG_CODEHOST_NAME=github \
ZADIG_REPO_NAMESPACE=yangyongxiang \
ZADIG_REPO_NAME=vibe_work \
"${SCRIPT_DIR}/trigger-server01-build-deploy.sh" >/tmp/vibe-work-zadig-trigger-dry-run.json

node -e '
const fs = require("node:fs");
const output = fs.readFileSync("/tmp/vibe-work-zadig-trigger-dry-run.json", "utf8");
if (!output.includes("/openapi/workflows/custom/task")) {
  console.error("dry-run output missing Zadig workflow task endpoint");
  process.exit(1);
}
'
