/**
 * QA visual del perfil integrado: 12 avatares, sesión simulada, persistencia y
 * protección del álbum. No abre sobres ni realiza llamadas reales a Supabase.
 */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp','.ttf':'font/ttf'};
const server=createServer(async(req,res)=>{
 try {
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  const file=resolve(ROOT,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if(!file.startsWith(ROOT+sep)) throw Error('Invalid location');
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
  res.end(await readFile(file));
 }catch(_){res.writeHead(404);res.end('Not found')}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const TARGET_URL='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const errors=[],unexpectedRemote=[];
const sdk=[
 'function mockUser(){return {id:"qa-profile-test",email:"qa@example.test",user_metadata:{icmx_avatar_id:window.__qaAvatar,icmx_initials:window.__qaIni,icmx_handle:window.__qaHandle}}}',
 'export function createClient(){return {auth:{',
 'onAuthStateChange(){return {data:{subscription:{unsubscribe(){}}}}},',
 'async getSession(){return {data:{session:window.__qaSigned?{user:mockUser()}:null},error:null}},',
 'async getUser(){await new Promise(done=>setTimeout(done,220));return {data:{user:window.__qaSigned?mockUser():null},error:null}},',
 'async updateUser({data}){if(!window.__qaSigned)throw Error("Guest cannot update");if(data.icmx_avatar_id){window.__qaAvatar=data.icmx_avatar_id;sessionStorage.setItem("icmx-qa-avatar",window.__qaAvatar)}if(data.icmx_initials)window.__qaIni=data.icmx_initials;if(data.icmx_handle)window.__qaHandle=data.icmx_handle;return {data:{user:mockUser()},error:null}},',
 'async signOut(){window.__qaSigned=false;return {error:null}}',
 '},from(table){if(table==="player_avatar_rewards")return {select(){return this},eq(){return this},async maybeSingle(){return {data:{owned:window.__qaOwned,seen:[]},error:null}}};if(table!=="player_profiles")throw Error("Unexpected table");return {select(){return this},eq(){return this},async maybeSingle(){return {data:{public_handle:window.__qaHandle,is_public:true},error:null}},async upsert(p){if(p.public_handle==="ocupado")return {error:{code:"23505"}};window.__qaHandle=p.public_handle;return {error:null}}}}}}'
].join('\n');
const syncStub='export function sameProgress(){return true} export async function startCloudSync({onStatus}){onStatus("synced","NUBE AL DÍA · QA SIMULADA");return {check(){},changed(){},requiresServer(){return false},isAccount(){return false},stop(){},canImport(){return false},async enrollGuestIdentity(){return {status:"ready",userId:"qa-guest"}},listConflictArchives(){return []}}}';
async function device(signed){
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await context.addInitScript(value=>{
  window.__qaSigned=value;window.__qaAvatar=sessionStorage.getItem('icmx-qa-avatar')||'jos';window.__qaIni='TST';window.__qaHandle='qa_player';window.__qaOwned=[];
  localStorage.setItem('icmx-guest-handle-v1','qa_guest');
  localStorage.setItem('icmx-album2',JSON.stringify({ini:'TST',have:{abuket_b:3,pizza_e:2},rate:{},seen:1,sv:2,mv:2}));
 },signed);
 await context.route('https://cdn.jsdelivr.net/**',route=>route.fulfill({status:200,contentType:'text/javascript',headers:{'access-control-allow-origin':'*'},body:sdk}));
 await context.route('**/content/cloud-sync.mjs',route=>route.fulfill({status:200,contentType:'text/javascript',body:syncStub}));
 await context.route('**/rest/v1/rpc/icmx_player_leaderboards',route=>route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({pts:[],cards:[],designs:[],duplicates:[],ratings:[]})}));
 await context.route(/https:\/\/.*supabase\.co\/.*/,route=>{
   const url=route.request().url();
   if(url.includes('/rest/v1/rpc/icmx_player_leaderboards'))
    return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({pts:[],cards:[],designs:[],duplicates:[],ratings:[]})});
   if(url.includes('/rest/v1/rpc/icmx_community_aggregates'))return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'[]'});
   if(url.includes('/rest/v1/rpc/icmx_popularity_history'))return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:'null'});
   unexpectedRemote.push(url);return route.abort();
  });
 const page=await context.newPage();
 page.on('pageerror',e=>errors.push(e.message));
 const response=await page.goto(TARGET_URL,{waitUntil:'domcontentloaded'});
 assert.equal(response.status(),200,'QA page must load correctly');
 const avatarProbe=await page.evaluate(()=>{const el=document.getElementById('homePlayerAvatarImage');return {ready:document.documentElement.dataset.icmxAvatarReady||null,inline:el?.getAttribute('style'),computed:el?getComputedStyle(el).visibility:null,selectorMatched:el?.matches('html:not([data-icmx-avatar-ready="true"]) #homePlayerAvatarImage'),headStyle:document.querySelector('head style')?.textContent.slice(0,210)}});
 console.log('QA avatar initial state',JSON.stringify(avatarProbe));
 if(avatarProbe.ready!=='true')
  assert.equal(avatarProbe.computed,'hidden','avatar must stay hidden while identity is loading');
 await page.waitForFunction(()=>document.documentElement.dataset.icmxAvatarReady==='true');
 await page.locator('#homePlayerAvatarImage').waitFor({state:'visible'});
 // El juego siempre abre en su pantalla START; entrar primero como jugador real.
 await page.locator('#title .tstart').click();
 await page.locator('#title.on').waitFor({state:'hidden'});
 // Completar el onboarding vigente, en vez de intentar atravesar el modal.
 if(await page.locator('#onb.on').isVisible()){
  for(let step=0;step<3;step++)await page.locator('#onNext').click();
  await page.locator('#onb').waitFor({state:'hidden'});
 }
 await page.locator('#home .home-player-card').click();
 await page.locator('#profile.on').waitFor();
 return {context,page};
}
const devices=[];
try {
 const guest=await device(false);devices.push(guest);
 assert.equal(await guest.page.locator('#profileAuthGuest').isVisible(),false,'signup section is progressive');
 assert.equal(await guest.page.locator('#profilePlayerName').innerText(),'TST');
 assert.match(await guest.page.locator('#profilePlayerState').innerText(),/Invitado/);
 assert.equal(await guest.page.locator('#profileHandleDisplay').innerText(),'@qa_guest');
 const guestHave=await guest.page.evaluate(()=>JSON.stringify(S.have));
 await guest.page.locator('#profileEditIdentity').click();
 await guest.page.locator('#profileGuestIdentityEdit [name=ini]').fill('NEW');
 await guest.page.locator('#profileGuestIdentityEdit [name=handle]').fill('guest_new');
 await guest.page.locator('#profileGuestIdentityEdit button[type=submit]').click();
 await guest.page.waitForFunction(()=>document.getElementById('profileHandleDisplay').textContent==='@guest_new');
 assert.equal(await guest.page.evaluate(()=>JSON.stringify(S.have)),guestHave);
 await guest.page.locator('#profileBackupOpen').click();
 assert.match(await guest.page.locator('#profileFlow').innerText(),/Recuperar un respaldo/);
 await guest.page.locator('#profileFlow [data-pf-action=profileExport]').click();
 await guest.page.locator('#bkm.on').waitFor();
 await guest.page.locator('#bkX').click();
 await guest.page.locator('#profile .top .vback').click();
 assert.equal(await guest.page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/moneda-128.webp');
 await guest.context.close();

 const signed=await device(true);devices.push(signed);
 assert.equal(await signed.page.locator('#profileAuthSigned').isVisible(),false);
 await signed.page.locator('#profileManage').click();
 assert.equal(await signed.page.locator('#profileAuthSigned').isVisible(),true);
 await signed.page.locator('#profile .top .vback').click();
 await signed.page.locator('#profileEditIdentity').click();
 await signed.page.locator('#profileSignedInitials').fill('NEW');
 await signed.page.locator('#profileSignedHandle').fill('ocupado');
 await signed.page.locator('#profileSignedSave').click();
 await signed.page.waitForFunction(()=>document.getElementById('profileSignedIdentityStatus').textContent.includes('ocupado'));
 await signed.page.locator('#profileSignedHandle').fill('new_player');
 await signed.page.locator('#profileSignedSave').click();
 await signed.page.waitForFunction(()=>document.getElementById('profileHandleDisplay').textContent==='@new_player'&&!document.getElementById('profile').classList.contains('profile-subview'));
 assert.equal(await signed.page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/jos-128.webp','account avatar must replace default before reveal');
 assert.equal(await signed.page.locator('#profileAvatarImage').getAttribute('src'),'assets/avatars/jos-128.webp');
 const original=await signed.page.evaluate(()=>JSON.parse(localStorage.getItem('icmx-album2')).have);
 await signed.page.locator('#profileAvatarButton').click();
 await signed.page.locator('#avatarSelect.on').waitFor();
 assert.equal(await signed.page.locator('#avatarGrid [data-avatar]').count(),12);
 assert.equal(await signed.page.locator('#avatarGrid .is-locked:disabled').count(),8);
 await signed.page.locator('#avatarGrid [data-avatar="pizza"]').click();
 await signed.page.locator('#avatarSave').click();
 await signed.page.locator('#profile.on').waitFor();
 assert.equal(await signed.page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/pizza-128.webp');
 assert.deepEqual(await signed.page.evaluate(()=>JSON.parse(localStorage.getItem('icmx-album2')).have),original,'avatar save must not change cards');
 await signed.page.evaluate(()=>{window.__qaOwned=['token'];document.dispatchEvent(new Event('icmx:avatar-auth'))});
 await signed.page.locator('#profileAvatarNew').waitFor({state:'visible'});
 assert.equal(await signed.page.locator('#profileAvatarNew').innerText(),'1');
 await signed.page.locator('#profile .top .vback').click();
 await signed.page.locator('#homePlayerNew').waitFor({state:'visible'});
 assert.equal(await signed.page.locator('#homePlayerNew').innerText(),'1');
 await signed.page.locator('.home-player-card').click();
 await signed.page.locator('#profileAvatarChange').click();
 await signed.page.waitForFunction(()=>localStorage.getItem('icmx-avatar-viewed-v1:qa-profile-test')?.includes('token'));
 await signed.page.locator('#avatarBack').click();
 assert.equal(await signed.page.locator('#profileAvatarNew').isVisible(),false);
 await signed.page.reload({waitUntil:'domcontentloaded'});
 await signed.page.waitForFunction(()=>document.documentElement.dataset.icmxAvatarReady==='true');
 assert.equal(await signed.page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/pizza-128.webp','account avatar survives page reload');
 if(unexpectedRemote.length)console.error('Unexpected remote QA calls',JSON.stringify(unexpectedRemote));
 assert.equal(unexpectedRemote.length,0,'no real Supabase requests');
 assert.deepEqual(errors,[],'no browser script errors');
 console.log('✓ Mi perfil integrado: invitado, cuenta, 12 avatares, guardado y álbum intacto sin conectar al servidor');
}finally {
 await Promise.allSettled(devices.map(d=>d.context.close()));
 await browser.close();
 await new Promise(ok=>server.close(ok));
}
