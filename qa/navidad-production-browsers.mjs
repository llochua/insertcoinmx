/**
 * QA en Chromium real: dos contextos aislados, dos localStorage distintos
 * y una nube falsa compartida. Ejecuta el index.html VERDADERO y su módulo.
 * NO contacta Supabase real, no usa correos/cuentas reales, no escribe DB.
 *
 * node qa/sync-two-browsers.mjs
 * Requiere playwright@1.56.1 y Chromium instalado en el runner de CI.
 */
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {dirname,resolve,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const USER='qa-sync-user-01',OTHER='qa-sync-user-02';
const clone=x=>JSON.parse(JSON.stringify(x));
const baseState=()=>({
 have:{abuket_b:2},rate:{},ini:'',seen:0,last:'',extra:0,test:0,champ:'',
 sv:2,mv:2,rev:1,fg:1,pk:['qaoriginal12'],welcomeLeft:4,
 freeDay:'',freeUsed:0,freeCycle:Math.floor(Date.now()/(6*60*60*1000))
});
const snapshot=data=>({app:'insertcoinmx-album',format:2,
 exportedAt:'2026-11-19T00:00:00.000Z',data:clone(data)});
const cloud=new Map([[USER,{user_id:USER,game_format:2,
 revision:1,state:snapshot(baseState())}]]);
const issued=new Map();
const exchanges=new Map();
const season=new Map(),seasonRequests=new Map();
let seasonNow=Date.parse('2026-12-02T12:00:00-06:00');let eventActive=true,loseReply=false;
const seasonState=uid=>season.get(uid)||{active:eventActive,have:{},next:0,extra:0,revision:0,serverNow:seasonNow};
const json=(res,value,status=200)=>{
 res.writeHead(status,{'content-type':'application/json','access-control-allow-origin':'*'});
 res.end(JSON.stringify(value));
};
const TYPES={'.html':'text/html','.mjs':'text/javascript','.js':'text/javascript',
 '.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg',
 '.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  const uri=new URL(req.url,'http://localhost');
  if(uri.pathname==='/__qa__/navidad'){
   let body='';for await(const chunk of req)body+=chunk;
   const {uid,args,action}=JSON.parse(body);
   if(!uid)return json(res,{data:null,error:{message:'unauthorized'}},401);
   const state=clone(seasonState(uid));state.active=eventActive;state.serverNow=seasonNow;
   if(action==='read')return json(res,{data:state,error:null});
   const key=uid+':'+args.p_request_id;
   if(seasonRequests.has(key)){const previous=seasonRequests.get(key);return json(res,{data:{status:'duplicate',...(Array.isArray(previous)?{cards:previous,new_cards:previous}:{}),state},error:null})}
   if(!eventActive)return json(res,{data:{status:'inactive',state},error:null});
   if(state.revision!==args.p_expected_revision)return json(res,{data:{status:'conflict',state},error:null});
   if(args.p_action==='trade'){
    const duplicates=Object.values(state.have).reduce((n,x)=>n+Math.max(0,x-1),0);
    if(duplicates<15)return json(res,{data:{status:'not_enough_duplicates',state},error:null});
    let left=15;
    for(const k of Object.keys(state.have).sort()){const taken=Math.min(left,state.have[k]-1);state.have[k]-=taken;left-=taken;if(!left)break;}
    state.extra++;state.revision++;season.set(uid,state);seasonRequests.set(key,{trade:true});
    return json(res,{data:{status:'exchanged',state},error:null});
   }
   if(state.next>seasonNow&&!state.extra)return json(res,{data:{status:'no_packs',state},error:null});
   const cards=['nggameover_b','nghyrule_e','ngnavidadgamer_l'];
   for(const k of cards)state.have[k]=(state.have[k]||0)+1;
   state.next=seasonNow+21600000;state.revision++;season.set(uid,state);seasonRequests.set(key,cards);
   if(loseReply){loseReply=false;return json(res,{error:'lost response'},503)}
   return json(res,{data:{status:'issued',cards,new_cards:cards,state},error:null});
  }
  if(uri.pathname==='/__qa__/snapshot'){
   const row=cloud.get(uri.searchParams.get('uid'))??null;
   return json(res,{data:row?clone(row):null,error:null});
  }
  if(uri.pathname==='/__qa__/initialize'){
   let body='';
   for await(const chunk of req)body+=chunk;
   const {uid}=JSON.parse(body);
   if(!uid)return json(res,{data:null,error:{message:'No session'}},401);
   let row=cloud.get(uid);
   let status='existing';
   if(!row){
    status='created';
    const state=snapshot({
     have:{},rate:{},ini:'',seen:0,last:'',extra:0,test:0,champ:'',
     sv:2,mv:2,rev:0,fg:0,pk:[],welcomeLeft:5,
     freeDay:'',freeUsed:0,freeCycle:0
    });
    row={user_id:uid,game_format:2,revision:1,state};
    cloud.set(uid,row);
   }
   return json(res,{data:{status,state:clone(row.state),revision:row.revision},error:null});
  }
  if(uri.pathname==='/__qa__/import'){
   let body='';for await(const chunk of req)body+=chunk;
   const {uid,args}=JSON.parse(body);
   const old=cloud.get(uid);
   if(old)return json(res,{data:{status:'conflict',state:clone(old.state),revision:old.revision},error:null});
   const state=clone(args.p_state);
   cloud.set(uid,{user_id:uid,game_format:2,revision:1,state});
   return json(res,{data:{status:'imported',state,revision:1},error:null});
  }
  if(uri.pathname==='/__qa__/exchange'){
   let body='';
   for await(const chunk of req)body+=chunk;
   const {uid,args}=JSON.parse(body);
   const row=cloud.get(uid),id=uid+':'+args.p_request_id;
   if(!row)return json(res,{data:{status:'no_snapshot'},error:null});
   if(exchanges.has(id))return json(res,{data:{status:'duplicate',
    revision:row.revision,state:clone(row.state)},error:null});
   if(row.revision!==args.p_expected_revision)
    return json(res,{data:{status:'conflict',revision:row.revision},error:null});
   let need=5;
   for(const k of Object.keys(row.state.data.have).sort()){
    const n=row.state.data.have[k],taken=Math.min(need,Math.max(0,n-1));
    need-=taken;
   }
   if(need>0)return json(res,{data:{status:'not_enough_duplicates',revision:row.revision},error:null});
   need=5;
   for(const k of Object.keys(row.state.data.have).sort()){
    const n=row.state.data.have[k],taken=Math.min(need,Math.max(0,n-1));
    row.state.data.have[k]=n-taken;need-=taken;
    if(need===0)break;
   }
   row.state.data.extra=(row.state.data.extra||0)+1;
   row.revision++;exchanges.set(id,row.revision);
   return json(res,{data:{status:'exchanged',revision:row.revision,
    state:clone(row.state)},error:null});
  }
  if(uri.pathname==='/__qa__/pack'){
   let body='';
   for await(const chunk of req)body+=chunk;
   const {uid,args}=JSON.parse(body);
   const row=cloud.get(uid);
   if(!row)return json(res,{data:{status:'no_snapshot'},error:null});
   const key=uid+':'+args.p_request_id;
   const prior=issued.get(key);
   if(prior){
    return json(res,{data:{...clone(prior),status:'duplicate',
     revision:row.revision,state:clone(row.state)},error:null});
   }
   if(row.revision!==args.p_expected_revision)
    return json(res,{data:{status:'conflict',revision:row.revision},error:null});
   const d=row.state.data;
   if(d.welcomeLeft<=0)return json(res,{data:{status:'no_packs',revision:row.revision},error:null});
   const cards=['abuket_b','arcade_b','artemis_b','abuket_e','abuket_f'];
   for(const k of cards)d.have[k]=(d.have[k]||0)+1;
   const packId='qa'+String(issued.size).padStart(8,'0');
   d.pk.push(packId);d.fg=1;d.welcomeLeft--;d.last='2026-11-19';
   row.revision++;
   const result={status:'issued',pack_id:packId,kind:'welcome',
    cards,revision:row.revision,state:clone(row.state)};
   issued.set(key,result);
   return json(res,{data:result,error:null});
  }
  if(uri.pathname==='/__qa__/sync'){
   let body='';
   for await(const chunk of req)body+=chunk;
   const {uid,args}=JSON.parse(body);
   const row=cloud.get(uid);
   if(!row||row.revision!==args.p_expected_revision)
    return json(res,{data:{status:'conflict',revision:row?.revision??null},error:null});
   row.revision++;
   row.state=clone(args.p_state);
   return json(res,{data:{status:'updated',revision:row.revision},error:null});
  }
  const decoded=decodeURIComponent(uri.pathname);
  const file=resolve(ROOT,'.'+decoded);
  if(file!==ROOT&&!file.startsWith(ROOT+sep))return json(res,{error:'Invalid path'},403);
  const content=await readFile(file);
  res.writeHead(200,{'content-type':TYPES[extname(file)]||'application/octet-stream'});
  res.end(content);
 }catch(e){res.writeHead(404);res.end('Not found')}
});
const SDK_STUB=String.raw`
export function createClient(){
 const uid=()=>localStorage.getItem('icmx-qa-user');
 const identity=()=>({icmx_initials:'QAT',icmx_handle:uid().replaceAll('-','_')});
 const player=()=>uid()?{id:uid(),email:'qa@example.invalid',user_metadata:identity()}:null;
 const offline=()=>window.__qaCloudOffline===true;
 const fetchJSON=async(url,opts)=>{
  if(offline())throw Error('offline');
  const res=await fetch(url,opts);
  if(!res.ok)throw Error('mock server');
  return res.json();
 };
 return {
  auth:{
   async getUser(){return {data:{user:player()},error:null}},
   async getSession(){return {data:{session:uid()?{user:player()}:null},error:null}},
   onAuthStateChange(callback){
    Promise.resolve().then(()=>callback('INITIAL_SESSION',uid()?{user:player()}:null));
    return {data:{subscription:{unsubscribe(){}}}};
   }
  },
  from(table){
   if(table==='player_profiles')return {select(){return this},eq(){return this},async maybeSingle(){return {data:{public_handle:identity().icmx_handle,is_public:true},error:null}}};
   if(table!=='player_snapshots')throw Error('Unexpected table');
   return {
    select(){return this},
    eq(field,value){if(field!=='user_id')throw Error('Unexpected filter');this.id=value;return this},
    async maybeSingle(){return fetchJSON('/__qa__/snapshot?uid='+encodeURIComponent(this.id))}
   };
  },
  rpc(name,args){
   if(name==='icmx_navidad_state'||name==='icmx_navidad_action')return fetchJSON('/__qa__/navidad',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({uid:uid(),args,action:name==='icmx_navidad_state'?'read':'mutate'})});
   if(!['sync_player_snapshot','issue_player_pack','exchange_duplicate_cards','ensure_player_snapshot','import_guest_collection'].includes(name))throw Error('Unexpected RPC');
   return fetchJSON(name==='ensure_player_snapshot'?'/__qa__/initialize':name==='issue_player_pack'?'/__qa__/pack':name==='exchange_duplicate_cards'?'/__qa__/exchange':name==='import_guest_collection'?'/__qa__/import':'/__qa__/sync',{method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({uid:uid(),args})});
  }
 };
}
`;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(predicate,message,ms=12000){
 const start=Date.now();
 while(Date.now()-start<ms){
  if(await predicate())return;
  await delay(80);
 }
 throw Error('Timeout: '+message);
}
const count=state=>Object.values(state.have).reduce((n,v)=>n+v,0);

