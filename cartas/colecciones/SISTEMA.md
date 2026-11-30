# Cartas de colección · sistema gráfico y dinámico (plantilla `hoodie-v4`)

**Referencia aprobada:** Hyrule Hoodie V4 (Jos, 30 nov 2026). Capturas oficiales en
`qa/screenshots/colecciones/referencia-hyrule-v4-{b,e,r,f}.webp`. Cualquier carta de colección nueva
se produce con esta plantilla **sin reinterpretarla**: solo cambian la ilustración y los datos.

> Regla de oro: si para hacer una carta nueva hay que tocar `collection-card.css`, `collection-card-fx.js`
> o la geometría `CC` del renderer, **no es una carta nueva: es un cambio de diseño** y necesita aprobación de Jos.

## 0. Piezas y responsabilidades

| Capa | Archivo | Contiene | No contiene |
|---|---|---|---|
| Ilustración | `cartas/colecciones/<col>/arte/<id>_<v>.webp` | La escena, a sangre, 2:3 | Texto, números, valores, marco, logo |
| Plantilla (geometría + datos) | `content/card-renderer.js` → `createCollection`, `makeCollectionLayers`, `CC` | Posición, tipografía y dibujo SVG de pastilla, pestaña, textos, pie | Materiales, efectos |
| Materiales y efectos | `content/collection-card.css` | Marcos por rareza, velo, bandas, brillo, brillitos | Textos o valores |
| Efectos y movimiento | `content/collection-card-fx.js` | Barrido, destellos, luz por cursor/giroscopio | Datos |
| Datos | `cartas/colecciones/<col>/coleccion.json` + `rarezas.json` | Nombres, capítulos, numeración, encuadre, rareza y valor | Estilos |
| Recursos de marca | `cartas/colecciones/plantilla/` | Moneda oficial, texturas | — |
| Manifiesto | `cartas/colecciones/manifiesto.json` (generado) | Cada carta: clave, rareza, valor, arte, huella | — |

El adaptador `ICMX_CARD_DATA.resolveCollection` une la colección con la rareza y entrega la carta lista al renderer.

## 1. Lienzo

- Carta: **960 × 1340** (misma proporción que el álbum). Maqueta de diseño: 480 × 670 (todo ×2 en el renderer).
- Esquinas de la carta: radio **48** (24 en maqueta) → CSS `border-radius: 5% / 3.582%`.
- Marco (Común, Holo, Dorada): **24** de grosor (12). Ventana del arte: inset 24, radio **28** (14),
  contorno interior 2 px `#00000080` + filo 5 px del color `--cc-filo` de la rareza.
- Arte Especial: **sin marco**, ilustración a sangre (ventana inset 0).
- CSS en `cqw` (1 cqw = 1 % del ancho de la carta), así la carta escala a cualquier tamaño.

## 2. Coordenadas exactas (espacio 960 × 1340, baseline alfabética)

| Elemento | x | y / baseline | Medida | Notas |
|---|---|---|---|---|
| Pastilla de categoría | 48 | caja 52, alto 48; texto baseline 78 | ancho = texto + 44 | Arte Especial: x 44, caja 44, baseline 70 |
| Anillo de la pastilla | — | — | 3 alrededor | `#16131c` |
| Pestaña INSERT COIN MX | 544 | 24 | 392 × 84 | Arte Especial: 560, 0, 400 × 92 |
| Moneda | 618.06 | 46 | 42 × 42 | Arte Especial: 642.06, 26 |
| Texto «INSERT COIN MX» | 675.06 | baseline 76 | — | Arte Especial: 699.06, baseline 56 |
| Etiqueta de colección | 64 | 1030 | — | Mayúsculas |
| Guía de chevrones | fin de etiqueta + 20 → 896 | caja 1018, alto 12 | patrón 20 × 12 | opacidad .5 |
| Nombre del diseño | 64 | 1102 | máx. 832 | se achica hasta 55 % si no cabe |
| Historia / subtítulo | 64 | 1150 | — | Mayúsculas, color de acento |
| Capítulo (número) | 64 | 1192 | — | color de acento |
| Capítulo (título) | número + 12 | 1192 | — | blanco |
| Regla del pie | 64 → 896 | 1241 | alto 2 | blanco 18 % |
| Pie izquierdo «Colección NN/NN» | 64 | 1282 | — | blanco 79 % |
| Marca de rareza + nombre | centrado en 480 | estrellas cy 1273.8 | estrella R 10.8, paso 25.6; punto r 4.7 (cy 1275.2) | separación marca→nombre 14.8 |
| «Valor» + cifra | cifra termina en 896; «Valor» a 8 de la cifra | 1282 | — | «Valor» blanco 79 %, cifra blanco Bold |

