import {prueba,espera,rechaza,niega,oculta,invitado,registrado,apartar,debe,art,envio,pagar,pedido,id,db,cotizar,entrega,PRECIO,bonus,estado,llaveTienda,existencias,rpc} from '../base.mjs';
const F='2. Precios, cantidades y descuentos',A=[art('qa_a','M',1)],cero=async()=>(await db.tienda('select 1 from shop_live.orders')).length===0;
prueba('PRE-01',F,'Subtotal alterado','Crítica','Rechazo; no se crea el pedido con otro precio',async()=>{
 const s=await invitado(),d=entrega();let n=0;for(const p of [100,1,0,-29900,29899,299,'29900',null,1e12]){const q=await envio(s,{action:'quote',items:A,expectedSubtotal:p,delivery:d});if(q.ok){const r=await apartar(s,A,{entrega:d,cotizacion:q,extra:{expectedSubtotal:p}});rechaza(r,'se apartó con subtotal '+p)}else rechaza(q,'');n++;await db.tienda('truncate shop_live.buyer_quote_limits')}
 espera(await cero(),'quedó un pedido');return n+' subtotales falsos rechazados; 0 pedidos'});
prueba('PRE-02',F,'Cantidades inválidas','Crítica','Rechazo de cero, negativos, decimales, texto y excesos, también repartidos en varios renglones',async()=>{
 const s=await invitado(),d=entrega(),q=await cotizar(s,A,d);let n=0;for(const items of [...[0,-1,1.5,'1',21,1e9,null].map(x=>[art('qa_a','M',x)]),[art('qa_a','M',11),art('qa_a','M',10)],[],[art('qa_a','XXL',1)]]){
  const total=items.reduce((a,x)=>a+(Number(x.qty)||1)*PRECIO,0)||PRECIO;for(const r of [await envio(s,{action:'quote',items,expectedSubtotal:Math.abs(total),delivery:d}),await apartar(s,items,{entrega:d,cotizacion:q,extra:{expectedSubtotal:Math.abs(total)}})]){n++;rechaza(r,'aceptó '+JSON.stringify(items))}}
 espera(await cero(),'quedó un pedido');return n+' intentos rechazados; 0 pedidos'});
prueba('PRE-03',F,'Cambiar el carrito después de cotizar','Crítica','Rechazo: la cotización firmada solo vale para ese carrito y destino',async()=>{
 const s=await invitado(),d=entrega(),q=await cotizar(s,A,d),B=[art('qa_a','M',5)];
 for(const r of [await apartar(s,B,{entrega:d,cotizacion:q}),await apartar(s,[art('qa_b','M',1)],{entrega:d,cotizacion:q}),await apartar(s,A,{entrega:{...d,postalCode:'97000'},cotizacion:q})])rechaza(r,'aceptó un carrito o destino distinto');espera(await cero(),'quedó un pedido');return 'Cantidad, diseño y destino cambiados: 3 de 3 rechazados'});
prueba('PRE-04',F,'Campos inventados en la solicitud','Crítica','Se ignoran; el pedido usa el precio de la base',async()=>{
 const s=await invitado(),r=debe(await apartar(s,[{...A[0],price:1,unitPrice:1}],{extra:{total:1,subtotal:1,price:1,discount:29800,coupon_pct:100,couponPct:100,shippingCost:0,status:'confirmed',mpState:'approved'}})),o=await pedido(r.pedido);
 espera(o.subtotal===PRECIO&&o.discount===0&&o.shipping_cost===5125&&o.status==='pending'&&o.coupon_pct===null&&o.items[0].unitPrice===PRECIO,JSON.stringify(o));return 'Pedido de $299 + $51.25, pendiente y sin descuento'});
prueba('PRE-05',F,'Envío alterado, cotización falsa o vencida','Alta','Rechazo de tarifa inventada, firma alterada y cotización vencida',async()=>{
 const s=await invitado(),d=entrega(),q=await cotizar(s,A,d),[p,f]=q.d.ticket.split('.'),x=JSON.parse(Buffer.from(p,'base64url')),barato={...x,rates:x.rates.map(r=>({...r,cost:1}))};
 const falso=Buffer.from(JSON.stringify(barato)).toString('base64url')+'.'+f,vencido=llaveTienda('ICMX-LIVE-SHIPPING-V1',{...x,expires:Date.now()-1000});
 for(const [k,e] of [['tarifa inventada',{rateId:id()}],['precio de envío falso',{ticket:falso}],['cotización vencida',{ticket:vencido}],['sin cotización',{ticket:undefined}]])rechaza(await apartar(s,A,{entrega:d,cotizacion:q,extra:e}),'aceptó '+k);
 espera(await cero(),'quedó un pedido');return '4 de 4 rechazados'});
prueba('PRE-06',F,'Subir el porcentaje de una carta','Crítica','Se aplica el porcentaje real de la carta y nunca al envío',async()=>{
 const s=await registrado(),c=await bonus(s,20),r=debe(await apartar(s,[art('qa_a','M',3)],{bonus:c,extra:{pct:40,bonusPct:40,bonus:{id:c,pct:40},couponPct:40}})),o=await pedido(r.pedido);
 espera(o.coupon_pct===20&&o.discount===17940&&o.subtotal===71760&&o.shipping_cost===5125,JSON.stringify([o.coupon_pct,o.discount,o.subtotal,o.shipping_cost]));return '3 playeras: 20% ($179.40) sobre playeras; envío completo'});
