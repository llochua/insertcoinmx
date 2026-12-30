import {prueba,espera,rechaza,niega,oculta,invitado,registrado,cuentaTienda,apartar,debe,art,envio,tarjeta,pagar,consultar,pedido,rpc,tabla,id,db,cotizar,entrega,confirmar,correo,estado,E} from '../base.mjs';
const F='1. Aislamiento de pedidos',A=[art('qa_a','M',1)],igual=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
prueba('AIS-01',F,'Un comprador no puede ver, cancelar ni pagar el pedido de otro','Crítica','Rechazo en todas las acciones y pedido ajeno sin cambios, entre invitados y cuentas',async()=>{
 let n=0;for(const [d,x] of [[invitado,invitado],[invitado,registrado],[registrado,invitado],[registrado,registrado]]){
  const due=await d(),aj=await x(),t=debe(await apartar(due,A)).pedido,c=debe(await apartar(due,A,{metodo:'card'})).pedido,antes=[await pedido(t),await pedido(c)];
  for(const [k,r] of [['ver transferencia',await envio(aj,{action:'manual_status',orderId:t})],['cancelar transferencia',await envio(aj,{action:'cancel_manual',orderId:t})],['cancelar tarjeta',await envio(aj,{action:'cancel_card',orderId:c})],['ver tarjeta',await consultar(aj,c)],['pagar tarjeta',await pagar(aj,c)]]){n++;rechaza(r,`${aj.tipo} pudo ${k} de ${due.tipo}`);espera(!JSON.stringify(r.d).includes('qa_a'),'el rechazo muestra datos')}
  espera(igual(antes,[await pedido(t),await pedido(c)]),'el pedido ajeno cambió');await db.tienda('update shop_live.inventory set reserved=0');await db.tienda('truncate shop_live.orders cascade');}
 espera(estado.solicitudesMp===0,'se envió un cobro');return n+' intentos rechazados en 4 combinaciones de invitado y cuenta; ningún cobro'});
prueba('AIS-02',F,'«Mis pedidos» muestra solo los propios','Crítica','Cada quien ve únicamente sus pedidos, sin domicilio ni contacto',async()=>{
 const p=[await invitado(),await registrado(),await invitado()],o=[];for(const s of p)o.push(debe(await apartar(s,A)).pedido);
 for(const [i,s] of p.entries()){const r=await envio(s,{action:'orders'});espera(r.ok&&r.d.length===1&&r.d[0].id===o[i],s.tipo+' recibió '+JSON.stringify(r.d?.map?.(x=>x.id)??r.s));espera(!/example\.test|Calle Prueba|555100/.test(JSON.stringify(r.d)),'la lista incluye datos personales')}
 return '3 compradores: cada uno vio solo su pedido, sin datos personales'});
prueba('AIS-03',F,'La cotización de una persona no sirve para otra','Alta','Rechazo y ningún pedido creado',async()=>{
 const a=await invitado(),b=await registrado(),d=entrega(),q=await cotizar(a,A,d);const r=await apartar(b,A,{entrega:d,cotizacion:q});rechaza(r,'se aceptó una cotización ajena');espera((await db.tienda('select 1 from shop_live.orders')).length===0,'quedó un pedido');return 'Rechazada ('+r.s+'); 0 pedidos'});
prueba('AIS-04',F,'Repetir el folio de otro pedido no lo abre ni lo cambia','Crítica','Rechazo sin mostrar ni tocar el pedido original',async()=>{
 const a=await invitado(),b=await invitado(),o=debe(await apartar(a,A)),antes=await pedido(o.pedido);const r=await apartar(b,A,{pedido:o.pedido,entrega:o.entrega});
 rechaza(r,'respondió con el pedido');espera(!JSON.stringify(r.d).includes('clabe'),'mostró datos');espera(igual(antes,await pedido(o.pedido)),'cambió el pedido original');return 'Rechazado ('+r.s+'); el original quedó igual'});
