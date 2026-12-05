#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

mkdir -p .data

if [ ! -f ".env" ]; then
  echo "Error: .env not found. Please run ./scripts/setup.sh first."
  exit 1
fi

# Start local PGlite PostgreSQL if configured on port 5433 and not already running
if grep -q "127.0.0.1:5433" .env; then
  if [ -f ".data/pg.pid" ] && kill -0 "$(cat .data/pg.pid)" 2>/dev/null; then
    echo "Local PostgreSQL is already running (PID $(cat .data/pg.pid))."
  elif ! lsof -i :5433 >/dev/null 2>&1; then
    echo "==> Starting local PostgreSQL (PGlite) on port 5433..."
    nohup npx tsx scripts/local-pg.ts > .data/pg.log 2>&1 &
    echo $! > .data/pg.pid
    sleep 2
  fi
fi

# Start Next.js app
if [ -f ".data/app.pid" ] && kill -0 "$(cat .data/app.pid)" 2>/dev/null; then
  echo "App is already running (PID $(cat .data/app.pid))."
  exit 0
fi

if [ "${1:-}" = "--prod" ]; then
  echo "==> Building and starting Next.js in production mode..."
  npm run build
  nohup node .next/standalone/server.js > .data/app.log 2>&1 &
  echo $! > .data/app.pid
else
  echo "==> Starting Next.js development server..."
  nohup npm run dev > .data/app.log 2>&1 &
  echo $! > .data/app.pid
fi

sleep 2
echo "==> HealthHack 2027 Support Portal started!"
echo "    Participant Portal : http://localhost:3000"
echo "    Admin Portal       : http://localhost:3000/admin/login"
echo "    Logs               : .data/app.log"
echo "    Stop with          : ./scripts/stop.sh"
