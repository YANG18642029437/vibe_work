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
  {prefix}/vibe-work-cli/{version}/install.sh
  {prefix}/vibe-work-cli/{version}/install.ps1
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

ENDPOINT_NO_SCHEME="${ENDPOINT#http://}"
ENDPOINT_NO_SCHEME="${ENDPOINT_NO_SCHEME#https://}"
missing=()
[[ -n "${ENDPOINT}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ENDPOINT")
[[ -n "${BUCKET}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_BUCKET")
[[ -n "${ACCESS_KEY_ID}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_ID")
[[ -n "${ACCESS_KEY_SECRET}" ]] || missing+=("VIBE_WORK_SKILL_STORAGE_ALIYUN_ACCESS_KEY_SECRET")
if [[ ${#missing[@]} -gt 0 ]]; then
  printf 'Missing OSS config: %s\n' "${missing[*]}" >&2
  exit 1
fi

BASE_DOWNLOAD_URL="https://${BUCKET}.${ENDPOINT_NO_SCHEME}/${PREFIX}/vibe-work-cli/${VERSION}"
BINARY_OBJECT_KEY="${PREFIX}/vibe-work-cli/${VERSION}/${FILE_NAME}"
INSTALLER_DIR="${ARTIFACT_DIR}/${PREFIX}"
INSTALL_SH_PATH="${INSTALLER_DIR}/install.sh"
INSTALL_PS1_PATH="${INSTALLER_DIR}/install.ps1"
mkdir -p "${INSTALLER_DIR}"

cat > "${INSTALL_SH_PATH}" <<'INSTALL_SH'
#!/usr/bin/env bash
set -euo pipefail

BASE_URL="__BASE_DOWNLOAD_URL__"
INSTALL_DIR="${VIBE_WORK_INSTALL_DIR:-${HOME}/.vibe-work/bin}"

case "$(uname -s)" in
  Darwin)
    OS="darwin"
    ;;
  Linux)
    OS="linux"
    ;;
  *)
    echo "Unsupported OS: $(uname -s)" >&2
    exit 1
    ;;
esac

case "$(uname -m)" in
  arm64|aarch64)
    ARCH="arm64"
    ;;
  x86_64|amd64)
    ARCH="amd64"
    ;;
  *)
    echo "Unsupported architecture: $(uname -m)" >&2
    exit 1
    ;;
esac

FILE_NAME="vibe-work-${OS}-${ARCH}"
TARGET_PATH="${INSTALL_DIR}/vibe-work"
TMP_PATH="$(mktemp)"

cleanup() {
  rm -f "${TMP_PATH}"
}
trap cleanup EXIT

mkdir -p "${INSTALL_DIR}"
curl -fsSL "${BASE_URL}/${FILE_NAME}" -o "${TMP_PATH}"
install -m 0755 "${TMP_PATH}" "${TARGET_PATH}"

configure_path() {
  local shell_name
  local profile_path
  local path_expr
  local export_line

  shell_name="$(basename "${SHELL:-}")"
  case "${shell_name}" in
    zsh)
      profile_path="${HOME}/.zshrc"
      ;;
    bash)
      profile_path="${HOME}/.bashrc"
      ;;
    *)
      profile_path="${HOME}/.profile"
      ;;
  esac

  if [[ "${INSTALL_DIR}" == "${HOME}/.vibe-work/bin" ]]; then
    path_expr='$HOME/.vibe-work/bin'
  else
    path_expr="${INSTALL_DIR}"
  fi
  export_line="export PATH=\"${path_expr}:\$PATH\""

  touch "${profile_path}"
  if grep -Fq "${export_line}" "${profile_path}"; then
    return
  fi

  {
    printf '\n# >>> vibe-work CLI >>>\n'
    printf '%s\n' "${export_line}"
    printf '# <<< vibe-work CLI <<<\n'
  } >> "${profile_path}"

  echo "Added ${INSTALL_DIR} to PATH in ${profile_path}"
  echo "Run this once in the current terminal: source ${profile_path}"
}

configure_path

echo "Installed vibe-work to ${TARGET_PATH}"
if ! command -v vibe-work >/dev/null 2>&1; then
  echo "Open a new terminal or source your shell profile before running vibe-work directly."
