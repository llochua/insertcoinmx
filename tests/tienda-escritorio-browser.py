"""La tienda se ve igual abierta directo que dentro del álbum, y sus ventanas no salen del marco. Portada con las dos opciones juntas."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS')
N=dict(polystation='PolyStation',arcade='Anatomía del Arcade',controls='Controles',hyrule='Hyrule',samus='Samus',neo='Neo Geo',nerv='NERV',zero='Zero')
CAT=[dict(id=i,name=n,price=29900,offerPrice=None,active=True,mockup=f'mockups/{i}.webp',stock=dict(S=2,M=2,L=1,XL=0)) for i,n in N.items()]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=CAT)
 r.abort()
RECT="s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}"
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROME') or None)
 for w,h in((1000,640),(1280,720),(1440,900),(1920,1080),(2560,1300),(390,844),(320,640),(820,1180)):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.route('**/*',route);errs=[]
  shot=lambda pg,n:shots and (pg.wait_for_timeout(500),pg.screenshot(path=f'{shots}/esc-{w}-{n}.png'))
  g=c.new_page();g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/',wait_until='domcontentloaded');g.wait_for_selector('#titleShopLink');shot(g,'portada')
  # Las dos opciones del inicio van juntas, con la misma letra y buen tamaño para el dedo.
  a,t=g.evaluate(RECT,'#title .tstart'),g.evaluate(RECT,'#titleShopLink');assert 0<=t[1]-a[3]<=16 and t[3]-t[1]>=44,(w,a,t)
  assert g.evaluate("getComputedStyle(document.querySelector('#titleShopLink')).fontFamily===getComputedStyle(document.querySelector('#title .tstart')).fontFamily")
  assert t[3]<=g.evaluate(RECT,'#title .ttick')[1],w
  g.evaluate("document.getElementById('title').classList.remove('on');");g.wait_for_function('tiendaOpen===true');g.evaluate("needsEntryAccess=()=>false;go('tienda')");assert g.evaluate("cur")=='tienda';f=None
  for _ in range(60):
   f=next((x for x in g.frames if '/tienda/' in x.url),None)
   if f:break
   g.wait_for_timeout(100)
  f.wait_for_function('catalogLoaded');g.wait_for_timeout(300);shot(g,'album')
  fr=g.evaluate(RECT,'#tiendaFrame');marco=g.evaluate(RECT,'.crt')
  card=f.evaluate(RECT,'.product');dentro=[card[0]+fr[0],card[1]+fr[1],card[2]+fr[0],card[3]+fr[1]]
  d=c.new_page();d.on('pageerror',lambda e:errs.append(str(e)));d.goto(O+'/tienda/',wait_until='domcontentloaded');d.wait_for_function('catalogLoaded');d.wait_for_timeout(300);shot(d,'directa')
  fuera=d.evaluate(RECT,'.product');cuerpo=d.evaluate(RECT,'body');assert d.evaluate('document.documentElement.scrollWidth<=innerWidth')
  if w>=1000:
   assert all(abs(x-y)<=1 for x,y in zip(marco,cuerpo)),(w,'marco',marco,cuerpo)
   assert all(abs(x-y)<=8 for x,y in zip(dentro,fuera)),(w,'tarjeta',dentro,fuera)
  else:assert cuerpo[0]==0 and abs(cuerpo[2]-w)<=1,(w,cuerpo)
  def cabe(s,n):
   d.wait_for_timeout(350);r=d.evaluate(RECT,s);m=10 if w>=1000 else 0
   assert r[0]>=cuerpo[0]+m-1 and r[1]>=cuerpo[1]+m-1 and r[2]<=cuerpo[2]-m+1 and r[3]<=cuerpo[3]-m+1,(w,n,r,cuerpo);shot(d,n)
  d.locator('.product-hit').first.click();cabe('#detailDialog','ficha')
  d.locator('#detailDialog [data-size=S]').click();d.evaluate('addCart();openCart()');cabe('#cartDialog','carrito')
  if w>=721:assert d.evaluate("getComputedStyle(document.querySelector('#cartDialog'),'::backdrop').backgroundColor").startswith('rgba('),(w,'la tienda debe verse detrás')
  d.locator('#continueCheckout').click();d.locator('#buyAsGuest').wait_for();cabe('#cartDialog','elegir')
  if w>=721:r=d.evaluate(RECT,'#cartDialog');assert r[3]-r[1]<=560,(w,'ventana con hueco',r)
  assert not errs,errs;c.close()
 b.close();print('PASS tienda: mismo marco dentro y fuera del álbum, ventanas dentro del marco y portada; ocho pantallas.')
