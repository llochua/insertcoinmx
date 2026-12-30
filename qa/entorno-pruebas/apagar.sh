#!/usr/bin/env bash
AQUI="$(cd "$(dirname "$0")" && pwd)"; T="$(cat "$AQUI/.temp" 2>/dev/null)"
docker network disconnect supabase_network_prueba-album supabase_kong_prueba-tienda 2>/dev/null
for n in tienda album; do [ -d "$T/$n" ] && (cd "$T/$n" && supabase stop --no-backup); done; rm -rf "$AQUI/entorno.json" "$AQUI/.temp" "$AQUI/.armado"
exit 0
