#!/usr/bin/env bash
# Corre las pruebas dentro del grupo sin red y con un ambiente vacío. Verifica las barreras antes y después.
set -euo pipefail
cd "$(dirname "$0")"; rm -rf .reporte; bash verificar-red.sh
r=0; sudo setpriv --reuid="$(id -u)" --regid=sinred --clear-groups env -i PATH="$PATH" HOME="$HOME" CI="${CI:-}" SOLO="${SOLO:-}" node correr.mjs || r=$?
bash verificar-red.sh && [ -d .reporte ] && date -u +%FT%TZ > .reporte/red-verificada
exit $r
