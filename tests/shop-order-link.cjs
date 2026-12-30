'use strict';
// El correo firma y la tienda valida: de punta a punta con las dos funciones propuestas. Sin red ni datos reales.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),{stripTypeScriptTypes}=require('node:module');
const dir=path.join(__dirname,'../qa/staged-shop-public-checkout'),id='44444444-4444-4444-8444-444444444444';
const json=(x,s=200)=>new Response(JSON.stringify(x),{status:s});let mails=[],reads=0,service='service';
const order={id,method:'transfer',items:[{id:'arcade',name:'Arcade',size:'S',qty:1,unitPrice:29900}],subtotal:29900,discount:0,shipping:5125,total:35025,name:'Ana',carrier:'Afimex',tracking:'TRK1',expiresAt:new Date().toISOString()};
const fetchMock=async(u,o)=>{
 if(u.endsWith('icmx_live_mail_claim'))return json([{id:'1',event:'shipped',audience:'buyer',from:'a@example.test',to:'b@example.test',replyTo:'a@example.test',order},{id:'2',event:'payment_confirmed',audience:'operations',from:'a@example.test',to:'o@example.test',replyTo:'a@example.test',order}]);
 if(u==='https://api.resend.com/emails'){mails.push(JSON.parse(o.body));return json({id:'x'})}
 if(u.endsWith('icmx_live_mail_finish'))return new Response('');
 if(u.endsWith('icmx_live_shop_order_link')){reads++;assert.equal(o.headers.Authorization,'Bearer '+service);assert.equal(JSON.parse(o.body).p_id,id);return json({id,status:'shipped'})}
 throw Error('red inesperada '+u)};
async function load(file){let handler,src=fs.readFileSync(path.join(dir,file),'utf8');const ctx={fetch:fetchMock,Response,Request,URL,URLSearchParams,TextEncoder,TextDecoder,crypto,btoa,atob,AbortSignal,console,Intl,Uint8Array,setTimeout:f=>setTimeout(f,0),Deno:{env:{get:k=>({SUPABASE_URL:'https://ncsloozpsjhflujpwqoi.supabase.co',SUPABASE_SERVICE_ROLE_KEY:service,SHOP_RESEND_API_KEY:'re_x'})[k]},serve:f=>handler=f}};
 if(file.includes('mail')){ctx.render=(await import(path.join(dir,'shop-live-mail/template.mjs'))).render;src=src.replace(/import \{render\}.*\n/,'')}
 vm.runInNewContext(stripTypeScriptTypes(src),ctx);return handler}
(async()=>{
 const mail=await load('shop-live-mail/index.ts'),shop=await load('shop-live-shipping/index.ts');
 await mail(new Request('https://x.test',{method:'POST'}));assert.equal(mails.length,2);
 const link=/#pedido=([\w.-]+)/.exec(mails[0].text)[1];assert.ok(mails[0].html.includes('#pedido='+link)&&mails[0].html.includes('Ver mi pedido'));
 assert.ok(!mails[1].text.includes('#pedido='),'el aviso interno no lleva enlace del comprador');
 const ask=l=>shop(new Request('https://x.test',{method:'POST',headers:{'x-icmx-order-link':'1'},body:JSON.stringify({link:l})}));
 let r=await ask(link);assert.equal(r.status,200);assert.equal((await r.json()).id,id);
 const other='55555555-5555-4555-8555-555555555555',sig=link.split('.')[1],flip=(sig[0]==='A'?'B':'A')+sig.slice(1);
 for(const bad of [other+'.'+sig,id+'.'+flip,id,id+'.','',null,{},link+'x'])assert.equal((await ask(bad)).status,404,String(bad));
 assert.equal(reads,1,'una firma inválida nunca consulta la base');
 assert.equal((await shop(new Request('https://x.test',{method:'POST',body:JSON.stringify({link,action:'orders'})}))).status,401,'el enlace no abre nada más');
 service='otra';assert.equal((await (await load('shop-live-shipping/index.ts'))(new Request('https://x.test',{method:'POST',headers:{'x-icmx-order-link':'1'},body:JSON.stringify({link})}))).status,404);
 const sql=fs.readFileSync(path.join(dir,'sql/shop_live_order_link.sql'),'utf8');assert.doesNotMatch(sql.replace(/^--.*$/gm,''),/delivery|bank|clabe|album_user_id/i);assert.match(sql,/revoke all .* from public,anon,authenticated/);
 console.log('PASS enlace privado: el correo lo firma, la tienda lo valida, los alterados no pasan y no expone domicilio, contacto ni banco.');
})().catch(e=>{console.error(e);process.exitCode=1});
