-- Solo pruebas. Piezas de la plataforma que en producción ya existían antes de la tienda.
create schema if not exists shop_lab;
create table if not exists shop_lab.admins(user_id uuid);
-- En producción esta tabla nació antes que el resto (migración prepare_isolated_live_catalog), sin borrado en cascada y con este índice.
create schema if not exists shop_live;
create table if not exists shop_live.admins(user_id uuid primary key references auth.users(id));
create unique index admins_expr_idx on shop_live.admins((true));
