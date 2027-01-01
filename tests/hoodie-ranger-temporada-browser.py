"""Hoodie Ranger en el juego: antes, durante y después de enero. Servidor simulado; sin red ni progreso real."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';shots=os.environ.get('SHOTS')
def route(r):
 u=r.request.url
 if not u.startswith(O) or 'cloud-sync.mjs' in u:return r.abort() # la nube la simula MOCK
 f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
 if f.is_dir():f=f/'index.html'
 return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
REAL=re.search(r'^function openPack\(\)\{[\s\S]*?^\}',(ROOT/'index.html').read_text(),re.M).group(0).replace('function openPack()','openPack=function()',1)
# Servidor de juguete con las reglas reales de cuotas; salida fija para comprobar las caras.
MOCK="""o=>{window.calls=[];const T=()=>Date.now()+(o.skew||0),win={navidad:[Date.parse('2026-12-01T06:00Z'),Date.parse('2027-01-01T06:00Z')],hoodieranger:[Date.parse('2027-01-01T06:00Z'),Date.parse('2027-02-01T06:00Z')]};
const db=window.db={navidad:{have:{nggameover_b:2,nghyrule_f:1,ngnavidadgamer_e:1},next:0,extra:0,revision:3},hoodieranger:{have:{},next:0,extra:0,revision:0,...(o.ranger||{})}};
const live=k=>T()>=win[k][0]&&T()<win[k][1],pay=k=>({...structuredClone(db[k]),active:live(k),serverNow:T()});window.give=o.give||['rangernegra_b','rangerroja_e','rangerazul_f'];
cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',navidadPending:()=>false,myBonus:async()=>null,myFree:async()=>null,
 navidadState:async(p,k='navidad')=>{calls.push('state:'+k);return o.down?null:{uid:'qa',season:k,state:pay(k)}},
 navidadAction:async(a,rev,k='navidad')=>{calls.push(a+':'+k);const d=db[k];if(o.fail)return {status:'pending'};if(!live(k))return {status:'inactive',uid:'qa',season:k,state:pay(k)};
  const fresh=[];if(d.next<=T())d.next=T()+216e5;else if(d.extra>0)d.extra--;else return {status:'no_packs',uid:'qa',season:k,state:pay(k)};
  const cards=k==='navidad'?['nggameover_e','nghyrule_b','ngneo_b']:give;for(const c of cards){if(!d.have[c])fresh.push(c);d.have[c]=(d.have[c]||0)+1}d.revision++;return {status:'issued',cards,new_cards:fresh,uid:'qa',season:k,state:pay(k)}}};
