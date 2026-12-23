"""Offline Chromium smoke: two fresh browser contexts, no live requests.
Requires Python Playwright + Chromium. Run from release root:
  python tests/shop-v25-two-browsers.py
"""
import json, time, os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
SOURCE=ROOT/'tienda/index.html'
ORIGIN='https://insertcoinmx.com'
UID='11111111-1111-4111-8111-111111111111'
OTHER='22222222-2222-4222-8222-222222222222'
ids={'transfer':'aaaaaaaa-0000-4000-8000-000000000001','deposit':'aaaaaaaa-0000-4000-8000-000000000002','card':'aaaaaaaa-0000-4000-8000-000000000003','review':'aaaaaaaa-0000-4000-8000-000000000004'}
now=int(time.time()*1000)
def order(k):
 return dict(id=ids[k],method='card' if k=='review' else k,status='pending',items=[dict(name='Playera QA',size='M',qty=1,unitPrice=29900)],subtotal=23920,discount=5980,couponPct=20,shippingCost=16000,total=39920,createdAt=now,expiresAt=now+3600000,mpState='review' if k=='review' else None)
rows=[order(k) for k in ids]
calls=[]
def session(uid):
 return json.dumps(dict(access_token='synthetic-token-'+uid,refresh_token='synthetic-refresh',expires_at=int(time.time())+3600,user=dict(id=uid,email='qa@example.test',email_confirmed_at='yes',is_anonymous=False)))
headers={'access-control-allow-origin':ORIGIN,'access-control-allow-methods':'POST, GET, OPTIONS','access-control-allow-headers':'*'}
def setup(context):
 context.add_init_script(script=f"""if(location.origin==='{ORIGIN}'&&!localStorage.getItem('icmx-auth-qa-nov2026'))localStorage.setItem('icmx-auth-qa-nov2026',{json.dumps(session(UID))});""")
 def route(r):
  req=r.request
  url=req.url
  if req.method=='OPTIONS':
   r.fulfill(status=204,headers=headers);return
  if url.startswith(ORIGIN+'/tienda/index.html'):
   r.fulfill(status=200,content_type='text/html',path=SOURCE);return
  if url.startswith(ORIGIN+'/tienda/condiciones.html'):
   r.fulfill(status=200,content_type='text/html',path=ROOT/'tienda/condiciones.html');return
  if url=='https://sdk.mercadopago.com/js/v2':
   r.fulfill(status=200,content_type='application/javascript',body="""window.MercadoPago=class{bricks(){return {create:async(type,id,cfg)=>{let e=document.getElementById(id);e.textContent='SDK simulado (no se cobra)';cfg.callbacks.onReady();return {unmount(){e.replaceChildren()}}}}}};""");return
  if '/rest/v1/rpc/icmx_live_shop_catalog' in url:
   r.fulfill(status=200,headers=headers,json=[]);return
  if '/functions/v1/shop-live-shipping' in url or '/functions/v1/shop-live-card' in url:
   data=req.post_data_json or {}
   action=data.get('action')
   calls.append(action)
   token=req.headers.get('authorization','')
   if UID not in token:
    r.fulfill(status=200,headers=headers,json=[] if action=='orders' else {'bonus':None});return
   if action=='orders':
    # Simulate auth switching while the response is in flight, without contacting real Auth.
    if race[0]:
     race[0]=False
     req.frame.page.evaluate(f"localStorage.setItem('icmx-auth-qa-nov2026',{json.dumps(session(OTHER))})")
    r.fulfill(status=200,headers=headers,json=rows if data.get('offset',0)==0 else []);return
   if action=='bonus':
    r.fulfill(status=200,headers=headers,json={'bonus':None});return
   if action=='manual_status':
    k='transfer' if data['orderId']==ids['transfer'] else 'deposit'
    r.fulfill(status=200,headers=headers,json={**order(k),'bankInstructions':dict(bank='Banco QA',beneficiary='QA',account='CUENTA-SINTÉTICA',clabe='CLABE-SINTÉTICA')});return
   if action=='status':
    k='card' if data['orderId']==ids['card'] else 'review'
    r.fulfill(status=200,headers=headers,json=order(k));return
   if action=='access':
    r.fulfill(status=200,headers=headers,json={'allowed':False});return
   raise AssertionError('Unexpected simulated action: '+str(action))
  # Block ALL remaining resources; no request goes to the real web.
  r.abort()
 race=[False]
 context.route('**/*',route)
 return race
