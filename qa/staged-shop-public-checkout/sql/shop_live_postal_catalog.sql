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
-- Municipio y estado oficiales de un código postal, para llenar el formulario.
create or replace function public.icmx_live_shop_postal_lookup(p_cp text) returns jsonb language sql stable security definer set search_path='' as $fn$
 select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
  'city',coalesce(p.municipality_name,pg_catalog.initcap(p.municipality)),
  'state',case when p.state='mexico' then 'Estado de México' else coalesce(p.state_name,pg_catalog.initcap(p.state)) end) order by p.municipality,p.state),'[]'::jsonb)
 from shop_live.postal_locations p where p.postal_code=p_cp
$fn$;
revoke all on function public.icmx_live_shop_postal_lookup(text) from public,anon,authenticated;
grant execute on function public.icmx_live_shop_postal_lookup(text) to service_role;
