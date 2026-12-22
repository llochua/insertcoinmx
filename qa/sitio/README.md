# Sitio consistente · LAB (22 dic 2026)

Prueba visual del álbum y la tienda con las mismas piezas. **No es producción: no fusionar ni desplegar.** Ventas cerradas, `main` intacto.

- `index.html`: LAB del álbum (copia de `qa/design-system/index.html` en `33b731f`) + `sitio-ui.css` y acceso a la tienda en el menú.
- `sitio-ui.css`: una regla por pieza. Botón principal, opción elegida, encabezado, paneles y letra pixel.
- `tienda.html`: prototipo de la tienda LAB v22 (`4801f78`) con inventario, envío, pedidos y pago **simulados**. Sin claves ni llamadas a servidores.

Decisiones de Jos: la tienda se queda como está salvo encabezado y fondo azul noche; la consistencia es de todo el sitio. Rechazados: tienda dentro del marco de tele y UI gashapon.

Pendiente antes de producción: llevar las reglas al `index.html` real, conectar la tienda v22 real, estimación de envío solo con código postal, "Mis pedidos" en venta.