prueba('AIS-05',F,'Sesiones ausentes, alteradas o de otro origen','Crítica','Rechazo en envíos y tarjeta',async()=>{
 const s=await invitado(),o=debe(await apartar(s,A,{metodo:'card'})).pedido,[h,p,f]=s.token.split('.'),otro=await registrado();
 const falso=[h,Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(p,'base64url')),sub:otro.uid})).toString('base64url'),f].join('.');let n=0;
 for(const x of [null,{token:'x.y.z'},{token:falso},{token:E.album.anon},{token:E.tienda.anon},{...s,origen:'lab'}])for(const r of [await envio(x,{action:'orders'}),await consultar(x,o)]){n++;niega(r,'aceptó una sesión inválida')}
 return n+' intentos rechazados'});
prueba('AIS-06',F,'Lectura directa de la base con la llave pública del sitio','Crítica','La base niega pedidos, tablas y funciones internas',async()=>{
 const s=await registrado(),t=await cuentaTienda(),o=debe(await apartar(s,A)).pedido;let n=0;
 for(const tk of [null,s.token,t.token]){
  for(const [f,a] of [['icmx_live_shop_my_orders_v25',{p_user:s.uid}],['icmx_live_shop_my_orders',{p_user:s.uid}],['icmx_live_shop_manual_status',{p_user:s.uid,p_id:o}],['icmx_live_shop_buyer_mp',{p_user:s.uid,p_id:o,p_action:'status',p_outcome:null,p_remote_id:null}],['icmx_live_shop_cancel_unpaid_manual',{p_user:s.uid,p_id:o}],['icmx_live_mail_claim',{p_limit:5}]]){n++;const r=await rpc('tienda',tk,f,a);niega(r,f+' respondió')}
  for(const e of [undefined,'shop_live']){n++;const r=await tabla('tienda',tk,'orders',e);oculta(r,'la tabla de pedidos respondió')}}
 return n+' lecturas negadas'});
prueba('AIS-07',F,'Enlace privado del correo','Alta','Abre solo su pedido, sin domicilio, contacto ni banco; un enlace alterado no abre nada',async()=>{
 const a=await invitado({jugador:false}),b=await invitado({jugador:false}),o=debe(await apartar(a,A)).pedido,p=debe(await apartar(b,A)).pedido;await correo();
 const link=/#pedido=([\w.-]+)/.exec(estado.correos.find(m=>m.text?.includes(o)||m.html?.includes('#pedido='+o)).html)[1],pedir=l=>envio(null,{link:l},{'x-icmx-order-link':'1'});
 const r=await pedir(link);espera(r.ok&&r.d.id===o,'el enlace propio respondió '+r.s);espera(!/example\.test|Calle Prueba|555100|clabe|Banco Falso|0000000000/i.test(JSON.stringify(r.d)),'el enlace muestra datos privados');
 for(const x of [p+'.'+link.split('.')[1],o,o+'.'+'A'.repeat(43),link.slice(0,-3)+'AAA'])espera((await pedir(x)).s===404,'abrió con un enlace alterado');
 espera(!estado.correos.filter(m=>m.to[0]==='operacion@example.test').some(m=>(m.html+m.text).includes('#pedido=')),'el aviso interno lleva el enlace');return 'Abre solo su pedido, sin datos privados; 4 enlaces alterados rechazados'},['candidata']);
prueba('AIS-08',F,'Comprar sin cuenta con una sesión nueva',v=>'Media','El visitante sin álbum compra (candidata) o es rechazado (producción), y nunca recibe cartas',async({v})=>{
 const s=await invitado({jugador:false}),r=await apartar(s,A);if(v==='produccion'){espera(r.s===401,'producción respondió '+r.s);return 'Producción pide identidad del álbum (401)'}
 espera(r.ok,'respondió '+r.s+' '+JSON.stringify(r.d));const x=await envio(s,{action:'bonus'});espera(x.ok&&x.d.bonus===null&&x.d.free===null,'recibió cartas');return 'Compra aceptada; sin cartas'});
