"""Sobres listos y cartas nuevas en el menú. Todo simulado: sin red ni progreso real."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';ex=int(time.time()*1000)+30*864*10**5
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS');state={}
def cat(o=None):return [dict(id=i,name=i,price=29900,offerPrice=None,effectivePrice=e,active=True,mockup=None,stock=dict(S=1,M=1,L=0,XL=0)) for i,e in(('samus',29900),('hyrule',o or 29900))]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=state['cat']) if state['cat'] else r.fulfill(status=500,headers=H)
 r.abort()
SET="""([b,f])=>{cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',myBonus:async()=>b&&{id:'b1',pct:b,packId:'p',expiresAt:%d,reserved:false},myFree:async()=>f&&{id:'f1',pct:100,packId:'p',expiresAt:%d,reserved:false}};tiendaOpen=true;go('home');mi=MODES().findIndex(m=>m.id==='tienda');renderHome()}"""%(ex,ex)
MOCK="""()=>{cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',navidadPending:()=>false,navidadState:async()=>null,myBonus:async()=>({id:'b1',pct:20,packId:'p',expiresAt:%d,reserved:false}),myFree:async()=>null};ngRemote={uid:'qa',state:{have:{},next:0,extra:0,revision:1,offset:0,active:true}};tiendaOpen=true;S.welcomeLeft=0;S.extra=0;S.freeCycle=packCycle();S.freeUsed=0;localStorage.setItem('icmx-album-visto-qa','[]');for(const k of ['hyrule_f','sonic_b','kame_b'])S.have[k]=1;mi=0;go('home')}"""%ex
FIT="()=>[...document.querySelectorAll('.has-state .lab')].every(l=>l.scrollWidth<=l.clientWidth+1)"
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(844,390),(320,640),(891,1093)):
  state['cat']=cat();c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();g.clock.install(time='2026-12-15T12:00:00-06:00');errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&ngCollection",timeout=30000);g.evaluate(MOCK)
  tile=lambda m:g.locator(f'#mFan>[data-mode={m}] .lab span');tab=lambda m:g.locator(f'#mTabs>[data-mode={m}]')
  expect(tile('pack')).to_contain_text('2 sobres listos');expect(tile('event')).to_contain_text('1 sobre listo');expect(tile('album')).to_contain_text('3 cartas nuevas')
  for m,v in(('pack','Sobres, 2 sobres listos'),('event','Evento, 1 sobre listo'),('album','Álbum, 3 cartas nuevas')):expect(tab(m)).to_have_attribute('aria-label',v)
  assert g.evaluate("document.querySelectorAll('#mTabs svg').length===MODES().length&&document.querySelectorAll('#mTabs .me-w[data-n]').length===4")
  def ver(m,n):
   g.evaluate("m=>{mi=MODES().findIndex(x=>x.id===m);renderHome()}",m);g.wait_for_timeout(550);assert g.evaluate(FIT),(w,m)
   if shots:g.screenshot(path=f'{shots}/est-{w}-{n}.png')
  for m in('pack','event','album','tienda'):ver(m,m)
  g.evaluate("()=>{S.freeUsed=1;ngRemote.state.next=Date.now()+9e6}");expect(tile('pack')).to_contain_text('1 sobre listo');expect(tile('event')).to_contain_text('Sobre en 02:')
  g.evaluate("()=>{S.freeUsed=2}");expect(tile('pack')).to_contain_text('Sobre en ');ver('pack','espera')
  n="()=>[...document.querySelectorAll('#mTabs .me-w[data-n]')].map(e=>e.parentNode.dataset.mode+':'+e.dataset.n).join()"
  casa=lambda:(g.evaluate("go('home')"),g.wait_for_timeout(150),g.evaluate(n))[2]
  assert g.evaluate(n)=='tienda:20%,album:3',g.evaluate(n)
  g.evaluate("go('album')");g.wait_for_timeout(150);x=casa();assert x=='tienda:20%',x;expect(tile('album')).to_have_text('3 cartas obtenidas')
  g.evaluate("go('tienda')");g.wait_for_timeout(150);x=casa();assert x=='tienda:20%',x
  g.evaluate("()=>{S.freeUsed=0;ngRemote.state.next=Date.now()-5}");x=casa();assert x=='pack:2,tienda:20%,event:1',x
  g.evaluate("go('pack')");g.wait_for_timeout(150);x=casa();assert x=='tienda:20%,event:1',x # entrar basta, aunque no abras
  g.evaluate("()=>{S.freeUsed=1}");x=casa();assert x=='tienda:20%,event:1',x;expect(tile('pack')).to_contain_text('1 sobre listo')
  g.evaluate("()=>{S.extra=1}");x=casa();assert x=='pack:2,tienda:20%,event:1',x # llegó un sobre nuevo
  g.evaluate("go('event')");g.wait_for_timeout(150);x=casa();assert x=='pack:2,tienda:20%',x
  assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close();print('PASS estado: listos, uno, espera, nuevas y vistas; cuatro pantallas.')
