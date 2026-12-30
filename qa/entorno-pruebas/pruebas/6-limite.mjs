import {prueba,espera,rechaza,niega,oculta,invitado,registrado,apartar,debe,art,envio,pagar,pedido,db,surtir,existencias,varios,envejecer,avanzar,catalogo,cotizar,entrega,confirmar,cuentaTienda,rpc} from '../base.mjs';
const F='6. Límite de cinco y varias sesiones',n=q=>[art('qa_a','M',q)],apart=async()=>(await db.tienda('select coalesce(sum(reserved),0)::int n from shop_live.inventory'))[0].n;
prueba('LIM-01',F,'Más de cinco playeras en un pedido','Media','Acepta 5 y rechaza 6',async()=>{const s=await invitado(),r=await apartar(s,n(6));rechaza(r,'Se apartaron 6 en un pedido.');debe(await apartar(s,n(5)));return '5 aceptadas; 6 rechazadas'});
prueba('LIM-02',F,'Más de cinco sumando pedidos','Alta','La suma de pedidos sin pagar no pasa de 5 por persona',async()=>{
 const s=await registrado();for(const [q,z] of [[20,'M'],[20,'L'],[3,'S'],[3,'S'],[2,'S'],[1,'S']])await apartar(s,[art('qa_a',z,q)]);const m=await apart();
 espera(m<=5,`Una sola cuenta dejó ${m} playeras apartadas sin pagar.`);return `Máximo ${m} apartadas por persona`});
prueba('LIM-03',F,'Pedidos simultáneos de la misma persona','Alta','No se rebasa el límite por mandarlos al mismo tiempo',async()=>{const s=await invitado(),d=await varios(6,()=>entrega()),q=await Promise.all(d.map(x=>cotizar(s,n(3),x)));const r=await Promise.all(d.map((x,i)=>apartar(s,n(3),{entrega:x,cotizacion:q[i]}))),m=await apart();espera(m<=5,m+' apartadas con '+r.filter(x=>x.ok).length+' pedidos simultáneos');return '6 pedidos de 3: '+m+' apartadas'});
prueba('LIM-04',F,'Pagar, cancelar o vencer libera el cupo','Media','Se puede volver a apartar, también la misma pieza',async()=>{
 const s=await invitado(),ad=await cuentaTienda(true);let p=debe(await apartar(s,n(5))).pedido;await envio(s,{action:'cancel_manual',orderId:p});p=debe(await apartar(s,n(5),{metodo:'card'})).pedido;await envejecer(p,16);p=debe(await apartar(s,n(5))).pedido;await confirmar(ad,p);debe(await apartar(s,n(5)));return 'Cupo libre después de cancelar, vencer y pagar'});
prueba('LIM-05',F,'Una persona abre muchas sesiones nuevas','Alta','No debería poder bloquear una parte importante del inventario',async({v})=>{
 // Inventario del tamaño real: 72 piezas en total.
 for(const l of 'abc')for(const t of ['S','M','L','XL'])await surtir('qa_'+l,t,6);const lugares=['a','b','c'].flatMap(l=>['S','M','L','XL'].map(t=>['qa_'+l,t]));let ses=0,ped=0;
 for(const [i,t] of lugares.flatMap(x=>[x,x])){const s=await invitado({jugador:v==='produccion'});ses++;const r=await apartar(s,[art(i,t,3)]);if(r.ok)ped++}
 if(!ped)throw Error('ninguna sesión pudo apartar: la prueba no demuestra nada');const m=await apart();espera(m<=20,`${ses} sesiones nuevas dejaron apartadas ${m} de 72 playeras sin pagar${v==='candidata'?', sin cuenta ni datos verificados':'; cada sesión solo necesitó iniciales y apodo del álbum'}. Con transferencia duran hasta ${v==='candidata'?2:48} horas.`);return m+' de 72 apartadas'});
