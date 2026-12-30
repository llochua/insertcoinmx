// Correos de la tienda. Sin direcciones ni datos fijos: todo llega del pedido.
export const money=n=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(n/100);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const methods={card:'Tarjeta',transfer:'Transferencia o depósito',deposit:'Depósito bancario'};
const when=d=>new Intl.DateTimeFormat('es-MX',{dateStyle:'long',timeStyle:'short',timeZone:'America/Mexico_City'}).format(new Date(d));
const SITE='https://insertcoinmx.com/tienda/';
const first=n=>esc(String(n||'').trim().split(/\s+/)[0]);
const copy={
 manual_pending:{buyer:['Apartamos tu pedido',o=>'Hola, '+first(o.name)+'. Tus playeras están apartadas hasta el '+when(o.expiresAt)+' (hora del centro). Haz tu pago por el total exacto y pon tu folio como concepto. Mándanos tu comprobante por WhatsApp al 444 423 3271. Si necesitas más tiempo, escríbenos por ahí antes de esa hora.'],operations:['Pago por verificar',()=>'Revisa si ya entró el pago y confírmalo en el administrador. No envíes nada antes.']},
 payment_confirmed:{buyer:['Tu pago quedó confirmado',o=>'Gracias, '+first(o.name)+'. Ya estamos preparando tu envío. Te mandamos el número de rastreo en cuanto salga.'],operations:['Nueva venta',()=>'Pago confirmado. Genera la guía en Skydropx y registra el rastreo en el administrador.']},
 shipped:{buyer:['Tu pedido va en camino',o=>'Hola, '+first(o.name)+'. Ya salió tu pedido. Con este número puedes seguirlo en la página de la paquetería.']},
 tracking_updated:{buyer:['Corregimos tu número de rastreo',()=>'El número que te mandamos antes tenía un error. Usa este para seguir tu pedido.']},
 expired:{buyer:['Se venció tu apartado',()=>'No recibimos el pago a tiempo y soltamos las playeras. Por favor, ya no pagues este folio. Si todavía las quieres, mañana puedes apartarlas otra vez si siguen disponibles, o escríbenos hoy por WhatsApp al 444 423 3271. Si ya pagaste, responde a este correo.']},
 cancelled:{buyer:['Tu pedido se canceló',()=>'Por favor, no pagues este folio. Si ya habías pagado o tienes dudas, responde a este correo.']}
};
// Envío en cero: entrega local a convenir, o Playera gratis con envío a convenir a cualquier estado.
const localCopy={
 payment_confirmed:{buyer:['Tu pedido quedó confirmado',o=>'Gracias, '+first(o.name)+'. Te contactamos para acordar la entrega.'],operations:['Nueva venta · entrega local',o=>(o.total===0?'Playera gratis, sin nada que cobrar. ':'Pago confirmado. ')+'Contacta al comprador para acordar la entrega. No necesita guía. Al entregar, márcalo en el administrador.']},
 shipped:{buyer:['Tu pedido fue entregado',o=>'Gracias por tu compra, '+first(o.name)+'. Si no lo recibiste o hay algún problema, responde a este correo.']}
};
const freeCopy={payment_confirmed:{buyer:['Tu pedido quedó confirmado',o=>'Gracias, '+first(o.name)+'. Te contactamos para acordar el envío de tu Playera gratis.'],operations:['Playera gratis · envío a convenir',()=>'No hay nada que cobrar en la tienda. Contacta al ganador para acordar el envío y su costo. Al enviarlo, registra el rastreo en el administrador.']}};
export function render(m){
 const o=m.order,local=o?.shipping===0,home=local&&o.carrier==='Entrega local',c=(local&&(home?localCopy:freeCopy)[m.event]?.[m.audience])||copy[m.event]?.[m.audience];if(!c||!o?.id||!methods[o.method])throw Error('event');
 const list=(Array.isArray(o.items)?o.items:[]).map(x=>({name:String(x.name??x.id),size:String(x.size??''),qty:Number(x.qty),amount:Number(x.unitPrice)*Number(x.qty)}));
 if(!list.length||o.subtotal+o.shipping!==o.total||list.reduce((n,x)=>n+x.amount,0)-(o.discount||0)!==o.subtotal)throw Error('amount');
 const ops=m.audience==='operations',folio='#'+o.id.slice(0,8).toUpperCase(),title=c[0],lead=c[1](o);
 const sums=[...(o.discount?[[o.couponPct===100?'Playera gratis':'Descuento'+(o.couponPct?' '+o.couponPct+'%':''),-o.discount]]:[]),['Envío',local?null:o.shipping],['Total',o.total]];
 const showMoney=!['expired','cancelled'].includes(m.event);
 const facts=[],amount=v=>v===null?'A convenir':money(v);
 if(o.tracking&&['shipped','tracking_updated'].includes(m.event))facts.push(['Paquetería',o.carrier],['Número de rastreo',o.tracking]);
 if(o.bank)facts.push(['Banco',o.bank.bank],['Beneficiario',o.bank.beneficiary],[o.method==='transfer'?'CLABE':'Cuenta',o.bank.number],['Concepto',folio.slice(1)],['Total exacto',money(o.total)]);
 if(o.address&&(ops||m.event==='payment_confirmed')){const a=o.address;facts.push([local?'Domicilio':ops?'Enviar a':'Lo enviamos a',[a.name,[a.street,a.number,a.interior?'Int. '+a.interior:''].filter(Boolean).join(' '),a.colony,a.city+', '+a.state,'CP '+a.postalCode].filter(Boolean).join(' · ')]);if(ops)facts.push(['Referencias',a.reference],['Teléfono',a.phone],['Envío elegido',[o.carrier,o.service].filter(Boolean).join(' · ')])}
 if(ops)facts.push(['Pago',o.total===0?'Sin cobro':methods[o.method]]);
 const link=ops?SITE+'admin.html':SITE+(m.link?'#pedido='+m.link:'#pedidos'),label=ops?'Abrir administrador':m.event==='expired'?'Ver playeras':m.link?'Ver mi pedido':'Ver mis pedidos',href=m.event==='expired'?SITE:link;
 const text=['Insert Coin MX',title,'Folio '+folio,'',lead.replace(/&amp;/g,'&'),'',...facts.map(([k,v])=>k+': '+v),'',...list.map(x=>x.name+' · Talla '+x.size+' × '+x.qty+(showMoney?' · '+money(x.amount):'')),...(showMoney?sums.map(([k,v])=>k+': '+amount(v)):[]),'',label+': '+href].join('\n');
 const td='padding:12px 0;border-bottom:1px solid #e6e6ec;vertical-align:top';
 const html='<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta name="color-scheme" content="light"></head><body style="margin:0;background:#eeeef3;color:#1b1930;font:16px/1.5 Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden">'+esc(folio)+' · '+list.length+(list.length===1?' playera':' diseños')+'</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:14px;overflow:hidden">'+
 '<tr><td style="background:#08072b;padding:18px 24px"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td><img src="https://insertcoinmx.com/coin.png" width="36" height="36" alt="" style="display:block;border-radius:18px"></td><td style="padding-left:12px;color:#fff;font-weight:bold;font-size:18px">Insert Coin MX</td></tr></table></td></tr>'+
 '<tr><td style="padding:28px 24px 30px"><p style="margin:0 0 6px;color:#5d5a75;font-size:14px">Folio '+esc(folio)+'</p><h1 style="margin:0 0 12px;font-size:26px;line-height:1.2">'+esc(title)+'</h1><p style="margin:0 0 20px">'+lead+'</p>'+
 (facts.length?'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f5f5f9;border-radius:10px;margin:0 0 22px"><tr><td style="padding:14px 16px">'+facts.map(([k,v])=>'<p style="margin:0 0 8px"><span style="display:block;color:#5d5a75;font-size:13px">'+esc(k)+'</span><strong style="word-break:break-word">'+esc(v)+'</strong></p>').join('')+'</td></tr></table>':'')+
 '<table role="presentation" width="100%" cellspacing="0" cellpadding="0">'+list.map(x=>'<tr><td style="'+td+'"><strong>'+esc(x.name)+'</strong><br><span style="color:#5d5a75;font-size:14px">Talla '+esc(x.size)+' · '+x.qty+(x.qty===1?' pieza':' piezas')+'</span></td><td align="right" style="'+td+'">'+(showMoney?esc(money(x.amount)):'')+'</td></tr>').join('')+
 (showMoney?sums.map(([k,v],i,a)=>'<tr><td style="padding:'+(i?6:14)+'px 0 0;'+(i===a.length-1?'font-weight:bold;font-size:18px':'')+'">'+esc(k)+'</td><td align="right" style="padding:'+(i?6:14)+'px 0 0;'+(i===a.length-1?'font-weight:bold;font-size:18px':'')+'">'+esc(amount(v))+'</td></tr>').join(''):'')+'</table>'+
 '<table role="presentation" cellspacing="0" cellpadding="0" style="margin:26px 0 0"><tr><td style="background:#FFD400;border-radius:12px"><a href="'+href+'" style="display:inline-block;padding:14px 24px;color:#171224;font-weight:bold;text-decoration:none">'+label+'</a></td></tr></table>'+
 (ops?'':'<p style="margin:24px 0 0;color:#5d5a75;font-size:14px">¿Dudas con tu pedido? Responde a este correo.</p>')+'</td></tr></table></td></tr></table></body></html>';
 return {subject:title+' · '+folio,html,text};
}
