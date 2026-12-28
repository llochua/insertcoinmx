/**
 * Vista previa de Mi perfil publicada solo en /qa/perfil/, sin cambios remotos.
 * Nunca inicia sesión, emite sobres remotos ni toca la colección de producción.
 */
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,dirname,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';

const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript',
 '.css':'text/css','.json':'application/json','.png':'image/png','.webp':'image/webp',
 '.svg':'image/svg+xml','.ttf':'font/ttf','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=resolve(ROOT,'.'+(pathname.endsWith('/')?pathname+'index.html':pathname));
  if(file!==ROOT&&!file.startsWith(ROOT+sep)){res.writeHead(403);res.end();return}
  const body=await readFile(file);
  res.writeHead(200,{'content-type':types[extname(file)]||'application/octet-stream'});
  res.end(body);
 }catch(_){res.writeHead(404);res.end('not found')}
});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
const url='http://127.0.0.1:'+server.address().port+'/qa/perfil/';
const browser=await chromium.launch();
try{
 for(const width of [390,1200]){
  const page=await browser.newPage({viewport:{width,height:850}});
  const exceptions=[],supabaseCalls=[];
  page.on('pageerror',e=>exceptions.push(e.message));
  page.on('request',r=>{if(r.url().includes('supabase.co'))supabaseCalls.push(r.url())});
  // Ya hay cartas en el juego real: jamás deben migrarse al laboratorio.
  await page.addInitScript(()=>localStorage.setItem('icmx-album2',
   '{"have":{"abuket_b":3},"rate":{"abuket":3},"seen":1}'));
  const response=await page.goto(url,{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await page.locator('#onb.on').waitFor();
  await page.locator('#onNext').click();
  await page.locator('#onNext').click();
  assert.equal(await page.locator('#onAccount').isVisible(),true);
  assert.equal(await page.locator('.on-save').isVisible(),true,'bienvenida muestra visual de respaldo');
  assert.equal(await page.locator('#onNext').textContent(),'SEGUIR COMO INVITADO');
  assert.match(await page.locator('#onP').textContent(),/navegador/);
  // Evitar medir el hover residual tras pulsar Siguiente en escritorio.
  await page.mouse.move(0,0);
  const hierarchy=await page.evaluate(()=>{
   const primary=document.getElementById('onAccount');
   const secondary=document.getElementById('onNext');
   const back=document.getElementById('onBack');
   return {
    primaryBackground:getComputedStyle(primary).backgroundColor,
    secondaryBackground:getComputedStyle(secondary).backgroundColor,
    backWidth:back.getBoundingClientRect().width,
    primaryWidth:primary.getBoundingClientRect().width,
    secondaryWidth:secondary.getBoundingClientRect().width
   };
  });
  assert.equal(hierarchy.primaryBackground,'rgb(255, 212, 0)','crear cuenta es la única acción amarilla');
  assert.equal(hierarchy.secondaryBackground,'rgba(0, 0, 0, 0)','seguir como invitado es enlace secundario sin fondo');
  assert.ok(hierarchy.backWidth<140,'atrás es discreto, no una columna');
  assert.ok(hierarchy.primaryWidth>hierarchy.backWidth*2);
  assert.ok(hierarchy.secondaryWidth>hierarchy.backWidth*2);
  await page.locator('#onAccount').click();
  assert.equal(await page.locator('#profile').evaluate(e=>e.classList.contains('on')),true);
  assert.equal(await page.locator('#profileAccountPanel').isVisible(),true,'formulario se revela al pedir cuenta');
  assert.equal(await page.locator('#profileWelcome').isVisible(),false,'sin duplicación de crear cuenta y formulario');
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),false,'acceso a cuenta es una vista enfocada');
  assert.equal(await page.locator('#profile .profile-scroll').evaluate(e=>getComputedStyle(e).scrollbarWidth),'none','no hay barra lateral');
  assert.equal(await page.locator('#profileBackup').evaluate(e=>e.open),false,'respaldo manual plegado');
  assert.equal(await page.locator('#profileAuthSend').isDisabled(),true,
    'preview cannot create accounts by mistake');
  const lab=page.locator('#profile .profile-account a[href="/qa/registro/"]');
  assert.equal(await lab.isVisible(),true);
  await mkdir('qa/screenshots',{recursive:true});
  await page.screenshot({path:'qa/screenshots/perfil-cuenta-'+width+'.png',fullPage:true});
  // La flecha única regresa a Mi perfil desde registro; un segundo toque va a Inicio.
  await page.locator('#profile .top .vback').click();
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),true,
    'volver desde registro muestra pasaporte y resumen');
  assert.equal(await page.locator('#profileAccountPanel').isVisible(),false,
    'registro no queda abierto');
  await page.locator('#profile .top .vback').click();
  assert.equal(await page.locator('#home .home-player-card').isVisible(),true);
  await page.locator('#home .home-player-card').click();
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),true,
    'volver a Mi perfil desde Inicio muestra resumen');
  await page.locator('#profileQuickLogin').click();
  assert.equal(await page.locator('#profileAccountPanel').isVisible(),true,
    'login se abre al elegirlo');
  await page.locator('#profile .top .vback').click();
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),true,
    'volver desde login muestra el resumen en la misma vista');
  await page.locator('#profile .top .vback').click();
  await page.locator('#home .home-player-card').click();
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),true,
    'login anterior no reemplaza al perfil');
  assert.equal(await page.locator('#profileAccountPanel').isVisible(),false,
    'login queda cerrado al reentrar a Mi perfil');
  await page.locator('#profileQuickLogin').click();
  assert.equal(await page.locator('#profileAccountBack').count(),0,'no hay un segundo Volver al perfil');
  assert.equal(await page.locator('#profile .vback').count(),1,'una sola flecha atrás en Mi perfil');
  assert.equal(await page.locator('#profile .top .vback').getAttribute('aria-label'),'Volver a Mi perfil');
  await page.locator('#profile .top .vback').click();
  assert.equal(await page.locator('#profile .profile-passport').isVisible(),true,'flecha devuelve al resumen');
  const signupStyle=await page.locator('#profileQuickSignup').evaluate(el=>({
    radius:getComputedStyle(el).borderRadius,
    fontWeight:getComputedStyle(el).fontWeight,
    fontSize:getComputedStyle(el).fontSize
  }));
  assert.equal(signupStyle.radius,'10px','botón de registro usa radios del sistema');
  assert.equal(signupStyle.fontWeight,'800','acción principal usa tipografía del juego');
  assert.equal(signupStyle.fontSize,'12px','acción principal usa tamaño compacto');
  assert.equal(await page.locator('#profile .top .vback').getAttribute('aria-label'),'Volver al inicio');
  assert.equal(await page.locator('#profileWelcome').isVisible(),true,'volver restaura el resumen');
  assert.equal(await page.locator('#profileAccountPanel').isVisible(),false);
  await page.locator('#profile [data-home]').click();
  assert.equal(await page.locator('#home .home-player-card').isVisible(),true,'tarjeta de Mi perfil visible en Inicio');
  const homeCRT=await page.locator('.crt').boundingBox();
  await page.locator('#home .home-player-card').click();
  assert.equal(await page.locator('#profile').evaluate(e=>e.classList.contains('on')),true);
  const profileCRT=await page.locator('.crt').boundingBox();
  assert.equal(Math.round(profileCRT.width),Math.round(homeCRT.width),'Mi perfil comparte ancho CRT de Inicio');
  assert.equal(Math.round(profileCRT.height),Math.round(homeCRT.height),'Mi perfil comparte alto CRT de Inicio');
  await page.locator('#profileBackup summary').click();
  assert.equal(await page.locator('#profileExport').isVisible(),true,'respaldo visible a solicitud');
  // Selector de personajes: usa los 24 WebP reales ya integrados.
  const profileContentWidth=await page.locator('#profile .profile-scroll').evaluate(el=>el.getBoundingClientRect().width);
  await page.locator('#profileAvatarChange').click();
  assert.equal(await page.locator('#avatarSelect.on').isVisible(),true,'pantalla de avatar accesible desde el perfil');
  assert.equal(await page.locator('#avatarBack svg').count(),1,'selector de avatar usa la misma flecha del sistema');
  const avatarContentWidth=await page.locator('#avatarSelect .avatar-scroller').evaluate(el=>el.getBoundingClientRect().width);
  assert.equal(Math.round(avatarContentWidth),Math.round(profileContentWidth),'selector usa mismo ancho del perfil');
  assert.equal(await page.locator('#avatarGrid .avatar-option').count(),12,'doce personajes aprobados');
  const avatars=await page.locator('#avatarGrid .avatar-option img').evaluateAll(imgs=>imgs.map(img=>({src:img.getAttribute('src'),loaded:img.complete&&img.naturalWidth===128&&img.naturalHeight===128})));
  assert.equal(new Set(avatars.map(x=>x.src)).size,12,'todas las miniaturas son diferentes');
  assert.ok(avatars.every(x=>x.src.includes('assets/avatars/')&&x.src.endsWith('-128.webp')),'usa WebP de 128px');
  for(const img of page.locator('#avatarGrid .avatar-option img').all?await page.locator('#avatarGrid .avatar-option img').all():[]){
    await img.scrollIntoViewIfNeeded();
    await img.evaluate(el=>el.decode());
    assert.equal(await img.evaluate(el=>el.naturalWidth),128,'miniatura WebP cargada sin error');
  }
  await mkdir('qa/screenshots',{recursive:true});
  await page.locator('#avatarSelect .avatar-scroller').evaluate(el=>el.scrollTop=0);
  await page.screenshot({path:'qa/screenshots/avatar-selector-'+width+'.png',fullPage:true});
  const first=await page.locator('#avatarGrid .avatar-option[aria-pressed="true"]').getAttribute('data-avatar');
  assert.equal(first,'moneda','primer avatar predeterminado');
  await page.locator('[data-avatar="pizza"]').click();
  assert.equal(await page.locator('#avatarPreviewName').textContent(),'Pizza');
  assert.equal(await page.locator('#avatarSave').isEnabled(),true);
  await page.locator('#avatarBack').click();
  await page.locator('#profileAvatarButton').click();
  assert.equal(await page.locator('#avatarPreviewName').textContent(),'Moneda','volver sin guardar descarta la selección');
  await page.locator('[data-avatar="cartucho"]').click();
  await page.locator('#avatarSave').click();
  assert.equal(await page.locator('#profileAvatarImage').getAttribute('src'),'assets/avatars/cartucho-128.webp');
  await page.screenshot({path:'qa/screenshots/mi-perfil-'+width+'.png',fullPage:true});
  await page.locator('#profile [data-home]').click();
  assert.equal(await page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/cartucho-128.webp');
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('icmx-preview-avatar-20261120')),'cartucho');
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#homePlayerAvatarImage').getAttribute('src'),'assets/avatars/cartucho-128.webp','avatar persiste en sesión');
  // Finalizar los tres pasos nunca entrega un sobre ni salta al escenario.
  assert.equal(await page.locator('#onb.on').isVisible(),true);
  for(let step=0;step<4&&await page.locator('#onb.on').count();step++)await page.locator('#onNext').click();
  assert.equal(await page.locator('#onb.on').count(),0,'onboarding cerrado');
  assert.equal(await page.locator('#home.on').count(),1,'tras onboarding se abre el menú');
  assert.equal(await page.locator('#pack.on').count(),0,'sin apertura automática de sobre');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'home','el foco queda en Inicio, no en Abrir sobre');
  assert.equal(await page.evaluate(()=>S.fg),0,'completar bienvenida no consume primer sobre');
  await page.locator('#home .home-player-card').click();
  await page.locator('#profileAvatarChange').click();
  assert.equal(await page.locator('#avatarPreviewName').textContent(),'Cartucho');
  await page.locator('#avatarBack').click();

  // El respaldo sigue funcionando desde Mi perfil, incluso sin botones en Récords.
  await page.locator('#profileBackup summary').click();
  assert.equal(await page.locator('#profileExport').isVisible(),true);
  assert.equal(await page.locator('#profileImport').isVisible(),true);
  await page.locator('#profileExport').click();
  assert.equal(await page.locator('#bkm.on').count(),1,'exportar sigue accesible desde Mi perfil');
  assert.match(await page.locator('#bkTxt').inputValue(),/insertcoinmx-album/,'respaldo original disponible');
  await page.locator('#bkX').click();
  await page.locator('#profileImport').click();
  assert.equal(await page.locator('#bkm.on').count(),1,'importar sigue accesible desde Mi perfil');
  assert.match(await page.locator('#bkm .bkin').textContent(),/IMPORTAR RESPALDO/);
  await page.locator('#bkX').click();

  // Récords se dedica al puntaje y Top 10, sin CTA ni respaldo duplicados.
  await page.locator('#profile [data-home]').click();
  await page.locator('#mTabs button').last().click();
  await page.locator('#mGo').click();
  assert.equal(await page.locator('#scores.on').count(),1,'Récords accesible desde Inicio');
  assert.equal(await page.locator('#scores .bkp').count(),0,'el bloque de respaldo ya no aparece en Récords');
  assert.equal(await page.locator('#scores #bkExp, #scores #bkImp').count(),0,'no hay botones duplicados');
  assert.equal(await page.locator('#scores a[href*="registro"]').count(),0,'cuentas permanecen en Mi perfil');
  assert.equal(await page.locator('#scoreTopTitle').textContent(),'HIGH SCORES');
  assert.equal(await page.locator('#arcadeBonusTitle').textContent(),'— BONUS STATS —');
  assert.equal(await page.locator('#scores .arcade-bonus-stat').count(),3,'tres estadísticas con diseño pixel');
  assert.equal(await page.locator('#scores .arcade-ranking-switch button').count(),4,'cuatro rankings independientes');
  assert.equal(await page.locator('#scores .arcade-ranking-switch [data-score-metric="cards"]').getAttribute('aria-pressed'),'true');
  await page.locator('#scores .arcade-bonus-stat[data-score-metric="designs"]').click();
  assert.equal(await page.locator('#scoreRankColumn').textContent(),'DISEÑOS');
  assert.equal(await page.locator('#scores .arcade-ranking-switch [data-score-metric="designs"]').getAttribute('aria-pressed'),'true',
    'el botón Diseños selecciona el ranking correspondiente');
  assert.equal(await page.locator('#scores [data-score-entry]').count(),0,'ningún participante inventado antes de guardar');
  await page.locator('#scores .arcade-bonus-stat[data-score-metric="duplicates"]').click();
  assert.equal(await page.locator('#scoreRankColumn').textContent(),'REPETIDAS');
  await page.locator('#scores .arcade-bonus-stat[data-score-metric="ratings"]').click();
  assert.equal(await page.locator('#scoreRankColumn').textContent(),'CALIFICADAS');
  await page.locator('#scores .arcade-ranking-switch [data-score-metric="cards"]').click();
  assert.equal(await page.locator('#scoreRankColumn').textContent(),'CARTAS');
  const bonus=await page.evaluate(()=>({
   records:['recordDesigns','recordDuplicates','recordRatings'].map(id=>document.getElementById(id).textContent),
   profile:['profileDesigns','profileDuplicates','profileRatings'].map(id=>document.getElementById(id).textContent)
  }));
  assert.deepEqual(bonus.records,bonus.profile.map(n=>String(Number(n)).padStart(3,'0')),'Récords refleja los mismos datos que Mi perfil');
  assert.equal(await page.locator('#scores .arcade-scoreboard-top').textContent(),'— TOP 10 —');
  assert.equal(await page.locator('#scores .arcade-scoreboard-columns span').count(),3,'ranking arcade con posición, iniciales y cartas');
  assert.equal(await page.locator('#scores .arcade-scoreboard-rows .r').count(),10,'diez casillas arcade');
  assert.equal(await page.locator('#scores [data-score-entry]').count(),0,'las casillas vacías no inventan jugadores');
  assert.equal(await page.locator('#scores .score-overview').count(),0,'se elimina la tarjeta genérica');
  assert.equal(await page.locator('#scores .arcade-bonus-stats').evaluate(el=>getComputedStyle(el).borderTopStyle),'dashed','el marcador conserva el estilo arcade');
  assert.equal(await page.locator('#scores .score-entry-row').count(),0,'el marcador y el botón original siguen separados');
  assert.equal(await page.locator('#scores .wrap > #sSave').count(),1,'Guardar sigue debajo de iniciales');
  assert.ok((await page.locator('#scores .wrap > .px').first().textContent()).includes('TU PUNTAJE: CARTAS DISTINTAS'),'marcador original');
  const inputLook=await page.locator('#iniIn').evaluate(el=>({font:getComputedStyle(el).fontSize,field:Math.round(el.getBoundingClientRect().width),border:getComputedStyle(el).borderTopWidth}));
  assert.deepEqual(inputLook,{font:'30px',field:200,border:'2px'},'campo de iniciales idéntico al original');
  await page.screenshot({path:'qa/screenshots/records-arcade-inicial-'+width+'.png',fullPage:true});
  await page.locator('#iniIn').fill('ABC');
  await page.locator('#sSave').click();
  assert.equal(await page.locator('#scores .arcade-bonus-stat').count(),3,'las estadísticas permanecen tras guardar iniciales');
  assert.equal(await page.locator('#scores [data-score-entry]').count(),1,'guardar iniciales crea un solo registro');
  assert.equal(await page.locator('#scores .arcade-scoreboard-rows .rank-1 span:nth-child(2)').textContent(),'ABC');
  const actualScore=String(Number(await page.locator('#sMine').textContent())).padStart(3,'0');
  assert.equal(await page.locator('#scores .arcade-scoreboard-rows .rank-1 span:nth-child(3)').textContent(),actualScore,'Top 10 refleja el puntaje real sin inventarlo');
  // Guardar las iniciales conserva la puntuación en las cuatro tablas.
  const localRank=await page.evaluate(()=>JSON.parse(localStorage.getItem('icmx-lab-ranking-v1')));
  assert.equal(localRank.v,1);
  assert.equal(localRank.ini,'ABC');
  assert.deepEqual([localRank.cards,localRank.designs,localRank.duplicates,localRank.ratings],
   await page.locator('#scores #sMine, #recordDesigns, #recordDuplicates, #recordRatings')
    .evaluateAll(els=>els.map(el=>Number(el.textContent))),
   'las cuatro puntuaciones se guardan juntas sin guardar cartas');
  const scenarios=[
   ['designs','DISEÑOS','recordDesigns'],
   ['duplicates','REPETIDAS','recordDuplicates'],
   ['ratings','CALIFICADAS','recordRatings']
  ];
  for(const [metric,label,id] of scenarios){
   await page.locator('#scores .arcade-ranking-switch [data-score-metric="'+metric+'"]').click();
   assert.equal(await page.locator('#scoreRankColumn').textContent(),label);
   assert.equal(await page.locator('#scores [data-score-entry]').count(),1);
   assert.equal(await page.locator('#scores .arcade-scoreboard-rows .rank-1 span:nth-child(2)').textContent(),'ABC');
   assert.equal(await page.locator('#scores .arcade-scoreboard-rows .rank-1 span:nth-child(3)').textContent(),
    await page.locator('#'+id).textContent(),
    'Top 10 de '+label+' utiliza la cifra real del perfil');
  }
  await page.locator('#scores .arcade-ranking-switch [data-score-metric="cards"]').click();
  const schema=await page.evaluate(()=>{
   const previousDb=STORE.db,previousUid=STORE.uid;
   let captured=null;
   try{
    STORE.uid='qa-user';
    STORE.db={doc:path=>({set:data=>{captured={path,data};return Promise.resolve()}})};
    STORE.put();
   }finally{STORE.db=previousDb;STORE.uid=previousUid}
   return captured;
  });
  assert.equal(schema.path,'tiers/qa-user');
  assert.equal(schema.data.ini,'ABC');
  assert.deepEqual([schema.data.score,schema.data.designs,schema.data.duplicates,schema.data.ratings],
   [localRank.cards,localRank.designs,localRank.duplicates,localRank.ratings],
   'el proveedor existente recibe todas las métricas sin cambiar colecciones de cartas');
  assert.equal(schema.data.v,6,'conserva versión de registro compatible');
  await page.waitForTimeout(1800);
  await page.screenshot({path:'qa/screenshots/records-top10-'+width+'.png',fullPage:true});
  await page.locator('#scores .arcade-ranking-switch [data-score-metric="duplicates"]').click();
  await page.screenshot({path:'qa/screenshots/records-repetidas-'+width+'.png',fullPage:true});
  await page.locator('#scores .arcade-ranking-switch [data-score-metric="ratings"]').click();
  await page.screenshot({path:'qa/screenshots/records-calificadas-'+width+'.png',fullPage:true});
  // Ranking real: cada columna ordena por su métrica, sin confundir registros antiguos con 0.
  const rankingOrder=await page.evaluate(()=>{
   const original=STORE.docs,selection=selectedRanking;
   const seen={};
   try{
    STORE.docs=[
     {v:6,ini:'AAA',score:40,designs:3,duplicates:12,ratings:1},
     {v:6,ini:'ZZZ',score:20,designs:7,duplicates:2,ratings:8},
     {v:6,ini:'OLD',score:100}
    ];
    for(const metric of ['cards','designs','duplicates','ratings']){
     selectedRanking=metric;renderScores();
     seen[metric]=[...document.querySelectorAll('#scores [data-score-entry]')].map(e=>e.children[1].textContent);
    }
   }finally{STORE.docs=original;selectedRanking=selection;renderScores()}
   return seen;
  });
  assert.deepEqual(rankingOrder,{
   cards:['OLD','AAA','ZZZ'],
   designs:['ZZZ','AAA'],
   duplicates:['AAA','ZZZ'],
   ratings:['ZZZ','AAA']
  },'los cuatro Top 10 se ordenan independientemente y omiten métricas ausentes de versiones anteriores');
  await page.reload({waitUntil:'domcontentloaded'});
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('icmx-lab-ranking-v1'))),localRank,
    'el ranking local sobrevive a recargar el navegador');
  // El selector y los Récords no deben tocar las cartas reales, abrir sesiones ni emitir RPC.
  const saved=await page.evaluate(()=>({
    real:localStorage.getItem('icmx-album2'),
    preview:sessionStorage.getItem('icmx-preview-perfil-20261120'),
    accidental:localStorage.getItem('icmx-preview-perfil-20261120')
  }));
  assert.deepEqual(JSON.parse(saved.real).have,{abuket_b:3});
  assert.ok(saved.preview===null||typeof saved.preview==='string', 'preview remains isolated from the real game');
  assert.equal(saved.accidental,null);
  assert.deepEqual(supabaseCalls,[],'preview must not reach Supabase');
  // Probar el motor de presentación con cartas sintéticas SIN abrir ni emitir sobres.
  await page.locator('#onSkip').click();
  const packState=await page.evaluate(()=>{
   const state=JSON.stringify(S.have);
   go('pack');
   return {state,variant:document.getElementById('pk').dataset.packVariant,
    variants:Object.keys(PACK_PRESENTATIONS)};
  });
  assert.equal(packState.variant,'standard','sobre normal en todas las aperturas reales');
  assert.deepEqual(packState.variants,['standard','gold'],'la piel dorada está preparada para el futuro');
  await page.evaluate(()=>setPackPresentation('gold'));
  assert.equal(await page.locator('#pk').getAttribute('data-pack-variant'),'gold');
  assert.match(await page.locator('#pk .pkimg').getAttribute('alt'),/Sobre dorado/);
  assert.notEqual(await page.locator('#pk .pkimg').evaluate(el=>getComputedStyle(el).filter),'none','sobre dorado visualmente diferenciado');
  await page.screenshot({path:'qa/screenshots/sobre-dorado-reservado-'+width+'.png',fullPage:true});
  await page.evaluate(()=>resetPack());
  assert.equal(await page.locator('#pk').getAttribute('data-pack-variant'),'standard','la vista dorada no afecta la siguiente apertura');

  for(const [variant,title] of [['e','HOLO'],['r','DORADA'],['f','ILUSTRACIÓN']]){
   const prepared=await page.evaluate(v=>{
    const card=CARDS.find(c=>c.v===v&&c.img&&DB[c.d]&&!DB[c.d].bx);
    if(!card)return null;
    hand=[{...card,_new:true,_dnew:true,_prev:[],_doneB:false}];
    idx=0;REV=new Set([0]);CINEMATIC_SHOWN.clear();icAwardsSeen.clear();
    showCard();
    return {id:card.k,title:document.querySelector('.dx-cinema-overlay strong')?.textContent};
   },variant);
   assert.ok(prepared,'hay carta ilustrada de clase '+variant);
   assert.equal(prepared.title,title,'presentación propia para '+title);
   assert.equal(await page.locator('#disc.dx-cinema .dx-cinema-overlay').count(),1,'animación disparada una vez');
   await page.waitForTimeout(330);
   await page.screenshot({path:'qa/screenshots/revelacion-'+variant+'-'+width+'.png',fullPage:true});
   await page.evaluate(()=>showCard());
   assert.equal(await page.locator('#disc .dx-cinema-overlay').count(),0,'no repite la animación al regresar a la carta');
   await page.locator('#dcCard').click();
   assert.equal(await page.locator('#zoom[open]').count(),1,'la miniatura abre carta grande');
   assert.equal(await page.locator('#zFx').getAttribute('role'),'button');
   await page.locator('#zFx').click();
   assert.equal(await page.locator('#zoom[open]').count(),0,'tocar la misma carta grande regresa a la revelación');
  }
  await page.locator('#dcCard').click();
  await page.locator('#zFx').focus();
  await page.keyboard.press('Enter');
  assert.equal(await page.locator('#zoom[open]').count(),0,'el teclado también regresa tocando la carta');
  assert.equal(await page.evaluate(()=>JSON.stringify(S.have)),packState.state,'animaciones y sobre dorado no modifican el inventario');
  assert.deepEqual(exceptions,[],'sin excepciones en onboarding, zoom, rarezas ni envolturas');
  console.log('✓ Vista Mi perfil en '+width+'px, bienvenida, sobre dorado reservado, zoom reversible y rarezas animadas');
  await page.close();
 }
}finally{
 await browser.close();
 await new Promise(ok=>server.close(ok));
}
