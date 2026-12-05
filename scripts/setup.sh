#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "==> Setting up HealthHack 2027 Support Portal..."

if [ ! -f ".env" ]; then
  if [ -f ".env.example" ]; then
    cp .env.example .env
    # Default local .env to local PGlite port 5433 for zero-config local startup
    sed -i.bak 's|postgresql://healthhack:change_me_db_password@localhost:5432/healthhack_support?schema=public|postgresql://postgres:postgres@127.0.0.1:5433/healthhack_support?schema=public\&sslmode=disable\&connection_limit=1|' .env
    rm -f .env.bak
    echo "Created .env from .env.example (configured for local PostgreSQL on port 5433)."
  else
    echo "Error: .env.example not found."
    exit 1
  fi
fi

mkdir -p .data/uploads

echo "==> Installing dependencies..."
npm install

echo "==> Generating Prisma client..."
npx prisma generate

# Check if using local PGlite (port 5433)
if grep -q "127.0.0.1:5433" .env; then
  STARTED_TEMP_PG=0
  if ! lsof -i :5433 >/dev/null 2>&1; then
    echo "==> Starting temporary local PostgreSQL (PGlite) for migration & seeding..."
    npx tsx scripts/local-pg.ts > .data/pg.log 2>&1 &
    TEMP_PG_PID=$!
    STARTED_TEMP_PG=1
    sleep 2
  fi

  echo "==> Seeding database..."
  npm run db:seed

  if [ "$STARTED_TEMP_PG" -eq 1 ]; then
    kill "$TEMP_PG_PID" >/dev/null 2>&1 || true
  fi
else
  echo "==> Applying Prisma migrations..."
  npx prisma migrate deploy
  echo "==> Seeding database..."
  npm run db:seed
fi

echo "==> Setup complete! Run ./scripts/run.sh to start the portal."
