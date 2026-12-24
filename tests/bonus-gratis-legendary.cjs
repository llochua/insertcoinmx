// LEGENDARY_SQL=ruta/legendary_original_STAGED.sql node tests/bonus-gratis-legendary.cjs
const assert=require('node:assert/strict'),fs=require('node:fs'),base=require('./bonus-gratis-base.cjs'),{randomUUID}=require('node:crypto');
(async()=>{const t=await base(),{one,query,exec,user,cardsOf}=t;try{
 const sql=fs.readFileSync(process.env.LEGENDARY_SQL,'utf8');await exec(sql);await exec(sql);
 for(const f of ['shop_live_late_transfer','shop_live_free_prizes','album_bonus_rules'])await exec(t.read('supabase/sql/'+f+'.sql')); // también después de Legendary
 // Los bloques de las cartas son los mismos que reparte el sobre.
 const src=await one("select prosrc from pg_proc where proname='issue_player_pack'");
 for(const n of [1,2])assert.deepEqual((await query('select design from private_sync.album_blocks where block=$1 order by 1',[n])).map(r=>r.design),[...src.match(new RegExp('v_level'+n+' constant text\\[\\] := ARRAY\\[([^\\]]+)'))[1].matchAll(/'([^']+)'/g)].map(m=>m[1]).sort(),'bloque '+n);
 await exec(`create function public.qa_open(u uuid,n int) returns table(cartas bigint,leg bigint,bonus bigint) language plpgsql as $$
  declare r jsonb;rv bigint;s0 jsonb;begin cartas:=0;leg:=0;bonus:=0;perform set_config('request.jwt.claim.sub',u::text,false);select state into s0 from public.player_snapshots where user_id=u;
  for i in 1..n loop update public.player_snapshots set state=s0 where user_id=u returning revision into rv;
   r:=public.issue_player_pack(gen_random_uuid(),rv);if r->>'status'<>'issued' or jsonb_array_length(r->'cards')<>5 then raise exception 'sobre %',r;end if;
   cartas:=cartas+5;leg:=leg+(select count(*) from jsonb_array_elements_text(r->'cards') c where c like '%\\_l');
   bonus:=bonus+(select count(*) from private_sync.bonus_cards where user_id=u);delete from private_sync.bonus_cards where user_id=u;end loop;return next;end$$`);
 await exec("update private_sync.bonus_config set enabled=true;update private_sync.legendary_config set enabled=true");
 const u=await user({have:cardsOf(200)}),r=(await query('select * from public.qa_open($1,6000)',[u]))[0];
 const lr=r.leg/r.cartas,br=r.bonus/6000;assert.ok(lr>.0085&&lr<.0115,'Legendary '+lr);assert.ok(Math.abs(br-.15)<.018,'BONUS '+br);
 const v=await user({have:cardsOf(200)}),q=(await exec("update private_sync.legendary_config set enabled=false"),await query('select * from public.qa_open($1,3000)',[v]))[0];assert.equal(Number(q.leg),0);assert.ok(Math.abs(q.bonus/3000-.15)<.025);
 // 149 cartas + Legendary ganada en sobre real: no llega a 150 por ella.
 await exec("update private_sync.legendary_config set enabled=true;update private_sync.bonus_config set enabled=false,free_enabled=true,free_one_in=1,free_starts_at=now()-interval '1 hour'");
 const have=cardsOf(149);const w=await user({have});await query("update public.player_snapshots set state=jsonb_set(state,'{data,leg}','{\"aku_l\":1}') where user_id=$1",[w]);
 assert.equal((await query("select cards from private_sync.bonus_progress($1,'[\"aku_l\"]')",[w]))[0].cards,149);
 await query('select * from public.qa_open($1,1)',[w]);assert.equal(Number(await one('select count(*) from private_sync.bonus_free_cards')),0);
 await query('select * from public.qa_open($1,1)',[u]);assert.equal(Number(await one('select count(*) from private_sync.bonus_free_cards')),1,'con 200 sí');
 // El progreso guardado solo cambia por el sobre: cinco cartas exactas.
 const x=await user({have:{}});await t.as(x);const rv=await one('select revision from public.player_snapshots where user_id=$1',[x]);const p=await one('select public.issue_player_pack($1,$2)',[randomUUID(),rv]);
 assert.equal(Object.values(p.state.data.have).reduce((a,b)=>a+b,0),5);
 console.log('PASS Legendary conjunta: Legendary '+(lr*100).toFixed(2)+'%, BONUS '+(br*100).toFixed(1)+'% con 50 diseños, no suma para 150, mismo progreso.');
}finally{await t.db.close()}})().catch(e=>{console.error(e);process.exitCode=1});
