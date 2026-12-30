# LAB — Tienda pública y compra sin registro (29 dic 2026)

## Decisión
La tienda se puede visitar y comprar sin crear una cuenta de álbum. El álbum conserva su acceso actual: identidad de jugador invitado o cuenta registrada. No se altera el progreso, el ranking ni las reglas de BONUS/Gratis.

## Implementación
- Entrada directa desde la portada mediante “VISITAR TIENDA” y URL /tienda/.
- No se crea una sesión al consultar el catálogo. Al continuar el carrito, el comprador sin sesión obtiene una identidad anónima de Auth, separada del almacenamiento del álbum. No pide nombre de jugador, correo de registro ni contraseña.
- Los compradores ya identificados mantienen su sesión y sus beneficios elegibles. Una identidad exclusiva de tienda nunca obtiene BONUS ni Gratis.
- El contacto del envío sigue siendo obligatorio. Se conserva el UID de compra para cotizaciones, reservas, pago y pedidos. El historial del invitado depende de conservar el navegador; no hay recuperación por email ni vinculación automática con una cuenta nueva. Si hay una cuenta activa, se prioriza la identidad del álbum.
- El catálogo y pago conservan los controles existentes de inventario, cotización firmada y titularidad del pedido.

## Backend pendiente de despliegue
Los dos archivos en qa/staged-shop-public-checkout/ son candidatos de revisión de las funciones de producción, NO se despliegan desde esta rama. La base insertcoinmx-shop-lab es la utilizada por MAIN y no debe tratarse como sandbox. El cambio de backend admite usuarios anónimos ya validados por Auth, pero conserva el requisito de identidad de jugador para el BONUS y mantiene Gratis fuera del alcance de invitados. Ninguna tabla o política de RLS fue modificada.

## QA
Ejecutar:
- node tests/shop-public-checkout.cjs
- node tests/guest-checkout-registration.cjs
- CHROMIUM_PATH=/ruta/al/chromium node tests/shop-public-checkout-browser.cjs
El test navegador simula Auth, Skydropx y transferencia y bloquea cualquier llamada externa real. No se deben probar pagos reales ni cotizaciones contra MAIN durante LAB. El entorno actual no tenía binario Chromium ejecutable; el test de navegador queda pendiente de ejecución. Las pruebas unitarias y regresión anterior pasaron.

## Antes de MAIN
1. Revisar los cambios de las dos Edge Functions contra sus versiones desplegadas actuales y comprobar acceso cruzado denegado, titularidad y validación de BONUS / Gratis.
2. Validar anti-abuso de alta anónima y cotizaciones (CAPTCHA y límites, especialmente creación masiva de UID); configurar guestCaptchaSiteKey si aplica. No desactivar protección existente.
3. Ejecutar la prueba de navegador con tráfico interceptado y verificar móvil, escritorio, sesión registrada, invitado existente y sesión perdida.
4. Acordar comunicación/recuperación de pedidos de invitado si limpia datos o cambia de equipo. La recuperación por correo exige un mecanismo autenticado separado; no consultar por email sin verificación.
5. Publicar backend y frontend coordinados únicamente tras aprobación explícita, sin exponer credenciales o datos privados.


## V2 · Correcciones de Claude (rama lab/tienda-publica-v2-20261229)
- Mis pedidos: si en el navegador hay cuenta del álbum y compras sin cuenta, dos pestañas separan ambas. Al ver las compras sin cuenta se usa su identidad (incluido retomar un pago); al cerrar o volver al carrito regresa la cuenta.
- Carrito: aviso para entrar con la cuenta y usar la carta de descuento, solo sin sesión.
- /tienda/?playera=ID abre esa ficha.
- Prueba: node tests/shop-guest-orders-browser.cjs. No cambia las dos funciones de servidor propuestas.
- Pendiente: protección contra apartados masivos con identidades nuevas.
- Incluye el límite de 5 playeras (`lab/limite-apartados-pantalla-20261229` y `lab/limite-apartados-servidor-20261229`). Orden: funciones, pantalla y al final el SQL de `qa/staged-shop-public-checkout/sql/`.
- Enlace privado del pedido: los correos del comprador abren `/tienda/#pedido=ID.firma` en cualquier navegador, solo para consultar estatus y rastreo. Firma `shop-live-mail`, valida `shop-live-shipping`. No muestra domicilio, contacto ni datos bancarios. Si cambia la llave de servicio de Supabase, los enlaces ya enviados dejan de abrir.
- Al abrir la tienda directo, el botón de arriba dice «Álbum». Dentro del álbum queda igual.
- Orden final para publicar: 1) SQL `shop_live_order_link.sql`; 2) `shop-live-shipping` y `shop-live-card`; 3) pantalla; 4) `shop-live-mail` (parte de la v6 vigente); 5) SQL `shop_live_hold_limit.sql`; 6) compra real sin cuenta.
- Al pagar se elige (Jos, 29 dic): «Continuar como invitado», «Iniciar sesión» (ahí mismo, con la cuenta del álbum) o «Crear cuenta» (abre `/?cuenta=crear` en el álbum). Curiosear y llenar el carrito no crea ninguna identidad. El carrito de un invitado muestra «Cambiar». Prueba: `tests/shop-buyer-choice-browser.cjs`.
