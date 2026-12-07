/**
 * UI Lab visual QA in real Chromium mobile browsers.
 * No credentials; no remote Supabase requests; local-only laboratory.
 */
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {execFileSync} from 'node:child_process';


const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');

/* Comparación con la versión REAL de main, no con una copia de sus colores. */
const MAIN_HTML=execFileSync('git',['show','origin/main:index.html'],{cwd:ROOT,encoding:'utf8'});
const LAB_HTML=await readFile(resolve(ROOT,'qa/design-system/index.html'),'utf8');
const region=(html,begin,end)=>{
 const a=html.indexOf(begin),b=html.indexOf(end,a+begin.length);
 assert(a>=0&&b>a,'No se encontró región compartida '+begin);
 return html.slice(a,b);
};
/* Paridad funcional: el laboratorio no puede recuperar versiones antiguas
   de Records o Reta. Las únicas diferencias permitidas en Records son
   los textos y el indicador de evolución de la propuesta de popularidad. */
const CANDIDATE_HTML=await readFile(resolve(ROOT,'index.html'),'utf8');
assert.equal(
 region(LAB_HTML,'<section class="view" id="scores">','<section class="view" id="profile"').replace('id="labRankHeader"','id="scoreRankHeader"'),
 region(CANDIDATE_HTML,'<section class="view" id="scores">','<section class="view" id="profile"'),
 'Records LAB debe partir de la versión candidata');
assert.equal(
 region(LAB_HTML,'<section class="view" id="torneo">','<section class="view" id="scores">'),
 region(MAIN_HTML,'<section class="view" id="torneo">','<section class="view" id="scores">'),
 'Reta LAB: interfaz desfasada respecto a main');
assert.equal(
 region(LAB_HTML,'function retaValid(r,pool){','/* ---------- récords: marcador arcade'),
 region(MAIN_HTML,'function retaValid(r,pool){','/* ---------- récords: marcador arcade'),
 'Reta LAB: lógica desfasada respecto a main');
/* Conservar arte, colocación y CSS originales; el fondo en LAB ahora
   se mide del archivo y NO se compara con la paleta manual de main. */
for(const [begin,end] of [
 ['.disc.dx{background:var(--bg)}','.dx-top{position:'],
 [' const art=fa?',' D.className='+String.fromCharCode(96)+'disc on dx'],
]){
 assert.equal(region(LAB_HTML,begin,end),region(CANDIDATE_HTML,begin,end),
  'La colocación del arte de LAB debe seguir la versión candidata: '+begin);
}
assert(LAB_HTML.includes('const sampled=bgFromArtwork(im);')&&LAB_HTML.includes('sampled||ART_BG_GENERATED[d.id]'),'Falta muestreo universal y respaldo CORS');
assert(LAB_HTML.includes('D.style.backgroundColor=color'),'El fondo no ocupa toda la escena');
assert(!LAB_HTML.includes('extendArtworkEdges('),'Eliminar extensiones experimentales');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript',
 '.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp',
 '.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  if(pathname==='/qa-main-reference.html'){
   res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store'});
   res.end(MAIN_HTML);return;
  }
  const file=resolve(ROOT,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if(!file.startsWith(ROOT+sep))throw Error('Outside repository');
  const data=await readFile(file);
  res.writeHead(200,{'content-type':mime[extname(file)]||'application/octet-stream','cache-control':'no-store'});
  res.end(data);
 }catch{res.writeHead(404);res.end('not found')}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch(process.env.ICMX_CHROME==='true'?{headless:true,channel:'chrome'}:{headless:true});
