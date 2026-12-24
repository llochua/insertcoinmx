// node tests/bonus-gratis-transferencias.cjs
const assert=require('node:assert/strict'),base=require('./bonus-gratis-base.cjs'),{randomUUID}=require('node:crypto');
(async()=>{const t=await base(),{buy,review,age,stock,user,one,query}=t;try{
 const st=async(u,id)=>one('select public.icmx_live_shop_manual_status($1,$2)',[u,id]);
 const u=await user(),a=await buy(u);assert.deepEqual(await stock(),{on_hand:50,reserved:1});
 assert.ok((await st(u,a.id)).bankInstructions);assert.equal(a.awaitingReview,false);
 // Revisada a las 47 horas (23 después del plazo): sigue apartada, ya no invita a pagar y se puede aprobar.
 await age(a.id,23);await one('select shop_live.expire_orders()');let s=await st(u,a.id);assert.equal(s.status,'pending');assert.equal(s.awaitingReview,true);assert.equal(s.bankInstructions,undefined);assert.equal((await stock()).reserved,1);
 assert.equal((await one('select public.icmx_live_shop_my_orders_v25($1,0)',[u]))[0].awaitingReview,true);
 assert.equal((await review(a.id,'confirmed','REF-1')).status,'confirmed');assert.deepEqual(await stock(),{on_hand:49,reserved:0});
 // Mientras se revisa no bloquea dos compras nuevas.
 const v=await user(),b=await buy(v),b2=await buy(v);await age(b.id,1);await age(b2.id,1);await buy(v);await buy(v);await assert.rejects(buy(v),/pedidos pendientes/);
 // A las 24 horas del plazo (48 en total) se libera sola, una vez; si el pago sí llegó, se recupera.
 const r0=(await stock()).reserved;await age(b.id,25);assert.equal((await st(v,b.id)).status,'expired');assert.equal((await stock()).reserved,r0-1);await st(v,b.id);assert.equal((await stock()).reserved,r0-1);
 const h=(await stock()).on_hand;assert.equal((await review(b.id,'confirmed','REF-2')).status,'confirmed');assert.deepEqual(await stock(),{on_hand:h-1,reserved:r0-1});
 assert.equal((await review(b.id,'confirmed','REF-2')).status,'confirmed');assert.equal((await stock()).on_hand,h-1,'repetir no descuenta dos veces');
 // Sin piezas no se puede recuperar y nada queda a medias.
 await age(b2.id,25);await st(v,b2.id);const now=await stock();await t.setStock(now.reserved,now.reserved);await assert.rejects(review(b2.id,'confirmed','REF-3'),/Ya no hay piezas/);assert.deepEqual(await stock(),{on_hand:now.reserved,reserved:now.reserved});await t.setStock(50,now.reserved);
 // El comprador puede liberar su reserva; otro no; una pagada tampoco.
 const w=await user(),c=await buy(w),r1=(await stock()).reserved;await assert.rejects(one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[u,c.id]),/no encontrado/);
 assert.equal((await one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[w,c.id])).status,'cancelled');await one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[w,c.id]);assert.equal((await stock()).reserved,r1-1);
 await assert.rejects(one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[u,a.id]),/ya no se puede/);
 // Tarjeta: igual que antes, 15 minutos y sin prórroga.
 const x=await user(),d=await buy(x,{method:'card'});await query("update shop_live.orders set expires_at=now()-interval '1 second' where id=$1",[d.id]);await one('select shop_live.expire_orders()');assert.equal(await one('select status from shop_live.orders where id=$1',[d.id]),'expired');
 // BONUS apartada por una transferencia en revisión: ni libre ni reemplazable.
 const y=await user(),cid=randomUUID();await query("insert into private_sync.bonus_cards(id,user_id,pct,pack_id,expires_at) values($1,$2,20,'s',now()+interval '30 days')",[cid,y]);
 const e=await buy(y,{bonus:await t.my(y,'bonus')});await age(e.id,20);assert.equal((await t.my(y,'bonus')).reserved,true);
 for(const r of ['anon','authenticated'])assert.equal(await one("select has_function_privilege($1,'public.icmx_live_shop_cancel_unpaid_manual(uuid,uuid)','execute')",[r]),false);
 require('node:fs').writeFileSync('/tmp/antes.json',JSON.stringify(t.before));
 console.log('PASS transferencias: revisión tardía, liberación única, recuperación, sin piezas, cancelación del comprador, tarjeta sin cambios.');
}finally{await t.db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
