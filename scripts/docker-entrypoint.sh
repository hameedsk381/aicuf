#!/bin/sh
set -eu

if [ "${#JWT_SECRET}" -lt 32 ]; then
  echo 'JWT_SECRET must contain at least 32 characters' >&2
  exit 1
fi

bun run /app/scripts/migrate.ts
bun run /app/scripts/create-admin.ts
bun run /app/ops/init-storage.js

exec node server.js