prueba('LIM-06',F,'Apartar una y otra vez','Media','Hay un tope diario por persona',async()=>{const s=await invitado();let ok=0;for(let i=0;i<14;i++){const r=await apartar(s,n(1),{});await db.tienda('delete from shop_live.buyer_quote_limits');if(r.ok){ok++;await envio(s,{action:'cancel_manual',orderId:r.pedido})}}espera(ok===10,ok+' pedidos en un día');return '10 pedidos en 24 horas; los siguientes se rechazan'});
prueba('LIM-07',F,'Cotizar sin parar','Media','Tope de cotizaciones por persona',async()=>{const s=await invitado(),d=entrega(),r=[];for(let i=0;i<11;i++)r.push((await cotizar(s,n(1),d)).s);espera(r.slice(0,8).every(x=>x===200)&&r.slice(8).every(x=>x===429),r.join());return '8 cotizaciones y después 429'});
// Simula 24 horas en pasos de 15 minutos: en cuanto la pieza queda libre, el acaparador la vuelve a apartar.
const TOPE=5; // horas al día que una misma sesión puede tener bloqueada una pieza sin pagar. Era 4; sube a 5 por la regla de Jos (30 dic): siempre se puede volver, salvo abuso.
const acaparar=async(sesiones,items,metodo)=>{let paso=0,veces=0;const usadas=new Set();const clave=items.map(x=>x.id+x.size);
 for(let t=0;t<96;t++){await catalogo();const libres=async()=>(await db.tienda('select count(*)::int n from shop_live.inventory where product_id||size=any($1) and on_hand>reserved',[clave]))[0].n;
  if(await libres())for(const s of sesiones){const r=await apartar(s,items,{metodo});if(r.ok){veces++;usadas.add(s.uid);if(!await libres())break}}
  if(!await libres())paso++;await avanzar(15)}
 if(!veces)throw Error('nunca se pudo apartar: la prueba no demuestra nada');return {horas:paso/4,veces,sesiones:usadas.size}};
const jug=v=>({jugador:v==='produccion'}),dice=x=>`${x.horas} de 24 horas bloqueada, con ${x.veces} apartados y ${x.sesiones} ${x.sesiones===1?'sesión':'sesiones'}`;
const medir=async(sesiones,items)=>{const o=[];for(const m of ['card','transfer']){await db.tienda('truncate shop_live.orders cascade');if((await db.tienda("select to_regclass('shop_live.held_item_time') is not null x"))[0].x)await db.tienda('truncate shop_live.held_item_time');await db.tienda('update shop_live.inventory set reserved=0');o.push([m==='card'?'Tarjeta':'Transferencia',await acaparar(sesiones,items,m)])}const txt=o.map(([k,x])=>k+': '+dice(x)).join('. ')+'.';espera(o.every(([,x])=>x.horas<=TOPE),txt);return txt};
prueba('LIM-08',F,'Volver a apartar la última pieza cada vez que vence','Alta',`Una sola sesión no la bloquea más de ${TOPE} horas al día`,async({v})=>{await surtir('qa_a','M',1);return medir([await invitado(jug(v))],[art('qa_a','M',1)])});
prueba('LIM-09',F,'Turnarse entre sesiones para no soltar la pieza','Alta',`Diez sesiones de la misma persona no la bloquean más de ${TOPE} horas al día`,async({v})=>{await surtir('qa_a','M',1);return medir(await varios(10,()=>invitado(jug(v))),[art('qa_a','M',1)])});
prueba('LIM-10',F,'Acaparar un diseño completo','Alta',`Una sesión no deja un diseño agotado en todas sus tallas más de ${TOPE} horas al día`,async({v})=>{const T=['S','M','L','XL'];for(const t of T)await surtir('qa_a',t,1);return medir([await invitado(jug(v))],T.map(t=>art('qa_a',t,1)))});
prueba('LIM-11',F,'Acaparar una talla con varias piezas','Alta',`Tres sesiones no dejan agotada una talla de 9 piezas más de ${TOPE} horas al día`,async({v})=>{await surtir('qa_a','M',9);return medir(await varios(3,()=>invitado(jug(v))),[art('qa_a','M',3)])});
prueba('LIM-12',F,'Sumar el reloj del checkout y la transferencia','Alta',`Una sola sesión no encadena los dos tiempos para bloquear una pieza más de ${TOPE} horas al día`,async()=>{
 await surtir('qa_a','M',1);const s=await invitado({jugador:false}),I=[art('qa_a','M',1)],libre=async()=>{await catalogo();return (await existencias('qa_a','M')).reserved===0};let min=0,rel=0,ped=0,enReloj=false;
 // Pasos de 5 minutos: entra al checkout y, justo antes de que venza, lo convierte en transferencia.
 for(let t=0;t<288;t++){if(await libre()){enReloj=(await envio(s,{action:'hold',items:I,expectedSubtotal:29900})).ok;if(enReloj)rel++;else if((await apartar(s,I)).ok)ped++}
  else if(enReloj){const [h]=await db.tienda('select expires_at from shop_live.checkout_holds where album_user_id=$1',[s.uid]);if(+h.expires_at-Date.now()<=300500){if((await apartar(s,I)).ok)ped++;enReloj=false}}
  if((await existencias('qa_a','M')).reserved)min+=5;await avanzar(5)}
 const txt=`${(min/60).toFixed(1)} de 24 horas bloqueada por una sesión: ${rel} entradas al checkout y ${ped} transferencias.`;espera(min/60<=TOPE,txt);return txt},['candidata']);

