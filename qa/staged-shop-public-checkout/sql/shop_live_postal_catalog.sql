-- Catálogo postal privado y validación de domicilio.
-- PRIMER archivo por aplicar: solo agrega. Después se carga el catálogo oficial, se comprueba con
-- comprobar-codigos-postales.sql y hasta entonces se aplica shop_live_checkout_hold.sql.
create table if not exists shop_live.postal_locations(
 postal_code text not null check(postal_code ~ '^[0-9]{5}$'),
 municipality text not null,
 state text not null,
 municipality_name text,
 state_name text,
 primary key(postal_code,municipality,state)
);
alter table shop_live.postal_locations enable row level security;
revoke all on shop_live.postal_locations from public,anon,authenticated,service_role;
create or replace function shop_live.postal_normalize(p_text text) returns text language sql immutable set search_path='' as $fn$
 select pg_catalog.btrim(pg_catalog.regexp_replace(pg_catalog.translate(pg_catalog.lower(coalesce(p_text,'')),'áéíóúüñ','aeiouun'),'[^a-z0-9]+',' ','g'))
$fn$;
create or replace function shop_live.postal_state(p_text text) returns text language sql immutable set search_path='' as $fn$
 select case shop_live.postal_normalize(p_text)
 when 'cdmx' then 'ciudad de mexico' when 'distrito federal' then 'ciudad de mexico'
 when 'estado de mexico' then 'mexico' when 'edomex' then 'mexico' when 'edo de mexico' then 'mexico' when 'edo mex' then 'mexico'
 when 'coahuila' then 'coahuila de zaragoza' when 'michoacan' then 'michoacan de ocampo'
 when 'veracruz' then 'veracruz de ignacio de la llave'
 when 'slp' then 'san luis potosi' else shop_live.postal_normalize(p_text) end
$fn$;
create or replace function shop_live.postal_municipality(p_text text,p_state text) returns text language sql immutable set search_path='' as $fn$
 select case when shop_live.postal_state(p_state)='san luis potosi' then
 case shop_live.postal_normalize(p_text) when 'soledad' then 'soledad de graciano sanchez' when 'pozos' then 'villa de pozos' when 'slp' then 'san luis potosi' else shop_live.postal_normalize(p_text) end
 else shop_live.postal_normalize(p_text) end
$fn$;
create or replace function shop_live.postal_match(p_cp text,p_city text,p_state text) returns jsonb language sql stable set search_path='' as $fn$
 select pg_catalog.jsonb_build_object('valid',true,'local',p.state='san luis potosi' and p.municipality in ('san luis potosi','villa de pozos','soledad de graciano sanchez') and p.postal_code ~ '^(78[0-3][0-9]{2}|7842[0134]|7843[0-9])$')
 from shop_live.postal_locations p
 where p.postal_code=p_cp and p.state=shop_live.postal_state(p_state) and p.municipality=shop_live.postal_municipality(p_city,p_state)
$fn$;
create or replace function public.icmx_live_shop_postal_match(p_cp text,p_city text,p_state text) returns jsonb language sql stable security definer set search_path='' as $fn$
 select shop_live.postal_match(p_cp,p_city,p_state)
$fn$;
revoke all on function public.icmx_live_shop_postal_match(text,text,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_postal_match(text,text,text) to service_role;
revoke all on function shop_live.postal_normalize(text),shop_live.postal_state(text),shop_live.postal_municipality(text,text),shop_live.postal_match(text,text,text) from public,anon,authenticated,service_role;
-- Catálogo completo y coherente: cantidad, 32 estados, nombres que pasan la validación y las tres zonas a convenir.
create or replace function shop_live.postal_catalog_ok() returns boolean language sql stable set search_path='' as $fn$
 select count(*)>=30000 and count(distinct state)=32
  and count(*) filter(where shop_live.postal_normalize(municipality_name)<>municipality or shop_live.postal_state(state_name)<>state)=0
  and count(distinct municipality) filter(where state='san luis potosi' and municipality in ('san luis potosi','villa de pozos','soledad de graciano sanchez') and postal_code ~ '^(78[0-3][0-9]{2}|7842[0134]|7843[0-9])$')=3
 from shop_live.postal_locations
$fn$;
revoke all on function shop_live.postal_catalog_ok() from public,anon,authenticated,service_role;
-- Tope propio de consultas: 40 cada 10 minutos por identidad.
create table if not exists shop_live.postal_lookup_limits(
 album_user_id uuid primary key,
 window_start timestamptz not null default now(),
 lookups integer not null default 1
);
alter table shop_live.postal_lookup_limits enable row level security;
revoke all on shop_live.postal_lookup_limits from public,anon,authenticated,service_role;
-- Municipio y estado oficiales de un código postal, para llenar el formulario.
create or replace function public.icmx_live_shop_postal_lookup(p_user uuid,p_cp text) returns jsonb language plpgsql security definer set search_path='' as $fn$
declare n integer;
begin
 if p_user is null then raise exception 'Identidad requerida' using errcode='42501';end if;
 insert into shop_live.postal_lookup_limits as l(album_user_id) values(p_user) on conflict(album_user_id) do update set
  lookups=case when l.window_start>now()-interval '10 minutes' then least(l.lookups+1,41) else 1 end,
  window_start=case when l.window_start>now()-interval '10 minutes' then l.window_start else now() end
 returning lookups into n;
 if n>40 then return pg_catalog.jsonb_build_object('limited',true);end if;
 delete from shop_live.postal_lookup_limits where window_start<now()-interval '1 day';
 return (select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'city',coalesce(p.municipality_name,pg_catalog.initcap(p.municipality)),
  'state',case when p.state='mexico' then 'Estado de México' else coalesce(p.state_name,pg_catalog.initcap(p.state)) end) order by p.municipality,p.state),'[]'::jsonb)
 from shop_live.postal_locations p where p.postal_code=p_cp);
end$fn$;
revoke all on function public.icmx_live_shop_postal_lookup(uuid,text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_postal_lookup(uuid,text) to service_role;
