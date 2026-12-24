"""Cotización lenta, falla con WhatsApp y correo, y contacto visible. Todo simulado: sin red ni cobros."""
import json,time,os
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');st={}
CAT=[dict(id='samus',name='Samus',price=29900,offerPrice=None,active=True,stock=dict(S=1,M=2,L=1,XL=0))]
RATES=dict(rates=[dict(rateId='33333333-3333-4333-8333-333333333333',carrier='FedEx',service='Express',cost=11346,days='3')],ticket='t.t')
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=CAT)
 if '/functions/v1/' in u:
  d=q.post_data_json or {};a=d.get('action')
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=None))
  if a=='quote':
   st['q'].append(d.get('resume'));m=st['mode']
   if m=='viejo':return r.fulfill(status=503,headers=H,json=dict(message='La cotización aún no termina. Intenta nuevamente.'))
   if m=='lenta' and len(st['q'])==2:return r.fulfill(headers=H,json=RATES)
   return r.fulfill(status=202,headers=H,json=dict(pending=True,resume='r%d'%len(st['q'])))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
D=dict(name='QA sintético',phone='5555555555',postalCode='64000',state='Nuevo León',city='Monterrey',colony='Centro',street='Prueba',number='1',reference='Portón')
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  for mode in('lenta','falla','viejo'):
   st.update(q=[],mode=mode);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(700)
   help_=g.locator('.shop-help');expect(help_).to_contain_text('444 423 3271')
   if shots and mode=='lenta':help_.scroll_into_view_if_needed();g.wait_for_timeout(200);g.screenshot(path=f'{shots}/{w}-pie.png')
   g.evaluate("()=>{cart={'samus|M':1};updateCart();$('cartDialog').open||$('cartDialog').showModal();renderDelivery()}")
   for k,v in D.items():g.locator(f'#deliveryForm [name={k}]').fill(v)
   g.locator('#quoteShipping').click()
   if mode=='lenta':
    expect(g.locator('#cartTitle')).to_have_text('Elige tu envío',timeout=8000);assert st['q']==[None,'r1'],st['q'];expect(g.locator('.help-line')).to_be_visible()
   else:
    links=g.locator('.quote-help-links a');expect(links).to_have_count(2,timeout=8000);assert st['q']==([None,'r1','r2'] if mode=='falla' else [None]),st['q']
    wa=unquote(links.nth(0).get_attribute('href'));assert wa.startswith('https://wa.me/524444233271?text=') and '1 Samus talla M' in wa,wa
    for x in('64000','Prueba','Monterrey','QA'):assert x not in wa
    assert links.nth(1).get_attribute('href').startswith('mailto:holaincomx@gmail.com');expect(g.locator('#quoteShipping')).to_be_enabled();expect(g.locator('.help-line')).to_be_hidden()
    expect(g.locator('.quote-help-links')).to_be_in_viewport()
    if shots and mode=='falla':g.wait_for_timeout(200);g.screenshot(path=f'{shots}/{w}-falla.png')
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close();print('PASS cotización lenta, falla con contacto y servidor anterior; 320, 390 y 1280.')
