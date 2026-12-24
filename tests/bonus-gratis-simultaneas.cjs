// PGURL=postgres://...@127.0.0.1/desechable node tests/bonus-gratis-simultaneas.cjs  (PostgreSQL real: varias conexiones a la vez)
const assert=require('node:assert/strict'),{Client}=require('pg'),base=require('./bonus-gratis-base.cjs'),{randomUUID}=require('node:crypto');
(async()=>{const t=await base(),{one,query,exec,user,cardsOf,my}=t,N=12,cs=[];try{
 for(let i=0;i<N;i++){const c=new Client(process.env.PGURL);await c.connect();cs.push(c)}
 await exec("update private_sync.bonus_config set free_enabled=true,free_one_in=1,free_starts_at=now()-interval '1 hour'");
 const us=[];for(let i=0;i<N;i++)us.push(await user({have:cardsOf(150)}));
 const all=()=>Promise.all(us.map((u,i)=>cs[i].query("insert into private_sync.pack_issues(user_id,pack_id,cards,kind) values($1,'s','[]','daily')",[u])));
 await all();assert.equal(await one('select count(*)::int from private_sync.bonus_free_cards'),1,'12 ganadores a la vez, una liberada');assert.equal(await one('select count(*)::int from shop_live.free_prizes'),1);
 await exec("update private_sync.bonus_config set free_starts_at=now()-interval '60 days'");await all();await all();assert.equal(await one('select count(*)::int from private_sync.bonus_free_cards'),6);
 // Última pieza: 6 premios, 7 piezas, 11 compradores comunes y un ganador a la vez.
 await t.setStock(7,0);const w=(await query('select user_id from private_sync.bonus_free_cards limit 1'))[0].user_id,f=await my(w,'free'),ship='{"quoteId":"qa","rateId":"qa","carrier":"QA"}',items='[{"id":"qa","size":"M","qty":1}]',bs=[];for(let i=1;i<N;i++)bs.push(await user());
 const res=await Promise.allSettled([cs[0].query('select public.icmx_live_shop_buyer_place_free($1,$2,$3,$4,29900,16000,$5,$6,$7,$8)',[w,randomUUID(),'card',items,ship,t.delivery(900),f.id,f.expiresAt]),
  ...bs.map((u,i)=>cs[i+1].query('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,29900,16000,$5,$6)',[u,randomUUID(),'card',items,ship,t.delivery(500+i)]))]);
 assert.equal(res[0].status,'fulfilled');assert.equal(res.slice(1).filter(r=>r.status==='fulfilled').length,1);for(const r of res.slice(1))if(r.status==='rejected')assert.match(r.reason.message,/Inventario cambió/);
 assert.deepEqual(await t.stock(),{on_hand:7,reserved:2});assert.equal(await one('select shop_live.free_outstanding()::int'),5);
 console.log('PASS simultáneas: 12 ganadores → 1 premio; tope de 6; 11 compras y un canje → 1 venta, 1 canje y 5 piezas protegidas.');
}finally{for(const c of cs)await c.end();await t.db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
