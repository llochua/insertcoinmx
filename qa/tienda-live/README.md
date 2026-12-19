# Candidato de producción (NO MAIN, ventas cerradas)
Base aislada shop_live en el proyecto dedicado de tienda. Instalación original: catálogo 29 diseños, 67 prendas, sin pedidos. Las funciones shop-live-card y shop-live-shipping están desplegadas, con verificación de sesión del álbum en el servidor. El administrador local existente puede editar inventario y registrar rastreo sólo de pagos aprobados.
## Activación
- Secrets: MP_LIVE_ACCESS_TOKEN, SKYDROPX_LIVE_CLIENT_ID, SKYDROPX_LIVE_CLIENT_SECRET. Nunca usar los secretos LAB.
- Poner la Public Key de Mercado Pago de producción en shop-config.js. Actualmente vacía a propósito.
- Verificar conexiones desde administrador; comprobar cotización en producción contra dimensiones reales del paquete. Parámetros provisionales: 28×21.5×1 cm por playera, mínimo cotizado 1 kg, origen 78000. No se compra ninguna guía por API.
- Validar stock disponible/premios, sesión del álbum en el dominio final, pago real autorizado en MXN, conciliación y registro manual de envío antes de abrir. La confirmación de pagos pendientes requiere consulta manual de Mercado Pago desde el administrador; notificaciones automáticas de pago/rastreo aún pendientes. Sólo tarjeta inicialmente.
- Mantener sales_enabled=false hasta autorización explícita y validación. MAIN no modificado.
