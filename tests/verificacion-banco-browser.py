"""Verificación del banco (3DS) en la tienda. Todo simulado: sin red ni cobros."""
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
 if u.startswith('https://www.mercadopago.com.mx/auth/'):return r.fulfill(content_type='text/html',body='<h2>Banco de prueba</h2><button onclick="parent.postMessage({status:\'COMPLETE\'},\'*\')">Confirmar</button>')
 if '/functions/v1/shop-live-card' in u:
  st['n']+=1;base=dict(id=OID,mpOrderId='ORD01TEST',subtotal=0,discount=29900,couponPct=100,shippingCost=5125,total=5125)
  if st['n']<=st['wait']:return r.fulfill(headers=H,json=dict(base,status='pending',mpState='review',challengeUrl='https://www.mercadopago.com.mx/auth/card/x'))
  st['rejected']=st['mode']=='rechazo';return r.fulfill(headers=H,json=dict(base,status='cancelled' if st['rejected'] else 'confirmed',mpState='rejected' if st['rejected'] else 'approved'))
 if '/functions/v1/' in u:
  if (q.post_data_json or {}).get('action')=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=dict(id='99999999-9999-4999-8999-999999999999',pct=100,expiresAt=int(time.time()*1000)+86400000,reserved=not st['rejected'])))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
ORDER=dict(id=OID,method='card',status='pending',mpState='review',subtotal=0,discount=29900,couponPct=100,shippingCost=5125,total=5125,items=[dict(id='hyrule',name='Hyrule',size='L',qty=1,unitPrice=29900)])
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  for mode in('aprobado','rechazo','boton','sin aviso'):
   st.update(rejected=False,sold=False,mode=mode,n=0,wait=2);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(700)
   g.evaluate("o=>{$('cartDialog').open||$('cartDialog').showModal();activeCardOrder=o;cartScreen('result','Pago por verificar','','<button class=\"btn wide\" id=\"cardCheck\">Consultar estado</button>')}",ORDER)
   dlg=g.locator('#cartDialog');g.click('#cardCheck');expect(dlg).to_contain_text('Confirma con tu banco')
   f=g.frame_locator('#challengeFrame');expect(f.get_by_role('button',name='Confirmar')).to_be_visible();assert g.locator('#challengeFrame').bounding_box()['width']>=250
   assert 'challengeUrl' not in g.evaluate("JSON.stringify(sessionStorage)")
   g.evaluate("window.postMessage({status:'COMPLETE'},'*')");g.wait_for_timeout(200);expect(f.get_by_role('button',name='Confirmar')).to_be_visible()
   if shots and mode=='aprobado':g.screenshot(path=f'{shots}/banco-{w}.png')
   if mode=='boton':g.click('#challengeDone')
   elif mode=='sin aviso':pass
   else:f.get_by_role('button',name='Confirmar').click()
   if mode!='sin aviso':expect(dlg).to_contain_text('Confirmando tu pago')
   expect(dlg).to_contain_text('Pago rechazado' if mode=='rechazo' else 'Mercado Pago confirmó tu compra',timeout=16000)
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close()
print('PASS verificación del banco')
