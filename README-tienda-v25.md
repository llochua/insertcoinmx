# Tienda V25 — pendiente de autorización (23 dic 2026)

Base servidor: lab/tienda-v24-domicilio-20261222 (e388ce6).
Base pantallas: release/tienda-20261222 (47a4389). No se modifica main ni el arte BONUS.
Los archivos SQL existentes se mantienen intactos; únicamente son candidatos los SQL nuevos listados abajo.

## Antes de desplegar
- Ventas cerradas, BONUS apagado. Confirmar inventario, reservas y cola antes de proceder.
- Crear una nueva credencial aleatoria de al menos 32 bytes (64 caracteres hex), **el mismo valor** en Vault de ambos proyectos, nombre ICMX_BONUS_BRIDGE_KEY. Introducirla directamente en Vault; no pegarla en chat, código, git, ni logs. No es una clave pública, y no es SHOP_RESEND_API_KEY.
- El puente autentica el cambio de carta entre los dos proyectos: usa el mismo bloqueo de inventario que la reserva y conserva el sucesor si se pierde la respuesta. Si falta la credencial o hay error, se conserva la carta activa, no se muestra como disponible. Para compras privadas y producción se mantiene el gate existente.

## Aplicar SOLO tras aprobación de Jos, en este orden
1. Tienda: `supabase/sql/shop_live_v25_bonus_and_history.sql` (índice de reserva única, registro de sustituciones, puente autenticado, RPC de checkout y paginación).
2. Tienda: `supabase/sql/shop_live_v25_mail_tracking.sql` (revisiones de rastreo únicas).
3. Álbum: `supabase/sql/album_bonus_v25_lifecycle.sql` (ciclo de vida y reconciliación, no cambia el trigger de emisión ni habilita configuración).
4. En proyecto tienda, desplegar `shop-live-shipping`, `shop-live-card`, `shop-live-mail` desde `supabase/functions/`. Importante: el RPC legacy de compra BONUS se queda interno; el Edge anterior no puede comprar BONUS tras el SQL. Mantener todo cerrado durante la transición.
5. Sandbox: desplegar `shop-lab-shipping` desde **qa/supabase/functions/shop-lab-shipping/index.ts** (fuente activa; no el archivo histórico bajo supabase/functions) y `shop-lab-guide` desde `supabase/functions/shop-lab-guide/index.ts`.
6. Verificar con configuración real y pruebas autorizadas antes de publicar la rama release candidata. No cambiar ventas ni cartas hasta el sí de Jos. El correo real y la compra real siguen pendientes. Configurar SHOP_RESEND_API_KEY exclusivamente de producción tras revisión de la cola; no reutilizar secreto LAB.

## Pruebas offline
- `node tests/shop-lab-shipping-edge.cjs`, `shop-live-shipping-edge.cjs`, `shop-live-bonus-edge.cjs`, `shop-live-card-edge.cjs`, `shop-lab-guide-edge.cjs`, `shop-v24-street.cjs`, `shop-v25-mail-edge.cjs`.
- PostgreSQL real local en PGlite: `npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4`; `node tests/shop-v25-postgres.cjs`. Fixture desechable, ambos esquemas en una sola instancia; adaptador HTTP simulado, sin credenciales/servicios reales. Prueba reserva pendiente, vencida, pagada, caída y respuesta perdida, rechazo a carta sustituida, precio y envío, A→B→A→B e historial por rol.
- En la candidata release: `python tests/shop-v25-two-browsers.py` con Playwright y Chromium. Todas las rutas interceptadas, dos contextos de almacenamiento independientes (escritorio y viewport móvil), no dispositivos físicos; no crea pedidos/cobros/guías/mails. Puede fijarse CHROMIUM_PATH.
- Validación de sintaxis de scripts HTML. No se ha aplicado en Supabase ni probado con servicios externos reales.
