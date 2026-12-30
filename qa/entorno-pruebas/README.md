# Entorno de pruebas de la tienda

Prueba la lógica real de la tienda sin tocar producción. Se crea vacío, se usa y se destruye.

**No desplegar nada de esta carpeta en Supabase. El proyecto `insertcoinmx-shop-lab` es producción, a pesar de su nombre.**

## Qué es real y qué es simulado

| Real | Simulado |
|---|---|
| Base de datos, permisos y funciones SQL de la tienda y de las cartas del álbum | Mercado Pago |
| Las tres funciones de servidor (`shop-live-shipping`, `shop-live-card`, `shop-live-mail`) | Skydropx |
| Sesiones, API y reglas de acceso de Supabase, en dos instancias separadas | Resend |

Corre dos versiones con las mismas pruebas: **producción** (código desplegado el 29 dic 2026) y **candidata** (`qa/staged-shop-public-checkout/`).

`ENT-01` y `ENT-02` comparan la base con `huellas-produccion.json`. Si producción cambia, hay que actualizar `sql/`, `funciones-produccion/` y las huellas.

## Candado contra producción

1. `ensamblar.mjs` cambia las direcciones de producción por locales y se detiene si queda alguna, o si cambió algo más.
2. `candado.mjs` bloquea en el proceso de pruebas toda conexión fuera de la propia máquina y rechaza credenciales reales.
3. Las funciones corren en Deno con permiso de red solo hacia direcciones locales.
4. `cortar-red.sh` cierra la salida a internet de las bases y anula las direcciones de ambos Supabase.
5. `correr-aislado.sh` corre todo en un grupo del sistema (`sinred`) que solo puede hablar con la propia máquina, en IPv4 e IPv6.
6. `verificar-red.sh` comprueba las barreras antes y después. `ENT-04` a `ENT-07` intentan salir y deben fallar.

Una llamada no prevista a un proveedor, como crear una guía, hace fallar la prueba.

## Cómo correrlo

En GitHub corre solo al subir cambios a una rama `lab/entorno-pruebas-*`. En una computadora con Docker, la CLI de Supabase, Deno y Node 22:

```
cd qa/entorno-pruebas
npm install
bash arrancar.sh     # pide sudo para cortar la red; agrega líneas a /etc/hosts
bash correr-aislado.sh   # SOLO=PAG,ULT corre solo esas familias; no sirve para aprobar
node veredicto.mjs
bash apagar.sh
```

El detalle queda en `.reporte/`. En GitHub no se publica qué pasó en una prueba que falla, porque el repositorio es público.

`arrancar.sh` deja en esa computadora una regla de red y líneas en `/etc/hosts` que `apagar.sh` no quita: es preferible usar GitHub.

## Cuándo aprueba el veredicto

`veredicto.mjs` dice NO ante cualquier duda. Exige una corrida completa con todas las pruebas de `obligatorias.json`, sin errores ni pendientes, con la red verificada al terminar, y que la candidata y las pruebas sean exactamente las que se corrieron. `veredicto.test.mjs` comprueba cada caso. Una prueba nueva debe agregarse a `obligatorias.json`.

No impide publicar a mano: es una señal para GPT y Jos, no un permiso.

## Qué no cubre

- La pantalla de la tienda: tiene sus propias pruebas en `tests/`.
- Abrir sobres: se simula el registro del sobre; la entrega de la carta sí usa la lógica real.
- Los límites por dirección IP y el CAPTCHA de Supabase Auth: dependen de la configuración del proyecto.
- El comportamiento real de Mercado Pago, Skydropx y Resend.

## Validación de domicilios (candidata)
La tabla privada `shop_live.postal_locations` debe llenarse con el catálogo nacional vigente de Correos de México antes de desplegar la candidata. La suite solo usa cinco tuplas de prueba. No se almacena ni publica el catálogo nacional en este repositorio. El script `qa/staged-shop-public-checkout/preparar-codigos-postales.py` convierte el ZIP/TXT obtenido directamente de Correos de México a CSV normalizado, para importación privada posterior. No conecta a Supabase ni escribe en producción. Una tabla vacía bloquea cotizaciones, por diseño.

La restricción de reapartado usa la identidad autenticada y diseño+talla durante el día calendario de México. No identifica por sí sola a visitantes que cambien de sesión; LIM-05 y LIM-09 siguen siendo pruebas obligatorias.
