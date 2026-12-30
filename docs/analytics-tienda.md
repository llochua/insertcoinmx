# Medición de tienda · GA4

La tienda usa la etiqueta de la propiedad existente del álbum, `G-1PZ5B99JMH`. Dentro del iframe se reutiliza el `gtag` del padre: la precarga oculta no cuenta como entrada ni crea otra etiqueta. En acceso directo a la ruta oficial se inicializa una etiqueta y se mide una página. LAB, QA, otros hosts y iframes ajenos están excluidos.

## Embudo

| Evento | Condición |
|---|---|
| `ranking_comprar` | Toca «Comprar» en el ranking de popularidad; `diseno` dice cuál. |
| `tienda_entrada` | El jugador abre la tienda, no cuando se precarga. |
| `view_item` | Abre el detalle de una playera. |
| `add_to_cart`, `remove_from_cart`, `view_cart` | Cambios reales y apertura del carrito. |
| `begin_checkout` | Pulsa Continuar compra con carrito no vacío. |
| `shipping_quote_request` | Envío del formulario válido de entrega; no incluye sus campos. |
| `shipping_quote_success`, `shipping_quote_failed` | Resultado final de la cotización, no los reintentos automáticos internos. |
| `add_shipping_info` | Confirma la tarifa seleccionada. |
| `bonus_seen_checkout` | El total muestra una carta aplicable, deduplicada durante el checkout. |
| `add_payment_info` | Intenta continuar con un método de pago válido. |
| `order_reserved` | El servidor acepta y devuelve un pedido/reserva. No es una venta. |
| `bonus_applied` | El servidor confirma un descuento apartado en el pedido; el canje definitivo se refleja en `purchase`. |
| `purchase` | El cliente observa un pedido confirmado/enviado; tarjeta requiere aprobación de Mercado Pago. El identificador del pedido es la transacción de GA4. |

Las compras se deduplican localmente y con `transaction_id`. Los importes de artículos están en MXN netos de descuento, el envío va por separado; la carta Gratis cubre solo una pieza de mayor valor. Los eventos solo usan campos del catálogo y del pedido necesarios para el informe; no incluyen datos de entrega, identidad, credenciales, pasarela, identificadores de cartas ni mensajes de error.

## Configuración de informes (requiere acceso a GA4)

- Dimensiones personalizadas de evento: `buyer_kind` (invitado, registrado, sin_sesion), `entrada` (album, directa), `bonus_pct`.
- Métricas personalizadas opcionales: `rate_count` (conteo), `min_shipping_cost` y `discount_value` (moneda).
- Exploración de embudo: `tienda_entrada` → `view_item` → `begin_checkout` → `shipping_quote_request` → `shipping_quote_success` → `add_payment_info` → `purchase`. Usar usuarios distintos y segmentar por tipo de jugador. Consultar `bonus_seen_checkout` y `bonus_applied` como eventos complementarios. Los eventos estándar de e-commerce alimentan los informes de artículos y compras.

## Alcance y siguiente fase

Los eventos del lado del navegador requieren que GA4 no esté bloqueado. Una confirmación manual o asíncrona ocurrida mientras el jugador no tiene la tienda abierta se registrará si el jugador vuelve a consultar el pedido; si nunca regresa, GA4 no la verá. Supabase sigue siendo la fuente de verdad de ventas. Para cobertura de compras aun con la página cerrada, configurar Measurement Protocol desde el servidor con secreto exclusivo del servidor (nunca en GitHub ni en frontend), asociación con el identificador de cliente de GA4, y envío deduplicado al confirmar el pago. No se habilita esa fase sin acceso a la propiedad de Analytics.

## QA

`node --test tests/shop-analytics.cjs tests/shop-meta.cjs`, `node tests/shop-analytics-browser.cjs` y `node tests/shop-meta-browser.cjs` (Playwright). Las pruebas interceptan todas las peticiones de navegador y simulan GA4, catálogo, cotización y pago. No generan pedidos ni tráfico real.

## Píxel de Meta

`content/shop-meta.js`, píxel `1018631294885578` («Jos Almendárez's Pixel», portafolio Insert Coin MX). Recibe los eventos de `ShopAnalytics`, solo en la tienda visible del dominio oficial: PageView, ViewContent, AddToCart, InitiateCheckout, AddPaymentInfo y Purchase.

- `Purchase` sale solo con pago confirmado, una vez por navegador, con el valor de las playeras sin envío. Los canjes de Playera gratis (valor 0) no se envían.
- `eventID` es el identificador del pedido. La API de conversiones, cuando se construya, debe usar el mismo `event_id`.
- No se carga si la dirección trae `#` (enlace privado «Ver mi pedido») o parámetros fuera de la lista permitida.
- El token de la API de conversiones nunca va en el repositorio ni en la página.