prueba('LIM-13',F,'Volver después de que venció; bloqueo solo si es deliberado','Alta','Quien deja vencer vuelve a apartar la misma pieza de inmediato; quien junta más de 2 horas y media en el día se bloquea',async()=>{
 const s=await invitado(),I=n(1),pide=(x,y)=>envio(x,{action:'hold',items:y,expectedSubtotal:29900});
 // Vence en el checkout tres veces y siempre puede volver.
 for(let i=0;i<3;i++){debe(await pide(s,I));await avanzar(16);await catalogo();espera((await existencias('qa_a','M')).reserved===0,'no se soltó')}
 // Vence una transferencia completa y también puede volver, por las dos formas de apartar.
 const c=await invitado();debe(await apartar(c,I));await avanzar(121);await catalogo();const h=await pide(c,I);espera(h.ok,'no dejó volver tras vencer la transferencia: '+JSON.stringify(h.d));debe(await apartar(c,I));
 // La segunda transferencia vencida ya suma más de 2 horas y media: bloqueo con aviso, en los dos caminos.
 await avanzar(121);await catalogo();for(const x of [await pide(c,I),await apartar(c,I)])espera(!x.ok&&/varias veces hoy.*WhatsApp/.test(x.d?.message||''),'no bloqueó con aviso: '+JSON.stringify(x.d));
 debe(await apartar(c,[art('qa_a','L',1)]));debe(await apartar(await invitado(),I));return 'Vuelve tras 3 vencimientos de checkout y tras una transferencia vencida; se bloquea a la segunda transferencia. Otra talla y otra persona siguen libres'},['candidata']);
