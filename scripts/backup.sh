#!/usr/bin/env bash
# Backup diario de la base `bazar_app` (PostgreSQL 5433) en el VPS.
# Uso:  ./scripts/backup.sh
# Cron (02:00 todos los días):
#   0 2 * * * cd /ruta/bazar && ./scripts/backup.sh >> backups/backup.log 2>&1
set -euo pipefail

cd "$(dirname "$0")/.."

# Leer DATABASE_URL desde .env si existe (host/puerto/base/usuario/password).
PGHOST_DB="localhost"; PGPORT_DB="5433"; PGDATABASE_DB="bazar_app"; PGUSER_DB="postgres"; PGPASSWORD_DB=""
if [ -f .env ]; then
  URL=$(grep -E '^[[:space:]]*DATABASE_URL[[:space:]]*=' .env | head -n1 | cut -d= -f2- | tr -d '"')
  # postgresql://usuario:password@host:puerto/base?schema=public
  PGUSER_DB=$(printf '%s' "$URL" | sed -E 's#.*://([^:]+):.*#\1#')
  PGPASSWORD_DB=$(printf '%s' "$URL" | sed -E 's#.*://[^:]+:([^@]+)@.*#\1#')
  PGHOST_DB=$(printf '%s' "$URL" | sed -E 's#.*@([^:]+):.*#\1#')
  PGPORT_DB=$(printf '%s' "$URL" | sed -E 's#.*@[^:]+:([0-9]+)/.*#\1#')
  PGDATABASE_DB=$(printf '%s' "$URL" | sed -E 's#.*/([^?]+).*#\1#')
fi

mkdir -p backups
ARCHIVO="backups/bazar_app-$(date +%Y%m%d-%H%M%S).dump"

PGPASSWORD="$PGPASSWORD_DB" pg_dump \
  -h "$PGHOST_DB" -p "$PGPORT_DB" -U "$PGUSER_DB" -d "$PGDATABASE_DB" \
  --format=custom --no-owner --no-privileges -f "$ARCHIVO"

# Rotación: borrar backups de más de 7 días.
find backups -name 'bazar_app-*.dump' -mtime +7 -delete

echo "OK backup en $ARCHIVO"
