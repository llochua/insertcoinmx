// Mercado Pago, Skydropx y Resend simulados. Es lo único simulado; todo lo demás es la lógica real.
import http from 'node:http';import {randomUUID} from 'node:crypto';import {PUERTOS} from './config.mjs';
export const estado={mp:new Map(),llaves:new Map(),cobros:0,solicitudesMp:0,correos:[],cotizaciones:0,inesperadas:[]};
export const limpiar=()=>{estado.mp.clear();estado.llaves.clear();estado.cobros=0;estado.solicitudesMp=0;estado.correos.length=0;estado.cotizaciones=0};
const pesos=n=>Number(n).toFixed(2);
const orden=(b,o={})=>{const p=b.transactions.payments[0],st=o.st||['processed','accredited'],total=o.total??b.total_amount;
 return {id:o.id||'ORD'+randomUUID().replaceAll('-','').toUpperCase(),external_reference:o.ref??b.external_reference,country_code:'MEX',currency:o.moneda||'MXN',status:st[0],status_detail:st[1],
  total_amount:pesos(total),total_paid_amount:pesos(st[0]==='processed'?total:0),
  transactions:{payments:[{id:'PAY'+randomUUID().slice(0,8),amount:pesos(total),paid_amount:pesos(st[0]==='processed'?total:0),status:st[0],status_detail:st[1],payment_method:{id:p.payment_method.id,type:p.payment_method.type}}]}}};
// El token elegido por la prueba decide cómo responde el banco.
const casos={
 aprobado:b=>[201,orden(b)],
 rechazado:b=>[402,{errors:[{code:'failed'}],data:orden(b,{st:['failed','rejected_by_issuer']})}],
 pendiente:b=>[201,orden(b,{st:['processing','in_process']})],
 montomenor:b=>[201,orden(b,{total:1})],
 otramoneda:b=>[201,orden(b,{moneda:'BRL'})],
 otropedido:b=>[201,orden(b,{ref:randomUUID()})],
 perdido:b=>[500,orden(b)],                       // cobró, pero la respuesta se perdió
 mismoid:b=>[201,orden(b,{id:'ORDREPETIDA0001'})],
 error400:()=>[400,{errors:[{code:'token_invalido'}]}],
 campos400:(b,k)=>k.endsWith('-min')?[201,orden(b)]:[400,{errors:[{code:'property_value'}]}],
};
export const resolver=(ref,st)=>{for(const o of estado.mp.values())if(o.external_reference===ref){const p=o.transactions.payments[0];[o.status,o.status_detail]=st;[p.status,p.status_detail]=st;if(st[0]==='processed'){o.total_paid_amount=o.total_amount;p.paid_amount=p.amount;estado.cobros++}}};
async function atender(q,r){
 const u=new URL(q.url,'http://x');let raw='';for await(const c of q)raw+=c;
 const di=(s,d)=>{r.writeHead(s,{'content-type':'application/json'});r.end(JSON.stringify(d))};
 const ruta=q.method+' '+u.pathname;
 if(ruta==='GET /ml/users/me')return di(200,{site_id:'MLM',tags:['normal']});
 if(ruta==='POST /mp/v1/orders'){
  const b=JSON.parse(raw),k=q.headers['x-idempotency-key'];estado.solicitudesMp++;estado.ultimaMp=b;
  if(estado.llaves.has(k))return di(...estado.llaves.get(k));
  const caso=b.transactions.payments[0].payment_method.token.split('_')[1],[s,d]=(casos[caso]||casos.error400)(b,k);
  const o=d.data??d;if(o.id){estado.mp.set(o.id,o);if(o.status==='processed')estado.cobros++}
  const resp=s===500?[500,{}]:[s,d];estado.llaves.set(k,[s===500?201:s,d]);return di(...resp);
 }
 if(ruta==='GET /mp/v1/orders')return di(200,{data:[...estado.mp.values()].filter(o=>o.external_reference===u.searchParams.get('external_reference'))});
 if(q.method==='GET'&&u.pathname.startsWith('/mp/v1/orders/')){const o=estado.mp.get(decodeURIComponent(u.pathname.slice(14)));return o?di(200,o):di(404,{})}
 if(ruta==='POST /sky/api/v1/oauth/token')return di(200,{access_token:'prueba-sky',expires_in:7200});
 if(ruta==='POST /sky/api/v1/quotations'){estado.cotizaciones++;const t=(n,s,total,days)=>({id:randomUUID(),success:true,currency_code:'MXN',provider_display_name:n,provider_service_name:s,total,days});
  return di(201,{id:randomUUID(),is_completed:true,rates:[t('Afimex','Estándar','51.25',3),t('FedEx','Express','113.46',2)]})}
 if(ruta==='POST /resend/emails'){const id=randomUUID();estado.correos.push({...JSON.parse(raw),llave:q.headers['idempotency-key']});return di(200,{id})}
 // Todo lo demás (por ejemplo, crear una guía) queda registrado como falla.
 estado.inesperadas.push(ruta);di(599,{message:'no simulado'});
}
export const servidor=()=>new Promise(ok=>{const s=http.createServer((q,r)=>atender(q,r).catch(e=>{estado.inesperadas.push('error '+e.message);r.writeHead(599);r.end()}));s.listen(PUERTOS.proveedores,'127.0.0.1',()=>ok(s))});