fi
"${TARGET_PATH}" --help >/dev/null
INSTALL_SH

cat > "${INSTALL_PS1_PATH}" <<'INSTALL_PS1'
$ErrorActionPreference = "Stop"

$BaseUrl = "__BASE_DOWNLOAD_URL__"
$InstallDir = if ($env:VIBE_WORK_INSTALL_DIR) { $env:VIBE_WORK_INSTALL_DIR } else { Join-Path $env:USERPROFILE ".vibe-work\bin" }

$processor = $env:PROCESSOR_ARCHITECTURE
if ($processor -eq "ARM64") {
  $arch = "arm64"
} else {
  $arch = "amd64"
}

$fileName = "vibe-work-windows-$arch.exe"
$targetPath = Join-Path $InstallDir "vibe-work.exe"
$tmpPath = Join-Path $env:TEMP $fileName

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null
Invoke-WebRequest -Uri "$BaseUrl/$fileName" -OutFile $tmpPath
Move-Item -Force $tmpPath $targetPath

$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$pathParts = @()
if ($userPath) {
  $pathParts = $userPath -split ";"
}
if ($pathParts -notcontains $InstallDir) {
  $nextPath = if ($userPath) { "$userPath;$InstallDir" } else { $InstallDir }
  [Environment]::SetEnvironmentVariable("Path", $nextPath, "User")
  Write-Host "Added $InstallDir to the user PATH."
}

Write-Host "Installed vibe-work to $targetPath"
Write-Host "Open a new PowerShell window before running vibe-work directly."
& $targetPath --help | Out-Null
INSTALL_PS1

sed -i.bak "s#__BASE_DOWNLOAD_URL__#${BASE_DOWNLOAD_URL}#g" "${INSTALL_SH_PATH}" "${INSTALL_PS1_PATH}"
rm -f "${INSTALL_SH_PATH}.bak" "${INSTALL_PS1_PATH}.bak"
chmod 0755 "${INSTALL_SH_PATH}"

echo "artifact=${ARTIFACT_PATH}"
echo "object=oss://${BUCKET}/${BINARY_OBJECT_KEY}"
echo "url=${BASE_DOWNLOAD_URL}/${FILE_NAME}"
echo "installer=oss://${BUCKET}/${PREFIX}/vibe-work-cli/${VERSION}/install.sh"
echo "installer=oss://${BUCKET}/${PREFIX}/vibe-work-cli/${VERSION}/install.ps1"

if [[ "${DRY_RUN}" == "true" ]]; then
  exit 0
fi

upload_object() {
  local source_path="$1"
  local object_key="$2"
  local content_type="$3"
  local date_value
  local canonicalized_headers=""
  local header_args
  local string_to_sign
  local signature

  date_value="$(LC_ALL=C TZ=GMT date '+%a, %d %b %Y %H:%M:%S GMT')"
  header_args=(-H "Date: ${date_value}" -H "Content-Type: ${content_type}")

  if [[ -n "${ACL}" ]]; then
    canonicalized_headers="x-oss-object-acl:${ACL}
"
    header_args+=(-H "x-oss-object-acl: ${ACL}")
  fi

  string_to_sign="PUT

${content_type}
${date_value}
${canonicalized_headers}/${BUCKET}/${object_key}"

  signature="$(printf '%s' "${string_to_sign}" | openssl dgst -sha1 -hmac "${ACCESS_KEY_SECRET}" -binary | openssl base64)"

  curl --fail --silent --show-error \
    -X PUT \
    "${header_args[@]}" \
    -H "Authorization: OSS ${ACCESS_KEY_ID}:${signature}" \
    --upload-file "${source_path}" \
    "https://${BUCKET}.${ENDPOINT_NO_SCHEME}/${object_key}" >/dev/null

  echo "uploaded=https://${BUCKET}.${ENDPOINT_NO_SCHEME}/${object_key}"
}

upload_object "${ARTIFACT_PATH}" "${BINARY_OBJECT_KEY}" "application/octet-stream"
upload_object "${INSTALL_SH_PATH}" "${PREFIX}/vibe-work-cli/${VERSION}/install.sh" "text/x-shellscript"
upload_object "${INSTALL_PS1_PATH}" "${PREFIX}/vibe-work-cli/${VERSION}/install.ps1" "text/plain"
