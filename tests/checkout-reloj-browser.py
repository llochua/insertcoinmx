"""Checkout con reloj: última pieza propia, recarga, vencimiento, tarjeta, transferencia y WhatsApp. Todo simulado: sin red ni cobros."""
import json,time,os
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+86400,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');st={}
RATES=dict(rates=[dict(rateId='33333333-3333-4333-8333-333333333333',carrier='FedEx',service='Express',cost=11346,days='3')],ticket='t.t')
# Servidor simulado con existencias: lo apartado se descuenta para todos, también para quien lo apartó.
def stock():return dict(S=0,M=st['on']-sum(x['qty'] for x in st['hold'])-sum(x['qty'] for x in (st['order'] or {}).get('items',[]) if st['order']['status']=='pending'),L=0,XL=0)
def route(r):
 q=r.request;u=q.url;ok=lambda j,s=200:r.fulfill(status=s,headers=H,json=j)
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return ok(True)
 if 'icmx_live_shop_catalog' in u:return ok([dict(id='samus',name='Samus',price=29900,offerPrice=None,active=True,mockup='mockups/samus.webp',stock=stock())])
 if '/functions/v1/' in u:
  d=q.post_data_json or {};a=d.get('action');st['calls'].append(a)
  if a=='bonus':return ok(dict(bonus=None,free=None))
  if a=='hold':
   if st['full']:return ok(dict(message='Inventario cambió: revisa tu carrito'),409)
   st['hold']=d['items'];return ok(dict(items=d['items'],remaining=st['left']))
  if a=='hold_release':st['hold']=[];return ok(dict(released=True))
  if a=='quote':return ok(RATES)
  if a=='place':
   items=[dict(x,name='Samus',unitPrice=29900) for x in d['items']];st['hold']=[];sub=d['expectedSubtotal'];now=g.evaluate('Date.now()')
   st['order']=dict(id=d['requestId'],method=d['method'],status='pending',mpState=None,items=items,subtotal=sub,discount=0,shippingCost=11346,total=sub+11346,createdAt=now,expiresAt=now+(72e5 if d['method']!='card' else 9e5),**({} if d['method']=='card' else dict(bankInstructions=dict(bank='BBVA',beneficiary='Prueba',account='0000000000',clabe='0'*18))));return ok(st['order'])
  if a in('cancel_card','cancel_manual'):st['order'].update(status='cancelled');return ok(st['order'])
  if a in('status','manual_status'):return ok(st['order'])
  return ok({'allowed':True})
 r.abort()
D=dict(name='QA sintético',phone='5555555555',postalCode='64000',state='Nuevo León',city='Monterrey',colony='Centro',street='Prueba',number='1',reference='Portón')
def nueva(b,w,h,**k):
 global g
 st.update(dict(on=1,hold=[],order=None,calls=[],full=False,left=9e5),**k);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+");window.MercadoPago=class{bricks(){return {create:async(x,id,c)=>{document.getElementById(id).textContent='Formulario';window.brick=c.callbacks;c.callbacks.onReady();return {unmount(){}}}}}}");c.route('**/*',route)
 g=c.new_page();g.errs=[];g.on('pageerror',lambda e:g.errs.append(str(e)));g.clock.install();g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_function('()=>catalogLoaded')
 g.evaluate("()=>{cart={'samus|M':1};updateCart();$('cartDialog').showModal();renderCart()}");return c
def entra():g.locator('#continueCheckout').click();expect(g.locator('#deliveryForm')).to_be_visible(timeout=8000)
def pago(m):
 for k,v in D.items():g.locator(f'#deliveryForm [name={k}]').fill(v)
 g.locator('#quoteShipping').click();g.locator('input[name=shipRate]').check();g.locator('#confirmShipping').click();g.locator(f'input[value={m}]').check()
