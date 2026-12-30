// La versión candidata no se puede publicar mientras tenga fallas críticas o altas, o pruebas sin evaluar.
import fs from 'node:fs';import path from 'node:path';import {AQUI} from './config.mjs';
const {resultados:R}=JSON.parse(fs.readFileSync(path.join(process.env.PRUEBAS_REPORTE||path.join(AQUI,'.reporte'),'resultados.json')));
const mal=R.filter(r=>r.version==='candidata'&&r.resultado!=='PASA'&&['Crítica','Alta','Sin evaluar'].includes(r.gravedad));
console.log(mal.length?'NO PUBLICAR. Pendientes en la candidata: '+mal.map(r=>`${r.clave} (${r.gravedad})`).join(', '):'La candidata no tiene fallas críticas ni altas. Falta la revisión de GPT y el sí de Jos.');
process.exit(mal.length?1:0);
