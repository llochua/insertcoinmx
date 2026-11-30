# Cartas de colección · procedimiento

Especificación gráfica y técnica: [`SISTEMA.md`](SISTEMA.md). Vista de prueba: `qa/design-system/colecciones.html`.

```
cartas/colecciones/
  SISTEMA.md            especificación exacta (plantilla hoodie-v4)
  README.md             este procedimiento
  rarezas.json          rarezas: nombre, estrellas, valor, material, acento, efectos
  manifiesto.json       GENERADO: todas las cartas de colección con su arte y huella
  construir.py          valida, convierte ilustraciones a WebP y reescribe el manifiesto
  plantilla/            recursos de marca y texturas (moneda oficial, tejido, cuadros, cepillado, chevron, destello)
  <coleccion>/
    coleccion.json      datos de la colección y de cada diseño
    arte/<id>_<b|e|r|f>.webp
```

Las ilustraciones originales no se suben al repo: viven en `E:\icmx\fichas\collections\<carpeta>\`
con el nombre `<id>_<b|e|r|f>.png|jpg` que indica el campo `fuente`.

## A. Añadir un hoodie a una colección existente

1. **Ilustraciones.** Cuatro archivos 2:3 sin texto en `E:\icmx\fichas\collections\<carpeta>\`:
   `<id>_b` (foto real de la prenda), `<id>_e`, `<id>_r`, `<id>_f` (capítulos 01, 02 y 03). Requisitos en `SISTEMA.md §6`.
2. **Datos.** En `<coleccion>/coleccion.json` agregar el diseño al final de `disenos`:
   `id` (minúsculas y números, estable para siempre), `nombre`, `categoria`, `historia`, `numero` (`null` mientras no se apruebe),
   y `cartas.b|e|r|f` con `fuente`, `arte` (`arte/<id>_<v>.webp`), `encuadre` y textos
   (Común: `subtitulo`; Holo/Dorada/Especial: `capitulo` + `titulo`). Nada de POP ni GOTY.
3. **Construir.**
   `python3 cartas/colecciones/construir.py <coleccion> --fuentes "E:/icmx/fichas/collections/<carpeta>" --ids <id>`
   (convierte a WebP y reescribe `manifiesto.json`). Luego `python3 cartas/colecciones/construir.py --validar`.
4. **Encuadre.** Abrir `qa/design-system/colecciones.html`, elegir el diseño y ajustar `encuadre` hasta que el pecho
   y la prenda queden en su zona y el 35 % inferior quede limpio. Nunca recortar el archivo a mano.
5. **Pruebas.** `node --test qa/collection-card.test.mjs` y `node qa/collection-card-browsers.mjs`
   (capturas en `qa/screenshots/colecciones/lab-{320,390,1280}.png`).
6. **Rama y PR.** Rama aparte, PR en borrador. **No fusionar a main ni activar el evento sin autorización de Jos.**

## B. Crear una colección especial nueva

1. Carpeta `cartas/colecciones/<nueva-id>/` (minúsculas y guiones) con `coleccion.json`:
   `id` = nombre de la carpeta, `nombre` (lo que se lee en la carta), `etiqueta_pie` («Colección»),
   `plantilla: "hoodie-v4"`, `evento: { "activo": false, "inicio": …, "fin": … }`, `disenos: []`.
2. Añadir cada diseño con el procedimiento A.
3. El LAB la lista sola (lee el manifiesto). Validar las 4 rarezas a 320, 390 y 1280 px.
4. Si la colección necesita otro look (otro material, otra tipografía), **no** se edita `hoodie-v4`:
   se propone una plantilla nueva y se aprueba con Jos antes de construir.

## C. Cambiar un texto

Editar `coleccion.json` → `construir.py --validar`. No hay que regenerar imágenes: los textos se dibujan en vivo.
Si cambia una ilustración, volver a correr `construir.py <coleccion> --fuentes … --ids <id>` (actualiza la huella).

## D. Pendiente (no hecho a propósito)

- Numeración dentro de la colección (`numero` en `null` hasta aprobarla).
- Conectar colecciones a sobres, inventario y servidor (claves `coleccion/diseño/rareza` del manifiesto) y activar el evento:
  rama aparte y autorización expresa.
