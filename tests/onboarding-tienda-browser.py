"""Bienvenida con la Tienda: tres pasos si está abierta, dos si no. Sin red ni progreso real."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';shots=os.environ.get('SHOTS');state={}
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
def route(r):
 u=r.request.url
 if r.request.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=state['open'])
 r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
 for w,h in((390,844),(360,640),(320,568),(1280,800),(844,390)):
  for abierta in(True,False):
   state['open']=abierta;c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
   g.goto(O+'/index.html?preview=onboarding',wait_until='load')
   if abierta:g.wait_for_function('tiendaOpen')
   g.evaluate("()=>{onI=0;showOn()}");n=3 if abierta else 2;vistos=[];lugares=[]
   for i in range(n):
    expect(g.locator('#onK')).to_contain_text(f'0{i+1} / 0{n}');expect(g.locator('#onDots i')).to_have_count(n)
    expect(g.locator('.on-scene:visible')).to_have_count(1);vistos.append(g.locator('#onVisual').get_attribute('data-step'))
    expect(g.locator('#onNext')).to_have_text('EMPEZAR' if i==n-1 else 'SIGUIENTE')
    g.wait_for_function("[...document.querySelectorAll('.on-scene img')].filter(i=>i.offsetParent).every(i=>i.complete&&i.naturalWidth)")
    lugares.append(g.evaluate("()=>['onK','onT','onDots','onNext','onVisual'].map(i=>Math.round(document.getElementById(i).getBoundingClientRect().top))"))
    if vistos[-1]=='shop':
     m=g.evaluate("""()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),v=r('.on-shop-shirt'),k=r('#onK'),b=r('#onNext'),o=r('#onb');return{solapa:Math.round(v.bottom-k.top),dentro:b.bottom<=o.bottom+1,ancho:v.right-v.width*.13<=o.right+1}}""");print(w,h,m)
     assert m['dentro'] and m['ancho'],(w,h,m)
    if shots and abierta:g.wait_for_timeout(150);g.screenshot(path=f'{shots}/on-{w}-{i+1}.png')
    if i<n-1:g.click('#onNext')
   assert vistos==(['0','shop','1'] if abierta else ['0','1']),vistos
   assert all(x==lugares[0] for x in lugares),(w,h,lugares) # nada salta entre pasos
   g.click('#onBack');expect(g.locator('#onK')).to_contain_text(f'0{n-1} / 0{n}')
   g.click('#onNext');g.click('#onNext');expect(g.locator('#onb')).to_have_attribute('aria-hidden','true')
   assert not errs,errs;c.close()
 b.close();print('PASS bienvenida: con y sin Tienda, cinco pantallas.')
