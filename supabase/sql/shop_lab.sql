-- LAB ONLY. Do not apply to the production album project.
-- Explicit installation into an isolated Supabase project. No recurring costs or live payments.
begin;
create schema shop_lab;
revoke all on schema shop_lab from public,anon,authenticated;
grant usage on schema shop_lab to anon,authenticated;
create table shop_lab.admins (user_id uuid primary key references auth.users(id) on delete cascade);
create unique index shop_lab_one_admin on shop_lab.admins ((true));
-- A private one-time enrollment configuration; operator sets the approved email separately.
create table shop_lab.admin_enrollment (
 singleton boolean primary key default true check(singleton),
 email text not null check(email=lower(btrim(email))),
 consumed boolean not null default false
);
alter table shop_lab.admin_enrollment enable row level security;
create table shop_lab.products (
 id text primary key, name text not null, price integer not null check(price between 100 and 10000000),
 offer_price integer check(offer_price is null or (offer_price>=100 and offer_price<price)),
 active boolean not null default true, mockup text
);
create table shop_lab.inventory (
 product_id text references shop_lab.products(id), size text check(size in ('S','M','L','XL')),
 on_hand integer not null check(on_hand between 0 and 999), reserved integer not null default 0 check(reserved>=0 and reserved<=on_hand),
 primary key(product_id,size)
);
create table shop_lab.orders (
 id uuid primary key, owner_id uuid not null references auth.users(id), method text not null check(method in ('card','transfer','deposit')),
 status text not null default 'pending' check(status in ('pending','confirmed','cancelled','expired','shipped')),
 items jsonb not null, subtotal integer not null check(subtotal>0),
 fingerprint jsonb not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 expires_at timestamptz not null
);
create index shop_lab_orders_owner_idx on shop_lab.orders(owner_id);
alter table shop_lab.admins enable row level security;
alter table shop_lab.products enable row level security;
alter table shop_lab.inventory enable row level security;
alter table shop_lab.orders enable row level security;
revoke all on all tables in schema shop_lab from public,anon,authenticated;
-- One short inventory lock serializes all test reservations/adjustments.
create function shop_lab.lock_inventory() returns void language sql set search_path='' as $$select pg_catalog.pg_advisory_xact_lock(260121818)$$;
create function shop_lab.require_admin() returns void language plpgsql set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from shop_lab.admins where user_id=auth.uid()) then
  raise exception 'Acceso de administrador de LAB requerido' using errcode='42501';
 end if;
end$$;
-- Bind a verified Auth account exactly once. Auth email comes from the server, not JWT metadata.
create function shop_lab.claim_admin() returns boolean language plpgsql security definer set search_path='' as $$
declare invited text; already_consumed boolean; actual text;
begin
 if auth.uid() is null then raise exception 'Acceso de administrador de LAB requerido' using errcode='42501';end if;
 perform shop_lab.lock_inventory();
 if exists(select 1 from shop_lab.admins where user_id=auth.uid()) then return true;end if;
 select email,consumed into invited,already_consumed from shop_lab.admin_enrollment where singleton;
 select lower(btrim(email)) into actual from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if invited is null or already_consumed or actual is distinct from invited or exists(select 1 from shop_lab.admins) then
  raise exception 'Acceso de administrador de LAB requerido' using errcode='42501';
 end if;
 insert into shop_lab.admins(user_id) values(auth.uid());
 update shop_lab.admin_enrollment set consumed=true where singleton;
 return true;
