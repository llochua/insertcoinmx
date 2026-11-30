#!/usr/bin/env python3
"""Cartas de colección · Insert Coin MX

Valida los datos, convierte las ilustraciones originales a WebP y reescribe el manifiesto.
Las ilustraciones NUNCA llevan texto, números ni valores: todo eso lo dibuja el renderer.

Uso:
  python3 cartas/colecciones/construir.py --validar                # solo revisa datos y arte existente
  python3 cartas/colecciones/construir.py navidad-gamer --fuentes "E:/icmx/fichas/collections/navidad"
  python3 cartas/colecciones/construir.py navidad-gamer --fuentes <dir> --ids hyrule
"""
import argparse, hashlib, json, os, re, sys

RAIZ = os.path.dirname(os.path.abspath(__file__))
ID = re.compile(r'^[a-z0-9]{1,40}$')
ID_COLECCION = re.compile(r'^[a-z0-9][a-z0-9-]{0,39}$')
CATEGORIAS = {'GAMER', 'ANIME', 'PELÍCULAS', 'CARICATURAS', 'OTROS'}
VALORES = {'b': 10, 'e': 25, 'r': 50, 'f': 100}          # = DEFAULT_POINTS del renderer
PROHIBIDOS = {'pop', 'goty', 'likes', 'top'}               # los hoodies no tienen POP ni GOTY
LIMITES = {'nombre': 18, 'historia': 26, 'titulo': 22, 'subtitulo': 30, 'capitulo': 2}
ENCUADRE = re.compile(r'^\d{1,3}% \d{1,3}%$')
ANCHO_MAX = 1024


def leer(ruta):
    with open(ruta, encoding='utf-8') as f:
        return json.load(f)


def error(errores, msg):
    errores.append(msg)


def validar_rarezas(r, errores):
    if r.get('orden') != ['b', 'e', 'r', 'f']:
        error(errores, 'rarezas.json: el orden debe ser b, e, r, f')
    for k, v in VALORES.items():
        x = r.get('rarezas', {}).get(k)
        if not x:
            error(errores, f'rarezas.json: falta {k}')
            continue
        if x.get('valor') != v:
            error(errores, f'rarezas.json: {k} debe valer {v} (valor existente del juego)')
        if x.get('estrellas') != {'b': 0, 'e': 1, 'r': 2, 'f': 3}[k]:
            error(errores, f'rarezas.json: estrellas de {k} no coinciden con el sistema')


def buscar_prohibidos(obj, ruta, errores):
    if isinstance(obj, dict):
        for k, v in obj.items():
            if k.lower() in PROHIBIDOS:
                error(errores, f'{ruta}.{k}: las cartas de colección no llevan POP ni GOTY')
            buscar_prohibidos(v, f'{ruta}.{k}', errores)
    elif isinstance(obj, list):
        for i, v in enumerate(obj):
            buscar_prohibidos(v, f'{ruta}[{i}]', errores)


def validar_coleccion(c, carpeta, errores, revisar_arte=True):
    cid = c.get('id', '')
    if not ID_COLECCION.match(cid) or cid != os.path.basename(carpeta):
        error(errores, f'{carpeta}: id de colección inválido o distinto a la carpeta')
    for campo in ('nombre', 'etiqueta_pie', 'plantilla'):
        if not isinstance(c.get(campo), str) or not c[campo].strip():
            error(errores, f'{cid}: falta {campo}')
    if c.get('plantilla') != 'hoodie-v4':
        error(errores, f'{cid}: plantilla desconocida (solo hoodie-v4)')
    if c.get('evento', {}).get('activo') is not False:
        error(errores, f'{cid}: el evento debe seguir apagado hasta que Jos lo autorice')
    buscar_prohibidos(c, cid, errores)
    vistos = set()
    for d in c.get('disenos', []):
        did = d.get('id', '')
        if not ID.match(did) or did in vistos:
            error(errores, f'{cid}: id de diseño inválido o repetido: {did!r}')
        vistos.add(did)
        if d.get('categoria') not in CATEGORIAS:
            error(errores, f'{cid}/{did}: categoría inválida')
        for campo in ('nombre', 'historia'):
            v = d.get(campo)
            if not isinstance(v, str) or not v.strip():
                error(errores, f'{cid}/{did}: falta {campo}')
            elif len(v) > LIMITES[campo]:
                error(errores, f'{cid}/{did}: {campo} pasa de {LIMITES[campo]} caracteres')
        num = d.get('numero')
        if num is not None and not re.match(r'^\d{2,3}/\d{2,3}$', str(num)):
            error(errores, f'{cid}/{did}: numero debe ser null o NN/NN')
        cartas = d.get('cartas', {})
        if set(cartas) != {'b', 'e', 'r', 'f'}:
            error(errores, f'{cid}/{did}: deben existir las 4 rarezas b, e, r, f')
        for v, x in cartas.items():
            pre = f'{cid}/{did}/{v}'
            if not ENCUADRE.match(str(x.get('encuadre', ''))):
                error(errores, f'{pre}: encuadre debe ser "NN% NN%"')
            if x.get('arte') != f'arte/{did}_{v}.webp':
                error(errores, f'{pre}: arte debe llamarse arte/{did}_{v}.webp')
            if v == 'b':
                if not x.get('subtitulo') or x.get('capitulo') or x.get('titulo'):
                    error(errores, f'{pre}: Común lleva solo subtitulo')
            else:
                if not re.match(r'^\d{2}$', str(x.get('capitulo', ''))) or not x.get('titulo'):
                    error(errores, f'{pre}: Holo, Dorada y Especial llevan capitulo (NN) y titulo')
            for campo in ('subtitulo', 'titulo'):
                if x.get(campo) and len(x[campo]) > LIMITES[campo]:
                    error(errores, f'{pre}: {campo} pasa de {LIMITES[campo]} caracteres')
            if revisar_arte and not os.path.isfile(os.path.join(carpeta, x.get('arte', ''))):
                error(errores, f'{pre}: no existe {x.get("arte")} (corre construir.py con --fuentes)')


