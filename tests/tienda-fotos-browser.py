"""Fotos reales en la tienda: orden, miniaturas, nota de accesorios y archivos. Sin red ni cobros."""
import os,re
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';shots=os.environ.get('SHOTS')
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
html=(ROOT/'tienda/index.html').read_text();FOTOS={k:int(n) for k,n in re.findall(r"(\w+):(\d)",re.search(r"const FOTOS=\{(.*?)\}",html)[1])}
assert {f.stem for f in (ROOT/'tienda/fotos').glob('*.webp')}=={f'{k}-{i+1}' for k,n in FOTOS.items() for i in range(n)}
SIN={'aku','bort','docecasas'}
CAT=[dict(id=i,name=i.title(),price=29900,offerPrice=None,active=True,mockup=None if i in SIN else f'mockups/{i}.webp',stock=dict(S=2,M=2,L=1,XL=0)) for i in FOTOS]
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
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'],executable_path=os.environ.get('CHROME') or None)
 for w,h in((320,640),(390,844),(820,1180),(1280,800)):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_function("catalogLoaded")
  # Ningún diseño se queda con el estampado suelto.
  expect(g.locator('.product')).to_have_count(len(FOTOS));expect(g.locator('.ref-label')).to_have_count(0)
  # Todas las portadas son la foto real; el mockup queda de segunda imagen.
  assert sorted(g.evaluate("[...document.querySelectorAll('.product .photo img')].map(x=>x.getAttribute('src'))"))==sorted(f'fotos/{i}-1.webp' for i in FOTOS)
  assert g.evaluate("imagenes(byId.controls).map(x=>x.src)")==['fotos/controls-1.webp','mockups/controls.webp','fotos/controls-2.webp']
  if shots:g.wait_for_timeout(500);g.screenshot(path=f'{shots}/fotos-{w}-lista.png')
  for i,n,nota in(('controls',3,[1,1,1]),('snes',2,[1,1]),('bort',1,[0]),('docecasas',2,[1,1]),('neo',2,[1,1])):
   g.evaluate("id=>openDetail(id)",i);m=g.locator('[data-foto]');expect(m).to_have_count(n if n>1 else 0)
   for k in range(n):
    if n>1:m.nth(k).click();expect(m.nth(k)).to_have_attribute('aria-pressed','true')
    expect(g.locator('.nota-accesorios')).to_have_count(nota[k]);g.wait_for_function("()=>{const x=document.querySelector('.galeria .photo img');return x.complete&&x.naturalWidth>0}")
    if shots and i in('controls','snes'):g.wait_for_timeout(250);g.screenshot(path=f'{shots}/fotos-{w}-{i}-{k}.png')
   if n>1:
    # Elegir talla no regresa a la primera imagen.
    src=g.locator('.galeria .photo img').get_attribute('src');g.locator('[data-size=M]').click();assert g.locator('.galeria .photo img').get_attribute('src')==src
   assert g.evaluate("()=>{const d=$('detailBody');return d.scrollWidth<=d.clientWidth}"),(w,i)
   g.evaluate("$('detailDialog').close()")
  # La nota se ve desde que abre la ficha, en todas las que tienen alguna foto con accesorios.
  con=[]
  for i in FOTOS:
   g.evaluate("id=>openDetail(id)",i)
   if g.locator('.nota-accesorios').count():con.append(i)
   expect(g.locator('.detail-body .color')).to_have_text(re.compile('^Color: .+'))
   assert g.evaluate("COLOR[detail.id].includes('jaspe')===JASPE.has(detail.id)"),i
   g.evaluate("$('detailDialog').close()")
  assert sorted(con)==['aku','controls','docecasas','humangamer','hyrule','neo','portatiles','snes','thankyou','triforce','zodiac'],con
  g.evaluate("openDetail('controls')");assert g.evaluate("fotoVista")==0;expect(g.locator('.tela')).to_be_attached()
  assert not errs,errs;c.close()
 b.close();print('PASS fotos reales: archivos, orden, miniaturas, accesorios; 320, 390, 820 y 1280.')