await mkdir('qa/screenshots',{recursive:true});
const LAB_URL='http://127.0.0.1:'+server.address().port+'/qa/design-system/';
const sentinel='{"have":{"gatosamurai_f":777},"ini":"LIVE","seen":1}';
try{
 for(const [width,height] of [[390,844],[320,640]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await context.addInitScript(fake=>{
   // A real game save already existing on this origin must never be touched.
   localStorage.setItem('icmx-album2',fake);
   localStorage.setItem('icmx-guest-handle-v1','real_guest');
   localStorage.setItem('icmx-local-ranking-public-2026-v2','SENTINEL_REAL_RANKING');
   localStorage.setItem('icmx-avatar-guest-v1','pizza');
  },sentinel);
  const page=await context.newPage(),errors=[],unexpectedRemote=[];
  page.on('pageerror',err=>errors.push(err.message));
  await context.route(/https?:\/\/[^/]*supabase\.co\//,route=>{
   unexpectedRemote.push(route.request().url());return route.abort();
  });
  const response=await page.goto(LAB_URL,{waitUntil:'domcontentloaded'});
  const probe=await page.evaluate(()=>{const el=document.getElementById('icmxLabToggle');return {
   href:location.href,base:document.baseURI,title:document.title,
   bodyLength:document.body?.innerHTML.length,buttonCount:document.querySelectorAll('button').length,
   labExists:!!el,display:el?getComputedStyle(el).display:null,visibility:el?getComputedStyle(el).visibility:null,
   rect:el?el.getBoundingClientRect().toJSON():null,bodySample:document.body?.innerHTML.slice(0,260)
  }});
  console.log('LAB LOAD',JSON.stringify({url:LAB_URL,status:response?.status(),probe,errors}));
  await page.screenshot({path:'qa/screenshots/ui-lab-debug-start-'+width+'.png'});
  assert.equal(response?.status(),200,'LAB should return 200');
  await page.locator('#icmxLabToggle').waitFor({state:'visible'});
  await page.locator('#home.on').waitFor({state:'visible'});
  await page.waitForFunction(()=>document.getElementById('homePlayerAvatarImage').getAttribute('src')?.includes('assets/avatars/'));
  assert.equal(await page.locator('#title.on').count(),0,'opens straight at home without a login');
  assert.equal(await page.locator('#test').textContent(),'PRUEBA · SOBRES ILIMITADOS');

  const testIdentity=await page.evaluate(()=>({initials:S.ini,handle:arcadeIdentity().handle,infinite:packReady()}));
  assert.deepEqual(testIdentity,{initials:'LAB',handle:'lab_player',infinite:true});

  // Regression: an owned Holo must recover from a failed thumbnail request.
  let thankyouRequests=0;
  const thankyouPattern=/\/cs\/thankyou_e\.webp(?:\?.*)?$/;
  await page.route(thankyouPattern,route=>++thankyouRequests===1?route.abort():route.continue());
  const savedHave=await page.evaluate(()=>({...S.have}));
  await page.evaluate(()=>{S.have.thankyou_b=1;S.have.thankyou_e=1;go('album')});
  const thankyou=page.locator('#grid [data-d="thankyou"]');
  await thankyou.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{
   const fx=document.querySelector('#grid [data-d="thankyou"] .fx'),img=fx?.querySelector('img');
   return img?.naturalWidth>0&&img.dataset.icmxDynamic==='true'&&
    new URL(img.src).pathname==='/cs/thankyou_e.webp'&&fx.querySelectorAll('svg.icmx-data').length===1&&
    fx.classList.contains('album-fx-live')&&getComputedStyle(img).opacity==='1';
  },null,{timeout:20000});
  assert.ok(thankyouRequests>=2,'The failed Holo thumbnail must be retried');
  assert.match(await thankyou.innerText(),/2\/4/);
  await page.screenshot({path:'qa/screenshots/ui-lab-album-thankyou-'+width+'.png'});
  await page.unroute(thankyouPattern);
  await page.evaluate(have=>{S.have=have;go('home')},savedHave);
  console.log('OK: Thank You Holo recovered in actual album with animation enabled');


  await page.locator('#icmxLabToggle').click();
  await page.locator('#icmxLabPanel').waitFor({state:'visible'});
  await page.locator('[data-lab-seed="5"]').click();
  await page.locator('#torneo.on .reta-unlock').waitFor({state:'visible'});
  assert.match(await page.locator('.reta-unlock-copy').innerText(),/Tienes 5 de 8 diseños/);
  assert.equal(await page.locator('[data-reta-unlock-action]').textContent(),'Abrir un sobre');
  assert.equal(await page.evaluate(()=>new Set(Object.keys(S.have).map(k=>designId(k))).size),5);
  await page.screenshot({path:'qa/screenshots/ui-lab-reta-5-'+width+'.png'});

  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-seed="7"]').click();
  await page.locator('#torneo.on .reta-unlock').waitFor({state:'visible'});
  assert.match(await page.locator('.reta-unlock-copy').innerText(),/Te falta 1/);
  assert.equal(await page.evaluate(()=>new Set(Object.keys(S.have).map(k=>designId(k))).size),7);
  await page.screenshot({path:'qa/screenshots/ui-lab-reta-7-'+width+'.png'});

  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-seed="8"]').click();
  await page.locator('#torneo.on #retaLive').waitFor({state:'visible'});
  assert.equal(await page.locator('#torneo .reta-unlock').count(),0);
  assert.equal(await page.evaluate(()=>new Set(Object.keys(S.have).map(k=>designId(k))).size),8);
  await page.screenshot({path:'qa/screenshots/ui-lab-reta-8-'+width+'.png'});
  assert.equal(await page.locator('#retaLeft').innerText(),'TOP');
  assert.equal(await page.locator('#retaReroll').getAttribute('aria-label'),'Ver mi Top Insert');
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-rank-board="ranked"]').click();
  await page.locator('#scores.on').waitFor({state:'visible'});
  assert.equal(await page.locator('#scores [data-record-view]').count(),2);
  assert.equal(await page.locator('#scoreTopTitle').innerText(),'MÁS POPULARES');
  assert.equal(await page.locator('#scoreRankColumn').innerText(),'CAMBIO');
  assert.equal(await page.locator('#communityRankRows .lab-pop-row').count(),10);
  for(const kind of ['up','down','same','new'])
   assert.ok(await page.locator('#communityRankRows .is-'+kind).count(),'Falta estado '+kind);
  assert.equal(await page.locator('#communityRankRows button').count(),0);
  await page.screenshot({path:'qa/screenshots/ui-lab-popularidad-'+width+'.png'});
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-rank-board="unranked"]').click();
  assert.equal(await page.locator('#communityRankRows .lab-pop-row').count(),0);
  await page.locator('#scores [data-record-view="pts"]').click();
  assert.equal(await page.locator('#scoreRankColumn').innerText(),'PTS');
  assert.equal(await page.locator('#scoreTopTitle').innerText(),'HIGH SCORES');


  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="home"]').click();
  await page.locator('#home.on').waitFor({state:'visible'});
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="pack"]').click();
  await page.locator('#pack.on').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>packReady()),true);
  await page.locator('#openBtn').click();
  await page.waitForFunction(()=>Object.values(S.have).reduce((a,n)=>a+n,0)>=13);
  assert.equal(await page.evaluate(()=>packReady()),true,'packs remain infinite after opening');
  await page.screenshot({path:'qa/screenshots/ui-lab-pack-'+width+'.png'});

  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="profile"]').click();
  await page.locator('#profile.on').waitFor({state:'visible'});
  await page.locator('#profileAvatarButton').click();
  await page.locator('#avatarSelect.on').waitFor({state:'visible'});
  await page.locator('#avatarGrid [data-avatar="control"]').click();
  await page.locator('#avatarSave').click();
  await page.locator('#profile.on').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>localStorage.getItem('icmx-lab-design-avatar-v1')),'control');

  // Approved profile flow: guest and simulated account share the same editor.
  const profileInventory=await page.evaluate(()=>JSON.stringify({have:S.have,rate:S.rate,extra:S.extra}));
  await page.locator('#profileEditIdentity').click();
  await page.locator('#profileFlow input[name=ini]').fill('QA2');
  await page.locator('#profileFlow input[name=handle]').fill('qa_guest');
  await page.locator('#profileFlow button[type=submit]').click();
  assert.equal(await page.locator('#profileHandleDisplay').innerText(),'@qa_guest');
  assert.equal(await page.locator('#profilePlayerName').innerText(),'QA2');
  assert.equal(await page.evaluate(()=>JSON.stringify({have:S.have,rate:S.rate,extra:S.extra})),profileInventory);
  await page.locator('#profileQuickLogin').click();
  await page.locator('#profileFlow [name=email]').fill('qa@example.com');
  await page.locator('#profileFlow [name=password]').fill('test-only-123');
  await page.locator('#profileFlow button[type=submit]').click();
  await page.locator('#profileManage').waitFor({state:'visible'});
  await page.locator('#profileEditIdentity').click();
  await page.locator('#profileFlow input[name=ini]').fill('QA3');
  await page.locator('#profileFlow input[name=handle]').fill('ocupado');
  await page.locator('#profileFlow button[type=submit]').click();
  assert.match(await page.locator('#profileFlow .pf-status').innerText(),/ya está en uso/);
  await page.locator('#profileFlow input[name=handle]').fill('qa_account');
  await page.locator('#profileFlow button[type=submit]').click();
  assert.equal(await page.locator('#profileHandleDisplay').innerText(),'@qa_account');
  await page.locator('#profileManage').click();
  assert.match(await page.locator('#profileFlow').innerText(),/Nube al día/);
  await page.screenshot({path:'qa/screenshots/ui-lab-account-'+width+'.png'});
  await page.locator('#profile .top .vback').click();
  await page.locator('#profileBackupOpen').click();
  await page.locator('#profileFlow [data-pf-go=archives]').click();
  assert.match(await page.locator('#profileFlow').innerText(),/respaldos anteriores/i);
  await page.locator('#profile .top .vback').click();
  await page.locator('#profileFlow [data-pf-go=import]').click();
  await page.locator('#profileFlow input[type=file]').setInputFiles({name:'invalid.json',mimeType:'application/json',buffer:Buffer.from('{}')});
  await page.locator('#profileFlow button[type=submit]').click();
  await page.locator('#profileFlow .pf-status').waitFor({state:'visible'});
  assert.match(await page.locator('#profileFlow .pf-status').innerText(),/no es un respaldo/);
  await page.locator('#profile .top .vback').click();
  await page.screenshot({path:'qa/screenshots/ui-lab-backup-'+width+'.png'});
  await page.locator('#profile .top .vback').click();
  await page.locator('#profileManage').click();
  await page.locator('#profileFlow [data-pf-go=signout]').click();
  await page.locator('#profileFlow [data-pf-go=signoutDone]').click();
  assert.equal(await page.locator('#profileHandleDisplay').innerText(),'@qa_guest');
  assert.equal(await page.evaluate(()=>JSON.stringify({have:S.have,rate:S.rate,extra:S.extra})),profileInventory);
  // Restore original QA guest identity and reset only simulated reward session.
  await page.evaluate(()=>{ICMX_LAB_AVATAR_REWARDS.reset();});
  await page.locator('#profileEditIdentity').click();
  await page.locator('#profileFlow input[name=ini]').fill('LAB');
  await page.locator('#profileFlow input[name=handle]').fill('lab_player');
  await page.locator('#profileFlow button[type=submit]').click();
  console.log('✓ Perfil V2 '+width+'px: identidad invitado/cuenta, duplicado, respaldo inválido, retorno y sesión aislada');

  // Home identity: no duplicate access, real PX initials, and avatar discovery persists until picker.
  await page.evaluate(()=>{go('home')});
  assert.equal(await page.locator('#home [data-go=profile]').count(),1);
  assert.equal(await page.locator('#homePlayerInitials').innerText(),'LAB');
  assert.match(await page.locator('#homePlayerInitials').evaluate(el=>getComputedStyle(el).fontFamily),/PX/);
  assert.equal(await page.locator('#homePlayerStatus').innerText(),'@lab_player');
  assert.equal(await page.locator('.home-player-count small').innerText(),'PTS');
  assert.equal(await page.locator('#homePlayerCards').innerText(),await page.evaluate(()=>collectionPointsLocal().toLocaleString('es-MX')));
  assert.equal(await page.locator('#homePlayerNew').isVisible(),false);
  await page.evaluate(()=>{
   ICMX_LAB_AVATAR_REWARDS.seed('25');
   const have=Object.fromEntries(player1.levels[0].designs.map(id=>[id+'_b',1]));
   const reward=ICMX_LAB_AVATAR_REWARDS.record({packId:'qa-home-badge',before:have,after:have});
   if(!reward)throw Error('Expected avatar grant');
   document.dispatchEvent(new Event('icmx:lab-avatar-auth'));
  });
  await page.locator('#homePlayerNew').waitFor({state:'visible'});
  assert.equal(await page.locator('#homePlayerNew').innerText(),'1');
  assert.equal(await page.locator('.home-player-avatar > #homePlayerNew').count(),1);
  assert.equal(await page.locator('#homePlayerNew').evaluate(el=>el.offsetParent.classList.contains('home-player-avatar')),true);
  await page.screenshot({path:'qa/screenshots/ui-lab-home-player-'+width+'.png'});
  await page.locator('.home-player-card').click();
  await page.locator('#profile.on').waitFor({state:'visible'});
  await page.locator('#profileAvatarNew').waitFor({state:'visible'});
  assert.equal(await page.locator('#profileAvatarNew').innerText(),'1');
  assert.equal(await page.locator('#profileAvatarButton > #profileAvatarNew').count(),1);
  assert.equal(await page.locator('#profileAvatarNew').evaluate(el=>el.offsetParent.id),'profileAvatarButton');
  await page.screenshot({path:'qa/screenshots/ui-lab-profile-avatar-badge-'+width+'.png'});
  await page.locator('#profileAvatarChange').click();
  await page.locator('#avatarSelect.on').waitFor({state:'visible'});
  await page.waitForFunction(()=>ICMX_LAB_AVATAR_REWARDS.read().viewed?.length===1);
  await page.locator('#avatarBack').click();
  assert.equal(await page.locator('#profileAvatarNew').isVisible(),false);
  await page.locator('#profile .top .vback').click();
  await page.locator('#home.on').waitFor({state:'visible'});
  assert.equal(await page.locator('#homePlayerNew').isVisible(),false);
  await page.evaluate(()=>ICMX_LAB_AVATAR_REWARDS.reset());

  // Navidad Gamer: use the actual menu, pack/reveal and summary with isolated inventory.
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="event-popup"]').click();
  await page.locator('#ngPopup[open]').waitFor({state:'visible'});
  await page.locator('#ngPopupEnter').click();
  await page.locator('#pack.on').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>ngPack),true);
  assert.equal(await page.evaluate(()=>Object.keys(NG_CARDS).length),25);
  const originalBefore=await page.evaluate(()=>JSON.stringify(S.have));
  await page.locator('#openBtn').click();
  await page.waitForFunction(()=>hand.length===3&&document.getElementById('env').style.display==='none');
  assert.equal(await page.evaluate(()=>Object.values(ngRead().have).reduce((a,b)=>a+b,0)),3);
  assert.equal(await page.evaluate(()=>JSON.stringify(S.have)),originalBefore,'Event is independent');
  await page.evaluate(()=>{document.getElementById('disc').classList.remove('on');showSum()});
  await page.locator('#sum.on').waitFor({state:'visible'});
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="album"]').click();
  await page.locator('#album.on .album-season-divider').waitFor({state:'visible'});
  assert.equal(await page.locator('#grid .album-season-divider ~ .dt').count(),6);
  assert.ok(await page.locator('#grid .album-season-divider ~ .dt.own').count());
  // Restore event fixture so original progress scenarios start from an empty event.
  await page.evaluate(()=>{localStorage.removeItem(LAB_NG_KEY);ngAccept({uid:'lab-local',state:{...labEventRead(),revision:ngRead().revision}});ngRemote={uid:'lab-local',state:labEventRead()};renderAlbum()});
  console.log('PASS Navidad Gamer: popup, 25 cards, 3-card pack, independent inventory and album');
 
  // PLAYER 1: deterministic progression tests, isolated from real account.
  for(const count of [0,24,25]){
   await page.locator('#icmxLabToggle').click();
   await page.locator('[data-lab-level-seed="'+count+'"]').click();
   await page.locator('#album.on').waitFor({state:'visible'});
   const total=count===25?50:25;
   // Inventory refresh may be deferred by the album's scroll debounce.
   await page.waitForFunction(({count,total})=>{
    const rows=document.querySelectorAll('#grid .dt[data-release]:not([data-release=""])');
    return rows.length===total&&document.querySelectorAll('#grid .dt[data-release]:not([data-release=""]).lock').length===total-count;
   },{count,total},{timeout:5000});
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),total);
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock .p1-lock-icon').count(),total-count);
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock .p1-lock-name').count(),total-count);
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock:disabled').count(),total-count);
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock[data-d]').count(),0);
   assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock .pp').count(),0);
   if(count===0){
    assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock .p1-lock-name').first().innerText(),'???');
    assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).lock small').last().innerText(),'025');
    await page.evaluate(()=>openFicha('x'));
    assert.equal(await page.locator('#ficha.on').count(),0);
   }
   if(count===24){
    await page.evaluate(()=>{go('profile')});
    assert.equal(await page.locator('#profileCards').innerText(),'24/25');
    assert.equal(await page.locator('#profileProgress').getAttribute('aria-valuenow'),'24');
    assert.equal(await page.locator('#profileLevelLabel').textContent(),'EXPANSIÓN ORIGINAL');
    assert.equal(await page.locator('#profileTotal').innerText(),'Mi colección');
    assert.equal(await page.locator('#profileVariantCount').innerText(),'24/100');
    assert.equal(await page.locator('#profileAllCards').textContent(),'24');
    await page.waitForFunction(()=>{const im=document.getElementById('profileAvatarImage');return im.complete&&im.naturalWidth>0&&getComputedStyle(im).visibility==='visible'});
    assert.equal(await page.locator('.pc-player-card .pc-stats #profileAllCards').count(),1);
    assert.equal(await page.locator('.pc-stats #profileAllCards').innerText(),'24');
    assert.equal(await page.locator('.pc-player-card').evaluate(el=>getComputedStyle(el).backgroundImage.includes('url(')),false);
    assert.equal(await page.locator('#profileDial').count(),0);
    assert.equal(await page.locator('#profile .pc-track').count(),2);
    assert.equal(await page.locator('#profileVariantProgress').getAttribute('aria-valuenow'),'24');
    assert.equal(await page.locator('#profileVariantProgress').getAttribute('aria-valuemax'),'100');
    assert.equal(await page.locator('#profileAvatarButton').evaluate(el=>getComputedStyle(el).borderRadius),'50%');
    const portrait=await page.locator('#profileAvatarButton').boundingBox(),meter=await page.locator('#profileProgress').boundingBox();
    assert(meter.width>portrait.width*2,'One wide horizontal progress bar');
    assert.equal(await page.locator('.pc-collection #profileValuePoints').count(),1);

    assert.equal(await page.locator('#profileProgress').getAttribute('aria-valuemax'),'25');
    await page.screenshot({path:'qa/screenshots/ui-lab-profile-level-'+width+'.png'});
    await page.evaluate(()=>go('album'));
   }
   assert.equal(await page.locator('[data-level="player1-02"]').count(),0);
   assert.equal(await page.locator('.p1-growing-meter').getAttribute('aria-valuemax'),String(total));
   assert.equal(await page.locator('.p1-growing-meter').getAttribute('aria-valuenow'),String(count));
   const allowed=await page.evaluate(()=>{const ids=new Set(player1.eligibleDesigns(S.have));return Array.from({length:40},()=>makeHand(false)).flat().every(c=>ids.has(c.d))});
   assert.equal(allowed,true,'No cards outside unlocked pool');
   await page.screenshot({path:'qa/screenshots/ui-lab-player1-'+count+'-'+width+'.png'});
  }
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),50);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).own').count(),25);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])[data-release="26"]').isDisabled(),true);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])[data-release="50"]').count(),1);
  assert.equal(await page.locator('.p1-hero h2').innerText(),'MI ÁLBUM');
  await page.evaluate(()=>go('profile'));
  assert.equal(await page.locator('#profileCards').innerText(),'25/50');
  assert.equal(await page.locator('#profileProgress').getAttribute('aria-valuemax'),'50');
  assert.equal(await page.locator('#profileProgress').getAttribute('aria-valuenow'),'25');
  assert.equal(await page.locator('#profileVariantCount').innerText(),'25/200');
  await page.evaluate(()=>go('album'));
  await page.screenshot({path:'qa/screenshots/ui-lab-player1-level2-'+width+'.png'});
  // Owned seasonal and historical designs are preserved in the integrated album.
  await page.evaluate(()=>{S.have.navidadgamer_b=1;renderAlbum()});
  assert.equal(await page.locator('[data-level="legacy"]').count(),0);
  assert.equal(await page.locator('#grid .album-season-divider ~ [data-d="navidadgamer"]').count(),1);
  assert.equal(await page.evaluate(()=>S.have.navidadgamer_b),1);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),50);
  await page.evaluate(()=>{const l1=player1.levels[0].designs,l2=player1.levels[1].designs;S.have=Object.fromEntries(l1.slice(0,24).map(id=>[id+'_b',1]));S.have[l2[0]+'_b']=1;renderAlbum()});
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),26);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).own').count(),25);
  assert.equal(await page.locator('#grid .dt[data-release="26"].own').count(),1,'La carta previa se conserva sin desbloquear el sobre de expansión');
  await page.evaluate(()=>{S.have[player1.levels[0].designs[24]+'_b']=1;renderAlbum()});
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),50);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""]).own').count(),26);
  assert.equal(await page.evaluate(()=>S.have[player1.levels[1].designs[0]+'_b']),1);
  await page.screenshot({path:'qa/screenshots/ui-lab-player1-preserved-'+width+'.png'});
  // Deterministic LAB-only draw through the real pack pipeline.
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="levelup"]').click();
  await page.locator('#pack.on').waitFor({state:'visible'});
  assert.equal(await page.evaluate(()=>player1.progress(S.have)[0].discovered),24);
  await page.locator('#openBtn').click();
  await page.waitForFunction(()=>player1.progress(S.have)[1].unlocked);
  assert.equal(await page.locator('#p1LevelUp[open]').count(),0,'No celebration before summary');
  await page.waitForFunction(()=>document.getElementById('env').style.display==='none');
  await page.evaluate(()=>{document.getElementById('disc').classList.remove('on');showSum()});
  await page.locator('#p1LevelUp[open]').waitFor({state:'visible'});
  const victory=await page.locator('#p1LevelUp').boundingBox();
  assert(victory.width>=width-2,'Victory screen must fill viewport');
  assert.equal(await page.locator('.p1-up-meter i').count(),25);
  await page.waitForTimeout(2700);
  await page.screenshot({path:'qa/screenshots/ui-lab-levelup-'+width+'.png'});
  await page.locator('#p1UpExplore').click();
  assert.equal(await page.locator('#p1LevelUp[open]').count(),0);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])').count(),50);
  assert.equal(await page.locator('#grid [data-release="26"].p1-expansion-highlight').count(),1);
  assert.equal(await page.locator('#grid .dt[data-release]:not([data-release=""])[data-release="1"].own').count(),1);
  assert.equal(await page.evaluate(()=>{recordLevelUp(S.have,S.have);return pendingLevelUp}),false,'No celebration for repeat packs');
  const storage=await page.evaluate(()=>({
   live:localStorage.getItem('icmx-album2'),
   liveHandle:localStorage.getItem('icmx-guest-handle-v1'),
   liveRanking:localStorage.getItem('icmx-local-ranking-public-2026-v2'),
   liveAvatar:localStorage.getItem('icmx-avatar-guest-v1'),
   lab:localStorage.getItem('icmx-ui-lab-progress-v1')
  }));



  // Al volver al sobre, comprueba el renderizador de main en cartas reales.
  await page.locator('#icmxLabToggle').click();
  await page.locator('[data-lab-action="pack"]').click();
  await page.locator('#pack.on').waitFor({state:'visible'});
  for(const id of ['oneplayer','continuara','booit','evilexes','carton','guardianes']){
   await page.evaluate(design=>{
    const card=CB[design+'_b'];
    if(!card)throw Error('Carta faltante '+design);
    hand=[{...card,_new:false,_dnew:false,_comp:false,_doneB:true}];
    idx=0;showCard();
   },id);
   await page.waitForFunction(design=>{
    const D=document.getElementById('disc'),im=D.querySelector('.dx-art img');
    if(D.dataset.artId!==design||!im?.naturalWidth)return false;
    const bg=bgFromArtwork(im),paint=D.style.getPropertyValue('--bg');
    if(!bg||!paint)return false;
    const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
    return Math.max(...rgb(bg).map((v,i)=>Math.abs(v-rgb(paint)[i])))<=3;
   },id,{timeout:10000});
   const state=await page.evaluate(()=>{
    const D=document.getElementById('disc'),im=D.querySelector('.dx-art img');
    return {color:D.style.getPropertyValue('--bg'),
      original:bgFromArtwork(im),visible:getComputedStyle(D).backgroundColor};
   });
   assert(state.original,'Se puede medir el borde original');
   assert.equal(state.visible,'rgb('+[1,3,5].map(i=>parseInt(state.color.slice(i,i+2),16)).join(', ')+')');
   await page.screenshot({path:'qa/screenshots/ui-lab-main-render-'+id+'-'+width+'.png'});
  }
  // Exercise production Zoom in the isolated LAB.
  const requests=[];page.on('request',r=>requests.push(new URL(r.url()).pathname));
  for(const key of ['booit_e','arcade_b','1up_e','1up_r','sonic_f']){
   const offset=requests.length;
   await page.evaluate(key=>openCard(key),key);
   await page.waitForFunction(()=>{
    const fx=document.getElementById('zFx'),img=document.getElementById('zImg');
    return fx.classList.contains('idle')&&img.dataset.icmxDynamic==='true'&&img.complete&&
      img.naturalWidth>0&&fx.querySelectorAll('svg.icmx-data').length===1&&
      getComputedStyle(img).opacity==='1';
   });
   assert.match(await page.locator('#zImg').getAttribute('src'),/\/cs2\//);
   assert.equal(requests.slice(offset).filter(p=>p.startsWith('/c2/')).length,0);
   await page.locator('#zFx').click();
   await page.waitForFunction(()=>!document.getElementById('zoom').open);
  }
  console.log('OK: production Zoom in LAB '+width+'px; no legacy downloads');

  // Reacciones V2: fixture local, sin consumir sobres ni consultar el servidor.
  await page.emulateMedia({reducedMotion:'no-preference'});
  const rules=await page.evaluate(()=>{
   const a=CB['arcade_b'],b=CB['booit_b'],full=CB['sonic_f'];
   const cards=[{...a,_new:false},b,full,{...a,ng:true,original:'hyrule'}];
   return {
    threshold:choosePackRating(cards,{},false,()=>.30),
    repeat:choosePackRating(cards,{[b.d]:0},false,()=>0),
    rated:choosePackRating(cards,{[a.d]:0,[b.d]:3},true,()=>0),
    full:choosePackRating([full],{},true,()=>0)
   };
  });
  assert.deepEqual(rules,{threshold:-1,repeat:0,rated:-1,full:-1});
  await page.evaluate(()=>{
   delete S.rate.arcade;save();
   hand=[{...CB.arcade_b,_new:false,_dnew:false,_comp:false,_doneB:true},{...CB.booit_b,_new:false,_dnew:false,_comp:false,_doneB:true}];
   labForceRating=true;buildStack();
  });
  assert.equal(await page.locator('#dcNext').isDisabled(),true,'Pausa de lectura inicial');
  const originalArt=await page.locator('#disc .dx-art').evaluate(el=>({top:el.offsetTop,width:el.offsetWidth,height:el.offsetHeight,left:el.offsetLeft}));
  await page.locator('#dcRatePanel').waitFor({state:'visible'});
  assert.equal(await page.locator('#dcRatePanel button').count(),4);
  const state=await page.evaluate(()=>{
   const D=document.getElementById('disc'),art=D.querySelector('.dx-art'),panel=D.querySelector('#dcRatePanel'),ink=getComputedStyle(D).getPropertyValue('--rate-ink').trim();
   return {art:{top:art.offsetTop,width:art.offsetWidth,height:art.offsetHeight,left:art.offsetLeft},hidden:getComputedStyle(D.querySelector('.dx-info')).display==='none'&&getComputedStyle(D.querySelector('.dx-card')).display==='none',colors:[...panel.querySelectorAll('button')].map(b=>getComputedStyle(b).color),ink,background:getComputedStyle(panel).backgroundColor};
  });
  assert.deepEqual(state.art,originalArt,'El arte conserva tamaño y posición');
  assert.equal(state.hidden,true,'Sustituye datos y miniatura, no agrega otra fila');
  assert.equal(state.background,'rgba(0, 0, 0, 0)');
  assert.deepEqual(state.colors,Array(4).fill(state.ink==='#242230'?'rgb(36, 34, 48)':'rgb(242, 239, 247)'));
  await page.screenshot({path:'qa/screenshots/ui-lab-reactions-'+width+'.png'});
  const reaction=await page.locator('#dcRatePanel [data-r="1"]').evaluate(b=>{
   b.click();const shade=b.querySelector('.shade');
   return {pressed:b.getAttribute('aria-pressed'),color:getComputedStyle(b).color,animation:getComputedStyle(shade).animationName,active:shade.getAnimations().some(a=>a.animationName==='icRateLike')};
  });
  assert.deepEqual(reaction,{pressed:'true',color:'rgb(97, 217, 174)',animation:'icRateLike',active:true});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).rate.arcade),1);
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('#dcRatePanel .ic-rate-status').textContent(),'Añadido a tu Tier');
  assert.equal(await page.locator('#dcRatePanel [data-r="1"]').getAttribute('aria-pressed'),'true');
  // La selección sigue siendo editable hasta cambiar de carta.
  await page.locator('#dcRatePanel [data-r="3"]').click();
  assert.equal(await page.locator('#dcRatePanel [data-r="3"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('#dcRatePanel [data-r="1"]').getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).rate.arcade),3);
  await page.locator('#dcRatePanel [data-r="3"]').click();
  assert.equal(await page.locator('#dcRatePanel [aria-pressed="true"]').count(),0);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).rate.arcade),undefined);
  await page.locator('#dcRatePanel [data-r="0"]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).rate.arcade),0);
  await page.waitForFunction(()=>!document.getElementById('dcNext').disabled);
  const invitationCount=await page.evaluate(()=>ratingLabMetrics.invitaciones);
  await page.locator('#dcNext').click();
  assert.equal(await page.locator('#dcRatePanel').count(),0,'no invita en una segunda carta');
  await page.locator('#dcPrev').click();
  await page.locator('#dcRatePanel').waitFor({state:'visible'});
  assert.equal(await page.locator('#dcRatePanel [data-r="0"]').getAttribute('aria-pressed'),'true','conserva voto al regresar');
  assert.equal(await page.evaluate(()=>ratingLabMetrics.invitaciones),invitationCount,'no duplica medición');
  await page.locator('#dcRatePanel [data-r="2"]').click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(KEY)).rate.arcade),2,'puede cambiar voto al regresar');
  assert.equal(await page.locator('#dcNext').isEnabled(),true,'no repetir pausa al regresar');
  await page.evaluate(()=>{
   delete S.rate.booit;save();
   hand=[{...CB.booit_b,_new:false,_dnew:false,_comp:false,_doneB:true}];
   labForceRating=true;buildStack();
  });
  await page.locator('#dcRatePanel').waitFor({state:'visible'});
  await page.locator('#dcNext').click();
  assert.equal(await page.evaluate(()=>S.rate.booit),undefined,'continuar sin votar');
  assert.equal(await page.locator('#sum.on').count(),1);
  await page.emulateMedia({reducedMotion:'reduce'});
  console.log('✓ Reacciones V2: Base elegible, arte estable, animación efectiva, confirmación persistente y omisión sin bloqueo');

  assert.equal(storage.live,sentinel,'real save is unchanged');
  assert.equal(storage.liveHandle,'real_guest','real handle untouched');
  assert.equal(storage.liveRanking,'SENTINEL_REAL_RANKING','real ranking untouched');
  assert.equal(storage.liveAvatar,'pizza','real avatar untouched');
  assert(storage.lab&&storage.lab.includes('"test":1'),'lab has its own persisted progress');
  assert.deepEqual(unexpectedRemote,[],'no Supabase traffic');
  assert.deepEqual(errors,[],'no browser runtime errors');
  console.log('✓ LAB '+width+'px: 5/7/8 designs, unlimited pack, avatar, isolated storage, no Supabase');
  await context.close();
 }



 // Album stress fixture: real cards, 50 discovered designs, regular motion enabled.
 // Verify work is bounded and foil is static in grid only. Timing is reported, not
 // asserted against a flaky CI frame-rate threshold.
 for(const [width,height] of [[390,844],[1280,800]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,reducedMotion:'no-preference'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(err.message));
  await p.goto(LAB_URL,{waitUntil:'domcontentloaded'});
  await p.locator('#icmxLabToggle').click();
  await p.locator('[data-lab-level-seed="25"]').click();
  await p.locator('#album.on').waitFor({state:'visible'});
  const fixture=await p.evaluate(()=>{
   const ids=player1.levels.flatMap(l=>l.designs);
   S.have={};
   for(const [i,id] of ids.entries()){
    const preferred=['f','r','e'][i%3];
    const c=[preferred,...RANK].map(v=>CB[id+'_'+v]).find(c=>c?.img);
    if(c)S.have[c.k]=1;
   }
   renderAlbum();
   const owned=[...document.querySelectorAll('#grid .dt.own[data-release]:not([data-release=""])')];
   return {owned:owned.length,variants:['full','dorada','holo'].map(r=>owned.filter(n=>n.classList.contains('r-'+r)).length)};
  });
  assert.equal(fixture.owned,50,'Stress fixture must have 50 original designs');
  assert(fixture.variants.every(n=>n>0),'Stress fixture includes Full, Gold and Holo');
  const first=p.locator('#grid .dt.own.r-full[data-release]:not([data-release=""])').first();
  await first.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>{const el=document.querySelector('#grid .dt.own.r-full[data-release]:not([data-release=""]) .fx');return el?.dataset.icmxDynamic==='true'&&el.querySelector('img').naturalWidth>0});
  await first.locator('.fx.album-fx-live').waitFor({state:'visible'});
  assert.notEqual(await first.locator('.fx').evaluate(el=>getComputedStyle(el).animationName),'none','Visible Full must retain motion');
  assert.equal(await first.locator('.fx').evaluate(el=>getComputedStyle(el).animationPlayState),'running','Visible Full animation must actually play');
  assert.equal(await first.locator('.foil').evaluate(el=>getComputedStyle(el).mixBlendMode),'screen','Original foil blend retained');
  assert.equal(await first.locator('.glare').evaluate(el=>getComputedStyle(el).display),'block','Original glare retained');
  const visibleMotion=await p.evaluate(()=>[...document.querySelectorAll('#grid .fx.album-fx-live')].filter(el=>getComputedStyle(el).animationPlayState==='running').length);
  assert(visibleMotion>=2,'More than one visible card must move');
  assert.equal(await first.locator('.fx').evaluate(el=>getComputedStyle(el).contentVisibility),'auto');
  const run=await p.evaluate(async()=>{
   const scroller=document.querySelector('#album .p1-scroll'),start=performance.now(),samples=[];
   let maxBusy=albumGridMountBusy,previous=start;
   for(let i=0;i<=35;i++){
    await new Promise(requestAnimationFrame);
    const now=performance.now();samples.push(now-previous);previous=now;
    scroller.scrollTop=(scroller.scrollHeight-scroller.clientHeight)*i/35;
    maxBusy=Math.max(maxBusy,albumGridMountBusy);
   }
   return {maxBusy,duration:performance.now()-start,p95:samples.sort((a,b)=>a-b)[Math.floor(samples.length*.95)]};
  });
  assert(run.maxBusy<=2,'Thumbnail decode and SVG mount must stay bounded');
  const last=p.locator('#grid .dt.own[data-release]:not([data-release=""])').last();
  await last.scrollIntoViewIfNeeded();
  await p.waitForFunction(()=>{const el=[...document.querySelectorAll('#grid .dt.own[data-release]:not([data-release=""]) .fx')].at(-1);return el?.dataset.icmxDynamic==='true'&&el.querySelector('img').naturalWidth>0});
  assert((await last.locator('.fx').boundingBox()).height>40,'No collapsed thumbnail after offscreen containment');
  await last.locator('.fx.album-fx-live').waitFor({state:'visible'});
  assert.equal(await last.locator('.fx').evaluate(el=>getComputedStyle(el).animationPlayState),'running');
  assert.equal(await first.locator('.fx').evaluate(el=>getComputedStyle(el).animationPlayState),'paused','Offscreen cards stop animating');
  await last.click();
  await p.locator('#ficha.on').waitFor({state:'visible'});
  const detail=p.locator('#fVers .vc.have .fx').first();
  await detail.waitFor({state:'visible'});
  assert.notEqual(await detail.evaluate(el=>getComputedStyle(el).animationName),'none','Detail retains original motion');
  assert.deepEqual(errors,[],'No runtime errors during full album scroll');
  console.log('PASS album stress '+width+'px '+JSON.stringify({fixture,...run}));
  await ctx.close();
 }

 // Recorrido de bienvenida desde portada, no modo preview.
 for(const [width,height] of [[390,844],[320,640]]){
  const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  const errors=[];const flow=LAB_URL+'?flow=onboarding';
  const open=async()=>{const p=await ctx.newPage();p.on('pageerror',e=>errors.push(e.message));await p.goto(flow,{waitUntil:'domcontentloaded'});await p.locator('#title.on .tstart').click();return p};
  const count=p=>p.evaluate(()=>localStorage.getItem('icmx-ui-lab-onboarding-views-v1'));
  const complete=async p=>{
   await p.locator('#onb.on').waitFor({state:'visible'});
   assert.equal(await p.locator('#onT').textContent(),'Las playeras que hemos hecho, ahora tienen una carta.');
   await p.locator('#onNext').click();
   assert.equal(await p.locator('#onT').textContent(),'¡Tienes 5 sobres para empezar!');
   await p.locator('#onNext').click();
   assert.equal(await p.locator('#onT').textContent(),'Completa tu álbum.');
   assert.equal(await p.locator('#onNext').textContent(),'EMPEZAR');
   await p.locator('#onNext').click();
   await p.locator('#onb').waitFor({state:'hidden'});
  };
  let p=await open();
  await complete(p);
  await p.locator('#icmxGuestWelcome').waitFor({state:'visible'});
  assert.equal(await count(p),'1');
  await p.screenshot({path:'qa/screenshots/ui-lab-onboarding-access-'+width+'.png'});
  await p.locator('#icmxGuestLogin').click();
  await p.locator('#entryAccount').waitFor({state:'visible'});
  await p.locator('#entryAccountBack').click();
  await p.locator('#icmxGuestWelcome').waitFor({state:'visible'});
  await p.locator('#icmxGuestCreate').click();
  await p.locator('#entryAccount').waitFor({state:'visible'});
  await p.locator('#entryAccountBack').click();
  await p.locator('#icmxGuestChoose').click();
  await p.locator('#icmxGuestIni').fill('QA1');
  await p.locator('#icmxGuestHandle').fill('qa_player');
  await p.locator('#icmxGuestPlay').click();
  await p.locator('#icmxGuestGate').waitFor({state:'hidden'});
  await p.locator('#home.on').waitFor({state:'visible'});
  assert.equal(await p.evaluate(()=>arcadeIdentity().handle),'qa_player');
  await p.reload({waitUntil:'domcontentloaded'});
  await p.locator('#title.on .tstart').click();
  assert.equal(await count(p),'1');
  assert.equal(await p.locator('#onb.on').count(),0);
  await p.close();
  p=await open();await complete(p);
  assert.equal(await count(p),'2');
  assert.equal(await p.locator('#icmxGuestGate:visible').count(),0);
  await p.close();
  p=await open();
  assert.equal(await p.locator('#onb.on').count(),0);
  assert.equal(await count(p),'2');
  await p.locator('#homeHowToPlay').click();await complete(p);
  assert.equal(await count(p),'2');
  assert.equal(await p.locator('#icmxGuestGate:visible').count(),0);
  assert.equal(await p.evaluate(()=>arcadeIdentity().handle),'qa_player');
  assert.deepEqual(errors,[],'onboarding runtime errors');
  console.log('✓ ONBOARDING '+width+'px: portada, 2 entradas, recarga, acceso, invitado, consulta');
  await ctx.close();
 }

 // Auditar el renderizador sobre TODAS las cartas con arte disponible.
 // Nada de aprobar el motor por una selección pequeña de cartas.
 const desktop=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'no-preference'});
 const screen=await desktop.newPage(),desktopErrors=[];
 screen.on('pageerror',error=>desktopErrors.push(error.message));
 await screen.goto(LAB_URL,{waitUntil:'domcontentloaded'});
 await screen.locator('#icmxLabToggle').click();
 await screen.locator('[data-lab-action="pack"]').click();
 await screen.locator('#pack.on').waitFor({state:'visible'});
 const ids=await screen.evaluate(()=>DESIGNS.map(d=>d.id));
 const tested=[],missing=[],variants={b:0,e:0,r:0};
 const samples=new Set(['jokers/b','friendzone/e','oneplayer/b','continuara/b','booit/b',
  'hipstermario/b','guardianes/b','evilexes/b','sonic/b','carton/e','karma/r']);
 for(const id of ids)for(const v of ['b','e','r']){
  const state=await screen.evaluate(async ([design,variant])=>{
   const card=CB[design+'_'+variant];
   if(!card)return {skip:'no-card'};
   hand=[{...card,_new:false,_dnew:false,_comp:false,_doneB:true}];
   idx=0;showCard();
   const D=document.getElementById('disc'),im=D.querySelector('.dx-art img');
   if(!im)return {skip:'no-illustration'};
   if(!im.complete)await new Promise(resolve=>{
    im.addEventListener('load',resolve,{once:true});
    im.addEventListener('error',resolve,{once:true});
    setTimeout(resolve,6500);
   });
   if(!im.naturalWidth)return {skip:'missing-file'};
   // El listener del motor se registró ANTES de esta espera.
   await Promise.resolve();
   const expected=bgFromArtwork(im);
   const actual=D.style.getPropertyValue('--bg');
   const bg=getComputedStyle(D).backgroundColor;
   const artColor=getComputedStyle(D.querySelector('.dx-art')).backgroundColor;
   const rgb=hex=>hex&&hex.length===7?[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)):null;
   const difference=(a,b)=>Math.max(...a.map((x,i)=>Math.abs(x-b[i])));
   const fromCss=bg.match(/[\d.]+/g)?.slice(0,3).map(Number);
   const scene=D.getBoundingClientRect();
   return {id:design,variant,status:D.dataset.artBgStatus,expected,actual,bg,artColor,
    computedDiff:expected&&fromCss?difference(rgb(expected),fromCss):null,
    sceneWidth:scene.width,sceneHeight:scene.height,
    artVisible:Number(getComputedStyle(D.querySelector('.dx-art')).opacity)};
  },[id,v]);
  if(state.skip){if(state.skip==='missing-file')missing.push(id+'/'+v);continue}
  const key=id+'/'+v;
  assert(state.expected&&state.actual===state.expected,
   key+': el fondo no coincide con los píxeles originales '+JSON.stringify(state));
  assert.equal(state.status,'sampled',key+': muestreo no aplicado');
  assert(state.computedDiff<=2,key+': CSS del fondo no coincide con la imagen');
  assert(state.sceneWidth>500&&state.sceneHeight>500,key+': visor oculto');
  // Holo/Dorada conservan .dx-flat-art transparente!important: ahí el fondo
  // uniforme lo proporciona el escenario, no una caja rectangular opaca.
  assert(state.artColor===state.bg||state.artColor==='rgba(0, 0, 0, 0)',
   key+': capa de arte introduce un color distinto al del escenario');
  tested.push(key);variants[v]++;
  if(samples.has(key)){
   await screen.waitForTimeout(800);
   const shot=await screen.screenshot({type:'png',
     path:'qa/screenshots/ui-lab-universal-'+id+'-'+v+'.png'});
   if(key==='jokers/b'||key==='friendzone/e'){
    const b64=shot.toString('base64');
    console.log('ART_SHOT_BEGIN '+key+' '+b64.length);
    for(let pos=0;pos<b64.length;pos+=9000)
     console.log('ART_SHOT '+key+' '+pos+' '+b64.slice(pos,pos+9000));
    console.log('ART_SHOT_END '+key);
   }
  }
 }
 assert(tested.length>=100,'Se deben probar al menos 100 cartas reales del catálogo');
 assert(variants.b>=85,'Cobertura insuficiente de diseños Base');
 assert(variants.e>0&&variants.r>0,'Faltan pruebas Holo o Dorada');
 assert.deepEqual(missing,[],'Hay ilustraciones faltantes en cartas que declaran arte');
 assert.deepEqual(desktopErrors,[],'Errores en navegador de Lab');
 console.log('✓ FONDO UNIVERSAL REAL: '+tested.length+' variantes / '+ids.length+
  ' diseños de catálogo, Base '+variants.b+', Holo '+variants.e+', Dorada '+variants.r);
 await desktop.close();
}finally{
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
