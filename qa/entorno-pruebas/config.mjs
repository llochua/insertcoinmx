// Direcciones de producción que nunca deben aparecer en el entorno ya armado, y puertos locales.
import path from 'node:path';import {fileURLToPath} from 'node:url';import fs from 'node:fs';
export const AQUI=path.dirname(fileURLToPath(import.meta.url)),REPO=path.join(AQUI,'../..');
export const ARMADO=process.env.PRUEBAS_ARMADO||path.join(AQUI,'.armado');
export const PROD={
 tienda:'ncsloozpsjhflujpwqoi',album:'ynugqxbtszhsupadqdkz',
 llaves:['sb_publishable_PPGKmfFIRCeGddg91hX1QA__4TOC3HP','sb_publishable_3wyMm9dwLqSb9GiYTh245Q_9TukyCLK'], // públicas; sirven para detectar que algo apunta a producción
 proveedores:['api.mercadopago.com','api.mercadolibre.com','api-pro.skydropx.com','api.resend.com'],
};
export const PUERTOS={proveedores:9100,envio:9101,tarjeta:9102,correo:9103};
export const FUNCIONES={envio:'shop-live-shipping',tarjeta:'shop-live-card',correo:'shop-live-mail'};
export const PUENTE='prueba-'.padEnd(64,'x'); // llave interna álbum → tienda, solo de pruebas
// Lo escribe el arranque de las dos instancias: {tienda:{url,anon,service,db},album:{...},puente}
export const entorno=()=>JSON.parse(fs.readFileSync(process.env.PRUEBAS_ENTORNO||path.join(AQUI,'entorno.json'),'utf8'));
