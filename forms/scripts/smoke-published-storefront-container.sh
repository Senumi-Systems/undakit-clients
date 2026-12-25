#!/usr/bin/env bash
set -euo pipefail

image_name="${HOJA_SMOKE_IMAGE:-hoja-forms-ssr-check}"
container_name="hoja-ssr-smoke-$$"
find_free_port() {
  python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1]); s.close()'
}
http_port="${HOJA_SMOKE_HTTP_PORT:-$(find_free_port)}"
stub_port="${HOJA_SMOKE_STUB_PORT:-$(find_free_port)}"
script_dir="$(cd "$(dirname "$0")" && pwd)"

docker build --pull=false -t "$image_name" .
stub_pid=""
cleanup() {
  docker stop "$container_name" >/dev/null 2>&1 || true
  if [[ -n "$stub_pid" ]]; then
    kill "$stub_pid" >/dev/null 2>&1 || true
    wait "$stub_pid" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM
python3 "$script_dir/fixtures/published-store-api-stub.py" "$stub_port" &
stub_pid=$!

docker run --rm -d --name "$container_name" -p "$http_port:8080" \
  --add-host=host.docker.internal:host-gateway \
  -e "UNDAKIT_CLOUD_URL=http://host.docker.internal:$stub_port" \
  -e "UNDAKIT_ENGINE_URL=http://host.docker.internal:$stub_port" \
  "$image_name" >/dev/null

HOJA_SMOKE_HTTP_PORT="$http_port" python3 "$script_dir/verify-published-storefront-container.py"
HOJA_CONTAINER_SMOKE_PORT="$http_port" bun x playwright test e2e/published-storefront-container.spec.ts --config playwright.published.config.ts