S.welcomeLeft=0;S.ini='QAX';needsEntryAccess=()=>false;onStarted=true;soundMuted=true;localStorage.setItem(NG_POP,today());if(!o.night)localStorage.setItem(RANGER_NIGHT,'x');ngRemote=ngPast=null;ngLastFetch=0;ngFetching=false;go('home')}"""
def shot(g,w,n):
 if shots:g.screenshot(path=f'{shots}/hr-{w}-{n}.png')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
 def nueva(w,h,cuando,reduced='no-preference',real=False):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion=reduced,has_touch=w<700);c.route('**/*',route);g=c.new_page();g.errs=[];g.on('pageerror',lambda e:g.errs.append(str(e)));g.clock.install(time=cuando)
  if real:
   g.goto(O+'/index.html',wait_until='load');g.wait_for_function("typeof ngCollection!=='undefined'&&ngCollection&&window.icmxEventComplete");g.evaluate("()=>{for(const i of['title','onb'])$(i)?.classList.remove('on');$('entryAccount').hidden=true;if($('icmxGuestGate'))$('icmxGuestGate').hidden=true}");return c,g
  g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&ngCollection",timeout=30000);return c,g
 def listo(g,o):
  g.evaluate(REAL);g.evaluate(MOCK,o);g.evaluate('ngRefresh(true)');g.wait_for_function('ngSynced()&&ngPastReady()');g.evaluate("go('home')")
 fits=lambda g:g.evaluate('document.documentElement.scrollWidth<=innerWidth')
 def vuela(g):
  f=g.frame_locator('#rangerBurst iframe');g.wait_for_function("$('rangerBurst').classList.contains('on')",timeout=12000);expect(f.locator('#final')).to_have_class('t si',timeout=20000);g.wait_for_timeout(700);return f
 caras=lambda g:g.evaluate("document.querySelector('#rangerBurst iframe').contentWindow.__q.caras()")
 def toca(g):
  q=g.locator('#pk').bounding_box();g.mouse.click(q['x']+q['width']*.6,q['y']+q['height']*.6)
 # 1. En diciembre no asoma nada de Hoodie Ranger.
 c,g=nueva(390,844,'2026-12-31T20:00:00-06:00');listo(g,{})
 assert g.evaluate("ngKey()+calls.filter(x=>x.includes('ranger')).length")=='navidad0'
 expect(g.locator('#mFan>[data-mode=event] .lab span')).to_contain_text('hasta el 31 dic');g.evaluate("go('album')")
 assert g.evaluate("!document.querySelector('#grid').textContent.includes('Ranger')&&!document.querySelector('[data-album-key=\"@hoodieranger\"]')")
 # 2. Medianoche con el juego abierto: cambia sola y Navidad se queda.
 g.evaluate("go('home')");pino=g.evaluate("document.querySelector('#mTabs [data-mode=event] svg').innerHTML")
 g.evaluate("go('eventpack')");expect(g.locator('#pkMeta')).to_contain_text('Navidad Gamer')
 g.clock.set_system_time('2027-01-01T00:00:05-06:00');g.wait_for_function("ngKey()==='hoodieranger'&&ngSynced()&&ngPastReady()",timeout=20000)
 expect(g.locator('#pkMeta')).to_contain_text('Hoodie Ranger');assert g.evaluate("$('pk').dataset.packVariant==='hoodieranger'&&ngCount(NG_CARDS.nggameover_b)===2")
 g.evaluate("go('home')");g.wait_for_timeout(300);assert g.evaluate("document.querySelector('#mTabs [data-mode=event] svg').innerHTML")!=pino
 assert not g.errs,g.errs;c.close()
 # 2b. Última noche: si el próximo sobre ya no alcanza, se cuenta hacia el evento nuevo; el canje sigue.
 c,g=nueva(390,844,'2026-12-31T22:30:00-06:00');listo(g,{});g.evaluate("()=>{db.navidad.next=Date.now()+5*36e5;db.navidad.have.nggameover_b=20;ngLastFetch=0}");g.evaluate('ngRefresh(true)');g.wait_for_function('ngCloses()>0');g.evaluate("go('home')");g.wait_for_timeout(1200)
 expect(g.locator('#mFan>[data-mode=event] .lab span')).to_contain_text('Nuevo evento en 01:2');g.evaluate("()=>{mi=MODES().findIndex(m=>m.id==='event');renderHome()}");g.wait_for_timeout(600);shot(g,390,'ultima-menu')
 g.evaluate("go('eventpack')");g.wait_for_timeout(1200);expect(g.locator('#packStateLabel')).to_have_text('NUEVO EVENTO EN');expect(g.locator('#packStateValue')).to_contain_text('01:2');expect(g.locator('#packTrade')).to_be_visible();shot(g,390,'ultima-sobre')
 g.evaluate("()=>{db.navidad.next=Date.now()+36e5;ngLastFetch=0}");g.evaluate('ngRefresh(true)');g.wait_for_timeout(1300);expect(g.locator('#packStateLabel')).to_have_text('PRÓXIMO SOBRE EN');assert not g.errs,g.errs;c.close()
 # 3. Reloj del teléfono mal puesto: manda el servidor.
 c,g=nueva(390,844,'2026-12-20T12:00:00-06:00');g.evaluate(MOCK,{'skew':14*864e5});g.evaluate('ngRefresh(true)');g.wait_for_function("ngKey()==='hoodieranger'&&ngSynced()&&ngPastReady()",timeout=20000);assert g.evaluate("ngCount(NG_CARDS.nghyrule_f)")==1;assert not g.errs,g.errs;c.close()
 for w,h in((390,844),(320,568),(844,390),(1280,800)):
  c,g=nueva(w,h,'2027-01-02T12:00:00-06:00');listo(g,{});tile=g.locator('#mFan>[data-mode=event] .lab span')
  expect(tile).to_contain_text('1 sobre listo');expect(tile).to_contain_text('Hoodie Ranger');expect(tile).to_contain_text('hasta el 31 ene')
  g.evaluate("()=>{mi=MODES().findIndex(m=>m.id==='event');renderHome()}");g.wait_for_timeout(700);shot(g,w,'menu');assert fits(g)
  assert g.evaluate("()=>{soundMuted=false;musicAllowed=true;go('eventpack');const a=musicWanted;go('home');const b=musicWanted;soundMuted=true;musicStop();return a+b}")=='rangergeneral'
  # Un toque en cualquier parte abre; a medio deslizón el cierre se queda donde va.
  g.evaluate("go('event')");g.wait_for_function('ngReady()&&ICMX_RANGER_ZIPPER.ready()&&burst&&!!burst.play');g.wait_for_timeout(400);shot(g,w,'sobre');box=g.locator('#pk').bounding_box();x,y=box['x']+box['width']*.7,box['y']+box['height']*.45
  g.mouse.move(x,y);g.mouse.down();g.mouse.move(x,y+box['width']*.3,steps=5);assert .3<g.evaluate('tear.p')<.75;g.wait_for_timeout(120);shot(g,w,'cierre');g.mouse.up();f=vuela(g);shot(g,w,'vuelan');assert caras(g)==[480,420,420];f.locator('#ver').click();expect(g.locator('#rangerBurst')).not_to_be_visible()
  g.wait_for_function("$('env').style.display==='none'",timeout=9000)
  print(w,g.evaluate("[calls,hand.map(c=>[c.k,c.season]),cur,ngPack]")) if os.environ.get('DBG') else 0
  assert g.evaluate("calls.includes('open:hoodieranger')&&hand.length===3&&NG_CARDS[hand[0].k].season==='hoodieranger'");g.wait_for_timeout(1500);shot(g,w,'carta')
  g.evaluate("()=>{$('disc').classList.remove('on');showSum()}");g.wait_for_timeout(1300);expect(g.locator('#sum .rs-finish-top')).to_contain_text('HOODIE RANGER');assert fits(g);shot(g,w,'resumen')
  assert g.evaluate("ngPoints()")==10+25+100+10+100+25
  g.evaluate("go('album')");g.wait_for_timeout(300);d=g.locator('.album-season-divider');assert d.all_text_contents()==['Hoodie Ranger3/25','Navidad Gamer3/25'],d.all_text_contents()
  assert g.locator('#grid .dt[data-album-key^=ranger]').count()==6;assert 'Los seis' not in g.locator('#grid').inner_text()
  d.first.scroll_into_view_if_needed();g.wait_for_timeout(1200);shot(g,w,'album');assert fits(g)
  g.evaluate("openFicha('rangerroja')");g.wait_for_timeout(700);shot(g,w,'ficha');g.evaluate("closeFicha()");g.evaluate("openCard('rangerroja_e')");g.wait_for_function("!$('zFx').classList.contains('is-loading')");g.wait_for_timeout(700);shot(g,w,'zoom')
  g.evaluate("openEditorial(NG_CARDS.rangernegra_e)");expect(g.locator('#editorialStoryText')).to_contain_text('deconstruirla');g.wait_for_timeout(500);shot(g,w,'relato')
  assert not g.errs,g.errs;c.close()
 # Perfil: las dos temporadas y las favoritas con miniatura propia.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{'ranger':{'have':{'rangernegra_b':1,'rangerroja_e':1,'rangerseis_l':1},'revision':1}});g.evaluate("go('profile')");g.wait_for_timeout(1800)
 assert g.locator('.pf-cols .pf-col:visible h3').all_text_contents()[1:]==['Hoodie Ranger','Navidad Gamer'];assert g.locator('#profileShowcase button').first.get_attribute('data-k')=='rangerseis_l';assert g.locator('#profileShowcase .icmx-ranger').count()>=1;shot(g,390,'perfil')
 g.locator('#profileFavEdit').click();g.wait_for_timeout(1200);assert g.locator('#favGrid [data-k^=ranger]').count()==3;assert g.evaluate("[...document.querySelectorAll('#favGrid [data-k^=ranger] img')].every(i=>i.complete&&i.naturalWidth===270)");shot(g,390,'favoritas');assert not g.errs,g.errs;c.close()
 # 4. Legendary: secreta hasta que sale; los dos relatos y su lugar en el álbum.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{'give':['rangerseis_l','rangerseis_l','rangerrosa_b']});g.evaluate("go('event')");g.wait_for_function('ngReady()');g.wait_for_function('burst&&!!burst.play');g.locator('#openBtn').click();f=vuela(g);assert caras(g)==[420,420,480],caras(g);f.locator('#ver').click();g.wait_for_function("$('env').style.display==='none'",timeout=9000);g.wait_for_timeout(500)
 g.evaluate("$('dcBack').click()");g.wait_for_selector('.lg-reveal .icmx-ranger');expect(g.locator('#disc')).to_contain_text('Hoodie Ranger');g.wait_for_timeout(3600);shot(g,390,'legendary')
 g.evaluate("()=>{$('disc').classList.remove('on');showSum()}");g.wait_for_timeout(900);g.evaluate("go('album')");g.wait_for_timeout(900);assert g.locator('[data-album-key=rangerseis].done').count()==1;shot(g,390,'album-legendary')
 assert g.evaluate("Object.values(NG_CARDS).filter(c=>c.season==='hoodieranger'&&storyFor(c)).map(c=>c.k).sort().join()==='rangernegra_e,rangernegra_r'&&storyFor(NG_CARDS.rangernegra_r).includes('mi papá')")
 g.evaluate("()=>{deliver=async cv=>{window.__img=cv.toDataURL('image/png')};return shareGrid('HOODIE RANGER',['rangerseis_l','rangerroja_e','rangernegra_b'],'x.png')}")
 if shots:
  import base64;Path(shots,'hr-share.png').write_bytes(base64.b64decode(g.evaluate('window.__img').split(',')[1]))
 assert not g.errs,g.errs;c.close()
 # Una nueva y dos repetidas: solo la nueva pasa a pantalla completa y el resumen trae las tres.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{'ranger':{'have':{'rangerazul_f':1,'rangernegra_b':3},'revision':1}});g.evaluate("go('event')");g.wait_for_function('ngReady()&&burst&&!!burst.play');toca(g);f=vuela(g);assert caras(g)==[480,420,480],caras(g);expect(f.locator('#ver')).to_have_text('Ver la nueva');expect(f.locator('#mesa')).to_contain_text('Ya la tienes ×4');shot(g,390,'mixto');f.locator('#mesa .n').click();expect(g.locator('#rangerBurst')).not_to_be_visible()
 assert g.evaluate("hand.length===1&&hand[0].k==='rangerroja_e'&&$('disc').classList.contains('cov')");g.wait_for_timeout(500);g.evaluate("$('dcReveal').click()");g.wait_for_timeout(4200);shot(g,390,'nueva-sola');g.evaluate("$('dcNext').click()");expect(g.locator('#sum')).to_be_visible();assert g.evaluate("hand.length===3");g.wait_for_timeout(900);shot(g,390,'resumen-mixto');assert not g.errs,g.errs;c.close()
 # Repetidas: aunque sean especiales, salen a la vista.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{'ranger':{'have':{'rangerroja_e':1,'rangerazul_f':1,'rangernegra_b':1},'revision':1}});g.evaluate("go('event')");g.wait_for_function('ngReady()&&burst&&!!burst.play');toca(g);f=vuela(g);assert caras(g)==[480,480,480];shot(g,390,'repetidas');expect(f.locator('#ver')).to_have_text('Ver resumen');expect(f.locator('#mesa .n')).to_have_count(0);g.mouse.click(195,350);expect(g.locator('#zoom')).to_be_visible();assert g.evaluate("zk==='rangerazul_f'&&$('rangerBurst').classList.contains('on')");g.wait_for_timeout(600);g.evaluate("$('zoom').close()");f.locator('#ver').click();expect(g.locator('#sum')).to_be_visible();assert g.evaluate("hand.length===3&&!opening&&!$('disc').classList.contains('on')");assert not g.errs,g.errs;c.close()
 # 5. Si el servidor no entrega, el sobre se vuelve a cerrar y no se pierde.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{'fail':True});g.evaluate("go('event')");g.wait_for_function('ngReady()&&ICMX_RANGER_ZIPPER.ready()');toca(g);g.wait_for_function("calls.includes('open:hoodieranger')");g.wait_for_function("tear.p===0&&!opening");assert g.evaluate("ngReady()&&$('env').style.display!=='none'");assert not g.errs,g.errs;c.close()
 # 6. Sobre normal: también con un toque.
 c,g=nueva(390,844,'2027-01-02T12:00:00-06:00');listo(g,{});g.evaluate("()=>{window.abiertos=0;openPack=()=>{abiertos++};canStartPack=()=>cur==='pack';go('pack')}");toca(g);g.wait_for_function('abiertos===1');g.evaluate("resetPack()")
 box=g.locator('#pk').bounding_box();x,y=box['x']+60,box['y']+box['height']*.8;g.mouse.move(x,y);g.mouse.down();g.mouse.move(x+70,y,steps=4);g.mouse.up();g.wait_for_function('abiertos===2');shot(g,390,'normal');assert not g.errs,g.errs;c.close()
 # 7. Medianoche: una sola vez, con el avance y el primer sobre reales.
 for w,h in((390,844),(844,390)):
  c,g=nueva(w,h,'2027-01-02T12:00:00-06:00',real=True);listo(g,{'night':True});night=g.locator('#rangerNight');expect(night).to_be_visible();f=g.frame_locator('#rangerNight iframe');expect(f.locator('#n')).to_have_text('3');expect(f.locator('#cuenta')).to_have_class('t si',timeout=9000);f.locator('#salta').click()
  g.wait_for_function("document.querySelector('#rangerNight iframe').contentWindow.__q.est().fase==='listo'",timeout=30000);g.mouse.click(w/2,h/2);expect(f.locator('#final')).to_have_class('t si',timeout=30000);g.wait_for_timeout(500);shot(g,w,'medianoche')
  assert g.evaluate("document.querySelector('#rangerNight iframe').contentWindow.__q.caras()")==[480,420,420] # común a la vista; las especiales nuevas, volteadas
  assert g.evaluate("calls.filter(x=>x==='open:hoodieranger').length")==1;f.locator('#ver').click();expect(night).to_have_count(0);g.wait_for_function("cur==='pack'&&($('disc').classList.contains('on')||$('stack').classList.contains('on'))");assert g.evaluate("!opening&&hand.length===3&&REV.size===0");g.wait_for_timeout(900);shot(g,w,'tras-medianoche')
  g.evaluate("go('home')");g.wait_for_timeout(500);expect(night).to_have_count(0);assert not g.errs,g.errs;c.close()
 # 8. En febrero: sin evento, con las cartas de las dos temporadas.
 c,g=nueva(390,844,'2027-02-03T12:00:00-06:00',real=True);listo(g,{'ranger':{'have':{'rangernegra_b':1},'revision':1},'night':True});assert g.evaluate("!MODES().some(m=>m.id==='event')");g.wait_for_timeout(300);expect(g.locator('#rangerNight')).to_have_count(0);g.evaluate("go('album')");assert g.locator('.album-season-divider').all_text_contents()==['Hoodie Ranger1/25','Navidad Gamer3/25'];assert g.locator('#grid .dt[data-album-key^=ranger]').count()==1;assert not g.errs,g.errs;c.close()
 b.close();print('PASS Hoodie Ranger: diciembre, medianoche, reloj, sobres, resumen, álbum, Legendary, fallas, estreno y febrero.')
