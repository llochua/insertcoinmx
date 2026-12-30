#!/usr/bin/env bash
# Candado de red: ninguna base puede salir a internet y ambos Supabase de producción quedan apuntando a la nada.
set -euo pipefail
PROD="ncsloozpsjhflujpwqoi.supabase.co ynugqxbtszhsupadqdkz.supabase.co db.ncsloozpsjhflujpwqoi.supabase.co db.ynugqxbtszhsupadqdkz.supabase.co"
for h in $PROD; do echo "0.0.0.0 $h" | sudo tee -a /etc/hosts >/dev/null; done
for h in $PROD; do [ "$(getent ahostsv4 "$h" | awk 'NR==1{print $1}')" = "0.0.0.0" ] || { echo "CANDADO: $h sigue accesible"; exit 1; }; done
SALIDA="$(ip route show default | awk '{print $5; exit}')"
# Cubre a todos los contenedores; las bases, que son las que pueden iniciar conexiones, llevan además la dirección anulada.
sudo iptables -I DOCKER-USER -o "$SALIDA" -j REJECT
for c in $(docker ps --format '{{.Names}}' | grep '^supabase_db_'); do for h in $PROD; do docker exec -u 0 "$c" sh -c "echo '0.0.0.0 $h' >> /etc/hosts"; done; done
echo "Candado de red puesto: salida por $SALIDA cerrada para los contenedores."

# Segunda barrera, del sistema: el grupo «sinred» (pruebas y funciones) solo puede hablar con esta máquina, en IPv4 e IPv6.
getent group sinred >/dev/null || sudo groupadd sinred
for t in iptables ip6tables; do sudo $t -I OUTPUT ! -o lo -m owner --gid-owner sinred -j REJECT; done
sudo ip6tables -L DOCKER-USER -n >/dev/null 2>&1 && sudo ip6tables -I DOCKER-USER -o "$SALIDA" -j REJECT
bash "$(dirname "$0")/verificar-red.sh"