with sync_playwright() as p:
 browser=p.chromium.launch(headless=True,executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox'])
 try:
  # A and B independent storage, same authenticated album user. No local order IDs seeded.
  a=browser.new_context(service_workers='block',viewport={'width':1280,'height':800})
  b=browser.new_context(service_workers='block',viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
  setup(a);race=setup(b)
  pa=a.new_page();pb=b.new_page()
  for page in (pa,pb):
   page.goto(ORIGIN+'/tienda/index.html#pedidos',wait_until='domcontentloaded')
   expect(page.locator('.history-row')).to_have_count(4,timeout=15000)
   expect(page.get_by_text('Playera QA',exact=False).first).to_be_visible()
  for k,text in [('transfer','CLABE-SINTÉTICA'),('deposit','CUENTA-SINTÉTICA')]:
   pb.locator(f'[data-resume-order="{ids[k]}"]').click()
   expect(pb.get_by_text(text,exact=True)).to_be_visible(timeout=10000)
   pb.locator('[data-close="cartDialog"]').first.click()
   pb.locator('#myOrdersNav').click()
   expect(pb.locator('.history-row')).to_have_count(4)
  # Resume on second, independent browser. Only status is queried; never submit/payment.
  pb.locator(f'[data-resume-order="{ids["card"]}"]').click()
  expect(pb.get_by_text('SDK simulado (no se cobra)')).to_be_visible(timeout=10000)
  pb.locator('[data-close="cartDialog"]').first.click()
  pb.locator('#myOrdersNav').click()
  expect(pb.locator('.history-row')).to_have_count(4)
  pb.locator(f'[data-resume-order="{ids["review"]}"]').click()
  expect(pb.get_by_text('Pago por verificar',exact=True).first).to_be_visible(timeout=10000)
  assert 'pay' not in calls and 'place' not in calls
  pb.locator('[data-close="cartDialog"]').first.click()
  # In-flight old-user response must never render after session changed.
  race[0]=True
  pb.locator('#myOrdersNav').click()
  expect(pb.locator('#cartDialog')).not_to_be_visible(timeout=10000)
  assert pb.locator('.history-row').count()==0
  # Legal links and payment processor must be visible before payment on both screen sizes.
  # Seed a fictional product and quote; this renders UI without creating an order.
  for page in (pa,pb):
   page.goto(ORIGIN+'/tienda/index.html',wait_until='domcontentloaded')
   expect(page.locator('.shop-legal a')).to_have_count(2)
   page.evaluate("""() => {
     const p={id:'qa-shirt',name:'Playera QA',price:29900,stock:{M:1}};
     byId[p.id]=p;cart={'qa-shirt|M':1};$('cartDialog').showModal();
     renderDelivery();
   }""")
   expect(page.locator('#cartBody a[href="condiciones.html#privacidad"]')).to_be_visible()
   page.evaluate("""() => {
     shippingTicket='synthetic-ticket';chosenRate={rateId:'synthetic-rate',carrier:'QA',service:'QA',cost:16000};
     quoteSignature=signatureForQuote();renderPaymentSelection(true)
   }""")
   expect(page.get_by_text('Procesado por Mercado Pago',exact=True)).to_be_visible()
   expect(page.locator('#cartFoot a[href="condiciones.html#terminos"]')).to_be_visible()
   expect(page.locator('#cartFoot a[href="condiciones.html#privacidad"]')).to_be_visible()
   with page.expect_popup() as popup_info:
    page.locator('#cartFoot a[href="condiciones.html#terminos"]').click()
   legal=popup_info.value
   expect(legal.locator('#terminos')).to_be_visible()
   expect(legal.get_by_text('Borrador para revisión',exact=False)).to_be_visible()
   expect(legal.locator('#privacidad')).to_be_visible()
   legal.close()
   expect(page.locator('#placeTestOrder')).to_be_visible()
   page.locator('[data-close="cartDialog"]').first.click()
  assert 'pay' not in calls and 'place' not in calls
  print('PASS checkout legal links, privacy before delivery, payment processor on desktop and mobile; no real requests.')
  print('PASS two independent Chromium contexts (desktop/mobile viewport): transfer, deposit, card resume, review, identity switch; zero place/pay/provider requests.')
 finally:
  browser.close()
