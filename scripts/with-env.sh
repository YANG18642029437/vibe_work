#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

SERVICE_NAME=""
if [[ "${1:-}" == "control-plane" || "${1:-}" == "agent-dialog" || "${1:-}" == "web" ]]; then
  SERVICE_NAME="$1"
  shift
fi

ENV_FILE="${ROOT_DIR}/.env"
if [[ -n "${SERVICE_NAME}" ]]; then
  ENV_FILE="${ROOT_DIR}/.env.${SERVICE_NAME}"
fi
if [[ ! -f "${ENV_FILE}" && -n "${SERVICE_NAME}" && -f "${ROOT_DIR}/.env" ]]; then
  ENV_FILE="${ROOT_DIR}/.env"
fi

if [[ -f "${ENV_FILE}" ]]; then
  DOTENV_KEYS_FILE="$(mktemp "${TMPDIR:-/tmp}/vibe-work-dotenv-keys.XXXXXX")"
  grep -E '^[A-Za-z_][A-Za-z0-9_]*=' "${ENV_FILE}" | sed 's/=.*$//' > "${DOTENV_KEYS_FILE}"
  while IFS= read -r key; do
    [[ -z "${key}" ]] && continue
    if [[ -n "${!key+x}" ]]; then
      export "__WITH_ENV_OVERRIDE_SET_${key}=1"
      export "__WITH_ENV_OVERRIDE_VALUE_${key}=${!key}"
    fi
  done < "${DOTENV_KEYS_FILE}"

  set -a
  # shellcheck disable=SC1091
  source "${ENV_FILE}"
  set +a

  while IFS= read -r key; do
    [[ -z "${key}" ]] && continue
    marker="__WITH_ENV_OVERRIDE_SET_${key}"
    value="__WITH_ENV_OVERRIDE_VALUE_${key}"
    if [[ -n "${!marker:-}" ]]; then
      export "${key}=${!value}"
      unset "${marker}" "${value}"
    fi
  done < "${DOTENV_KEYS_FILE}"
  rm -f "${DOTENV_KEYS_FILE}"
fi

DEFAULT_JAVA_21_HOME="/Users/yangyongxiang/Desktop/dev/zulu21.50.19-ca-jdk21.0.11-macosx_aarch64/Contents/Home"
if [[ -n "${VIBE_WORK_JAVA_HOME:-}" ]]; then
  export JAVA_HOME="${VIBE_WORK_JAVA_HOME}"
elif [[ -x "${DEFAULT_JAVA_21_HOME}/bin/java" ]]; then
  export JAVA_HOME="${DEFAULT_JAVA_21_HOME}"
fi

if [[ -n "${JAVA_HOME:-}" ]]; then
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

# 新开关优先：fakeSandbox / openSandbox；旧 VIBE_WORK_FAKE_SANDBOX 仅用于兼容过渡。
if [[ -z "${VIBE_WORK_SANDBOX_MODE:-}" ]]; then
  if [[ -n "${VIBE_WORK_FAKE_SANDBOX:-}" ]]; then
    if [[ "${VIBE_WORK_FAKE_SANDBOX}" == "true" ]]; then
      export VIBE_WORK_SANDBOX_MODE="fakeSandbox"
    else
      export VIBE_WORK_SANDBOX_MODE="openSandbox"
    fi
  else
    export VIBE_WORK_SANDBOX_MODE="fakeSandbox"
  fi
fi

if [[ -z "${VIBE_WORK_FAKE_SANDBOX:-}" ]]; then
  if [[ "${VIBE_WORK_SANDBOX_MODE}" == "fakeSandbox" ]]; then
    export VIBE_WORK_FAKE_SANDBOX="true"
  else
    export VIBE_WORK_FAKE_SANDBOX="false"
  fi
fi

exec "$@"
