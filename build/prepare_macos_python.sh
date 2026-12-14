#!/usr/bin/env bash
set -euo pipefail

ARCH="${1:?arch must be arm64 or x64}"
case "$ARCH" in
  arm64) TARGET=aarch64 ;;
  x64) TARGET=x86_64 ;;
  *) echo "Unsupported macOS architecture: $ARCH" >&2; exit 1 ;;
esac

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VERSION_PREFIX="cpython-3.12."
RELEASE_API="https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest"
ASSET_URL="$(ARCH_TARGET="$TARGET" python3 - <<'PY'
import json, os, urllib.request
req=urllib.request.Request(
    'https://api.github.com/repos/astral-sh/python-build-standalone/releases/latest',
    headers={'Accept':'application/vnd.github+json','User-Agent':'eedtoy-macos-builder'})
with urllib.request.urlopen(req,timeout=30) as resp:
    release=json.load(resp)
arch=os.environ['ARCH_TARGET']
matches=[a for a in release['assets']
    if a['name'].startswith('cpython-3.12.')
    and f'-{arch}-apple-darwin-install_only.tar.gz' in a['name']]
if len(matches) != 1: raise RuntimeError(f'Expected one Python 3.12 {arch} install archive; found {len(matches)}')
print(matches[0]['browser_download_url'])
PY
)"
echo "Downloading standalone Python: $ASSET_URL"
rm -rf python-runtime
mkdir -p python-runtime
curl --fail --location --retry 3 "$ASSET_URL" -o /tmp/eedtoy-macos-python.tar.gz
tar -xzf /tmp/eedtoy-macos-python.tar.gz -C python-runtime --strip-components=1
rm -f /tmp/eedtoy-macos-python.tar.gz
PYTHON="$ROOT/python-runtime/bin/python3"
"$PYTHON" --version
"$PYTHON" -m ensurepip --upgrade
"$PYTHON" -m pip install --disable-pip-version-check --no-compile -r python/requirements.txt
"$PYTHON" -I -c "import serial, serial_asyncio, aiocoap, yaml, eltakobus; from eltakobus.serial import RS485SerialInterfaceV2; print('EEDTOY macOS runtime ready')"
"$PYTHON" -I -c "import platform,sys; print(platform.machine(),sys.executable)"
find python-runtime -type d -name __pycache__ -prune -exec rm -rf {} +
printf "Architecture=%s\nRuntime=python-build-standalone\n" "$ARCH" > python-runtime/EEDTOY_RUNTIME_VERSION.txt
