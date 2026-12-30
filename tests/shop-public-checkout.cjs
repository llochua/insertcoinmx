'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.join(__dirname,'..'),shop=fs.readFileSync(path.join(root,'tienda/index.html'),'utf8'),index=fs.readFileSync(path.join(root,'index.html'),'utf8');
const block=shop.slice(shop.indexOf(' const shopGuestStorage='),shop.indexOf('\n const error=(message',shop.indexOf(' const shopGuestStorage='))).replace(/await import\('https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.95\.3\/\+esm'\)/,'mockSdk').replace(/await \(await import\([^)]*\)\)\.requestCaptcha\(cfg.guestCaptchaSiteKey\)/,'mockCaptcha()');
assert.ok(block.includes('const sdk=mockSdk'));
function create({album=null,origin=true,preview=false,guest=null,failRefresh=false}={}){
 const map=new Map(),key='icmx.shop.guest.auth.v1',uid='shop-guest-uid';if(guest)map.set(key,JSON.stringify(guest));let created=0,refreshes=0,locks=0;
 const valid=(s,old)=>s&&(old||s.expires_at>Date.now()/1000+30);
 const storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,String(v))};
 const session={user:{id:uid,is_anonymous:true},access_token:'guest-token',refresh_token:'refresh',expires_at:Date.now()/1000+3600};
 const mockSdk={createClient:(url,k,{auth})=>({auth:{signInAnonymously:async()=>{created++;storage.setItem(auth.storageKey,JSON.stringify(session));return {data:{user:session.user}}},refreshSession:async()=>{refreshes++;if(failRefresh)return {error:Error('lost')};storage.setItem(auth.storageKey,JSON.stringify(session));return {data:{session}}}}})};
 const context={cfg:{albumUrl:'test',albumKey:'test'},albumOrigin:origin,privatePreview:preview,localStorage:storage,albumSession:(old=false)=>valid(album,old)?album:null,ensureAlbumSession:async()=>!!valid(album,false),mockSdk,mockCaptcha:()=>undefined,error:(m,c)=>Object.assign(Error(m),{code:c}),navigator:{locks:{request:async(k,fn)=>{locks++;return fn()}}},Date,Number,JSON};
 vm.createContext(context);vm.runInContext(block+';globalThis.test={ensureCheckoutSession,checkoutSession,checkoutAuth}',context);
 return {t:context.test,storage,key,stats:()=>({created,refreshes,locks}),session};
}
(async()=>{
 let x=create();assert.equal(await x.t.ensureCheckoutSession(),false);assert.equal(x.stats().created,0,'history/catalog do not create guest');
 const got=await Promise.all([x.t.ensureCheckoutSession(true),x.t.ensureCheckoutSession(true)]);assert.deepEqual(got,[true,true]);assert.equal(x.stats().created,1,'concurrent checkout creates once');assert.equal(x.t.checkoutSession().user.id,'shop-guest-uid');assert.equal((await x.t.checkoutAuth()).token,'guest-token');
 let y=create({guest:JSON.parse(x.storage.getItem(x.key))});assert.equal(await y.t.ensureCheckoutSession(),true);assert.equal(y.stats().created,0,'existing guest reused');
 y=create({guest:{...x.session,expires_at:1}});assert.equal(await y.t.ensureCheckoutSession(),true);assert.equal(y.stats().refreshes,1);
 y=create({guest:{...x.session,expires_at:1},failRefresh:true});await assert.rejects(y.t.ensureCheckoutSession(true));assert.equal(y.stats().created,0,'lost session never replaced');
 const registered={user:{id:'registered',email:'test@example.test'},access_token:'registered-token',expires_at:Date.now()/1000+3600};y=create({album:registered,guest:x.session});assert.equal((await y.t.checkoutAuth()).token,'registered-token');assert.equal(y.stats().created,0);
 y=create({origin:false});assert.equal(await y.t.ensureCheckoutSession(true),false);y=create({preview:true});assert.equal(await y.t.ensureCheckoutSession(true),false);
 assert.match(shop,/ensureCheckoutSession\(asGuest\)\)\{renderCheckoutChoice/);
 assert.match(shop,/const who=await ShopStore.ensureAlbumSession\(\)/);
 assert.match(index,/id="titleShopLink"/);assert.match(index,/id!=='home'&&!ON_PREVIEW&&needsEntryAccess\(\)/);
 console.log('PASS: public guest session, one-time creation, expiry/refresh, lost-session protection, separate album session, no auto BONUS, origin guards and unchanged album identify gate.');
})().catch(e=>{console.error(e);process.exitCode=1});