prueba('LIM-14',F,'Cancelar justo antes de que venza para volver a apartar','Alta',`Una sola sesión no bloquea una pieza más de ${TOPE} horas al día cancelando y soltando por su cuenta`,async()=>{
 const I=[art('qa_a','M',1)],o=[];
 for(const modo of ['transferencia','checkout','ambos']){
  await db.tienda('truncate shop_live.orders cascade');await db.tienda('truncate shop_live.held_item_time,shop_live.checkout_holds');await db.tienda('update shop_live.inventory set reserved=0');await surtir('qa_a','M',1);
  const s=await invitado({jugador:false}),fuera=async()=>(await existencias('qa_a','M')).reserved===1;let min=0,veces=0,p=null,reloj=false,edad=0;
  // Pasos de 5 minutos: suelta por su cuenta 5 minutos antes de vencer y vuelve a apartar enseguida.
  for(let t=0;t<288;t++){await catalogo();
   if(p&&edad>=115){debe(await envio(s,{action:'cancel_manual',orderId:p}));p=null}
   if(reloj&&edad>=10){if(modo==='checkout')debe(await envio(s,{action:'hold_release'}));else{const r=await apartar(s,I);if(r.ok){p=r.pedido;edad=0;veces++}else debe(await envio(s,{action:'hold_release'}))}reloj=false}
   if(!p&&!reloj){edad=0;if(modo!=='transferencia'){reloj=(await envio(s,{action:'hold',items:I,expectedSubtotal:29900})).ok;if(reloj)veces++}
    if(!reloj&&modo!=='checkout'){const r=await apartar(s,I);if(r.ok){p=r.pedido;veces++}}}
   if(await fuera())min+=5;await avanzar(5);edad+=5}
  if(!veces)throw Error('nunca se pudo apartar: la prueba no demuestra nada');o.push([modo,min/60,veces])}
 const txt=o.map(([m,h,v])=>`${m}: ${h.toFixed(1)} de 24 horas en ${v} apartados`).join('; ')+'.';espera(o.every(([,h])=>h<=TOPE),txt);return txt},['candidata']);
prueba('LIM-15',F,'El bloqueo del día termina a la medianoche de México','Alta','Bloquea hasta las 23:59:59 y se libera a las 00:00:00, hora del centro, en invierno y en verano',async()=>{
 const dia=async x=>(await db.tienda("select shop_live.mexico_day($1::timestamptz)::text d",[x]))[0].d;
 for(const [antes,despues,a,b] of [['2027-01-01T05:59:59.999Z','2027-01-01T06:00:00Z','2026-12-31','2027-01-01'],['2027-07-01T05:59:59.999Z','2027-07-01T06:00:00Z','2027-06-30','2027-07-01']])espera(await dia(antes)===a&&await dia(despues)===b,'la frontera no cae a medianoche: '+await dia(antes)+' / '+await dia(despues));
 const I=n(1),otra=[art('qa_b','M',1)],s=await invitado(),pide=x=>envio(s,{action:'hold',items:x,expectedSubtotal:29900});
 await db.tienda("insert into shop_live.held_item_time values($1,'qa_a','M',shop_live.mexico_day(now()),'2 hours 31 minutes'),($1,'qa_b','M',shop_live.mexico_day(now()),'2 hours 30 minutes')",[s.uid]);
 rechaza(await pide(I),'no bloqueó por tiempo acumulado');debe(await pide(otra));
 // Pasa la medianoche: lo anotado ayer ya no cuenta.
 await db.tienda('update shop_live.held_item_time set day=day-1');
 debe(await pide(I));return 'Frontera exacta en enero y julio; al día siguiente se puede volver a apartar'},['candidata']);
prueba('LIM-16',F,'Cancelar de buena fe no castiga','Media','Quien se equivoca, cancela pronto y vuelve a comprar puede hacerlo; lo ampliado por el administrador no cuenta',async()=>{
 const s=await invitado(),I=n(1),ad=await cuentaTienda(true);for(let i=0;i<3;i++){const p=debe(await apartar(s,I)).pedido;await envejecer(p,20);debe(await envio(s,{action:'cancel_manual',orderId:p}))}
 const p=debe(await apartar(s,I)).pedido;debe(await rpc('tienda',ad.token,'icmx_live_shop_extend_manual',{p_id:p}));await envejecer(p,600);debe(await envio(s,{action:'cancel_manual',orderId:p}));
 debe(await apartar(s,I));return 'Tres cancelaciones de 20 minutos y una ampliada: puede volver a comprar'},['candidata']);
