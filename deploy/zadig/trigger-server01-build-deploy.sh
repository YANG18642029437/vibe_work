#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

required_env() {
  local name="$1"
  if [[ -z "${!name:-}" ]]; then
    echo "${name} is required" >&2
    exit 2
  fi
}

trim_trailing_slash() {
  local value="$1"
  printf '%s' "${value%/}"
}

payload="$(node "${SCRIPT_DIR}/build-server01-build-deploy-payload.mjs")"
base_url="$(trim_trailing_slash "${ZADIG_BASE_URL:-https://zadig.example.com}")"
endpoint="${base_url}/openapi/workflows/custom/task"

if [[ "${DRY_RUN:-false}" == "1" || "${DRY_RUN:-false}" == "true" ]]; then
  printf 'POST %s\n' "${endpoint}"
  printf '%s\n' "${payload}"
  exit 0
fi

required_env ZADIG_BASE_URL
required_env ZADIG_TOKEN

response="$(
  curl -fsS -X POST \
    -H "Authorization: Bearer ${ZADIG_TOKEN}" \
    -H "Content-Type: application/json" \
    "${endpoint}" \
    -d "${payload}"
)"

task_id="$(
  printf '%s' "${response}" | node -e '
const fs = require("node:fs");
const input = fs.readFileSync(0, "utf8");
const json = JSON.parse(input);
const taskId = json.task_id ?? json.taskId ?? json.id;
if (taskId === undefined || taskId === null || taskId === "") {
  console.error("Zadig response does not contain task_id");
  process.exit(2);
}
process.stdout.write(String(taskId));
'
)"

echo "task_id=${task_id}"
printf '%s\n' "${response}"
