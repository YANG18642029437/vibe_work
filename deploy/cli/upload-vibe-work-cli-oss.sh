#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "${SCRIPT_DIR}/../.." && pwd)"
CLI_MANIFEST="${ROOT_DIR}/apps/vibe-work-cli/Cargo.toml"
ARTIFACT_ROOT="${ROOT_DIR}/.skills/artifacts/vibe-work-cli"

PREFIX=""
VERSION=""
ENV_FILE=""
DRY_RUN=false
SKIP_BUILD=false

usage() {
  cat <<'USAGE'
Usage:
  deploy/cli/upload-vibe-work-cli-oss.sh --prefix fake|dev [options]

Options:
  --env-file <path>   Source an ignored local env file before uploading.
  --version <value>   Override Cargo package version.
  --skip-build        Reuse the existing release binary.
  --dry-run           Print target object and URL without uploading.
  -h, --help          Show this help.

Environment:
  VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT
  VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET
  VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID
  VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET

Object key:
  {prefix}/vibe-work-cli/{version}/{filename}
USAGE
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --prefix)
      PREFIX="${2:-}"
      shift 2
      ;;
    --env-file)
      ENV_FILE="${2:-}"
      shift 2
      ;;
    --version)
      VERSION="${2:-}"
      shift 2
      ;;
    --skip-build)
      SKIP_BUILD=true
      shift
      ;;
    --dry-run)
      DRY_RUN=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage >&2
      exit 2
      ;;
  esac
done

if [[ -n "${ENV_FILE}" ]]; then
  if [[ ! -f "${ENV_FILE}" ]]; then
    echo "Env file not found: ${ENV_FILE}" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "${ENV_FILE}"
  set +a
fi

if [[ "${PREFIX}" != "fake" && "${PREFIX}" != "dev" ]]; then
  echo "--prefix must be one of: fake, dev" >&2
  exit 2
fi

if [[ -z "${VERSION}" ]]; then
  VERSION="$(sed -n 's/^version = "\([^"]*\)"/\1/p' "${CLI_MANIFEST}" | head -1)"
fi

if [[ -z "${VERSION}" ]]; then
  echo "Unable to read CLI version from ${CLI_MANIFEST}" >&2
  exit 1
fi

os="$(uname -s)"
arch="$(uname -m)"
case "${os}:${arch}" in
  Darwin:arm64|Darwin:aarch64)
    FILE_NAME="vibe-work-darwin-arm64"
    ;;
  Darwin:x86_64)
    FILE_NAME="vibe-work-darwin-amd64"
    ;;
  Linux:arm64|Linux:aarch64)
    FILE_NAME="vibe-work-linux-arm64"
    ;;
  Linux:x86_64)
    FILE_NAME="vibe-work-linux-amd64"
    ;;
  *)
    echo "Unsupported build host: ${os} ${arch}" >&2
    exit 1
    ;;
esac

if [[ "${SKIP_BUILD}" == "false" ]]; then
  cargo build --manifest-path "${CLI_MANIFEST}" --release
fi

BINARY_PATH="${ROOT_DIR}/apps/vibe-work-cli/target/release/vibe-work"
if [[ ! -f "${BINARY_PATH}" ]]; then
  echo "Release binary not found: ${BINARY_PATH}" >&2
  exit 1
fi

ARTIFACT_DIR="${ARTIFACT_ROOT}/${VERSION}"
ARTIFACT_PATH="${ARTIFACT_DIR}/${FILE_NAME}"
mkdir -p "${ARTIFACT_DIR}"
cp "${BINARY_PATH}" "${ARTIFACT_PATH}"
chmod 0755 "${ARTIFACT_PATH}"

ENDPOINT="${VIBE_WORK_CLI_OSS_ENDPOINT:-${VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT:-}}"
BUCKET="${VIBE_WORK_CLI_OSS_BUCKET:-${VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET:-}}"
ACCESS_KEY_ID="${VIBE_WORK_CLI_OSS_ACCESS_KEY_ID:-${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID:-}}"
ACCESS_KEY_SECRET="${VIBE_WORK_CLI_OSS_ACCESS_KEY_SECRET:-${VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET:-}}"
ACL="${VIBE_WORK_CLI_OSS_ACL:-public-read}"

OBJECT_KEY="${PREFIX}/vibe-work-cli/${VERSION}/${FILE_NAME}"
ENDPOINT_NO_SCHEME="${ENDPOINT#http://}"
ENDPOINT_NO_SCHEME="${ENDPOINT_NO_SCHEME#https://}"
PUBLIC_URL="https://${BUCKET}.${ENDPOINT_NO_SCHEME}/${OBJECT_KEY}"

echo "artifact=${ARTIFACT_PATH}"
echo "object=oss://${BUCKET}/${OBJECT_KEY}"
echo "url=${PUBLIC_URL}"

if [[ "${DRY_RUN}" == "true" ]]; then
  exit 0
fi

missing=()
[[ -n "${ENDPOINT}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT")
[[ -n "${BUCKET}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET")
[[ -n "${ACCESS_KEY_ID}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID")
[[ -n "${ACCESS_KEY_SECRET}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET")
if [[ ${#missing[@]} -gt 0 ]]; then
  printf 'Missing OSS config: %s\n' "${missing[*]}" >&2
  exit 1
fi

CONTENT_TYPE="application/octet-stream"
DATE_VALUE="$(LC_ALL=C TZ=GMT date '+%a, %d %b %Y %H:%M:%S GMT')"
CANONICALIZED_HEADERS=""
HEADER_ARGS=(-H "Date: ${DATE_VALUE}" -H "Content-Type: ${CONTENT_TYPE}")

if [[ -n "${ACL}" ]]; then
  CANONICALIZED_HEADERS="x-oss-object-acl:${ACL}
"
  HEADER_ARGS+=(-H "x-oss-object-acl: ${ACL}")
fi

STRING_TO_SIGN="PUT

${CONTENT_TYPE}
${DATE_VALUE}
${CANONICALIZED_HEADERS}/${BUCKET}/${OBJECT_KEY}"

SIGNATURE="$(printf '%s' "${STRING_TO_SIGN}" | openssl dgst -sha1 -hmac "${ACCESS_KEY_SECRET}" -binary | openssl base64)"

curl --fail --silent --show-error \
  -X PUT \
  "${HEADER_ARGS[@]}" \
  -H "Authorization: OSS ${ACCESS_KEY_ID}:${SIGNATURE}" \
  --upload-file "${ARTIFACT_PATH}" \
  "https://${BUCKET}.${ENDPOINT_NO_SCHEME}/${OBJECT_KEY}" >/dev/null

echo "uploaded=${PUBLIC_URL}"
