#!/bin/sh
# Starts the API and the web app; stops the container if either exits.
set -e
cd /app/server

: "${DATABASE_URL:?Set DATABASE_URL to your PostgreSQL connection string (for example from Neon)}"
export PORT_API=5000

# Safe to repeat on every start: schema migrations, clean-up of expired
# records, and the super admin account.
node scripts/db-maintenance.js
if [ -n "$ADMIN_PASSWORD" ]; then
  EDUPRO_ADMIN_PASSWORD="$ADMIN_PASSWORD" node scripts/create-admin.js "${ADMIN_USERNAME:-admin}" "Super Admin" || true
fi
PORT=$PORT_API node src/server.js &
API=$!
cd /app/client
node node_modules/next/dist/bin/next start -p "${PORT:-3000}" &
WEB=$!

# Sample data loads in the background, after the web app is listening:
# over the internet to a free database it takes a few minutes, and the
# host gives up if no port opens in time. Pages fill in as it finishes.
if [ "$SEED_DEMO_DATA" = "true" ]; then
  (cd /app/server && node scripts/seed.js --force --if-incomplete && echo "Sample data loaded." || echo "Sample data already present (or loading failed); skipping.") &
fi

trap 'kill -TERM $API $WEB 2>/dev/null' TERM INT
# Exit (so the platform restarts us) if either process dies.
while kill -0 $API 2>/dev/null && kill -0 $WEB 2>/dev/null; do sleep 5; done
kill -TERM $API $WEB 2>/dev/null || true
exit 1
