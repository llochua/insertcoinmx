// Punto de entrada: candado → armado → base → pruebas en las dos versiones → reporte.
import {revisarVariables,revisarEntorno} from './candado.mjs';revisarVariables();
import fs from 'node:fs';import path from 'node:path';
import {entorno,AQUI,PUENTE} from './config.mjs';import {armarFunciones,sql,sqlCandidata,identidad} from './ensamblar.mjs';import {servidor} from './proveedores.mjs';
import * as B from './base.mjs';import {escribir} from './reporte.mjs';
process.on('exit',()=>B.matar());for(const s of ['SIGINT','SIGTERM'])process.on(s,()=>process.exit(3));
const antes=identidad();
const e=entorno();revisarEntorno(e);B.conectar(e);
const armado=armarFunciones(e);await servidor();
console.log('Candado: variables, direcciones y código armado revisados.');
for(const p of ['tienda','album']){
 if((await B.db[p]("select 1 from pg_namespace where nspname in ('shop_live','private_sync')")).length)throw Error('La base de '+p+' no está vacía. Este entorno solo se instala en una base recién creada.');
 for(const [f,t] of sql(e,p)){try{await B.db[p](t)}catch(x){throw Error(p+'/'+f+': '+x.message)}}
 await B.db[p]("select vault.create_secret($1,'ICMX_BONUS_BRIDGE_KEY')",[PUENTE]);
}
await B.db.tienda(`insert into shop_live.settings(singleton,sales_enabled) values(true,true) on conflict(singleton) do update set sales_enabled=true`);
await B.db.tienda(`insert into shop_live.manual_payment_config values(true,'Banco Falso','Prueba','0000000000',repeat('0',18)) on conflict do nothing`);
await B.db.tienda(`insert into shop_live.mail_config(singleton,enabled,from_address,ops_to,ops_cc) values(true,true,'tienda@example.test','operacion@example.test',null) on conflict(singleton) do update set enabled=true,from_address=excluded.from_address,ops_to=excluded.ops_to,ops_cc=null`);
for(const p of ['tienda','album'])await B.db[p]("notify pgrst,'reload schema'");
await new Promise(r=>setTimeout(r,1500));
B.E.armado=armado;
for(const f of fs.readdirSync(path.join(AQUI,'pruebas')).sort())await import('./pruebas/'+f);
const solo=process.env.SOLO?process.env.SOLO.split(','):null,R=[];
for(const v of ['produccion','candidata']){
 if(v==='candidata'){for(const [f,t] of sqlCandidata()){try{await B.db.tienda(t);if(f==='shop_live_postal_catalog.sql')await B.db.tienda(`insert into shop_live.postal_locations(postal_code,municipality,state) values ('64000','monterrey','nuevo leon'),('78000','san luis potosi','san luis potosi'),('78421','villa de pozos','san luis potosi'),('78430','soledad de graciano sanchez','san luis potosi'),('78400','san luis potosi','san luis potosi'),('77500','benito juarez','quintana roo'),('06700','cuauhtemoc','ciudad de mexico'),('53000','naucalpan de juarez','mexico') on conflict do nothing`)}catch(x){throw Error('candidata/'+f+': '+x.message)}}await B.db.tienda("notify pgrst,'reload schema'");await new Promise(r=>setTimeout(r,1500))}
 await B.encender(v);
 for(const p of B.pruebas.filter(p=>p.variantes.includes(v)&&(!solo||solo.some(x=>p.clave.startsWith(x))))){
  const r={clave:p.clave,familia:p.familia,titulo:p.titulo,version:v,esperado:p.esperado,gravedad:'—'},t0=Date.now();
  try{await B.limpiarTodo();r.obtenido=await p.correr({v});r.resultado='PASA'}
  catch(x){r.obtenido=x.message;if(x instanceof B.Falla){r.resultado='FALLA';r.gravedad=typeof p.gravedad==='function'?p.gravedad(v):p.gravedad}else if(x instanceof B.Pendiente){r.resultado='PENDIENTE';r.gravedad='Sin evaluar'}else{r.resultado='ERROR';r.gravedad='Sin evaluar';r.pila=x.stack}}
  try{const mal=await B.auditar();if(mal.length){r.resultado='FALLA';r.gravedad='Crítica';r.obtenido+=' | Existencias descuadradas: '+mal.join('; ')}}catch(x){r.resultado='ERROR';r.obtenido+=' | auditoría: '+x.message}
  r.ms=Date.now()-t0;R.push(r);console.log(`${r.resultado.padEnd(5)} ${v.padEnd(10)} ${p.clave} ${p.titulo}${r.resultado==='ERROR'||(r.resultado==='FALLA'&&!process.env.CI)?'\n      '+r.obtenido:r.resultado==='PASA'?'\n      → '+r.obtenido:''}`);
 }
}
await B.apagar();
const despues=identidad();
const graves=escribir(R,armado,{completa:!solo,parcial:solo||null,identidad:antes,sinCambios:JSON.stringify(antes)===JSON.stringify(despues)});
console.log(graves);
process.exit(R.some(r=>r.resultado==='ERROR')?2:0);