def convertir(fuente, destino):
    from PIL import Image
    im = Image.open(fuente).convert('RGB')
    w, h = im.size
    ratio = w / h
    if abs(ratio - 2 / 3) > 0.02:
        print(f'  ! {os.path.basename(fuente)}: proporción {w}×{h} no es 2:3; se recorta al centro')
        if ratio > 2 / 3:
            nw = round(h * 2 / 3); x = (w - nw) // 2; im = im.crop((x, 0, x + nw, h))
        else:
            nh = round(w * 3 / 2); y = (h - nh) // 2; im = im.crop((0, y, w, y + nh))
    if im.width > ANCHO_MAX:
        im = im.resize((ANCHO_MAX, round(im.height * ANCHO_MAX / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(destino), exist_ok=True)
    im.save(destino, 'WEBP', quality=88, method=6)
    print(f'  ✓ {os.path.relpath(destino, RAIZ)} ({im.width}×{im.height})')


def sha(ruta):
    with open(ruta, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def manifiesto(colecciones, rarezas):
    from PIL import Image
    cartas = []
    for cid, c in colecciones:
        carpeta = os.path.join(RAIZ, cid)
        for d in c['disenos']:
            for v in rarezas['orden']:
                x = d['cartas'][v]
                ruta = os.path.join(carpeta, x['arte'])
                with Image.open(ruta) as im:
                    w, h = im.size
                cartas.append({
                    'clave': f'{cid}/{d["id"]}/{v}',
                    'coleccion': cid, 'diseno': d['id'], 'rareza': v,
                    'nombre_rareza': rarezas['rarezas'][v]['nombre'],
                    'valor': rarezas['rarezas'][v]['valor'],
                    'arte': f'cartas/colecciones/{cid}/{x["arte"]}',
                    'ancho': w, 'alto': h, 'sha256': sha(ruta),
                })
    salida = {'_doc': 'Generado por cartas/colecciones/construir.py. No editar a mano.',
              'plantilla': 'hoodie-v4', 'total': len(cartas), 'cartas': cartas}
    with open(os.path.join(RAIZ, 'manifiesto.json'), 'w', encoding='utf-8') as f:
        json.dump(salida, f, ensure_ascii=False, indent=2)
        f.write('\n')
    print(f'manifiesto.json · {len(cartas)} cartas')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('coleccion', nargs='?')
    ap.add_argument('--fuentes', help='carpeta con las ilustraciones originales (<id>_<b|e|r|f>.png/jpg)')
    ap.add_argument('--ids', nargs='*', help='solo estos diseños')
    ap.add_argument('--validar', action='store_true', help='solo validar, sin escribir')
    a = ap.parse_args()

    errores = []
    rarezas = leer(os.path.join(RAIZ, 'rarezas.json'))
    validar_rarezas(rarezas, errores)
    nombres = sorted(n for n in os.listdir(RAIZ) if os.path.isfile(os.path.join(RAIZ, n, 'coleccion.json')))
    colecciones = [(n, leer(os.path.join(RAIZ, n, 'coleccion.json'))) for n in nombres]

    if a.coleccion and a.fuentes and not a.validar:
        if a.coleccion not in nombres:
            sys.exit(f'No existe la colección {a.coleccion}')
        c = dict(colecciones)[a.coleccion]
        validar_coleccion(c, os.path.join(RAIZ, a.coleccion), errores, revisar_arte=False)
        if errores:
            sys.exit('\n'.join(['✗ ' + e for e in errores]))
        for d in c['disenos']:
            if a.ids and d['id'] not in a.ids:
                continue
            for v, x in d['cartas'].items():
                fuente = os.path.join(a.fuentes, x['fuente'])
                if not os.path.isfile(fuente):
                    sys.exit(f'Falta la ilustración original: {fuente}')
                convertir(fuente, os.path.join(RAIZ, a.coleccion, x['arte']))

    for n, c in colecciones:
        validar_coleccion(c, os.path.join(RAIZ, n), errores)
    if errores:
        sys.exit('\n'.join(['✗ ' + e for e in errores]))
    if not a.validar:
        manifiesto(colecciones, rarezas)
    print('✓ colecciones válidas:', ', '.join(nombres))


if __name__ == '__main__':
    main()
