
### Correos y cartas de descuento (Claude, 22 dic 2026; probado localmente, sin aplicar al servidor)
- `supabase/sql/shop_live_mail.sql`, `shop_live_mail_cron.sql` y función `shop-live-mail`: correos automáticos. Requiere el secreto `SHOP_RESEND_API_KEY`; destinatarios de operación solo en la base.
- `supabase/sql/shop_live_bonus.sql` (proyecto tienda) y `album_bonus_cards.sql` (proyecto álbum): cartas 20/30/40% sobre las playeras del pedido (no el envío). Apagadas hasta `bonus_config.enabled=true`.
- La pantalla vive en la rama `release/tienda-20261222`.