prueba('PRE-07',F,'Código postal que no coincide con municipio o estado','Baja','Capital, Pozos y Soledad quedan a convenir; si el domicilio se contradice, pide corregirlo',async()=>{
 const L=(postalCode,city,state='San Luis Potosí')=>({postalCode,city,state}),s=await invitado(),mal=[];
 for(const d of [L('78000','San Luis Potosí'),L('78421','Villa de Pozos'),L('78430','Soledad de Graciano Sánchez')]){const r=await cotizar(s,A,entrega(d));if(!r.ok||r.d.rates[0].service!=='A convenir')throw Error('la regla local dejó de funcionar en '+d.city+': '+JSON.stringify(r.d))}
 if((await cotizar(await invitado(),A,entrega(L('78400','San Luis Potosí')))).d?.local===true)throw Error('La cobertura rural cambió sin autorización');
 for(const d of [L('78000','Monterrey','Nuevo León'),L('78430','Matehuala'),L('64000','San Luis Potosí'),L('78000','Soledad de Graciano Sánchez')]){const r=await cotizar(await invitado(),A,entrega(d));if(r.ok)mal.push(`${d.postalCode} con ${d.city}, ${d.state} (${r.d.local?'quedó a convenir':'se cotizó'})`)}
 espera(!mal.length,'Aceptó domicilios contradictorios: '+mal.join('; ')+'. Las tres zonas locales sí quedan a convenir.');return 'Tres zonas a convenir; 4 contradicciones con aviso'});
prueba('PRE-11',F,'Llenar municipio y estado con el código postal','Alta','Lo que la tienda llena sola se cotiza; un código inexistente no inventa domicilio y sin sesión no responde',async()=>{
 const s=await invitado(),busca=(x,cp)=>envio(x,{action:'postal',postalCode:cp});
 for(const [cp,estado,local] of [['64000','Nuevo León',false],['77500','Quintana Roo',false],['06700','Ciudad de México',false],['53000','Estado de México',false],['78421','San Luis Potosí',true]]){const r=await busca(s,cp);espera(r.ok&&r.d.places.length===1&&r.d.places[0].state===estado,cp+' respondió '+JSON.stringify(r.d));
  const q=await cotizar(await invitado(),A,entrega({postalCode:cp,...r.d.places[0]}));espera(q.ok&&(q.d.local===true)===local,cp+' no cotizó como debía: '+JSON.stringify(q.d).slice(0,200))}
 const n=await busca(s,'99999');espera(n.ok&&n.d.places.length===0,'inventó un domicilio');for(const x of ['1','64000 or 1=1',64000,null])espera(!(await busca(s,x)).ok,'aceptó un código inválido');
 espera(!(await busca(null,'64000')).ok,'respondió sin sesión');niega(await rpc('tienda',null,'icmx_live_shop_postal_lookup',{p_user:s.uid,p_cp:'64000'}),'el catálogo se consulta sin pasar por la tienda');
 const z=await invitado(),v=[];for(let i=0;i<42;i++)v.push((await busca(z,'64000')).s);espera(v.slice(0,40).every(x=>x===200)&&v.slice(40).every(x=>x===429),'sin tope de consultas: '+v.slice(36));espera((await cotizar(z,A,entrega())).ok,'el tope de consultas impidió cotizar');
 return '5 códigos llenados y cotizados; inexistente, inválidos y sin sesión sin respuesta; tope de 40 consultas en 10 minutos'},['candidata']);
prueba('PRE-08',F,'El precio cambia entre cotizar y apartar','Alta','No se aparta con el precio viejo; un pedido ya creado conserva el suyo',async()=>{
 const s=await invitado(),d=entrega(),viejo=debe(await apartar(s,A)).pedido,q=await cotizar(s,A,d);await db.tienda("update shop_live.products set price=39900 where id='qa_a'");
 const r=await apartar(s,A,{entrega:d,cotizacion:q});rechaza(r,'se apartó con el precio viejo');espera((await pedido(viejo)).subtotal===PRECIO,'cambió el pedido anterior');return 'Rechazado; el pedido anterior conserva $299'});
prueba('PRE-09',F,'Diseño inexistente, oculto o sin piezas','Alta','Rechazo',async()=>{
 const s=await invitado();await db.tienda("update shop_live.products set active=false where id='qa_c'");for(const i of ['no_existe','qa_c'])rechaza(await apartar(s,[art(i,'M',1)]),'se apartó '+i);espera((await existencias('qa_c','M')).reserved===0,'apartó un diseño oculto');return 'Inexistente y oculto rechazados'});
prueba('PRE-10',F,'El cobro al banco usa el total de la base','Crítica','Mercado Pago recibe exactamente playeras − descuento + envío, aunque la página mande otro monto',async()=>{
 const s=await registrado(),c=await bonus(s,40),p=debe(await apartar(s,[art('qa_a','M',2)],{bonus:c,metodo:'card'})).pedido,r=await pagar(s,p,'aprobado',{amount:'1.00',total:1,transaction_amount:1});
 espera(r.ok&&r.d.status==='confirmed','respondió '+r.s);const m=estado.ultimaMp;espera(m.total_amount==='410.05'&&m.transactions.payments[0].amount==='410.05','se cobró '+m.total_amount);return 'Se cobraron $410.05: $598 − 40% + $51.25'});
