#!/bin/sh
set -eu

bun run /app/scripts/migrate.ts
bun run /app/scripts/create-admin.ts
bun run /app/init-storage.js

exec node server.js
