# Tienda Insert Coin MX · LAB
**No publicar MAIN ni ejecutar SQL en el proyecto del álbum.**
- Proyecto aislado y gratuito: `insertcoinmx-shop-lab` (`ncsloozpsjhflujpwqoi`). SQL instalado exclusivamente allí. La configuración del frontend contiene solo la clave publishable.
- 29 diseños / 67 piezas iniciales, precio normal de $299 editable, oferta opcional; premios excluidos. Reservas y pedidos de prueba compartidos entre dispositivos. El catálogo se actualiza al volver a la pestaña y cada 30 s mientras está visible.
- Administración: Auth por correo/contraseña. El operador crea la cuenta en Authentication → Users, y configura el correo permitido mediante la tabla privada `shop_lab.admin_enrollment` (no guardar el correo en el repositorio). El primer login con ese correo confirmado reclama el único UUID autorizado; el enrolamiento queda consumido. Solo ese UUID puede operar pedidos, inventario y precios. El registro de usuarios no da permisos de administración. Ningún secreto de servicio ni contraseña en el frontend.
- Por seguridad, el checkout remoto de LAB solo admite pedidos simulados del administrador; el catálogo es público. Aún no hay cobros reales, cotización real, datos personales de clientes ni envíos. Checkout público pendiente del backend de compra y protección contra abuso.
- Las reservas caducan al siguiente acceso; tarjeta 15 minutos, transferencia/depósito 24 h. Plazos provisionales.
- El modo IndexedDB anterior permanece solo como fixture explícita de QA; no es una alternativa automática cuando falla Supabase. La versión remota no restablece datos desde el navegador.
- SQL: `supabase/sql/shop_lab.sql`; esquema privado, funciones wrappers invoker con permisos mínimos. No exponer `shop_lab` a la Data API.
- Pruebas: `node tests/shop-lab.cjs`, PostgreSQL temporal, Chromium móvil con backend local y remoto simulado, y smoke test de solo lectura sobre la API LAB real.
