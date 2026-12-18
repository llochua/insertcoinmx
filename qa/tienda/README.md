# Tienda Insert Coin MX · LAB
**No publicar MAIN ni ejecutar SQL en el proyecto del álbum.**
- Proyecto aislado y gratuito: `insertcoinmx-shop-lab` (`ncsloozpsjhflujpwqoi`). SQL instalado exclusivamente allí. La configuración del frontend contiene solo la clave publishable.
- 29 diseños / 67 piezas iniciales, precio normal de $299 editable, oferta opcional; premios excluidos. Reservas y pedidos de prueba compartidos entre dispositivos. El catálogo se actualiza al volver a la pestaña y cada 30 s mientras está visible.
- Administración: Auth por correo/contraseña. El operador crea la cuenta en Authentication → Users, y configura el correo permitido mediante la tabla privada `shop_lab.admin_enrollment` (no guardar el correo en el repositorio). El primer login con ese correo confirmado reclama el único UUID autorizado; el enrolamiento queda consumido. Solo ese UUID puede operar pedidos, inventario y precios. El registro de usuarios no da permisos de administración. Ningún secreto de servicio ni contraseña en el frontend.
- El catálogo es público. Checkout LAB admite al operador y cuentas verificadas del álbum en el mismo dominio; no se habilitan cobros reales. Los compradores del álbum no reciben permisos administrativos. El sitio privado HTTPS conserva el login de operador para QA.
- Las reservas caducan al siguiente acceso; tarjeta sin intento 15 minutos, transferencia/depósito 24 h. Plazos provisionales. Los intentos enviados a Mercado Pago quedan protegidos hasta conocer el resultado.
- El modo IndexedDB anterior permanece solo como fixture explícita de QA; no es una alternativa automática cuando falla Supabase. La versión remota no restablece datos desde el navegador.
- SQL: `supabase/sql/shop_lab.sql`; esquema privado, funciones wrappers invoker con permisos mínimos. No exponer `shop_lab` a la Data API.
- Pruebas: `node tests/shop-lab.cjs`, PostgreSQL temporal, Chromium móvil con backend local y remoto simulado, y smoke test de solo lectura sobre la API LAB real.

## Mercado Pago — Checkout API Orders (LAB)
- SQL adicional: `supabase/sql/shop_lab_card.sql`; Edge Function `shop-lab-card`, JWT obligatorio y verificación del usuario desde Auth. Instalar solo en el proyecto aislado. El Access Token de **Prueba** reside en `MP_TEST_ACCESS_TOKEN`; nunca en el repositorio. Public Key de prueba en shop-config.js.
- El Card Payment Brick recibe datos de tarjeta directamente por el SDK oficial. Se admiten las dos Mastercard de prueba (crédito/débito), una exhibición. El backend ignora cualquier importe enviado desde el navegador y usa el subtotal de la reserva. No hay envío en el cálculo.
- Un único intento por pedido, llave de idempotencia igual al UUID, protección del inventario mientras se reconcilia. Solo confirmación verificada acredita el pedido; consulta manual desde tienda/admin. Ante error incierto no hay reintento automático ni liberación de stock. La tarjeta de prueba fue aprobada con el operador; antes de producción quedan pruebas de comprador en el dominio del álbum, webhooks, datos completos de remitente, credenciales de producción y lanzamiento autorizado.

## Skydropx y acceso del álbum
- `shop_lab_shipping.sql` y `shop_lab_buyers.sql` se aplican únicamente a la base aislada. Ningún cambio en la base del álbum.
- `shop-lab-shipping` cotiza exclusivamente en `https://sb-pro.skydropx.com`. Credenciales en secretos `SKYDROPX_CLIENT_ID` y `SKYDROPX_CLIENT_SECRET`. CP de origen 78000, 0.3 kg por playera, sobre provisional 32×24×4 cm (alto multiplicado por cantidad); confirmar medidas antes de venta real. Las cotizaciones se firman y el servidor usa el precio total MXN, no una tarifa enviada por el navegador.
- La sesión del álbum se reutiliza solo en su mismo origen; cada operación vuelve a comprobarla mediante Auth. El checkout de prueba permite únicamente cuentas registradas (no invitados). El operador accede por su propia cuenta LAB. Los pagos son siempre de Sandbox y NO se adquieren guías.
