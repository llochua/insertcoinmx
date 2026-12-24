# BONUS, Playera Gratis y transferencias · sin aplicar

Requiere autorización expresa de Jos. Nada de esto se enciende al instalarlo. Las pantallas están en `lab/bonus-gratis-pantallas-20261223`.

## Orden
1. Comprobar que las funciones de producción no cambiaron: `tests/bonus-gratis-base.cjs` guarda la huella de cada una (`before`) para compararla con `md5(pg_get_functiondef(oid))`.
2. **Tienda** (`ncsloozpsjhflujpwqoi`): `shop_live_late_transfer.sql`, `shop_live_free_prizes.sql` y función `shop-live-shipping` de esta rama.
3. **Álbum** (`ynugqxbtszhsupadqdkz`): `album_bonus_rules.sql` y `album_bonus_rules_cron.sql`.
4. Publicar pantallas y condiciones, con `content/bonus/gratis.webp`.

Las transferencias se pueden publicar solas: paso 2 sin `shop_live_free_prizes.sql`, más tienda y administrador.

## Interruptores (álbum, `private_sync.bonus_config`)
| Qué | Encender | Apagar |
|---|---|---|
| BONUS | `enabled=true` | `enabled=false` |
| Gratis | `free_enabled=true, free_starts_at=now()` (la fecha solo la primera vez) | `free_enabled=false` |

Apagar detiene cartas nuevas; las entregadas se respetan. Con la Gratis en pausa, las semanas siguen contando. Sin piezas libres se pausa sola y se reanuda cuando regresa alguna.

## Pruebas
`npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4 pg@8` y luego:
- `node tests/bonus-gratis-transferencias.cjs`
- `node tests/bonus-gratis-reglas.cjs`
- `LEGENDARY_SQL=… node tests/bonus-gratis-legendary.cjs`
- `PGURL=…127.0.0.1… node tests/bonus-gratis-simultaneas.cjs` (PostgreSQL local vacío)

## Límites conocidos
- Se protege una playera por premio, no un diseño ni una talla.
- Bajar existencias o desactivar productos desde el administrador no revisa los premios vigentes.
- Una por persona: bloquea misma cuenta, teléfono o correo; mismo domicilio solo avisa al administrador.
