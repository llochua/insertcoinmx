import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';import {AQUI} from './config.mjs';
const NOMBRE={produccion:'Producción',candidata:'Candidata'};
const c=s=>String(s).replaceAll('|','\\|').replaceAll('\n',' ');
export function escribir(R,armado,corrida){
 const dir=process.env.PRUEBAS_REPORTE||path.join(AQUI,'.reporte');fs.mkdirSync(dir,{recursive:true});
 let commit='';try{commit=execFileSync('git',['-C',AQUI,'rev-parse','--short','HEAD']).toString().trim()}catch{}
 const n=(v,k)=>R.filter(r=>r.version===v&&r.resultado===k).length;
 const publico=!!process.env.CI; // El repositorio es público: el detalle de lo que falla no se imprime ahí.
 const filas=R.map(r=>publico&&r.resultado==='FALLA'?{...r,obtenido:'Ver el reporte privado.',pila:undefined}:r);
 fs.writeFileSync(path.join(dir,'resultados.json'),JSON.stringify({commit,fecha:new Date().toISOString(),...corrida,armado,resultados:filas},null,1));
 let m='# Resultados del entorno de pruebas\n\n'+(corrida.completa?'':'**CORRIDA PARCIAL: no sirve para aprobar nada.**\n\n')+'Commit '+commit+' · '+new Date().toISOString()+'\n\n| Versión | Pasa | Falla | Pendiente | Error |\n|---|---:|---:|---:|---:|\n';
 for(const v of ['produccion','candidata'])m+=`| ${NOMBRE[v]} | ${n(v,'PASA')} | ${n(v,'FALLA')} | ${n(v,'PENDIENTE')} | ${n(v,'ERROR')} |\n`;
 for(const f of [...new Set(R.map(r=>r.familia))]){m+=`\n## ${f}\n\n| Prueba | Versión | Esperado | Obtenido | Resultado | Gravedad |\n|---|---|---|---|---|---|\n`;for(const r of filas.filter(r=>r.familia===f).sort((a,b)=>a.clave.localeCompare(b.clave)))m+=`| ${r.clave} · ${c(r.titulo)} | ${NOMBRE[r.version]} | ${c(r.esperado)} | ${c(r.obtenido)} | ${r.resultado} | ${r.gravedad} |\n`}
 fs.writeFileSync(path.join(dir,'resultados.md'),m);
 return `Producción: ${n('produccion','PASA')} pasan, ${n('produccion','FALLA')} fallan, ${n('produccion','ERROR')} con error. Candidata: ${n('candidata','PASA')} pasan, ${n('candidata','FALLA')} fallan, ${n('candidata','PENDIENTE')} pendientes, ${n('candidata','ERROR')} con error.`;
}
