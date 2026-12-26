"""Carta de descuento sobre la Tienda en el menú. Todo simulado: sin red ni progreso real."""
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
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(891,1093),(1280,800),(844,390)):
  for name,bonus,free,c0,text in(('20',20,None,cat(),'$299 $239.20'),('40',40,None,cat(),'$299 $179.40'),('desde',20,None,cat(23900),'Desde $299 $191.20'),('sinred',30,None,None,'30% menos'),('gratis',20,True,cat(),'Playera gratis'),('nada',None,None,cat(),'Encuentra tu talla')):
   state['cat']=c0;c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
   g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'",timeout=30000);g.evaluate(SET,[bonus,free])
   t=g.locator('#mFan>[data-mode=tienda]');expect(t.locator('.lab span')).to_contain_text(text,timeout=8000);expect(t.locator('.mb-card')).to_have_count(1 if name!='nada' else 0)
   expect(g.locator('#mGo')).to_have_text({'gratis':'ELEGIR MI PLAYERA','nada':'VER PLAYERAS'}.get(name,f'USAR MI {bonus}%'))
   g.wait_for_timeout(500)
   if shots and name in('20','gratis','nada'):g.screenshot(path=f'{shots}/menu-{w}-{name}.png')
   if name!='nada':
    m=g.evaluate("()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),c=r('#mFan>[data-mode=tienda] .mb-card'),l=r('#mFan>[data-mode=tienda] .lab small'),h=r('#homePlayerCards').bottom;return [c.right<=innerWidth,innerHeight<500||(()=>{const p=document.querySelector('.mb-price'),k=document.createRange();k.selectNodeContents(p.firstChild.nodeType===3?p:p.querySelector('s')||p);const b=document.querySelector('#mFan>[data-mode=tienda] .lab b'),x=document.createRange();x.selectNodeContents(b);return c.left>=x.getBoundingClientRect().right&&c.bottom<=p.getBoundingClientRect().top+4})(),document.querySelector('.mb-card').naturalWidth>0,Math.round(c.top),Math.round(h),Math.round(c.bottom),Math.round(l.top)]}");assert all(m[:3]),(w,name,m)
    g.evaluate("mi=0;renderHome()");expect(g.locator("#mTabs>[data-mode=tienda]")).to_have_attribute("data-off","Gratis" if free else f"{bonus}%");g.wait_for_timeout(450)
    if shots and name=='20':g.screenshot(path=f'{shots}/menu-{w}-inicio.png')
    g.evaluate("()=>{cloudSync.myBonus=async()=>null;cloudSync.myFree=async()=>null;go('home')}");expect(t.locator('.mb-card')).to_have_count(0);expect(t.locator('.lab span')).to_have_text('Encuentra tu talla');expect(g.locator('#mTabs>[data-off]')).to_have_count(0)
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,name);assert not errs,errs;c.close()
 b.close();print('PASS menú: 20, 40, precios distintos, sin catálogo, gratis y sin carta; cinco pantallas.')
