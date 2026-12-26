"""Números de sobres y cartas nuevas en las pestañas del menú. Todo simulado: sin red ni progreso real."""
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
MOCK="""(b)=>{const st={uid:'qa',state:{have:{},next:0,extra:0,revision:1,offset:0,active:true}};cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',navidadPending:()=>false,navidadState:async()=>null,myBonus:async()=>b&&{id:'b1',pct:b,packId:'p',expiresAt:%d,reserved:false},myFree:async()=>null};ngRemote=st;tiendaOpen=true;S.welcomeLeft=0;S.extra=0;S.freeCycle=packCycle();S.freeUsed=0;localStorage.setItem('icmx-album-visto-qa',albumUniqueTotal());mi=0;go('home')}"""%ex
tabs="()=>Object.fromEntries([...document.querySelectorAll('#mTabs>*')].map(b=>[b.dataset.mode,b.dataset.count||b.dataset.off||'']))"
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(891,1093),(844,390)):
  state['cat']=cat();c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&ngCollection",timeout=30000);g.evaluate(MOCK,20)
  tab=lambda m:g.locator(f'#mTabs>[data-mode={m}]')
  expect(tab('pack')).to_have_attribute('data-count','2');expect(tab('event')).to_have_attribute('data-count','1');expect(tab('tienda')).to_have_attribute('data-off','20%');assert g.evaluate(tabs)['album']==''
  g.evaluate("()=>{for(const k of ['hyrule_f','sonic_b','kame_b'])S.have[k]=1;renderHome()}");expect(tab('album')).to_have_attribute('data-count','3');expect(tab('album')).to_have_attribute('aria-label','Álbum, 3 nuevas')
  g.wait_for_timeout(500)
  if shots:g.screenshot(path=f'{shots}/num-{w}.png')
  g.evaluate("()=>{mi=1;renderHome()}");g.wait_for_timeout(500)
  if shots:g.screenshot(path=f'{shots}/num-{w}-tienda.png')
  g.evaluate("()=>{S.freeUsed=1;ngRemote.state.next=Date.now()+9e6;renderHome()}");expect(tab('pack')).to_have_attribute('data-count','1');assert g.evaluate(tabs)['event']==''
  g.evaluate("()=>{S.freeUsed=2;ngRemote.state.extra=1;renderHome()}");assert g.evaluate(tabs)['pack']=='' and g.evaluate(tabs)['event']=='1'
  g.evaluate("go('album')");g.wait_for_timeout(300);g.evaluate("go('home')");assert g.evaluate(tabs)['album']=='',g.evaluate(tabs)
  t=g.evaluate(tabs);assert t['torneo']==t['tier']==t['scores']=='',t
  assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close();print('PASS números: 2, 1, cero, extra, álbum nuevo y visto; cuatro pantallas.')
