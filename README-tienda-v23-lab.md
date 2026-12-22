# LAB v23 — entrega, historial y corrección de rastreo

Base: snapshot v22 4801f78babdbe8cb656dd0e3c7dd2ac24e40c5fe.
Rama de trabajo aislada: no fusionar ni publicar automáticamente. No se cambian
el estado de apertura de venta, el inventario live, las funciones de pago o correo.

## Cambios
- Compradores sandbox y venta: nombre 3–30 caracteres, referencias 1–40,
  calle + exterior + interior máximo 45, incluida la separación y el prefijo
  "Int. " usado en la guía. Interior sigue siendo opcional. Validación cliente,
  Edge (cotización y creación) y trigger SQL preparado para entregas nuevas;
  no se truncan datos ni se reescriben pedidos antiguos.
- La fuente activa v22 de shop-lab-shipping se conserva bajo
  `qa/supabase/functions/shop-lab-shipping/index.ts`; usar esta fuente,
  no el archivo canónico heredado de la versión anterior.
- shop-lab-guide: destino fijo Sandbox, una solicitud de creación, no reintento
  si hay rechazo o resultado ambiguo. Guarda HTTP y campos/categorías de error
  permitidos, no cuerpo raw, valores de contacto, credenciales ni mensajes
  arbitrarios del proveedor. Si no reconoce un campo o motivo se marca
  unknown; no se inventa el detalle. La captura requiere el SQL LAB.
- Mis pedidos en venta: consulta de servidor con token verificado del Álbum;
  solamente pedidos del usuario, hasta 20 recientes, sin dirección ni
  identificadores de pago, lectura sin abrir ventas. No reanuda un pago desde
  la historia de venta. En Sandbox se conserva su flujo anterior.
- Corrección de rastreo en ambos administradores: solo enviado, compara
  valores previos para evitar sobrescritura concurrente y guarda historial
  anterior/nuevo con administrador y fecha en tabla interna. No modifica
  estado, pago, inventario o guía original. En LAB un override prevalece
  sobre el rastreo original de la guía.

## SQL no aplicado
- `qa/sql/lab_delivery_tracking_review.sql`: preparar exclusivamente shop_lab
  (validación, diagnóstico y rastreo/historial). Revisar y aplicar en LAB
  aislado antes de desplegar las Edge Functions LAB.
- `qa/sql/LIVE_PENDING_JOS_delivery_tracking_review.sql`: únicamente propuesta
  para shop_live. Requiere autorización explícita de Jos, prueba de SQL en DB
  desechable y revisión de permisos; luego función shop-live-shipping y UI de
  venta. No aplicar desde esta rama automáticamente.

## Pruebas
Sin red, con dobles sintéticos: node tests/shop-v23-delivery-history.cjs,
node tests/shop-lab-guide-edge.cjs, node tests/shop-lab-order-history.cjs,
node tests/shop-live-auth-preview.cjs, node tests/shop-lab-safety.cjs.
No prueba real de guía: al abrir Sandbox administrador, la navegación fue
bloqueada en el acceso de autenticación. No se generó un pedido ni una guía,
no se desplegaron funciones ni se ejecutó SQL. No se envió correo.
El rechazo HTTP 422 de prueba es simulado, no una respuesta de Skydropx.
Pendiente prueba E2E del pedido nuevo con referencia, guía única Sandbox,
historial desde recarga y un segundo navegador autenticado y corrección
persistente con auditoría. Usar únicamente datos sintéticos y pago de prueba;
verificar la cola de correo retenida antes de crear el pedido.

Prueba adicional preparada: `node tests/shop-v23-history-browser.cjs` (Playwright, tráfico interceptado localmente). En este entorno no hay binario funcional de Chromium; queda pendiente correrla.
