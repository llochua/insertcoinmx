// Decide si la candidata se puede publicar. Ante cualquier duda, la respuesta es NO.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import {AQUI} from './config.mjs';import {identidad} from './ensamblar.mjs';
export function decidir({datos:d,obligatorias:O,identidad:id,red}){
 if(!d||!Array.isArray(d.resultados))return ['no hay resultados de una corrida terminada'];
 const mal=[],R=d.resultados,k=r=>r.clave+'/'+r.version,hechas=new Map();
 if(d.completa!==true)mal.push('la corrida fue parcial'+(d.parcial?' ('+d.parcial+')':''));
 if(!red)mal.push('no se verificaron las barreras de red al terminar');
 if(d.sinCambios!==true)mal.push('los archivos cambiaron durante la corrida');
 if(d.identidad?.candidata!==id.candidata)mal.push('la candidata actual no es la que se probó');
 if(d.identidad?.pruebas!==id.pruebas)mal.push('las pruebas actuales no son las que se corrieron');
 for(const r of R){if(hechas.has(k(r)))mal.push('resultado repetido: '+k(r));hechas.set(k(r),r)}
 const faltan=O.filter(x=>!hechas.has(x)),extra=[...hechas.keys()].filter(x=>!O.includes(x));
 if(faltan.length)mal.push('faltan pruebas obligatorias: '+faltan.join(', '));
 if(extra.length)mal.push('hay pruebas sin registrar en obligatorias.json: '+extra.join(', '));
 for(const r of R){if(r.resultado==='PASA')continue;
  if(!['FALLA'].includes(r.resultado))mal.push(`${k(r)} sin evaluar (${r.resultado})`);
  else if(r.clave.startsWith('ENT-'))mal.push(k(r)+' falló: el entorno no es confiable');
  else if(r.version==='candidata'&&!['Media','Baja'].includes(r.gravedad))mal.push(`${k(r)} (${r.gravedad})`)}
 return mal;
}
const lee=f=>{try{return JSON.parse(fs.readFileSync(f,'utf8'))}catch{return null}};
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=path.join(AQUI,'.reporte'),mal=decidir({datos:lee(path.join(dir,'resultados.json')),obligatorias:lee(path.join(AQUI,'obligatorias.json'))||[],identidad:identidad(),red:fs.existsSync(path.join(dir,'red-verificada'))});
 console.log(mal.length?'NO PUBLICAR.\n- '+mal.join('\n- '):'Sin fallas críticas ni altas, corrida completa. Falta la revisión de GPT y el sí de Jos.');process.exit(mal.length?1:0);
}
