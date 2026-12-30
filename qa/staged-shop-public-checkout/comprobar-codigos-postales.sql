-- Solo lectura. Correr después de cargar el catálogo y antes de shop_live_checkout_hold.sql.
select count(*) filas,count(distinct postal_code) codigos,count(distinct state) estados,
 count(*) filter(where municipality_name is null or state_name is null) sin_nombre,
 count(*) filter(where shop_live.postal_normalize(municipality_name)<>municipality) municipio_no_coincide,
 -- Todo lo que el formulario llena solo debe pasar la validación: tiene que dar 0.
 count(*) filter(where shop_live.postal_match(postal_code,municipality_name,case when state='mexico' then 'Estado de México' else state_name end) is null) rechazadas
from shop_live.postal_locations;
-- Códigos de la zona a convenir y con qué municipio aparecen (revisar Villa de Pozos).
select municipality_name,count(*) codigos,count(*) filter(where (shop_live.postal_match(postal_code,municipality_name,state_name)->>'local')::boolean) a_convenir,min(postal_code),max(postal_code)
from shop_live.postal_locations where postal_code like '78%' group by 1 order by 1;