bar=lambda:g.locator('#holdBar')
def foto(n):
 if shots:g.screenshot(path=f'{shots}/reloj-{n}.png')
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((320,640),(390,844),(1280,800)):
  # Última pieza: quien la apartó no la pierde al consultar existencias ni al recargar.
  c=nueva(b,w,h);entra();expect(bar()).to_be_visible();expect(bar()).to_contain_text('1 playera apartada');foto(f'{w}-1');assert g.evaluate('refreshCatalog(true)') is False
  g.clock.fast_forward(60000);g.locator('#cartBack').click();expect(g.locator('.cart-row')).to_have_count(1);expect(bar()).to_be_hidden()
  g.reload(wait_until='domcontentloaded');g.wait_for_function('()=>catalogLoaded');assert g.evaluate('cartItems().length')==1
  # Otro comprador no la ve disponible.
  assert stock()['M']==0
  st['left']=84e4;g.evaluate("()=>{$('cartDialog').showModal();renderCart()}");entra();pago('transfer');expect(g.locator('.payment:has(input[name=pay])')).to_have_count(2);expect(g.locator('.total-line')).to_contain_text('$412.46');foto(f'{w}-2')
  g.locator('#placeTestOrder').click();expect(g.locator('.pay-head')).to_contain_text('Tienes 2 horas para pagar',timeout=8000);expect(bar()).to_be_hidden();expect(g.locator('.pay-data')).to_contain_text('0'*18);expect(g.locator('.pay-data')).to_contain_text('$412.46');foto(f'{w}-3')
  wa=unquote(g.locator('#cartFoot a.btn').get_attribute('href'));assert wa.startswith('https://wa.me/524444233271?text=Hola, hice el pedido ') and '1 Samus talla M' in wa and '$412.46' in wa,wa
  for x in('Prueba','64000','Monterrey','5555555555','qa@'):assert x not in wa,x
  st['order']['expiresAt']+=864e5;g.locator('#manualCheck').click();expect(g.locator('.pay-head')).to_contain_text('Paga antes de');expect(g.locator('.pay-head')).not_to_contain_text('2 horas')
  assert g.evaluate("()=>{const x=$('cartBody');return x.scrollWidth<=x.clientWidth}");assert not g.errs,g.errs;c.close()
  # Se acaba el tiempo en entrega.
  c=nueva(b,w,h);entra();g.clock.fast_forward(781000);expect(bar()).to_contain_text('Queda poco tiempo');st['hold']=[];g.clock.fast_forward(121000)
  expect(g.locator('.cart-error')).to_contain_text('regresa mañana',timeout=8000);expect(g.locator('.cart-error a')).to_have_attribute('href',__import__('re').compile('wa.me/524444233271'));expect(g.locator('.cart-error')).not_to_contain_text('otra vez');expect(g.locator('.cart-row')).to_have_count(1);expect(bar()).to_be_hidden();foto(f'{w}-4');assert not g.errs,g.errs;c.close()
  # Se acaba con tarjeta: se cancela el pedido y vuelve el carrito. A medio pago se espera el resultado.
  c=nueva(b,w,h,left=6e5);entra();pago('card');g.locator('#placeTestOrder').click();expect(g.locator('#cardPaymentBrick_container')).to_contain_text('Formulario',timeout=8000);expect(bar()).to_be_visible();assert g.evaluate('cardUntil-Date.now()')<=600000
  g.evaluate('cardBusy=true');g.clock.fast_forward(601000);assert 'cancel_card' not in st['calls'];g.evaluate('cardBusy=false');g.clock.fast_forward(1000);expect(g.locator('.cart-error')).to_contain_text('Se acabó el tiempo',timeout=8000);assert 'cancel_card' in st['calls'];expect(g.locator('.cart-row')).to_have_count(1);assert not g.errs,g.errs;c.close()
  # Alguien se la ganó; vaciar el carrito suelta lo apartado.
  c=nueva(b,w,h,full=True);g.locator('#continueCheckout').click();expect(g.locator('.cart-error')).to_contain_text('Inventario cambió',timeout=8000);expect(g.locator('#deliveryForm')).to_have_count(0);c.close()
  c=nueva(b,w,h);entra();g.locator('#cartBack').click();g.locator('[data-cart-act=remove]').click();g.wait_for_timeout(300);assert 'hold_release' in st['calls'] and st['hold']==[];assert not g.errs,g.errs;c.close()
 # Administrador.
 b.close();print('PASS checkout con reloj: última pieza, recarga, transferencia, WhatsApp, vencimiento, tarjeta, sin existencias y carrito vacío; 320, 390 y 1280.')
