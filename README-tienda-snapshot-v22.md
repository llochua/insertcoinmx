# Insert Coin MX · respaldo Tienda LAB v22

**Rama de respaldo únicamente.** Base de GitHub: `465c0b00f3cdd8614c1c0457f2b81239f729e254`. Fuente verificada de Sites: `3eff32c535c30219d71ca6e7eec25a2c60bda089`, versión 22 (publicación confirmada). No desplegar, fusionar ni ejecutar las migraciones de esta rama. Las ventas estaban deshabilitadas al corte de la auditoría del 22/12/2026.

## Pantallas y destinos

La URL vigente de referencia es https://insert-coin-mx-tienda-lab.curvedmeter1024.chatgpt.site. El sitio publicado no se reemplaza con este respaldo.

| Ruta relativa a `dist/` | Pantalla | Edge Functions que referencia |
|---|---|---|
| `index.html` | Entrada del LAB alojado; redirige a `/venta/index.html` | Ninguna directamente |
| `admin.html` | Entrada al administrador alojado; redirige a `/venta/admin.html` | Ninguna directamente |
| `sandbox/index.html` | Comprador en sandbox, con checkout de prueba | `shop-lab-card`, `shop-lab-shipping`, `shop-lab-guide` |
| `sandbox/admin.html` | Administrador sandbox | `shop-lab-card`, `shop-lab-shipping`, `shop-lab-guide`, `shop-lab-mail-test` |
| `venta/index.html` | Comprador en modo de validación privada de venta | `shop-live-card`, `shop-live-shipping` |
| `venta/admin.html` | Administrador de venta privada | `shop-live-card`, `shop-live-shipping` |

Ambos modos de tienda apuntan al proyecto separado de tienda. Sandbox opera con `shop_lab` y venta con `shop_live`; no confundir con el proyecto del álbum. La ruta venta no demuestra que la compra pública esté abierta. Las funciones y RPC de ambos esquemas son distintos. La consulta de pedidos LAB puede pasar por `shop-lab-shipping` y la RPC `icmx_lab_shop_my_orders`.

`shop-lab-payment-smoke` y `shop-lab-shipping-smoke` están respaldadas desde la revisión de sus fuentes activas en Supabase. Ambas son stubs de diagnóstico deshabilitado (HTTP 410). No invocarlas ni reactivarlas.

## Fuente y reproducción

La fuente del Site v22 es estática: el repositorio de Sites contiene directamente los HTML en `dist/`, sus CSS y JavaScript integrados y las miniaturas en `dist/sandbox/product-thumbs/`. No hay una carpeta fuente separada, package.json ni un generador/build reproducible en ese commit. No hay comando de compilación; `dist/` es el directorio de publicación. Los 35 archivos de `dist/` y el manifiesto `.openai/hosting.json` se preservan byte a byte (36/36 archivos del paquete publicado; el paquete aloja el manifiesto dentro de dist). El manifiesto se conserva exclusivamente para referencia, sin activar publicación.

Para inspeccionar la UI en local, se puede servir estáticamente con `python3 -m http.server 8080 --bind 127.0.0.1 --directory dist`. No realizar operaciones de backend, pagos, correos, compras, cotizaciones, guías ni conexiones live durante el trabajo visual; para pruebas de diseño usar datos sintéticos y backend simulado. No usar el dominio del LAB como entorno de edición.

## Backend y migraciones

Las copias de la fuente v22 se mantienen en sus rutas originales `qa/supabase/functions/`, `qa/supabase/migrations/` y `qa/tests/`; los tests adicionales de Site están en `tests/`. No son instrucciones de despliegue. En particular, la función actual de envío está en `qa/supabase/functions/shop-lab-shipping/index.ts`, mientras que la ruta canónica heredada `supabase/functions/shop-lab-shipping/index.ts` sigue conservando la versión de la rama base. No desplegar ninguna de las dos desde este respaldo.

Los archivos `qa/supabase/migrations/prepare_isolated_live_catalog.sql`, `qa/supabase/functions/shop-lab-payment-smoke/index.ts` y `qa/supabase/functions/shop-lab-shipping-smoke/index.ts` proceden de la evidencia de solo lectura de Supabase del 22/12/2026; son adicionales al commit Site. La migración recuperada conserva la sentencia registrada, no datos de compradores. Las tres migraciones posteriores del LAB incluidas en la fuente de Sites corresponden a historial de pedidos, outbox de notificaciones y prueba de correo.

## Exclusiones deliberadas: repositorio público

Los siguientes originales contienen destinatarios de operación con direcciones de correo reales y se excluyen completamente, no se han redactado ni reemplazado por archivos aparentando ser idénticos:

- `qa/supabase/functions/shop-lab-mail-test/resend-lab.mjs`
- `qa/supabase/notifications/resend-lab.mjs`
- `qa/tests/shop-lab-mail-edge.cjs`
- `qa/tests/shop-lab-notification-email.mjs`

La fuente de `shop-lab-mail-test/index.ts` se conserva, pero su dependencia local `resend-lab.mjs` no está disponible en este respaldo público. Por ello no es una entrega ejecutable completa de correo y sus tests relacionados no deben ejecutarse como si estuvieran íntegros. Obtener esos archivos desde una fuente privada autorizada y sustituir destinatarios por configuración segura antes de cualquier publicación de código.

No se han incluido secretos, tokens literales activos, datos bancarios ni datos de compradores detectados en la revisión de los nuevos contenidos. Las claves explícitamente publicables de aplicaciones cliente se conservan; no son credenciales de servicio. Las referencias a credenciales se resuelven desde variables de entorno; los tests incluidos usan fixtures sintéticos. No se incluye ningún volcado de datos.

## Verificación

- 54 archivos rastreados en la fuente Site v22; 50 copiados con sus hashes Git originales y 4 excluidos por privacidad.
- 36 de 36 archivos del paquete estático v22 copiados con contenido idéntico.
- Tres archivos adicionales recuperados del código/migración activos, más este README.
- Ninguna actualización del sitio publicado ni de Supabase; no abrir ni fusionar PR. La rama sirve como checkpoint para el rediseño de Claude, no como release.
