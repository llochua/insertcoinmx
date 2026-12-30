-- Catálogo inventado para las pruebas, del tamaño del real. El oficial no se guarda en este repositorio.
insert into shop_live.postal_locations(postal_code,municipality,state,municipality_name,state_name)
select c,shop_live.postal_normalize(m),shop_live.postal_normalize(e),m,e from (values
 ('64000','Monterrey','Nuevo León'),('78000','San Luis Potosí','San Luis Potosí'),('78400','San Luis Potosí','San Luis Potosí'),
 ('78421','Villa de Pozos','San Luis Potosí'),('78430','Soledad de Graciano Sánchez','San Luis Potosí'),('77500','Benito Juárez','Quintana Roo'),
 ('06700','Cuauhtémoc','Ciudad de México'),('53000','Naucalpan de Juárez','México')) v(c,m,e) on conflict do nothing;
insert into shop_live.postal_locations(postal_code,municipality,state,municipality_name,state_name)
select n::text,'relleno',shop_live.postal_normalize(e),'Relleno',e
from generate_series(10000,41999) n cross join lateral (select (array['Aguascalientes','Baja California','Baja California Sur','Campeche','Coahuila de Zaragoza','Colima','Chiapas','Chihuahua','Ciudad de México','Durango','Guanajuato','Guerrero','Hidalgo','Jalisco','México','Michoacán de Ocampo','Morelos','Nayarit','Nuevo León','Oaxaca','Puebla','Querétaro','Quintana Roo','San Luis Potosí','Sinaloa','Sonora','Tabasco','Tamaulipas','Tlaxcala','Veracruz de Ignacio de la Llave','Yucatán','Zacatecas'])[n%32+1] e) s
on conflict do nothing;
