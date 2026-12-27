"""Pago con tarjeta rechazado: salida a transferencia u otra tarjeta. Todo simulado: sin red ni cobros."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111';OID='07110b4b-0000-4000-8000-000000000001'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');st={}
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=[dict(id='hyrule',name='Hyrule',price=29900,offerPrice=None,active=True,stock=dict(S=2,M=0,L=0 if st['sold'] or not st['rejected'] else 1,XL=0))])
 if '/functions/v1/shop-live-card' in u:
  st['rejected']=True;return r.fulfill(headers=H,json=dict(id=OID,status='cancelled',mpState='rejected',mpOrderId='ORD01TEST',subtotal=0,discount=29900,couponPct=100,shippingCost=5125,total=5125))
 if '/functions/v1/' in u:
  if (q.post_data_json or {}).get('action')=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=dict(id='99999999-9999-4999-8999-999999999999',pct=100,expiresAt=int(time.time()*1000)+86400000,reserved=not st['rejected'])))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
ORDER=dict(id=OID,method='card',status='pending',mpState='review',subtotal=0,discount=29900,couponPct=100,shippingCost=5125,total=5125,items=[dict(id='hyrule',name='Hyrule',size='L',qty=1,unitPrice=29900)])
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  for mode in('transfer','card','agotada'):
   st.update(rejected=False,sold=mode=='agotada');c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(700)
   g.evaluate("o=>{$('cartDialog').open||$('cartDialog').showModal();activeCardOrder=o;cartScreen('result','Pago por verificar','','<button class=\"btn wide\" id=\"cardCheck\">Consultar estado</button>')}",ORDER)
   dlg=g.locator('#cartDialog');g.click('#cardCheck')
   expect(dlg).to_contain_text('Pago rechazado');expect(dlg).to_contain_text('No se te cobró nada');expect(dlg).to_contain_text('Tu carta sigue disponible')
   for i in('#rejectTransfer','#rejectCard'):expect(g.locator(i)).to_be_visible()
   g.wait_for_timeout(300)
   if shots and mode=='transfer':g.screenshot(path=f'{shots}/rechazo-{w}.png')
   g.click('#rejectCard' if mode=='card' else '#rejectTransfer')
   if mode=='agotada':expect(dlg).to_contain_text('ya no está disponible');assert g.evaluate('Object.keys(cart).length')==0
   else:
    expect(dlg).to_contain_text('Hyrule');assert g.evaluate('cart')=={'hyrule|L':1};assert g.evaluate('selectedPayment')==mode;assert g.evaluate('freeCut()')==29900
    if shots and mode=='transfer':g.screenshot(path=f'{shots}/carrito-{w}.png')
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close()
print('PASS pago rechazado')
