#!/usr/bin/env bash
# Comprueba las barreras de red. Se corre antes y después de las pruebas: si alguna desapareció, la corrida no vale.
set -euo pipefail
PROD="ncsloozpsjhflujpwqoi.supabase.co ynugqxbtszhsupadqdkz.supabase.co db.ncsloozpsjhflujpwqoi.supabase.co db.ynugqxbtszhsupadqdkz.supabase.co"
SALIDA="$(ip route show default | awk '{print $5; exit}')"; falla(){ echo "CANDADO: $1"; exit 1; }
for h in $PROD; do [ "$(getent ahostsv4 "$h" | awk 'NR==1{print $1}')" = "0.0.0.0" ] || falla "$h es accesible"; done
[ "$(sudo iptables -S DOCKER-USER | sed -n 2p)" = "-A DOCKER-USER -o $SALIDA -j REJECT --reject-with icmp-port-unreachable" ] || falla "los contenedores pueden salir a internet"
for t in iptables ip6tables; do sudo $t -C OUTPUT ! -o lo -m owner --gid-owner sinred -j REJECT 2>/dev/null || falla "falta la barrera $t del grupo sinred"; done
# Sin pasar por el candado de Node: un programa cualquiera del grupo tampoco sale. Se usa una dirección neutral, no producción.
sudo setpriv --reuid="$(id -u)" --regid=sinred --clear-groups curl -s -m 5 -o /dev/null https://example.com && falla "el grupo sinred salió a internet"
curl -s -m 10 -o /dev/null https://example.com || falla "la máquina no tiene internet: el bloqueo no demuestra nada"
for c in supabase_db_prueba-tienda supabase_db_prueba-album; do for h in $PROD; do docker exec "$c" grep -q "^0.0.0.0 $h" /etc/hosts || falla "$c no tiene anulada la dirección $h"; done; done
echo "Barreras de red verificadas."
