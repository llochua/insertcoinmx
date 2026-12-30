"""Guía de tallas y tela en la ficha. Todo simulado: sin red ni cobros."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS')
def item(i,n,m):return dict(id=i,name=n,price=29900,offerPrice=None,active=True,mockup=m,stock=dict(S=2,M=2,L=1,XL=0))
CAT=[item('polystation','PolyStation','mockups/polystation.webp'),item('controls','Controles','mockups/controls.webp')]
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
FILAS="[...document.querySelectorAll('.guia tbody tr')].map(r=>[...r.children].map(c=>c.textContent).join(' ')).join('|')"
CASOS=(('polystation','100% algodón','S 50 66|M 52 74|L 56 76|XL 61 77'),('controls','algodón con poliéster','S 47 69|M 52 72|L 55 77|XL 60 80'))
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROME') or None)
 for w,h in((320,640),(390,844),(1280,800)):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_function("catalogLoaded")
  for i,tela,filas in CASOS:
   g.evaluate("id=>openDetail(id)",i);guia=g.locator('#guiaTallas');btn=g.locator('#guiaBtn')
   expect(guia).to_be_hidden();expect(g.locator('.tela')).to_contain_text(tela);expect(g.locator('.tela')).to_contain_text('Edición limitada')
   if shots:g.wait_for_timeout(300);g.screenshot(path=f'{shots}/{w}-{i}-cerrada.png')
   btn.click();expect(guia).to_be_visible();expect(btn).to_have_attribute('aria-expanded','true');assert g.evaluate(FILAS)==filas,g.evaluate(FILAS)
   # Elegir talla conserva la guía abierta y marca su renglón.
   g.locator('[data-size=M]').click();expect(guia).to_be_visible();expect(g.locator('.guia .mia th')).to_have_text('M')
   guia.scroll_into_view_if_needed()
   if shots:g.wait_for_timeout(200);g.screenshot(path=f'{shots}/{w}-{i}-abierta.png')
   assert g.evaluate("()=>{const d=$('detailBody');return d.scrollWidth<=d.clientWidth}"),w
   g.locator('#guiaBtn').click();expect(guia).to_be_hidden();expect(g.locator('#addCartMobile')).to_be_enabled();g.evaluate("$('detailDialog').close()")
  assert not errs,errs;c.close()
 b.close();print('PASS guía de tallas: dos tablas, tela, talla marcada; 320, 390 y 1280.')
