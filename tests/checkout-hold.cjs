// Checkout con reloj: base real en PGlite y función simulada. Sin red ni cobros.
// npm install --no-save --no-package-lock @electric-sql/pglite@0.6.4 && node tests/checkout-hold.cjs
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{randomUUID:id}=require('node:crypto'),{stripTypeScriptTypes}=require('node:module'),{PGlite}=require('@electric-sql/pglite');
const R=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(R,p),'utf8'),S='qa/staged-shop-public-checkout/';
(async()=>{const db=new PGlite(),q=async(s,p=[])=>(await db.query(s,p)).rows,one=async(s,p=[])=>Object.values((await q(s,p))[0])[0];
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,is_anonymous boolean default false);
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;create schema vault;create table vault.decrypted_secrets(name text,decrypted_secret text);`);
 const d='qa/entorno-pruebas/sql/tienda/';for(const f of fs.readdirSync(path.join(R,d)).sort())try{await db.exec(read(d+f))}catch(e){if(!/cron|pg_net|extension/i.test(e.message+f))throw Error(f+': '+e.message)}
 await db.exec(read(S+'sql/shop_live_postal_catalog.sql'));await assert.rejects(db.exec(read(S+'sql/shop_live_checkout_hold.sql')),/catálogo postal/);await db.exec('rollback');assert.equal(await one("select to_regclass('shop_live.checkout_holds') is null"),true);
 await db.exec("insert into shop_live.postal_locations(postal_code,municipality,state,municipality_name,state_name) values('64000','monterrey','nuevo leon','Monterrey','Nuevo León'),('53000','naucalpan de juarez','mexico','Naucalpan de Juárez','México'),('06700','cuauhtemoc','ciudad de mexico','Cuauhtémoc','Ciudad de México'),('78421','villa de pozos','san luis potosi','Villa de Pozos','San Luis Potosí')");
 for(const f of ['shop_live_postal_catalog','shop_live_order_link','shop_live_hold_limit','shop_live_checkout_hold','shop_live_checkout_hold'])await db.exec(read(S+'sql/'+f+'.sql'));
 const admin=id();await db.exec(`insert into shop_live.settings(singleton,sales_enabled) values(true,true) on conflict(singleton) do update set sales_enabled=true;insert into shop_live.manual_payment_config values(true,'QA','QA','QA',repeat('0',18)) on conflict do nothing;
  insert into shop_live.products(id,name,price) values('qa','QA',29900),('ot','Otra',29900);insert into shop_live.inventory(product_id,size,on_hand) values('qa','M',5),('ot','M',1),('ot','L',30);insert into auth.users values('${admin}','a@example.test',now());insert into shop_live.admins values('${admin}');`);
 const it=(n,i='qa',s='M')=>JSON.stringify([{id:i,size:s,qty:n}]),hold=(u,x)=>one('select public.icmx_live_shop_hold_start($1,$2)',[u,x]),res=(i='qa',s='M')=>one('select reserved from shop_live.inventory where product_id=$1 and size=$2',[i,s]);
 const addr=JSON.stringify({name:'QA sintética',email:'qa@example.test',phone:'5555555555',street:'Prueba',number:'1',postalCode:'64000',reference:'QA'}),ship='{"quoteId":"q","rateId":"r","carrier":"QA"}';
 const place=(u,x,m='card',r=id())=>one('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,$5,9000,$6,$7)',[u,r,m,x,29900*JSON.parse(x).reduce((n,y)=>n+y.qty,0),ship,addr]);
 const back=(u,min)=>q('update shop_live.checkout_holds set expires_at=expires_at-make_interval(mins=>$2) where album_user_id=$1',[u,min]),cat=()=>one('select public.icmx_live_shop_catalog()');
 // Lo que el código postal llena solo siempre pasa la validación; solo el servidor consulta el catálogo.
 for(const [cp,city,state,local] of [['64000','Monterrey','Nuevo León',false],['53000','Naucalpan de Juárez','Estado de México',false],['06700','Cuauhtémoc','Ciudad de México',false],['78421','Villa de Pozos','San Luis Potosí',true]]){assert.deepEqual(await one('select public.icmx_live_shop_postal_lookup($1)',[cp]),[{city,state}]);assert.deepEqual(await one('select public.icmx_live_shop_postal_match($1,$2,$3)',[cp,city,state]),{local,valid:true})}
 assert.deepEqual(await one("select public.icmx_live_shop_postal_lookup('99999')"),[]);for(const r of ['anon','authenticated'])assert.equal(await one("select has_function_privilege($1,'public.icmx_live_shop_postal_lookup(text)','execute')",[r]),false);
 {const c=(await db.exec(read(S+'comprobar-codigos-postales.sql')))[0].rows[0];assert.equal(Number(c.rechazadas),0);assert.equal(Number(c.municipio_no_coincide),0)}
 const changed=/Inventario cambió/;
 // Aparta 15 minutos, bloquea a otros y permite comprar lo propio.
 let u=id(),v=id(),h=await hold(u,it(5));assert.ok(h.remaining>899000&&h.remaining<=900000);assert.equal(await res(),5);await assert.rejects(hold(v,it(1)),changed);await assert.rejects(place(v,it(1)),changed);
 // Cambiar el carrito no reinicia el reloj; un cambio imposible no suelta lo que ya tenía.
 await back(u,10);h=await hold(u,it(2));assert.ok(h.remaining<=300000&&h.remaining>299000);assert.equal(await res(),2);await assert.rejects(hold(u,JSON.stringify([{id:'ot',size:'M',qty:2}])),changed);assert.equal(await res(),2);await assert.rejects(hold(u,it(6)),/Máximo 5/);
 // El pedido con tarjeta conserva el reloj y no aparta doble.
 let o=await place(u,it(2));assert.equal(await res(),2);assert.ok(o.expiresAt-Date.now()<=300000);assert.equal(await one('select items is null from shop_live.checkout_holds where album_user_id=$1',[u]),true);
 await assert.rejects(hold(u,it(4,'ot','L')),/Puedes apartar hasta 5/);h=await hold(u,it(3,'ot','L'));assert.ok(h.remaining>899000);assert.equal((await one('select public.icmx_live_shop_hold_release($1)',[u])).released,true);assert.equal(await res('ot','L'),0);await one('select public.icmx_live_shop_hold_release($1)',[u]);assert.equal(await res('ot','L'),0);
 await q("update shop_live.orders set expires_at=now()-interval '1 second' where id=$1",[o.id]);await cat();assert.equal(await res(),0);
 // Pedido rechazado: sigue apartado.
 u=id();await hold(u,it(2));await assert.rejects(one('select public.icmx_live_shop_buyer_place($1,$2,$3,$4,1000,9000,$5,$6)',[u,id(),'card',it(2),ship,addr]),/precio cambió/);assert.equal(await res(),2);
 // Al vencer se suelta solo al consultar la tienda, una vez.
 await back(u,15);await cat();await cat();assert.equal(await res(),0);
 // Transferencia: 2 horas y se suelta. El administrador puede dar 24 horas; nadie más.
 u=id();await hold(u,it(2));o=await place(u,it(2),'transfer');assert.ok(Math.abs(o.expiresAt-Date.now()-72e5)<5000);assert.equal(await res(),2);
 const as=x=>q("select set_config('request.jwt.claim.sub',$1,false)",[x]),ext=()=>one('select public.icmx_live_shop_extend_manual($1)',[o.id]);await as(u);await assert.rejects(ext(),/administrador/);await as(admin);assert.ok(Math.abs((await ext()).expiresAt-Date.now()-864e5)<5000);
 await q("update shop_live.orders set expires_at=now()-interval '1 second' where id=$1",[o.id]);await cat();assert.equal(await res(),0);await assert.rejects(ext(),/ya terminó/);
 o=await one("select public.icmx_live_shop_manual_review($1,'confirmed','TARDE1')",[o.id]);assert.equal(o.status,'confirmed');assert.equal(await one("select on_hand from shop_live.inventory where product_id='qa'"),3);
 // Diez relojes por día; el servidor es el único que puede llamar.
 u=id();for(let i=0;i<10;i++){await hold(u,it(1));await one('select public.icmx_live_shop_hold_release($1)',[u])}await assert.rejects(hold(u,it(1)),/Demasiados intentos/);
 for(const r of ['anon','authenticated'])for(const f of ['public.icmx_live_shop_hold_start(uuid,jsonb)','public.icmx_live_shop_hold_release(uuid)','shop_live.release_hold(uuid)'])assert.equal(await one('select has_function_privilege($1,$2,$3)',[r,f,'execute']),false);assert.equal(await one("select has_function_privilege('anon','public.icmx_live_shop_extend_manual(uuid)','execute')"),false);assert.equal(await one("select has_table_privilege('service_role','shop_live.checkout_holds','select')"),false);
 // Premio vigente: nadie se lleva la última pieza protegida, pero el ganador sí puede apartarla.
 await db.exec("update shop_live.inventory set on_hand=0 where not(product_id='ot' and size='M')");u=id();await q("insert into shop_live.free_prizes(id,album_user_id,expires_at) values($1,$2,now()+interval '5 days')",[id(),u]);await assert.rejects(hold(id(),it(1,'ot')),changed);await hold(u,it(1,'ot'));assert.equal(await res('ot'),1);
 // Función: identidad propia y mensajes.
 let handler,sent=null,fail=null;const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s}),uid=id();
 const fetchMock=async(url,op)=>{if(url.endsWith('/auth/v1/user'))return json({id:uid,email_confirmed_at:'y'});if(/hold_(start|release)$/.test(url)){sent=JSON.parse(op.body);return fail?json({message:fail},400):json({remaining:900000})}return json(true)};
 vm.runInNewContext(stripTypeScriptTypes(read(S+'shop-live-shipping/index.ts')),{Deno:{env:{get:k=>k==='SUPABASE_URL'?'https://ncsloozpsjhflujpwqoi.supabase.co':'x'},serve:f=>handler=f},fetch:fetchMock,Response,Request,AbortSignal,URLSearchParams,crypto,TextEncoder,TextDecoder,Date,JSON,Math,RegExp,Error,Number,Array,Map,btoa,atob,Uint8Array,setTimeout,encodeURIComponent,console});
 const send=async(x,auth='Bearer t')=>{const r=await handler(new Request('https://x.test',{method:'POST',headers:{Authorization:auth,'x-icmx-identity':'album'},body:JSON.stringify(x)}));return {s:r.status,d:await r.json()}},b={action:'hold',items:JSON.parse(it(2)),expectedSubtotal:59800,p_user:id()};
 assert.equal((await send(b)).d.remaining,900000);assert.equal(sent.p_user,uid);assert.equal((await send(b,'')).s,401);assert.equal((await send({...b,items:[{id:'qa',size:'M',qty:6}]})).s,400);
 fail='Inventario cambió: revisa tu carrito';let r=await send(b);assert.equal(r.s,409);assert.equal(r.d.message,fail);fail='detalle interno';r=await send(b);assert.doesNotMatch(r.d.message,/interno/);
 console.log('PASS checkout con reloj: 15 minutos, cambio de carrito, tarjeta, 2 horas, 24 horas más, vencimiento, límites, premios y permisos.');await db.close();
})().catch(e=>{console.error(e);process.exit(1)});
