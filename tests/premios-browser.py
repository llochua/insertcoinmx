"""BONUS y Gratis en el mismo sobre, menú, y transferencia con plazo vencido. Todo simulado: sin red, cobros ni progreso real."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
now=int(time.time()*1000);ex=now+6*864*10**5
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');state={}
OID='aaaaaaaa-0000-4000-8000-000000000001'
def order(**k):return dict(dict(id=OID,method='transfer',status='pending',items=[dict(id='neo',name='Neo Geo',size='M',qty=1,unitPrice=29900)],subtotal=29900,discount=0,couponPct=None,shippingCost=11346,total=41246,createdAt=now-30*36*10**5,updatedAt=now,expiresAt=now-6*36*10**5,mpState=None,awaitingReview=True),**k)
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=[])
 if '/functions/v1/' in u:
  d=q.post_data_json or {};a=d.get('action');state.setdefault('acts',[]).append(a)
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=None))
  if a=='orders':return r.fulfill(headers=H,json=[order(**state.get('o',{}))])
  if a=='manual_status':return r.fulfill(headers=H,json=order(**state.get('o',{})))
  if a=='cancel_manual':state['o']=dict(status='cancelled',awaitingReview=False);return r.fulfill(headers=H,json=order(**state['o']))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
CARDS="""([b,f])=>{cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',myBonus:async()=>b&&{id:'b1',pct:b,packId:'p',expiresAt:%d,reserved:false},myFree:async()=>f&&{id:'f1',pct:100,packId:'p',expiresAt:%d,reserved:false}};tiendaOpen=true}"""%(ex,ex)
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 def album(w,h,cards):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'",timeout=30000);g.evaluate(CARDS,cards);return c,g,errs
 def sobre(g):
  g.evaluate("()=>{window.__b=0;const o=buildStack;buildStack=function(){window.__b=1;return o.apply(this,arguments)};openPack()}");g.wait_for_function('window.__b===1',timeout=20000);g.wait_for_timeout(300);g.evaluate('finishDiscovery()')
 def abre(g,texto,boton,shot=None,solo=False):
  d=g.locator('#bx');expect(d).to_be_visible(timeout=8000);g.wait_for_timeout(700);g.locator('.bx-card').click();expect(g.locator('#bxWin')).to_be_visible(timeout=8000);expect(g.locator('.bx-in')).to_contain_text(texto);expect(g.locator('#bxKeep')).to_be_visible();(expect(g.locator('#bxGo')).to_be_hidden if solo else expect(g.locator('#bxGo')).to_be_visible)()
  if shot:g.wait_for_timeout(500);g.screenshot(path=f'{shots}/{shot}.png')
  assert g.evaluate("document.querySelector('.bx-body').scrollHeight&&document.querySelector('#bxKeep').getBoundingClientRect().bottom<=innerHeight+1&&document.querySelector('.bx-card').getBoundingClientRect().top>=0"),'cabe en pantalla';g.locator(boton).click()
 for w,h in((390,844),(320,640),(1280,800)):
  c,g,errs=album(w,h,[30,True]);sobre(g)
  d=g.locator('#bx');expect(d).to_be_visible(timeout=8000);abre(g,'30% menos','#bxKeep',shots and f'{w}-1-bonus',True)
  expect(g.locator('#bxGo')).to_have_text('Elegir mi playera');abre(g,'¡Te ganaste una playera!','#bxKeep',shots and f'{w}-2-gratis')
  expect(d).to_have_count(0);assert g.evaluate("[localStorage.getItem('icmx-bonus-seen'),localStorage.getItem('icmx-bonus-seen-free')]")==['b1','f1']
  sobre(g);g.wait_for_timeout(900);expect(d).to_have_count(0);assert not errs,errs;c.close() # no se repiten
 for cards,texto in(([20,None],'20% menos'),([None,True],'¡Te ganaste una playera!')):
  c,g,errs=album(390,844,cards);sobre(g);abre(g,texto,'#bxKeep');expect(g.locator('#bx')).to_have_count(0);assert not errs,errs
  g.evaluate("()=>{go('home');return 1}");g.wait_for_timeout(500);t=g.evaluate("MODES().find(m=>m.id==='tienda').s");assert t==('Tienes 20% de descuento' if cards[0] else 'Tienes una playera gratis'),t;c.close()
 for w,h in((390,844),(320,640),(1280,800)):
  state.clear();c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
  g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(600);g.evaluate("()=>{$('cartDialog').open||$('cartDialog').showModal();renderMyOrders()}")
  expect(g.locator('.history-row')).to_contain_text('Si ya pagaste, lo estamos verificando',timeout=8000);g.get_by_role('button',name='Ver pedido').click();expect(g.locator('#cartBody')).to_contain_text('Terminó el plazo para pagar');expect(g.locator('#cartBody')).not_to_contain_text('CLABE')
  if shots:g.wait_for_timeout(300);g.screenshot(path=f'{shots}/{w}-3-transferencia.png')
  r=g.locator('#manualRelease');r.click();expect(r).to_have_text('Confirmar: no hice ningún pago');assert 'cancel_manual' not in state['acts'];r.click();expect(g.locator('#cartBody')).to_contain_text('Pedido cancelado',timeout=8000);assert state['acts'].count('cancel_manual')==1
  assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close()
 # Escalera secreta: ninguna pantalla del juego la menciona.
 import re
 for f in['index.html','content/bonus-card.js','content/shop-popup.js','tienda/index.html']:
  s=(ROOT/f).read_text();assert not re.search(r'150 cartas|de 150|(25|50) dise[nñ]os[^.\n]{0,60}(descuento|gratis|premio|playera)',s,re.I),f
 print('PASS premios: BONUS y luego dorada, sin repetir, cada una sola, menú, transferencia vencida y escalera secreta; 320, 390 y 1280.')
