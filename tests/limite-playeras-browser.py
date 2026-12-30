"""Máximo 5 playeras por pedido en el carrito. Todo simulado: sin red ni cobros."""
import json,time,os
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');st={}
CAT=[dict(id='samus',name='Samus',price=29900,offerPrice=None,active=True,stock=dict(S=4,M=8,L=1,XL=0))]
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
  if a=='hold':return r.fulfill(headers=H,json=dict(items=d['items'],remaining=900000))
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=None))
  if a=='quote':
   st['q'].append(d.get('resume'));m=st['mode']
   if m=='viejo':return r.fulfill(status=503,headers=H,json=dict(message='La cotización aún no termina. Intenta nuevamente.'))
   if m=='lenta' and len(st['q'])==2:return r.fulfill(headers=H,json=RATES)
   return r.fulfill(status=202,headers=H,json=dict(pending=True,resume='r%d'%len(st['q'])))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((320,640),(390,844),(1280,800)):
  st.update(q=[],mode='lenta');c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
  g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(700)
  g.evaluate("()=>{cart={'samus|M':4,'samus|S':2};updateCart();$('cartDialog').open||$('cartDialog').showModal();renderCart()}")
  for _ in range(2):g.locator('#continueCheckout').click()
  e=g.locator('#cartBody .cart-error');expect(e).to_have_count(1);expect(e).to_contain_text('Máximo 5 playeras por pedido');expect(e).to_be_in_viewport()
  wa=unquote(e.locator('a').get_attribute('href'));assert wa.startswith('https://wa.me/524444233271?text=') and '4 Samus talla M, 2 Samus talla S' in wa,wa
  expect(g.locator('#deliveryForm')).to_have_count(0)
  if shots:g.wait_for_timeout(200);g.screenshot(path=f'{shots}/{w}-limite.png')
  assert g.evaluate("()=>{const x=$('cartBody');return x.scrollWidth<=x.clientWidth}")
  g.locator('[data-cart-act=minus][data-key="samus|M"]').click();g.locator('#continueCheckout').click();expect(g.locator('#deliveryForm')).to_be_visible(timeout=8000)
  assert not errs,errs;c.close()
 b.close();print('PASS límite: 6 avisa con WhatsApp y no avanza; 5 continúa; 320, 390 y 1280.')
