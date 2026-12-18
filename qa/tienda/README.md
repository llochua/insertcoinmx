# Tienda Insert Coin MX · LAB
**No publicar MAIN ni ejecutar SQL en el proyecto del álbum.**
- Abrir `qa/tienda/` desde la entrada del menú LAB. `admin.html` administra únicamente datos de prueba.
- 29 diseños, 67 piezas vendibles y precio normal inicial editable de $299 MXN, oferta opcional por diseño (sin promociones predeterminadas). Premios excluidos. 25 mockups exactos y 4 estampados de referencia.
- IndexedDB independiente y transaccional, con cambios entre pestañas del mismo origen. No sincroniza dispositivos. Las reservas caducan al siguiente acceso; tarjeta 15 minutos, transferencia/depósito 24 h. Plazos provisionales.
- Sin cuentas, nombres, domicilios ni cobros reales. Skydropx, Mercado Pago y validación bancaria real pendientes.
- SQL de arquitectura LAB: `supabase/sql/shop_lab.sql`, nunca migración automática. Ejecutar solo contra proyecto aislado; las funciones públicas usan wrappers invoker y listas de administradores en esquema privado. No exponer `shop_lab` en Data API. Dar de alta el usuario Auth de prueba en `shop_lab.admins` desde un operador autorizado. Las solicitudes de reserva remotas están restringidas a esos administradores hasta diseñar el backend de compra real. El frontend usa solamente IndexedDB por ahora; falta conectar y validar las RPC con ese proyecto aislado.
- No introducir secret/service_role en frontend. El checkout real necesitará autenticación/abuso, cotización válida, webhooks verificados, idempotencia y reserva/conciliación de pago.
- Pruebas: `node tests/shop-lab.cjs`. GitHub Actions prueba SQL contra PostgreSQL desechable y flujo móvil con Chromium.
