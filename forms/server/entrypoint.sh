#!/bin/sh
set -eu

bun /app/server/main.mjs &
renderer_pid=$!

/docker-entrypoint.sh "$@" &
nginx_pid=$!

stop_children() {
  kill -TERM "$nginx_pid" "$renderer_pid" 2>/dev/null || true
  wait "$nginx_pid" 2>/dev/null || true
  wait "$renderer_pid" 2>/dev/null || true
}
trap stop_children TERM INT

status=0
wait "$nginx_pid" || status=$?
kill -TERM "$renderer_pid" 2>/dev/null || true
wait "$renderer_pid" 2>/dev/null || true
exit "$status"