Las mismas cifras viven en `ICMX_CARD_RENDERER.COLLECTION_GEOMETRY` (fuente normativa).
La pestaña es un trazado SVG con flanco curvo (nunca corte recto):
`M0 84 C 32 84 44 76 54 58 L 70 26 C 80 8 90 0 112 0 L 364 0 Q 392 0 392 28 L 392 84 Z` (Arte Especial: ver `CC.tab.especial.path`).

## 3. Tipografía

Fuente única: **Avenir Next LT Pro** (`f/AvenirNextLTPro-Bold.otf` 700 y `-Demi.otf` 600), familia CSS `AV`.

| Texto | Peso | Tamaño | Espaciado | Color | Caja |
|---|---|---|---|---|---|
| Categoría (pastilla) | 700 | 21 | 1.89 | `#16131c` sobre `#fbf8ef` | MAYÚSCULAS |
| INSERT COIN MX | 700 | 26 | 0.91 | blanco | fijo |
| Etiqueta de colección | 600 | 20 | 4 | blanco 77 % | MAYÚSCULAS |
| Nombre | 700 | 66 | −0.99 | blanco + sombra (dy 4, desenfoque 14, negro 67 %) | como en datos |
| Historia / subtítulo | 600 | 20 | 4 | acento | MAYÚSCULAS |
| Capítulo número | 700 | 32 | 0.16 | acento | — |
| Capítulo título | 700 | 32 | 0.16 | blanco | como en datos |
| Pie | 600 | 23 | 0.69 | blanco 79 % | — |
| Cifra de valor | 700 | 23 | 0.69 | blanco | — |

Holo: todo el bloque inferior lleva sombra extra (dy 2, desenfoque 10, negro 80 %) para leerse sobre las bandas.

## 4. Recursos de marca (originales)

- `plantilla/moneda.png` (42 × 42): recorte exacto de la moneda de `cartas/plantillas/full_marca.png`, la pestaña oficial del álbum. No redibujar.
- `plantilla/tejido.svg` (12 × 10): punto de suéter del marco Común.
- `plantilla/cuadros.svg` (8 × 8): cuadros de la lámina Holo (como la Holo del álbum).
- `plantilla/cepillado.svg` (240 × 240): ruido de oro cepillado.
- `plantilla/chevron.svg` (10 × 6): guía de tejido junto a la etiqueta.
- `plantilla/destello.svg` (20 × 20): destello de 4 puntas de Dorada y Arte Especial.

## 5. Marcos, acabados y efectos por rareza

Fuente normativa: `content/collection-card.css`. Valores = 10 · 25 · 50 · 100 (los del juego). Sin POP ni GOTY.

| Rareza | Marca | Acento | Filo | Marco | Efectos |
|---|---|---|---|---|---|
| Común `b` | ● | `#FFD400` | `#f3e3bf` | tejido sobre `linear-gradient(160deg,#b3202d,#8a1622 55%,#6e101b)` | reflejo que cruza (7 s) |
| Holo `e` | ★ | `#9ff0dc` | `#ffffffb0` | cuadros (soft-light) + arcoíris `#ffb3e1 #ffe9a3 #b5ffd6 #a6e6ff #d6bbff` al 200 %, se mueve (9 s) | bandas finas de arcoíris (color-dodge 30 %, 6 s) + barrido iridiscente (soft-light 40 %, se apaga sobre el texto) + reflejo |
| Dorada `r` | ★★ | `#f6d27a` | `#fff1c4` | cepillado (overlay) sobre oro `#7a520f #d9a83f #fff0b4 #c8942f #f3d27c #9c6c1c #e8c160` a 135° + reflejo del borde | brillo dorado que corre (overlay 85 %) + resplandor (soft-light 45 %) + 8 destellos |
| Arte Especial `f` | ★★★ | `#FFD400` | — | sin marco, a sangre | brillitos en dos capas alternadas (1.8 s / 2.3 s) que siguen la luz y se apagan antes del texto + resplandor + 7 destellos |

