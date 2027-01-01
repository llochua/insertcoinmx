"""Evento completado: resumen, aviso único en el menú, menú y álbum. Todo simulado: sin red ni progreso real."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';shots=os.environ.get('SHOTS')
def route(r):
 u=r.request.url
 if not u.startswith(O):return r.abort()
 f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
 if f.is_dir():f=f/'index.html'
 return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
MOCK="""missing=>{cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',navidadPending:()=>false,navidadState:async()=>null,myBonus:async()=>null,myFree:async()=>null};
const have={};for(const d of NG_DESIGNS.filter(d=>seasonOf(d)==='navidad'))for(const v of VL)if(d.id+'_'+v!==missing)have[d.id+'_'+v]=1;
if(missing!=='ngnavidadgamer_l')have.ngnavidadgamer_l=1;
ngRemote={uid:'qa',state:{have,next:0,extra:0,revision:1,offset:0,active:true}};S.welcomeLeft=0;localStorage.setItem(NG_POP,today());S.ini='QAX';needsEntryAccess=()=>false}"""
SUM="""()=>{go('eventpack');ngRemote.state.have.ngneo_f=1;hand=['ngneo_f','nghyrule_b','nggameover_b'].map((k,i)=>({...NG_CARDS[k],_new:!i,_prev:[],_dnew:false}));lastOpenedPack={kind:'navidad'};$('env').style.display='none';showSum()}"""
def shot(g,w,n):
 if shots:g.screenshot(path=f'{shots}/ev-{w}-{n}.png')
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(844,390),(1280,800)):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();g.clock.install(time='2026-12-15T12:00:00-06:00');errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  def load(missing):
   g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&ngCollection",timeout=30000);g.evaluate(MOCK,missing)
  fits=lambda:g.evaluate('document.documentElement.scrollWidth<=innerWidth')
  home=lambda:(g.evaluate("()=>{mi=1;onStarted=true;go('home')}"),g.wait_for_timeout(400))
  box=g.locator('#evDone');tile=g.locator('#mFan>[data-mode=event] .lab span')
  # 24 de 25: nada cambia; la carta que falta cierra el evento en el resumen.
  load('ngneo_f');home();expect(box).not_to_be_visible();expect(tile).to_contain_text('1 sobre listo');expect(tile).to_contain_text('24 de 25');shot(g,w,'menu24')
  g.evaluate("go('album')");expect(g.locator('[data-album-key="@navidad"]')).to_have_text('Navidad Gamer24/25');g.locator('[data-album-key="@navidad"]').scroll_into_view_if_needed();g.wait_for_timeout(900);shot(g,w,'album24')
  g.evaluate("()=>{ngRemote.state.offset=Date.parse('2027-01-05')-Date.now();renderAlbum()}");expect(g.locator('[data-album-key="@navidad"]')).to_have_text('Navidad Gamer24/25');g.evaluate('()=>{ngRemote.state.offset=0}')
  g.evaluate(SUM);h2=g.locator('#sum .rs-finish h2');expect(h2).to_have_text('¡Evento completado!');expect(g.locator('#sum .rs-finish-top')).to_contain_text('25 DE 25')
  assert g.locator('#sum .ev-grid li').count()==25;g.wait_for_function("(q=>{const a=[...document.querySelectorAll(q+' .ev-grid .fx')];return a.length===25&&a.every(f=>{const i=[...f.querySelectorAll('img[src]')];return (i.length||f.dataset.k.endsWith('_l'))&&i.every(x=>x.complete&&x.naturalWidth)})})('#sum')")
  assert fits();g.wait_for_timeout(1500);shot(g,w,'resumen');g.evaluate('showSum()');expect(h2).to_have_text('¡Evento completado!');assert g.locator('#sum .ev-sum').count()==1
  # El siguiente sobre es normal y el menú ya no repite el aviso.
  g.evaluate("()=>{hand=hand.map(c=>({...c,_new:false}));showSum()}");expect(h2).to_have_text('¡Sobre completado!')
  home();expect(box).not_to_be_visible();expect(tile).to_contain_text('Evento completado');expect(tile).to_contain_text('25 de 25')
  assert g.evaluate("!document.querySelector('#mTabs [data-mode=event] .me-w').dataset.n");shot(g,w,'menu')
  # Quien ya la tenía completa: aviso al entrar, una sola vez.
  g.evaluate('localStorage.clear()');load('ngnavidadgamer_l');home();expect(box).not_to_be_visible() # sin la secreta: 24 de 25, sin aviso
  load(None);home();expect(box).to_be_visible();assert 'Legendary' not in box.inner_text()
  g.wait_for_function("(q=>{const a=[...document.querySelectorAll(q+' .ev-grid .fx')];return a.length===25&&a.every(f=>{const i=[...f.querySelectorAll('img[src]')];return (i.length||f.dataset.k.endsWith('_l'))&&i.every(x=>x.complete&&x.naturalWidth)})})('#evDone')");assert g.evaluate("(e=>e.scrollWidth<=e.clientWidth)(document.querySelector('#evDone'))");g.wait_for_timeout(1200);shot(g,w,'aviso')
  box.locator('.rs-main').click();expect(box).not_to_be_visible();expect(g.locator('[data-album-key="@navidad"]')).to_contain_text('Completado')
  g.locator('[data-album-key="@navidad"]').scroll_into_view_if_needed();g.wait_for_timeout(700);shot(g,w,'album');home();expect(box).not_to_be_visible()
  # Terminado el evento, la marca del álbum se queda.
  g.evaluate("()=>{ngRemote.state.offset=Date.parse('2027-01-05')-Date.now();go('album')}");expect(g.locator('[data-album-key="@navidad"]')).to_contain_text('Completado')
  if w==390 and shots:
   g.evaluate("()=>{deliver=async cv=>{window.__img=cv.toDataURL('image/png')};document.fonts.ready}")
   g.evaluate("()=>shareGrid('EVENTO COMPLETADO',[...VL.flatMap(v=>NG_DESIGNS.filter(d=>d.original!=='navidadgamer'&&!d.season).map(d=>d.id+'_'+v)),...[...VL,'l'].map(v=>'ngnavidadgamer_'+v)],'x.png')")
   import base64;Path(shots,'ev-share.png').write_bytes(base64.b64decode(g.evaluate('window.__img').split(',')[1]))
  assert not errs,errs;c.close()
 b.close();print('PASS evento completado: resumen, aviso único, menú y álbum; cuatro pantallas.')
