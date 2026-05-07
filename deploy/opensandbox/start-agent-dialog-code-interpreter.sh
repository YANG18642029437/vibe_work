#!/usr/bin/env bash
set -euo pipefail

(cd /workspace && /opt/opensandbox/code-interpreter.sh) &
code_interpreter_pid=$!

source /opt/opensandbox/code-interpreter-env.sh node "${NODE_VERSION:-22}"

(cd /opt/vibe-work/agent-dialog && ./node_modules/.bin/tsx src/index.ts) &
agent_dialog_pid=$!

cleanup() {
  kill "${code_interpreter_pid}" "${agent_dialog_pid}" 2>/dev/null || true
  wait "${code_interpreter_pid}" "${agent_dialog_pid}" 2>/dev/null || true
}

trap cleanup EXIT INT TERM

wait -n "${code_interpreter_pid}" "${agent_dialog_pid}"
