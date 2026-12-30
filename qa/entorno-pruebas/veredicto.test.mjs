// El veredicto debe decir NO ante cada forma de corrida incompleta o alterada.
import assert from 'node:assert/strict';import {decidir} from './veredicto.mjs';
const id={candidata:'a',pruebas:'b'},O=['ENT-01/produccion','X-1/produccion','X-1/candidata'],R=()=>O.map(x=>({clave:x.split('/')[0],version:x.split('/')[1],resultado:'PASA',gravedad:'—'}));
const caso=(f=()=>{},o={})=>{const datos={completa:true,sinCambios:true,identidad:{...id},resultados:R()};const e={datos,obligatorias:O,identidad:id,red:true,...o};f(e.datos,e);return decidir(e).length};
assert.equal(caso(),0,'una corrida completa y limpia se acepta');
const no={'sin resultados':[()=>{},{datos:null}],'parcial':[d=>{d.completa=false}],'sin marca de completa':[d=>{delete d.completa}],'falta una prueba':[d=>{d.resultados.pop()}],'lista vacía':[d=>{d.resultados=[]}],'repetida':[d=>{d.resultados.push(d.resultados[0])}],'sin registrar':[d=>{d.resultados.push({clave:'Z',version:'candidata',resultado:'PASA'})}],
 'error en producción':[d=>{d.resultados[1].resultado='ERROR'}],'pendiente':[d=>{d.resultados[2].resultado='PENDIENTE'}],'entorno no confiable':[d=>{Object.assign(d.resultados[0],{resultado:'FALLA',gravedad:'Baja'})}],'falla alta':[d=>{Object.assign(d.resultados[2],{resultado:'FALLA',gravedad:'Alta'})}],'gravedad desconocida':[d=>{Object.assign(d.resultados[2],{resultado:'FALLA',gravedad:'?'})}],
 'otra candidata':[d=>{d.identidad.candidata='z'}],'otras pruebas':[d=>{d.identidad.pruebas='z'}],'sin identidad':[d=>{delete d.identidad}],'cambios a media corrida':[d=>{d.sinCambios=false}],'red sin verificar':[()=>{},{red:false}]};
for(const [n,[f,o]] of Object.entries(no))assert.ok(caso(f,o)>0,'debió rechazar: '+n);
assert.equal(caso(d=>{Object.assign(d.resultados[1],{resultado:'FALLA',gravedad:'Alta'})}),0,'una falla que solo está en producción no detiene a la candidata que la corrige');
console.log('Veredicto: '+Object.keys(no).length+' corridas incompletas o alteradas rechazadas.');
