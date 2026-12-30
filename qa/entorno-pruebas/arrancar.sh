#!/usr/bin/env bash
# Levanta dos Supabase locales y vacíos (tienda y álbum), cada uno con su propia llave, y corta su salida a internet.
# Requiere Docker, la CLI de Supabase y permisos de administrador (sudo) para el corte de red.
set -euo pipefail
AQUI="$(cd "$(dirname "$0")" && pwd)"; T="${PRUEBAS_TEMP:-$(mktemp -d)}"; echo "$T" > "$AQUI/.temp"
if env | grep -E "ncsloozpsjhflujpwqoi|ynugqxbtszhsupadqdkz|^SUPABASE_ACCESS_TOKEN=|^SUPABASE_DB_PASSWORD="; then echo "CANDADO: hay datos de producción en el sistema"; exit 1; fi
crear(){ # nombre, desplazamiento de puertos
 mkdir -p "$T/$1"; (cd "$T/$1" && supabase init --yes >/dev/null 2>&1 || supabase init </dev/null >/dev/null)
 python3 - "$T/$1/supabase/config.toml" "$1" "$2" <<'P'
import re,sys,secrets
f,n,d=sys.argv[1],sys.argv[2],int(sys.argv[3]);s=open(f).read()
s=re.sub(r'(?m)^project_id = .*$',f'project_id = "prueba-{n}"',s)
s=re.sub(r'(?m)^((?:\w+_)?port = )(543\d\d)$',lambda m:m[1]+str(int(m[2])+d),s)
s=re.sub(r'(?m)^enable_anonymous_sign_ins = .*$','enable_anonymous_sign_ins = true',s)
s=re.sub(r'(?m)^enable_confirmations = .*$','enable_confirmations = false',s)
s=re.sub(r'(?m)^(anonymous_users|sign_in_sign_ups|token_refresh|token_verifications) = \d+$',r'\1 = 100000',s) # el límite por IP de Auth no se evalúa aquí
s=s.replace('[auth]\n',f'[auth]\njwt_secret = "{secrets.token_hex(32)}"\n',1)
open(f,'w').write(s)
P
 (cd "$T/$1" && supabase gen signing-key --algorithm ES256 --yes > llave.txt 2>/dev/null || true
  python3 - <<'P'
import json,re
t=open('llave.txt').read();m=re.search(r'\{.*\}',t,re.S)
if m:
    k=json.loads(m[0]);json.dump([k],open('supabase/signing_keys.json','w'));f='supabase/config.toml';s=open(f).read()
    s=re.sub(r'(?m)^#? ?signing_keys_path = .*$','',s).replace('[auth]\n','[auth]\nsigning_keys_path = "./signing_keys.json"\n',1);open(f,'w').write(s)
P
  rm -f llave.txt; supabase start -x studio,realtime,storage-api,imgproxy,mailpit,postgres-meta,edge-runtime,logflare,vector,supavisor >/dev/null
  supabase status -o json > ../"$1".json)
}
crear tienda 0; crear album 1000
# El álbum habla con la tienda por la red interna, como el puente real de cartas.
docker network connect supabase_network_prueba-album supabase_kong_prueba-tienda
bash "$AQUI/cortar-red.sh"
python3 - "$T" "$AQUI/entorno.json" <<'P'
import json,sys
t,o=sys.argv[1:];r={'puente':'http://supabase_kong_prueba-tienda:8000'}
for n in ('tienda','album'):
    d=json.load(open(f'{t}/{n}.json'));r[n]={'url':d['API_URL'],'anon':d['ANON_KEY'],'service':d['SERVICE_ROLE_KEY'],'db':d['DB_URL']}
json.dump(r,open(o,'w'))
P
echo "Dos Supabase locales listos y sin salida a internet."
