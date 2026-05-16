#!/usr/bin/env bash
set -euo pipefail

(cd /workspace && /opt/opensandbox/code-interpreter.sh) &
code_interpreter_pid=$!

source /opt/opensandbox/code-interpreter-env.sh node "${NODE_VERSION:-22}"

# OpenSandbox 已经提供外层容器隔离；默认关闭 Codex 内层 bwrap sandbox，避免容器环境不允许创建 namespace 时写文件失败。
export CODEX_SANDBOX_MODE="${CODEX_SANDBOX_MODE:-danger-full-access}"

# Codex app-server 对 custom openai_base_url 场景依赖本地登录态。
# 若注入了 OPENAI_API_KEY，先写入 codex 凭证，再移除环境变量，避免 app-server 读取 env key 时丢失鉴权头。
if command -v codex >/dev/null 2>&1 && [[ -n "${OPENAI_API_KEY:-}" ]]; then
  export CODEX_HOME="${CODEX_HOME:-/workspace/.agent-state/codex}"
  mkdir -p "${CODEX_HOME}"
  printf '%s' "${OPENAI_API_KEY}" | codex login --with-api-key >/tmp/codex-login.log 2>&1 || {
    echo "codex login failed:"
    cat /tmp/codex-login.log
    exit 1
  }
  unset OPENAI_API_KEY
fi

(cd /opt/vibe-work/agent-dialog && ./node_modules/.bin/tsx src/index.ts) &
agent_dialog_pid=$!

cleanup() {
  kill "${code_interpreter_pid}" "${agent_dialog_pid}" 2>/dev/null || true
  wait "${code_interpreter_pid}" "${agent_dialog_pid}" 2>/dev/null || true
}

trap cleanup EXIT INT TERM

wait -n "${code_interpreter_pid}" "${agent_dialog_pid}"
