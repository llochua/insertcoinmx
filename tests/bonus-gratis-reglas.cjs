// node tests/bonus-gratis-reglas.cjs
const assert=require('node:assert/strict'),base=require('./bonus-gratis-base.cjs'),{randomUUID}=require('node:crypto');
(async()=>{const t=await base(),{one,query,exec,user,pack,my,buy,age,review,cardsOf,B1,B2}=t;try{
 const prog=async(u,c=[])=>(await query('select * from private_sync.bonus_progress($1,$2)',[u,JSON.stringify(c)]))[0];
 const set=s=>exec('update private_sync.bonus_config set '+s);
 const bonus=async()=>Number(await one('select count(*) from private_sync.bonus_cards')),gratis=async()=>Number(await one('select count(*) from private_sync.bonus_free_cards'));
 const alive=async()=>Number(await one("select count(*) from private_sync.bonus_free_cards where ended_reason is distinct from 'expired'")),prizes=async()=>Number(await one('select count(*) from shop_live.free_prizes')),owe=async()=>Number(await one('select shop_live.free_outstanding()'));
 const http=m=>exec("update public.qa_http set mode='"+m+"'");
 const c0=(await query('select * from private_sync.bonus_config'))[0];
 assert.deepEqual([c0.enabled,c0.free_enabled,c0.free_starts_at,c0.free_min_cards,c0.free_days,c0.free_one_in,c0.wait_hours],[false,false,null,150,7,25,12],'instalado y apagado');
 // Avance: bloque inicial, reemplazos, antiguas, repetidas y cartas del propio sobre.
 const b=(ds,v='b')=>Object.fromEntries(ds.map(d=>[d+'_'+v,1]));
 assert.deepEqual(await prog(await user({have:b(B1.slice(0,24))})),{designs:24,first_block:false,cards:24});
 assert.deepEqual(await prog(await user({have:b(B1)})),{designs:25,first_block:true,cards:25});
 const mix=await prog(await user({have:{...b(B1.slice(1)),...b(B2),...b(['karma','luna'])}}));assert.deepEqual(mix,{designs:49,first_block:false,cards:51},'antiguas cuentan como cartas, no como diseños; sin bloque completo');
 assert.equal((await prog(await user({have:{...b(B1.filter(d=>d!=='ochentas')),invader_b:3}}))).first_block,true,'el reemplazo reconocido completa el bloque');
 const last=await user({have:b(B1)});assert.equal((await prog(last,['arcade_b'])).first_block,false,'el sobre que completa no cuenta para sí mismo');
 assert.equal((await prog(await user({have:{...b(B1),arcade_b:2}}),['arcade_b'])).first_block,true);
 const nav={nghyrule_b:2,ngnavidadgamer_f:1,ngnavidadgamer_l:1};assert.equal((await prog(await user({have:b(B1),nav}))).cards,27,'Navidad cuenta, su Legendary no');
 // BONUS: quién participa.
 await set("enabled=true,odds='[[0,1,null,null],[25,null,1,null],[50,null,null,1]]'");
 for(const [o,k] of [[{anon:true},'daily'],[{mail:false},'daily'],[{},'welcome'],[{hours:0},'daily'],[{hours:11.9},'daily'],[{hours:null},'daily']]){const u=await user(o);await pack(u,k);assert.equal(await bonus(),0,JSON.stringify([o,k]))}
 const pct=async o=>{const u=await user(o);await pack(u);return (await my(u,'bonus'))?.pct};
 assert.deepEqual([await pct({hours:12.1}),await pct({have:b(B1.slice(0,24))}),await pct({have:{...b(B1.slice(1)),...b(B2)}}),await pct({have:b(B1)}),await pct({have:b([...B1,...B2.slice(1)])}),await pct({have:b([...B1,...B2])})],[20,20,20,30,30,40]);
 // Bloque futuro: 75 diseños siguen en «50 o más».
 await exec("insert into private_sync.album_blocks values('karma',3,null),('luna',3,null)");assert.equal((await prog(await user({have:b([...B1,...B2,'karma','luna'])}))).designs,52);assert.equal(await pct({have:b([...B1,...B2,'karma','luna'])}),40);await exec('delete from private_sync.album_blocks where block=3');
 // JOS sí recibe BONUS. Apagar no invalida lo entregado; los interruptores son independientes.
 await user({id:t.jos,have:cardsOf(200)});await pack(t.jos);assert.equal((await my(t.jos,'bonus')).pct,40);
 await set('enabled=false');assert.equal((await my(t.jos,'bonus')).pct,40);const n0=await bonus();await pack(await user());assert.equal(await bonus(),n0);
 // Mejora solo si está libre.
 const z=await user({have:b(B1.slice(0,5))});await set("enabled=true,odds='[[0,1,null,null]]'");await pack(z);const z1=await my(z,'bonus');const zo=await buy(z,{bonus:z1});await set("odds='[[0,null,null,1]]'");await pack(z);assert.equal((await my(z,'bonus')).id,z1.id,'reservada no se toca');
 await age(zo.id,20);await pack(z);assert.equal((await my(z,'bonus')).id,z1.id,'en revisión tampoco');await age(zo.id,25);await one('select shop_live.expire_orders()');await pack(z);assert.equal((await my(z,'bonus')).pct,40,'ya libre, mejora');
 // Frecuencia real.
 await exec('begin');
 const real='[[0,10,60,null],[25,10,40,150],[50,10,25,100]]';await set("odds='"+real+"'");assert.deepEqual(c0.odds,JSON.parse(real));
 const N=40000,near=(got,p,m)=>{const e=Math.sqrt(p*(1-p)/N)*4.5;assert.ok(Math.abs(got/N-p)<=e,m+': '+got/N+' vs '+p)};
 for(const [ds,p] of [[[],[1/10,1/60,0]],[B1,[1/10,1/40,1/150]],[[...B1,...B2],[1/10,1/25,1/100]]]){
  const u=await user({have:b(ds)});await exec('create or replace function public.qa_draw(u uuid,n int) returns table(pct int,c bigint) language plpgsql as $$begin create temp table if not exists qa_r(pct int);truncate qa_r;for i in 1..n loop insert into private_sync.pack_issues(user_id,pack_id,cards,kind) values(u,\'q\'||i,\'[]\',\'daily\');insert into qa_r select b.pct from private_sync.bonus_cards b where user_id=u;delete from private_sync.bonus_cards where user_id=u;end loop;return query select q.pct,count(*) from qa_r q group by 1;end$$');
  const r=Object.fromEntries((await query('select * from public.qa_draw($1,$2)',[u,N])).map(x=>[x.pct,Number(x.c)]));[20,30,40].forEach((q,i)=>near(r[q]||0,p[i],ds.length+' diseños '+q+'%'));if(!ds.length)assert.equal(r[40]||0,0);
  console.log('  '+String(ds.length).padStart(2)+' diseños, '+N+' sobres:',[20,30,40].map(q=>q+'% '+((r[q]||0)/N*100).toFixed(2)).join(' · '))}
 await exec('rollback');

 // ---------- Gratis ----------
 await set("enabled=false,free_enabled=true,free_one_in=1");const rich=o=>user({have:cardsOf(150),...o});
 await pack(await rich());assert.equal(await gratis(),0,'sin fecha de inicio no sale');await set("free_starts_at=now()-interval '1 hour'");
 for(const o of [{have:cardsOf(149)},{have:cardsOf(149),nav:{ngnavidadgamer_l:1}},{have:cardsOf(150),anon:true},{have:cardsOf(150),mail:false}])await pack(await user(o));
 const leg=await user({have:cardsOf(149)});await query("update public.player_snapshots set state=jsonb_set(state,'{data,leg}','{\"aku_l\":1,\"arcade_l\":1}') where user_id=$1",[leg]);await pack(leg);
 const edge=await user({have:cardsOf(150)});await pack(edge,'daily',[Object.keys(cardsOf(150))[149]]);await pack(await rich(),'welcome');
 for(let i=0;i<5;i++)await pack(t.jos);assert.equal(await gratis(),0,'149, Legendary, invitado, sin correo, justo al llegar, bienvenida y JOS: ninguna');
 // Una por semana, 7 días, y no se acumulan ganadores.
 const g1=await rich();await pack(g1);await pack(await rich());assert.equal(await gratis(),1);const f1=await my(g1,'free');assert.ok(Math.abs(f1.expiresAt-Date.now()-7*864e5)<60000);assert.equal(await prizes(),1);
 await set("free_starts_at=now()-interval '8 days'");const g2=await rich();await pack(g2);await pack(await rich());await pack(g1);assert.equal(await gratis(),2);
 // Convive con BONUS; un pedido usa una.
 await query("insert into private_sync.bonus_cards(user_id,pct,pack_id,expires_at) values($1,20,'s',now()+interval '30 days')",[g1]);
 // Inventario: 2 premios, 3 piezas: se vende una; la segunda venta se rechaza; los premios sí se canjean.
 const s0=await t.stock();await t.setStock(3,0);await exec("update shop_live.orders set status='cancelled' where status='pending'");
 const p1=await user();await buy(p1);await assert.rejects(buy(await user()),/Inventario cambió/);assert.equal((await t.stock()).reserved,1,'el intento rechazado no aparta');
 const o1=await buy(g1,{free:f1});assert.deepEqual([o1.subtotal,o1.discount,o1.couponPct],[0,29900,100]);assert.equal(await owe(),1,'apartada en el pedido: no se cuenta dos veces');assert.equal((await t.stock()).reserved,2);
 await assert.rejects(buy(await user()),/Inventario cambió/);assert.equal((await my(g1,'bonus')).reserved,false);
 // Cancelado: el premio vuelve a contar solo. Pagado: usado, una sola pieza menos.
 await one('select public.icmx_live_shop_cancel_unpaid_manual($1,$2)',[g1,o1.id]);assert.equal(await owe(),2);assert.equal((await my(g1,'free')).reserved,false);
 const o1b=await buy(g1,{free:await my(g1,'free')});
 // Pago a tiempo, revisado a los 9 días del premio: no se repartió a otro.
 await query("update private_sync.bonus_free_cards set expires_at=now()-interval '2 days' where user_id=$1",[g1]);await query("update shop_live.free_prizes set expires_at=now()-interval '2 days' where album_user_id=$1",[g1]);await age(o1b.id,20);
 const g3=await rich();await pack(g3);assert.equal(await gratis(),2);assert.equal((await review(o1b.id,'confirmed','GRATIS-1')).status,'confirmed');assert.deepEqual(await t.stock(),{on_hand:2,reserved:1});assert.equal(await my(g1,'free'),null);
 await pack(g3);assert.equal(await gratis(),2,'usada sigue contando en el tope');
 // Sin piezas libres: pausa, no cierre. Al regresar una pieza, vuelve a salir.
 await set("free_starts_at=now()-interval '15 days'");await pack(g3);assert.equal(await gratis(),2);await t.setStock(3,1);await pack(g3);assert.equal(await gratis(),3,'se reanuda sola');
 // Tienda caída: el sobre sale y no se promete nada. Respuesta perdida: premio fantasma, se limpia solo.
 await t.setStock(50,1);await set("free_starts_at=now()-interval '30 days'");const g4=await rich(),packs=async u=>Number(await one('select count(*) from private_sync.pack_issues where user_id=$1',[u]));
 await http('down');await pack(g4);assert.equal(await gratis(),3);assert.equal(await packs(g4),2);await http('lost');await pack(g4);assert.equal(await gratis(),3);assert.equal(await prizes(),4,'fantasma en la tienda');await http('ok');
 const rec=()=>one('select private_sync.bonus_free_reconcile()');
 await rec();assert.equal(await prizes(),4,'reciente: no se toca');await exec("update shop_live.free_prizes set registered_at=now()-interval '11 minutes'");
 await http('down');assert.equal((await rec()).ok,false);assert.equal(await prizes(),4,'sin respuesta no borra');await http('ok');assert.equal((await rec()).released,1);
 // El de g1 ya se pagó y permanece; g2 y g3 están vigentes.
 assert.equal(await prizes(),3);assert.equal(await owe(),2);
 // Premio legítimo que se perdió en la tienda: se repone; y aun sin conciliación, el ganador puede canjear.
 await query('delete from shop_live.free_prizes where album_user_id=$1',[g2]);assert.equal((await rec()).restored,1);assert.equal(await owe(),2);
 await query('delete from shop_live.free_prizes where album_user_id=$1',[g2]);const o2=await buy(g2,{free:await my(g2,'free')});assert.equal(o2.couponPct,100);
 // Lista vieja: una carta entregada después de pedir la lista no se borra.
 await query("insert into shop_live.free_prizes values($1,$2,now()+interval '7 days',now()-interval '11 minutes')",['00000000-0000-0000-0000-0000000000aa',g4]);
 await query("insert into private_sync.bonus_free_cards(id,user_id,pack_id,expires_at) values('00000000-0000-0000-0000-0000000000aa',$1,'s',now()+interval '7 days')",[g4]);
 const stale=await one("select public.icmx_live_free_prize(repeat('a',64),'sync','[]')");assert.ok(stale.doubt.includes('00000000-0000-0000-0000-0000000000aa'),'duda, pero sync nunca borra');await rec();assert.equal(Number(await one("select count(*) from shop_live.free_prizes where id='00000000-0000-0000-0000-0000000000aa'")),1);
 // Una por persona: mismo teléfono o mismo Gmail con puntos/etiqueta. Mismo domicilio: avisa.
 const f4=await my(g4,'free'),d2=JSON.parse(await one("select delivery::text from shop_live.orders where id=$1",[o2.id]));
 await assert.rejects(buy(g4,{free:f4,d:JSON.stringify({...d2,email:'otro@example.test'})}),/una por persona/);
 assert.equal(await one(`select shop_live.person_email('{"email":" Jos.E+x@GMAIL.com "}')=shop_live.person_email('{"email":"jose@googlemail.com"}')`),true);
 const o4=await buy(g4,{free:f4,d:JSON.stringify({...d2,phone:'5599999999',email:'otro@example.test'})});await t.as(t.admin);
 const snap=(await one('select shop_live.admin_snapshot()')).orders;assert.equal(snap.find(o=>o.id===o4.id).sameAddressPrize,true);assert.equal(snap.find(o=>o.id===zo.id).sameAddressPrize,false);
 // Vencida sin usar: regresa para otra persona, nunca a la misma.
 const a0=await alive();await query("update private_sync.bonus_free_cards set expires_at=now()-interval '1 second' where user_id=$1",[g3]);assert.equal(await my(g3,'free'),null);assert.equal(await alive(),a0-1);await pack(g3);assert.equal(await alive(),a0-1);
 // Apagar o cerrar: no salen nuevas y las vigentes se canjean.
 await set("free_starts_at=now()-interval '90 days'");const g5=await rich();await pack(g5);assert.equal((await my(g5,'free')).pct,100);const cnt=await gratis();
 await set('free_enabled=false,enabled=true');await pack(await rich());assert.equal(await gratis(),cnt);await set("free_enabled=true,free_ends_at=now()-interval '1 second'");await pack(await rich());assert.equal(await gratis(),cnt);
 assert.equal((await buy(g5,{free:await my(g5,'free')})).couponPct,100,'vigente después del cierre');
 // Tope de seis aunque pasen meses.
 await set("free_ends_at=now()+interval '1 day'");for(let i=0;i<8;i++)await pack(await rich());assert.equal(await alive(),6);
 // Permisos y llave.
 await assert.rejects(one("select public.icmx_live_free_prize('x','sync','[]')"),/Acceso interno/);
 for(const f of ['private_sync.bonus_free_reconcile()','private_sync.bonus_progress(uuid,jsonb)','private_sync.bonus_free_bridge(text,jsonb)'])for(const r of ['anon','authenticated'])assert.equal(await one('select has_function_privilege($1,$2,$3)',[r,f,'execute']),false,f);
 console.log('PASS reglas: avance, 12 horas, niveles, frecuencia, interruptores, 150 cartas, semanal, 7 días, inventario, pausa, fantasmas, conciliación, personas, cierre y tope.');
}finally{await t.db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