async function run(){
 const listener=await new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve(server.address())));
 const origin='http://127.0.0.1:'+listener.port;
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const contexts=[];
 async function device(user,initial){
  const context=await browser.newContext({reducedMotion:'reduce',viewport:{width:390,height:844}});
  contexts.push(context);
  await context.addInitScript(({user,initial})=>{
   localStorage.setItem('icmx-qa-user',user);
   if(initial)localStorage.setItem('icmx-album2',JSON.stringify(initial));
  },{user,initial});
  await context.route('**/*',route=>{
   const url=route.request().url();
   if(url==='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm')
    return route.fallback();
   
   if(url.startsWith(origin+'/'))return route.continue();
   return route.abort();
  });
  await context.route('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.95.3/+esm',
   route=>route.fulfill({status:200,contentType:'text/javascript',
    headers:{'access-control-allow-origin':'*'},body:SDK_STUB}));
  const page=await context.newPage();
  const exceptions=[];
  page.on('pageerror',error=>exceptions.push(error.message));
  await page.clock.setFixedTime(new Date(seasonNow));
  await page.goto(origin+'/index.html',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('#cloudState',{state:'attached'});
  await until(async()=>{
   const status=await page.locator('#cloudState').getAttribute('data-sync');
   return ['synced','empty','pending','conflict','offline','guest'].includes(status);
  },'estado inicial de sincronización');
  return {page,exceptions,context};
 }
 const read=async page=>page.evaluate(()=>JSON.parse(localStorage.getItem('icmx-album2')));
 const check=async page=>page.evaluate(()=>cloudSync.check());
 try{
  const A=await device(USER,baseState()),B=await device(USER,baseState()),C=await device(OTHER,null);
  for(const d of [A,B,C]){
   await d.page.waitForFunction(()=>typeof ngCollection!=='undefined'&&!!ngCollection&&!!cloudSync?.navidadIdentity?.());
   await d.page.waitForFunction(()=>!!globalThis.icmxAccountIdentity?.handle&&!needsEntryAccess());
   await d.page.evaluate(()=>ngRefresh(true));
   await d.page.waitForFunction(()=>!!ngRemote&&ngRemote.uid===cloudSync.navidadIdentity());
  }
  for(const path of ['c2/F_navidadgamer.webp','cs2/F_navidadgamer.webp','fa/navidadgamer.webp','audio/8-bit-christmas-swing.mp3','qa/design-system/legendary/navidadgamer.webp'])assert.ok((await A.page.request.get(origin+'/'+path)).ok(),path);
  // Verify complete seasonal pool, artwork and release isolation before opening anything.
  const manifest=await A.page.evaluate(()=>({
   designs:NG_DESIGNS.length,keys:Object.keys(NG_CARDS),regular:Object.values(NG_CARDS).filter(c=>c.v!=='l').length,
   legendary:Object.values(NG_CARDS).filter(c=>c.v==='l').map(c=>c.k),
   assets:Object.values(NG_CARDS).flatMap(c=>c.original==='navidadgamer'&&c.v!=='l'?[ngImage(c),'cs2/'+(c.v==='f'?'F_navidadgamer':c.v==='b'?'navidadgamer':'navidadgamer_'+c.v)+'.webp']:[ngArt(c)]),
   original:player1.levels.reduce((n,l)=>n+l.designs.length,0),
   music:MUSIC_FILES.event
  }));
  assert.equal(manifest.designs,6);
  assert.equal(manifest.keys.length,25);
  assert.equal(manifest.regular,24);
  assert.deepEqual(manifest.legendary,['ngnavidadgamer_l']);
  assert.equal(manifest.original,50);
  assert.equal(manifest.music,'audio/8-bit-christmas-swing.mp3');
  for(const path of [...new Set([...manifest.assets,manifest.music,'assets/eventos/navidad-gamer/banner.webp','assets/eventos/navidad-gamer/menu.webp','assets/eventos/navidad-gamer/popup.webp','assets/eventos/navidad-gamer/sobre.webp','assets/eventos/navidad-gamer/sobre-mask.png'])]){
   const response=await A.page.request.get(origin+'/'+path);assert.ok(response.ok()&&(await response.body()).length>0,'Missing event resource: '+path);
  }
    // A real active event must not cover the entry/onboarding.
  await A.page.evaluate(()=>{$('title').classList.remove('on');onStarted=false;ngDailyPopup()});
  assert.equal(await A.page.locator('#ngPopup[open]').count(),0);
  await A.page.evaluate(()=>{onStarted=true;onMode='entry';onI=0;showOn();ngDailyPopup()});
  assert.equal(await A.page.locator('#ngPopup[open]').count(),0);
  await A.page.evaluate(()=>{$('onb').classList.remove('on');onMode='consult'});
  // Open the actual native dialog and validate responsive geometry at mobile and desktop sizes.
  for(const [width,height] of [[320,568],[390,844],[844,390],[1366,768],[1920,1080]]){
   await A.page.setViewportSize({width,height});
   await A.page.evaluate(()=>{const p=$('ngPopup');if(p.open)p.close();p.showModal()});
   await A.page.locator('#ngPopup .ng-art img').evaluate(img=>img.decode());
   const g=await A.page.locator('#ngPopup').evaluate(p=>{
    const r=p.getBoundingClientRect(),im=p.querySelector('img'),i=im.getBoundingClientRect(),x=p.querySelector('.ng-close').getBoundingClientRect();
    return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height,scrollHeight:p.scrollHeight,clientHeight:p.clientHeight,scrollWidth:p.scrollWidth,clientWidth:p.clientWidth,image:{left:i.left,right:i.right,top:i.top,bottom:i.bottom,width:i.width,height:i.height,naturalWidth:im.naturalWidth,naturalHeight:im.naturalHeight},close:{left:x.left,right:x.right,top:x.top,bottom:x.bottom,width:x.width,height:x.height}};
   });
   assert.ok(Math.abs((g.left+g.right)/2-width/2)<=2,'Horizontal centering '+width+' '+JSON.stringify(g));
   assert.ok(Math.abs((g.top+g.bottom)/2-height/2)<=2,'Vertical centering '+height);
   assert.ok(g.left>=15&&g.right<=width-15&&g.top>=15&&g.bottom<=height-15,'Dialog outside viewport');
   assert.ok(g.scrollHeight<=g.clientHeight+1&&g.scrollWidth<=g.clientWidth+1,'Unexpected popup scroll');
   assert.ok(g.image.width<=440&&g.image.left>=g.left-1&&g.image.right<=g.right+1&&g.image.top>=g.top-1&&g.image.bottom<=g.bottom+1,'Image clipped or oversized');
   assert.ok(Math.abs(g.image.width/g.image.height-g.image.naturalWidth/g.image.naturalHeight)<.015,'Image distorted');
   assert.ok(g.close.width>=44&&g.close.height>=44&&g.close.left>=g.left&&g.close.right<=g.right&&g.close.top>=g.top&&g.close.bottom<=g.bottom,'Close inaccessible');
   await A.page.locator('#ngPopupClose').click();assert.equal(await A.page.locator('#ngPopup[open]').count(),0);
  }
  await A.page.setViewportSize({width:390,height:844});
  // Regression: unchanged polls must preserve the actual album DOM, not just its HTML.
  for(const d of [A,B,C]){
   await d.page.evaluate(()=>{if($('ngPopup').open)$('ngPopup').close();$('title').classList.remove('on');go('album')});
   assert.equal(await d.page.evaluate(()=>cur),'album','Authenticated fixture could not enter album');
   await d.page.waitForFunction(()=>!ngFetching&&$('grid').children.length>0);
   const stable=await d.page.evaluate(async()=>{
    await ngRefresh(true);
    const grid=$('grid'),first=grid.firstElementChild,key=albumSeasonRenderKey;
    for(let i=0;i<3;i++)await ngRefresh(true);
    return grid.firstElementChild===first&&albumSeasonRenderKey===key;
   });
   assert.equal(stable,true,'Unchanged event polls replaced album nodes');
  }
  console.log('PASS: identical seasonal polls preserve album DOM across three sessions.');
  // All thumbnail assets must exist before deployment, including Legendary frame.
  for(const path of [
    ...manifest.assets.filter(p=>p.includes('/arte/')).map(p=>p.replace('/arte/','/thumb/')),
    'qa/design-system/legendary/thumb/navidadgamer.webp','qa/design-system/legendary/thumb/frame.webp'
  ])assert.ok((await A.page.request.get(origin+'/'+path)).ok(),'Missing thumbnail: '+path);
  // Incremental album: simulated local inventory only, never saved or sent to cloud.
  const incremental=await B.page.evaluate(()=>{
   const grid=$('grid'),get=id=>grid.querySelector('[data-album-key="'+id+'"]');
   const prior=S.have,original=get('abuket'),locked=get('arcade'),other=get('asteroids');
   const order=()=>[...grid.children].map(n=>n.dataset.albumKey);
   const initialOrder=order().join(',');
   try{
    S.have={...prior,abuket_b:(prior.abuket_b||0)+1};
    renderAlbum();
    const duplicate=get('abuket');
    const duplicateOnly=duplicate!==original&&get('arcade')===locked&&get('asteroids')===other&&order().join(',')===initialOrder;
    renderAlbum();
    const unchanged=get('abuket')===duplicate;
    S.have={...S.have,arcade_b:1};renderAlbum();
    const discovery=get('arcade')!==locked&&get('arcade').classList.contains('own')&&get('abuket')===duplicate&&get('asteroids')===other;
    const preserved=get('abuket');
    S.have={...S.have,...Object.fromEntries(player1.levels[0].designs.map(id=>[id+'_b',id==='abuket'?S.have.abuket_b:1]))};
    renderAlbum();
    const expanded=get('blowme')?.classList.contains('lock')&&get('abuket')===preserved;
    const unique=new Set(order()).size===order().length;
    return {duplicateOnly,unchanged,discovery,expanded,unique};
   }finally{S.have=prior;renderAlbum()}
  });
  assert.deepEqual(incremental,{duplicateOnly:true,unchanged:true,discovery:true,expanded:true,unique:true});
  await B.page.evaluate(()=>{window.__qaStableOriginal=$('grid').querySelector('[data-album-key="abuket"]');window.__qaLockedEvent=$('grid').querySelector('[data-album-key="nggameover"]')});
  console.log('PASS: duplicate, discovery and expansion update only changed album nodes.');
  // Public catalog is ready without a separate HTTP request.
  const canonical=JSON.parse(await readFile(resolve(ROOT,'cartas/colecciones/navidad-gamer/coleccion.json'),'utf8'));
  assert.deepEqual(await B.page.evaluate(()=>NG_MANIFEST),canonical);
  // A session becoming ready must bypass an earlier poll's 15-second throttle.
  const fastIdentity=await B.page.evaluate(async()=>{
   if(ngFetching)return false;
   const oldUid=ngLastFetchUid,oldTime=ngLastFetch,prior=ngRemote;
   try{
    ngLastFetch=Date.now();ngLastFetchUid=null;ngRemote=null;
    await ngRefresh(false);
    return ngRemote?.uid===cloudSync.navidadIdentity();
   }finally{ngLastFetchUid=oldUid;ngLastFetch=oldTime;if(!ngRemote)ngRemote=prior}
  });
  assert.equal(fastIdentity,true,'Ready identity was throttled before first event fetch');
  // Going out and back preserves existing header and grid DOM.
  const revisit=await B.page.evaluate(()=>{
   const first=$('grid').firstElementChild,header=$('player1Panel').firstElementChild,tab=$('pTabs').firstElementChild;
   go('home');go('album');
   return first===$('grid').firstElementChild&&header===$('player1Panel').firstElementChild&&tab===$('pTabs').firstElementChild;
  });
  assert.equal(revisit,true,'Revisiting unchanged album replaced nodes');
  console.log('PASS: embedded manifest, immediate first identity fetch and unchanged album revisit.');
  // Count actual browser requests to the isolated cloud, including snapshots and event state.
  await B.page.waitForFunction(()=>!ngFetching);
  await delay(1800);
  const passiveRequests=[];
  const watch=req=>{if(req.url().startsWith(origin+'/__qa__/'))passiveRequests.push(req.url())};
  B.page.on('request',watch);
  try{
   await B.page.evaluate(()=>{go('home');go('album');openFicha('abuket');closeFicha();go('profile');go('album')});
   // The browser fixture uses fixed Date.now: advance it past the old polling throttle.
   await B.page.clock.setFixedTime(new Date(seasonNow+31000));
   await B.page.waitForTimeout(16000);
   assert.deepEqual(passiveRequests,[],'Passive album navigation and idle interval must not query cloud');
  }finally{B.page.off('request',watch);await B.page.clock.setFixedTime(new Date(seasonNow))}
  console.log('PASS: actual Chromium requests during passive navigation and idle: zero.');
  const original=clone(cloud.get(USER));
  await A.page.evaluate(()=>{if($('ngPopup').open)$('ngPopup').close();$('title').classList.remove('on');go('event')});
  await A.page.waitForFunction(()=>ngReady()&&$('pack').classList.contains('on'));
  assert.equal(await A.page.locator('#pack [data-pack-variant="navidad"]').count(),1);
  assert.equal(await A.page.locator('#pack').getAttribute('data-pack-scene'),'navidad');
  assert.match(await A.page.locator('#pk .pkshine').evaluate(e=>getComputedStyle(e).maskImage),/sobre-mask\.png/);
  const snapshotBefore=await A.page.evaluate(()=>JSON.stringify(S.have));
  // Lose the first response after the server has already delivered the cards.
  loseReply=true;
  await A.page.evaluate(()=>openPack());
  await until(()=>season.get(USER)?.revision===1,'event issuance');
  await A.page.waitForFunction(()=>!serverPackBusy&&!opening);
  assert.equal(seasonRequests.size,1);
  // Replay with the same persisted ID, not a second pack.
  await A.page.evaluate(()=>ngRefresh(true));
  await A.page.waitForFunction(()=>ngRead().revision===1&&ngReady());
  await A.page.locator('#openBtn').click();
  await A.page.locator('#disc.on #dcNext').click();
  await A.page.locator('#dcReveal').click();await A.page.locator('#disc.on #dcNext').click();
  await A.page.locator('#disc.lg-reveal.cov #dcReveal').waitFor();
  await A.page.locator('#dcReveal').click();
  await A.page.locator('#disc .lg-data').waitFor();
  assert.match(await A.page.locator('#disc .lg-copy').innerText(),/SECRETO DESCUBIERTO/);
  assert.equal(seasonRequests.size,1);
  await A.page.locator('#dcNext').click();await A.page.locator('#sum.on').waitFor();
  assert.ok(await A.page.locator('#sShare').isVisible());
  assert.match(await A.page.locator('#sum .ng-pack-score').innerText(),/285 PTS/);
  await A.page.evaluate(()=>go('album'));
  await B.page.evaluate(()=>ngRefresh(true));await B.page.waitForFunction(()=>ngTotal()===3);
  assert.equal(await B.page.locator('#grid [data-d="nggameover"]').count(),1,'New inventory did not update the album');
  assert.equal(await B.page.locator('#grid [data-d="nghyrule"]').count(),1,'New Holo did not update the album');
  assert.equal(await B.page.evaluate(()=>window.__qaStableOriginal===$('grid').querySelector('[data-album-key="abuket"]')&&window.__qaLockedEvent!==$('grid').querySelector('[data-album-key="nggameover"]')),true,'Remote event update replaced an unrelated original card');
  const stableAfter=await B.page.evaluate(async()=>{
   const node=$('grid').querySelector('[data-d="nggameover"]');
   await ngRefresh(true);
   return !!node&&node===$('grid').querySelector('[data-d="nggameover"]');
  });
  assert.equal(stableAfter,true,'Poll replaced newly acquired card despite no inventory change');
  await C.page.evaluate(()=>ngRefresh(true));assert.equal(await C.page.evaluate(()=>ngTotal()),0);
  assert.equal(await A.page.evaluate(()=>JSON.stringify(S.have)),snapshotBefore);
  assert.deepEqual(cloud.get(USER).state.data.have,original.state.data.have);
  assert.equal(await A.page.evaluate(()=>ngPoints()),285);
  assert.equal(await A.page.locator('#grid [data-d="navidadgamer"]').count(),1);
  assert.equal(await A.page.locator('#aCount').innerText(),await A.page.evaluate(()=>albumUniqueTotal()+' cartas'));
  // Preserve seasonal animations in normal motion mode; zoom still uses original artwork.
  await B.page.emulateMedia({reducedMotion:'no-preference'});
  await B.page.locator('#grid [data-d="nggameover"]').scrollIntoViewIfNeeded();
  const thumb=B.page.locator('#grid [data-d="nggameover"] .icmx-cc-arte');
  await thumb.waitFor();
  assert.match(await thumb.getAttribute('src'),/\/thumb\/gameover_b\.webp$/);
  assert.ok(await thumb.evaluate(async img=>{await img.decode();return img.naturalWidth<=480&&img.naturalHeight<=720}));
  assert.ok(await thumb.evaluate(img=>img.closest('.icmx-cc').getAnimations({subtree:true}).some(a=>a.playState==='running')),'Seasonal thumbnail animation missing');
  await B.page.evaluate(()=>openFicha('nggameover'));
  await B.page.locator('#fVers .icmx-cc-arte').waitFor();
  assert.match(await B.page.locator('#fVers .icmx-cc-arte').getAttribute('src'),/\/thumb\/gameover_b\.webp$/);
  await B.page.evaluate(()=>openCard('nggameover_b'));
  const full=B.page.locator('#zFx .icmx-cc-arte');
  await full.waitFor();
  assert.match(await full.getAttribute('src'),/\/arte\/gameover_b\.webp$/);
  await full.evaluate(img=>img.decode());
  await B.page.evaluate(()=>{$('zoom').close();closeFicha()});
  await B.page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await thumb.evaluate(img=>img.closest('.icmx-cc').getAnimations({subtree:true}).filter(a=>a.playState==='running').length),0,'Reduced motion preference ignored');
  assert.equal(await A.page.evaluate(()=>ngReady()),false);
  await A.page.evaluate(()=>go('event'));
  assert.ok(await A.page.locator('#openBtn').isDisabled());
  await A.page.locator('#packPrev').click();assert.equal(await A.page.evaluate(()=>ngPack),false);
  // Separate fixture account: trade exactly 15 duplicates, keep the unique card and award one extra pack.
  // The isolated account may have no ordinary snapshot yet. Preserve that absence as well as any cards.
  const cBefore=clone(cloud.get(OTHER)?.state.data.have??null);
  season.set(OTHER,{...seasonState(OTHER),have:{nggameover_b:16},next:seasonNow+21600000,revision:1});
  await C.page.evaluate(()=>ngRefresh(true));
  await C.page.evaluate(()=>{if($('ngPopup').open)$('ngPopup').close();$('title').classList.remove('on');go('event')});
  await C.page.waitForFunction(()=>ngDups()===15);
  await C.page.locator('#packTrade').click();
  await C.page.waitForFunction(()=>!serverPackBusy&&ngRead().extra===1);
  assert.deepEqual(seasonState(OTHER).have,{nggameover_b:1});
  assert.equal(seasonState(OTHER).extra,1);
  assert.equal(await C.page.evaluate(()=>ngReady()),true);
  assert.deepEqual(cloud.get(OTHER)?.state.data.have??null,cBefore);
  assert.equal(await A.page.evaluate(()=>ngTotal()),3,'Trade must not affect another account');
  console.log('PASS: seasonal trade consumes 15 duplicates, preserves unique card and ordinary collection.');
  eventActive=false;seasonNow=Date.parse('2027-01-02T00:00:00-06:00');
  await B.page.clock.setFixedTime(new Date(seasonNow));
  await B.page.evaluate(()=>{ngRemote=null;ngLastFetch=0;go('album')});
  // Read remains possible after closure, but issuance is rejected by server.
  const closed=await B.page.evaluate(()=>cloudSync.navidadAction('open',0));
  assert.equal(closed.status,'inactive');
  await B.page.evaluate(r=>{ngAccept(r);go('album')},closed);
  assert.equal(await B.page.evaluate(()=>ngTotal()),3);
  assert.equal(await B.page.evaluate(()=>ngSeasonActive()),false);
  assert.equal(await B.page.locator('#grid [data-d="navidadgamer"]').count(),1);
  assert.ok([A,B,C].every(d=>!d.exceptions.length),JSON.stringify([A,B,C].flatMap(d=>d.exceptions)));
  console.log('PASS: cuenta A/B, cuenta C aislada, reintento idempotente, cuotas independientes, Legendary, persistencia tras cierre.');
 }finally{await browser.close();await Promise.all(contexts.map(c=>c.close().catch(()=>{})));server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1;server.close()});