Comunes a todas: velo inferior `#0a090e` (0 → 54 % → 22 % a 63 % → 62 % a 74 % → 85 % a 85 % → 95 %), techo 40 % arriba,
brillo general (soft-light, 25 % en reposo, 70 % con interacción). Posiciones de destellos: `ICMX_COLLECTION_FX.DESTELLOS`.

**Movimiento** (`collection-card-fx.js`): en reposo la luz recorre la carta (11 s). Con cursor o dedo, la luz sigue el punto
y la carta se inclina ±6°. En teléfono la luz sigue al giroscopio (se calibra al abrir; en iOS se pide permiso con un toque).
`prefers-reduced-motion` apaga las animaciones.

## 6. Ilustraciones

- Vertical **2:3** (1024 × 1536 recomendado), a sangre, **sin texto**, sin logo, sin marco.
- La playera/sudadera es la protagonista; el pecho debe quedar entre el 15 % y el 60 % de la altura.
- El **35 % inferior** debe ser tranquilo: ahí van velo y datos.
- Cabeza por debajo del 12 % superior (pastilla y pestaña).
- Común = foto real de la prenda puesta. Holo, Dorada y Arte Especial = capítulos de la historia, en el mismo estilo.
- Encuadre: `object-position` por carta (`"encuadre": "50% 16%"`), nunca se recorta el archivo a mano.
- `construir.py` convierte a WebP (máx. 1024 de ancho, calidad 88) y registra la huella.

## 7. Datos (`coleccion.json`)

```json
{ "id": "navidad-gamer", "nombre": "Navidad Gamer", "etiqueta_pie": "Colección", "plantilla": "hoodie-v4",
  "evento": { "activo": false, "inicio": "2026-12-01", "fin": "2026-12-31" },
  "disenos": [{ "id": "hyrule", "nombre": "Hyrule Hoodie", "categoria": "GAMER", "historia": "The Wrong Hero", "numero": null,
    "cartas": {
      "b": { "fuente": "hyrule_b.jpg", "arte": "arte/hyrule_b.webp", "encuadre": "50% 10%", "subtitulo": "Colección de temporada" },
      "e": { "fuente": "hyrule_e.png", "arte": "arte/hyrule_e.webp", "encuadre": "50% 16%", "capitulo": "01", "titulo": "La espada" } } }] }
```

Límites (los valida `construir.py`): nombre ≤ 18, historia ≤ 26, título ≤ 22, subtítulo ≤ 30, capítulo `NN`,
número `null` o `NN/NN`. Prohibido cualquier campo `pop`, `goty`, `likes` o `top`.
Lo que va en mayúsculas lo convierte el renderer: en los datos se escribe normal.

## 8. Uso desde código

```js
const col = await (await fetch('cartas/colecciones/navidad-gamer/coleccion.json')).json();
const r = ICMX_CARD_DATA.resolveCollection({ d: 'hyrule', v: 'e' }, { collection: col });
const node = ICMX_CARD_RENDERER.createCollection(r.card, r.variant, r.options); // decora efectos si existe ICMX_COLLECTION_FX
contenedor.append(node);
ICMX_CARD_RENDERER.updateValues(node.querySelector('svg.icmx-data'), 'e', { points: 25 });
```

Página que la use: cargar `content/collection-card.css`, `card-renderer.js`, `card-data-adapter.js`,
`collection-card-fx.js` y declarar `@font-face` `AV` 600/700.

## 9. Lo que NO se hace

- No se hornean textos, números ni valores en los WebP.
- No se usan `cs/`, `cs2/`, `c/` ni `c2/` para colecciones.
- No se cambian `VARIANTS`, `DEFAULT_POINTS`, claves de inventario ni el pool de sobres desde aquí.
- No se activa el evento (`evento.activo`) ni se conecta a sobres hasta que Jos lo autorice.
