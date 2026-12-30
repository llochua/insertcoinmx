"""Música de la tienda abierta directo; dentro del álbum la sigue controlando el álbum. Sin red ni cobros."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS');pedidos=[]
CAT=[dict(id='polystation',name='PolyStation',price=29900,offerPrice=None,active=True,mockup='mockups/polystation.webp',stock=dict(S=2,M=2,L=1,XL=0))]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u==O+'/marco':return r.fulfill(content_type='text/html',body='<iframe src="/tienda/index.html" style="width:380px;height:700px"></iframe>')
 if u.startswith(O):
  if u.endswith('.mp3'):pedidos.append(u)
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=CAT)
 r.abort()
SUENA="()=>!tiendaMusica.paused&&tiendaMusica.currentTime>0&&Math.abs(tiendaMusica.volume-.12)<.001"
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROME') or None)
 for w,h in((320,640),(360,740),(390,844),(451,900),(1280,800)):
  pedidos.clear();c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_function('catalogLoaded');s=g.locator('#snd')
  expect(s).to_be_visible();expect(s).to_have_attribute('aria-label','Silenciar música');assert not pedidos and g.evaluate('tiendaMusica.paused')
  assert g.evaluate("()=>{const x=document.querySelector('header.top');return document.documentElement.scrollWidth<=innerWidth&&[...x.children].filter(e=>e.offsetWidth).every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth-8})}"),w
  if shots:g.wait_for_timeout(300);g.screenshot(path=f'{shots}/musica-{w}.png')
  g.locator('.product-hit').first.click();g.wait_for_function(SUENA);assert g.evaluate('tiendaMusica.loop');g.locator('#detailDialog .close').click()
  s.click();assert g.evaluate("tiendaMusica.paused&&localStorage.getItem('icmx-sound-muted-v1')==='1'");expect(s).to_have_attribute('aria-label','Activar música')
  # El silencio se respeta al recargar.
  g.reload(wait_until='domcontentloaded');g.wait_for_function('catalogLoaded');g.locator('.product-hit').first.click();g.wait_for_timeout(300);assert g.evaluate('tiendaMusica.paused');g.locator('#detailDialog .close').click()
  s.click();g.wait_for_function(SUENA)
  # Al irse a otra pestaña se calla; al volver, sigue.
  V="v=>{Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}"
  g.evaluate(V,True);assert g.evaluate('tiendaMusica.paused');g.evaluate(V,False);g.wait_for_function(SUENA)
  # Dentro del álbum no hay segunda pista.
  g.goto(O+'/marco');f=g.frame(url=O+'/tienda/index.html');f.wait_for_function('catalogLoaded');assert f.evaluate("typeof tiendaMusica==='undefined'")
  assert not errs,errs;c.close()
 b.close();print('PASS música: primer toque, silencio guardado, otra pestaña y dentro del álbum; cinco pantallas.')