end$$;
create function shop_lab.expire_orders() returns void language plpgsql set search_path='' as $$
declare r record; x jsonb;
begin
 for r in select * from shop_lab.orders where status='pending' and expires_at<=now() loop
  for x in select value from pg_catalog.jsonb_array_elements(r.items) loop
    update shop_lab.inventory set reserved=reserved-(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
  end loop;
  update shop_lab.orders set status='expired',updated_at=now() where id=r.id;
 end loop;
end$$;
create function shop_lab.catalog(include_admin boolean) returns jsonb language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if include_admin then perform shop_lab.require_admin(); end if;
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select coalesce(pg_catalog.jsonb_agg(
  pg_catalog.jsonb_build_object('id',p.id,'name',p.name,'price',p.price,'offerPrice',p.offer_price,'effectivePrice',coalesce(p.offer_price,p.price),'active',p.active,'mockup',p.mockup,'stock',i.stock)
  ||case when include_admin then pg_catalog.jsonb_build_object('onHand',i.on_hand,'reserved',i.reserved) else '{}'::jsonb end order by p.name),'[]'::jsonb) into result
 from shop_lab.products p cross join lateral (
  select pg_catalog.jsonb_object_agg(size,on_hand-reserved) stock,pg_catalog.jsonb_object_agg(size,on_hand) on_hand,pg_catalog.jsonb_object_agg(size,reserved) reserved
  from shop_lab.inventory where product_id=p.id
 ) i where p.active or include_admin;
 return result;
end$$;
create function shop_lab.order_json(o shop_lab.orders) returns jsonb language sql set search_path='' as $$
 select pg_catalog.jsonb_build_object('id',o.id,'method',o.method,'status',o.status,'items',o.items,'subtotal',o.subtotal,
 'createdAt',(extract(epoch from o.created_at)*1000)::bigint,'updatedAt',(extract(epoch from o.updated_at)*1000)::bigint,'expiresAt',(extract(epoch from o.expires_at)*1000)::bigint)
$$;
-- Test reservations are restricted to allowlisted LAB operators, not public guests.
create function shop_lab.place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language plpgsql security definer set search_path='' as $$
declare x jsonb; normalized jsonb; fingerprint_value jsonb; lines jsonb:='[]'; total bigint:=0; rec record; old shop_lab.orders; inserted shop_lab.orders;
begin
 perform shop_lab.require_admin();
 if request_id is null or p_method is null or p_method not in ('card','transfer','deposit') or expected_subtotal is null or expected_subtotal not between 1 and 100000000 then raise exception 'Pedido inválido';end if;
 if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array' then raise exception 'Carrito inválido';end if;
 if pg_catalog.jsonb_array_length(p_items) not between 1 and 116 then raise exception 'Carrito inválido';end if;
 for x in select value from pg_catalog.jsonb_array_elements(p_items) loop
  if pg_catalog.jsonb_typeof(x)<>'object' or coalesce(x->>'id','')='' or coalesce(x->>'size','') not in ('S','M','L','XL') or coalesce(x->>'qty','') !~ '^[1-9][0-9]?$' then raise exception 'Cantidad o talla inválida';end if;
 end loop;
 select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',id,'size',size,'qty',qty) order by id,size) into normalized
 from (select value->>'id' id,value->>'size' size,sum((value->>'qty')::int)::int qty from pg_catalog.jsonb_array_elements(p_items) group by 1,2) n;
 fingerprint_value:=pg_catalog.jsonb_build_array(p_method,normalized,expected_subtotal);
 perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into old from shop_lab.orders where id=request_id;
 if found then
  if old.owner_id<>auth.uid() or old.fingerprint<>fingerprint_value then raise exception 'Identificador ya utilizado';end if;
  return shop_lab.order_json(old);
 end if;
 for x in select value from pg_catalog.jsonb_array_elements(normalized) loop
  select p.name,coalesce(p.offer_price,p.price) price,i.on_hand-i.reserved available into rec from shop_lab.products p join shop_lab.inventory i on i.product_id=p.id where p.id=x->>'id' and i.size=x->>'size' and p.active;
  if not found or (x->>'qty')::int>99 or rec.available<(x->>'qty')::int then raise exception 'Inventario cambió: revisa tu carrito';end if;
  total:=total+rec.price::bigint*(x->>'qty')::int;
  lines:=lines||pg_catalog.jsonb_build_array(x||pg_catalog.jsonb_build_object('name',rec.name,'unitPrice',rec.price));
 end loop;
 if total<>expected_subtotal then raise exception 'El precio cambió: revisa tu carrito';end if;
 for x in select value from pg_catalog.jsonb_array_elements(lines) loop
  update shop_lab.inventory set reserved=reserved+(x->>'qty')::int where product_id=x->>'id' and size=x->>'size';
 end loop;
 insert into shop_lab.orders(id,owner_id,method,items,subtotal,fingerprint,expires_at)
 values(request_id,auth.uid(),p_method,lines,total::int,fingerprint_value,now()+case when p_method='card' then interval '15 minutes' else interval '24 hours' end)
 returning * into inserted;
 return shop_lab.order_json(inserted);
end$$;
create function shop_lab.admin_snapshot() returns jsonb language plpgsql security definer set search_path='' as $$
declare products jsonb; orders jsonb;
begin
 perform shop_lab.require_admin(); products:=shop_lab.catalog(true);
 select coalesce(pg_catalog.jsonb_agg(shop_lab.order_json(o) order by o.created_at desc),'[]'::jsonb) into orders from shop_lab.orders o;
 return pg_catalog.jsonb_build_object('products',products,'orders',orders);
end$$;
create function shop_lab.save_product(p_id text,p_price integer,p_active boolean,p_on_hand jsonb,p_offer_price integer default null) returns void language plpgsql security definer set search_path='' as $$
declare s text; n integer; r integer;
begin
 perform shop_lab.require_admin();perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 if p_price is null or p_price not between 100 and 10000000 or p_active is null or p_on_hand is null or pg_catalog.jsonb_typeof(p_on_hand)<>'object' then raise exception 'Precio o estado inválido';end if;
 if p_offer_price is not null and (p_offer_price<100 or p_offer_price>=p_price) then raise exception 'La oferta debe ser menor al precio normal y de al menos $1 MXN';end if;
 if not exists(select 1 from shop_lab.products where id=p_id) then raise exception 'Diseño no disponible';end if;
 foreach s in array ARRAY['S','M','L','XL'] loop
  if coalesce(p_on_hand->>s,'') !~ '^[0-9]{1,3}$' then raise exception 'Existencia inválida';end if;
  n:=(p_on_hand->>s)::int;
  select reserved into r from shop_lab.inventory where product_id=p_id and size=s;
  if n<r then raise exception 'La existencia no puede quedar por debajo de la reserva';end if;
  update shop_lab.inventory set on_hand=n where product_id=p_id and size=s;
 end loop;
 update shop_lab.products set price=p_price,offer_price=p_offer_price,active=p_active where id=p_id;
end$$;
create function shop_lab.transition(p_id uuid,p_status text) returns jsonb language plpgsql security definer set search_path='' as $$
declare o shop_lab.orders;x jsonb;
begin
 perform shop_lab.require_admin();perform shop_lab.lock_inventory();perform shop_lab.expire_orders();
 select * into o from shop_lab.orders where id=p_id;
 if not found then raise exception 'Pedido no encontrado';end if;
 if o.status=p_status then return shop_lab.order_json(o);end if;
 if o.status='pending' and p_status in ('confirmed','cancelled') then
  for x in select value from pg_catalog.jsonb_array_elements(o.items) loop
   update shop_lab.inventory set reserved=reserved-(x->>'qty')::int,on_hand=on_hand-case when p_status='confirmed' then (x->>'qty')::int else 0 end where product_id=x->>'id' and size=x->>'size';
  end loop;
 elsif not (o.status='confirmed' and p_status='shipped') or p_status is null then raise exception 'Cambio de estado no permitido';
 end if;
 update shop_lab.orders set status=p_status,updated_at=now() where id=p_id returning * into o;
 return shop_lab.order_json(o);
end$$;
-- Wrappers are invoker functions in the exposed schema, privileged functions stay in private schema.
create function public.icmx_lab_shop_claim_admin() returns boolean language sql security invoker set search_path='' as $$select shop_lab.claim_admin()$$;
create function public.icmx_lab_shop_catalog() returns jsonb language sql security invoker set search_path='' as $$select shop_lab.catalog(false)$$;
create function public.icmx_lab_shop_place(request_id uuid,p_method text,p_items jsonb,expected_subtotal integer) returns jsonb language sql security invoker set search_path='' as $$select shop_lab.place(request_id,p_method,p_items,expected_subtotal)$$;
create function public.icmx_lab_shop_admin() returns jsonb language sql security invoker set search_path='' as $$select shop_lab.admin_snapshot()$$;
create function public.icmx_lab_shop_save(p_id text,p_price integer,p_active boolean,p_on_hand jsonb,p_offer_price integer default null) returns void language sql security invoker set search_path='' as $$select shop_lab.save_product(p_id,p_price,p_active,p_on_hand,p_offer_price)$$;
create function public.icmx_lab_shop_transition(p_id uuid,p_status text) returns jsonb language sql security invoker set search_path='' as $$select shop_lab.transition(p_id,p_status)$$;
revoke execute on all functions in schema shop_lab from public,anon,authenticated;
grant execute on function shop_lab.catalog(boolean) to anon,authenticated;
grant execute on function shop_lab.claim_admin(),shop_lab.place(uuid,text,jsonb,integer),shop_lab.admin_snapshot(),shop_lab.save_product(text,integer,boolean,jsonb,integer),shop_lab.transition(uuid,text) to authenticated;
revoke execute on function public.icmx_lab_shop_claim_admin(),public.icmx_lab_shop_catalog(),public.icmx_lab_shop_place(uuid,text,jsonb,integer),public.icmx_lab_shop_admin(),public.icmx_lab_shop_save(text,integer,boolean,jsonb,integer),public.icmx_lab_shop_transition(uuid,text) from public,anon,authenticated;
grant execute on function public.icmx_lab_shop_catalog() to anon,authenticated;
grant execute on function public.icmx_lab_shop_claim_admin(),public.icmx_lab_shop_place(uuid,text,jsonb,integer),public.icmx_lab_shop_admin(),public.icmx_lab_shop_save(text,integer,boolean,jsonb,integer),public.icmx_lab_shop_transition(uuid,text) to authenticated;
insert into shop_lab.products(id,name,price,mockup) values ('bustfiction','Bust Fiction',29900,'mockups/bustfiction.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('bustfiction','S',1),('bustfiction','M',1),('bustfiction','L',0),('bustfiction','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('bort','Bort',29900,null);
insert into shop_lab.inventory(product_id,size,on_hand) values ('bort','S',2),('bort','M',1),('bort','L',0),('bort','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('polystation','PolyStation',29900,'mockups/polystation.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('polystation','S',2),('polystation','M',2),('polystation','L',1),('polystation','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('samus','Samus',29900,'mockups/samus.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('samus','S',1),('samus','M',1),('samus','L',1),('samus','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('portatiles','Portátiles',29900,'mockups/portatiles.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('portatiles','S',0),('portatiles','M',2),('portatiles','L',0),('portatiles','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('arcade','Anatomía del Arcade',29900,'mockups/arcade.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('arcade','S',1),('arcade','M',0),('arcade','L',1),('arcade','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('nerv','NERV',29900,'mockups/nerv.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('nerv','S',0),('nerv','M',0),('nerv','L',1),('nerv','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('blooper','Blooper (chocolate)',29900,null);
insert into shop_lab.inventory(product_id,size,on_hand) values ('blooper','S',1),('blooper','M',0),('blooper','L',0),('blooper','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('thankyou','Thank You',29900,'mockups/thankyou.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('thankyou','S',1),('thankyou','M',0),('thankyou','L',0),('thankyou','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('triforce','My Triforce',29900,'mockups/triforce.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('triforce','S',1),('triforce','M',0),('triforce','L',0),('triforce','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('gatosamurai','Gato Samurái',29900,'mockups/gatosamurai.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('gatosamurai','S',1),('gatosamurai','M',0),('gatosamurai','L',0),('gatosamurai','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('zero','Zero',29900,'mockups/zero.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('zero','S',1),('zero','M',0),('zero','L',0),('zero','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('futbolito','Futbolito',29900,'mockups/futbolito.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('futbolito','S',1),('futbolito','M',0),('futbolito','L',0),('futbolito','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('god','GOD',29900,'mockups/god.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('god','S',1),('god','M',0),('god','L',0),('god','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('king','KING',29900,'mockups/king.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('king','S',1),('king','M',0),('king','L',0),('king','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('shenzalcoatl','Shenzalcóatl',29900,'mockups/shenzalcoatl.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('shenzalcoatl','S',0),('shenzalcoatl','M',0),('shenzalcoatl','L',0),('shenzalcoatl','XL',1);
insert into shop_lab.products(id,name,price,mockup) values ('controls','Controles',29900,'mockups/controls.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('controls','S',0),('controls','M',2),('controls','L',0),('controls','XL',1);
insert into shop_lab.products(id,name,price,mockup) values ('mrkarate','Mr. Karate',29900,'mockups/mrkarate.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('mrkarate','S',2),('mrkarate','M',1),('mrkarate','L',1),('mrkarate','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('poketaco','Poketaco',29900,'mockups/poketaco.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('poketaco','S',1),('poketaco','M',0),('poketaco','L',0),('poketaco','XL',1);
insert into shop_lab.products(id,name,price,mockup) values ('gameover','Game Over',29900,'mockups/gameover.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('gameover','S',0),('gameover','M',2),('gameover','L',1),('gameover','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('docecasas','12 Casas',29900,null);
insert into shop_lab.inventory(product_id,size,on_hand) values ('docecasas','S',0),('docecasas','M',1),('docecasas','L',1),('docecasas','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('snes','SNES',29900,'mockups/snes.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('snes','S',1),('snes','M',2),('snes','L',0),('snes','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('hyrule','Hyrule',29900,'mockups/hyrule.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('hyrule','S',2),('hyrule','M',0),('hyrule','L',1),('hyrule','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('invader','Invader',29900,'mockups/invader.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('invader','S',1),('invader','M',2),('invader','L',1),('invader','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('zodiac','Zodiaco',29900,'mockups/zodiac.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('zodiac','S',2),('zodiac','M',1),('zodiac','L',0),('zodiac','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('theworldwarrior','World Warrior',29900,'mockups/theworldwarrior.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('theworldwarrior','S',0),('theworldwarrior','M',2),('theworldwarrior','L',0),('theworldwarrior','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('humangamer','Human Gamer',29900,'mockups/humangamer.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('humangamer','S',1),('humangamer','M',2),('humangamer','L',1),('humangamer','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('neo','Neo Geo',29900,'mockups/neo.webp');
insert into shop_lab.inventory(product_id,size,on_hand) values ('neo','S',1),('neo','M',2),('neo','L',1),('neo','XL',0);
insert into shop_lab.products(id,name,price,mockup) values ('aku','Akus',29900,null);
insert into shop_lab.inventory(product_id,size,on_hand) values ('aku','S',0),('aku','M',2),('aku','L',1),('aku','XL',0);
commit;
