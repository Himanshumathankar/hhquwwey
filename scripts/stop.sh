#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

stop_pid_file() {
  local name="$1"
  local file="$2"
  if [ -f "$file" ]; then
    local pid
    pid="$(cat "$file")"
    if [ -n "$pid" ] && kill -0 "$pid" 2>/dev/null; then
      echo "==> Stopping $name (PID $pid)..."
      kill "$pid" 2>/dev/null || true
      # Also stop child processes if any
      pkill -P "$pid" 2>/dev/null || true
      sleep 1
      if kill -0 "$pid" 2>/dev/null; then
        kill -9 "$pid" 2>/dev/null || true
      fi
    fi
    rm -f "$file"
  fi
}

stop_pid_file "Next.js server" ".data/app.pid"
stop_pid_file "local PostgreSQL (PGlite)" ".data/pg.pid"

echo "==> All HealthHack 2027 Support Portal services stopped."
