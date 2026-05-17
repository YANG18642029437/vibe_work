#!/usr/bin/env bash
set -euo pipefail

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

required_env ZADIG_BASE_URL
required_env ZADIG_TOKEN
required_env ZADIG_TASK_ID

workflow_key="${ZADIG_WORKFLOW_KEY:-server01-build-deploy}"
interval_seconds="${ZADIG_POLL_INTERVAL_SECONDS:-10}"
timeout_seconds="${ZADIG_POLL_TIMEOUT_SECONDS:-1800}"
base_url="$(trim_trailing_slash "${ZADIG_BASE_URL}")"
started_at="$(date +%s)"

while true; do
  response="$(
    curl -fsS \
      -H "Authorization: Bearer ${ZADIG_TOKEN}" \
      "${base_url}/openapi/workflows/custom/task?taskId=${ZADIG_TASK_ID}&workflowKey=${workflow_key}"
  )"

  status="$(
    printf '%s' "${response}" | node -e '
const fs = require("node:fs");
const input = fs.readFileSync(0, "utf8");
const json = JSON.parse(input);
if (!json.status) {
  console.error("Zadig task response does not contain status");
  process.exit(2);
}
process.stdout.write(String(json.status));
'
  )"

  echo "task_id=${ZADIG_TASK_ID} status=${status}"

  case "${status}" in
    passed)
      printf '%s\n' "${response}"
      exit 0
      ;;
    failed|timeout|cancelled)
      printf '%s\n' "${response}"
      exit 1
      ;;
  esac

  elapsed_seconds=$(( $(date +%s) - started_at ))
  if (( elapsed_seconds >= timeout_seconds )); then
    echo "Timed out waiting for Zadig task ${ZADIG_TASK_ID} after ${elapsed_seconds}s" >&2
    exit 1
  fi

  sleep "${interval_seconds}"
done
