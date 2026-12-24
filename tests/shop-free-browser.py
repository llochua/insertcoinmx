"""Playera gratis en el checkout, con servidor simulado. Sin red, cobros ni pedidos reales."""
import json,time,os,sys
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
ex=int(time.time()*1000)+864000000
FREE=dict(id='eeeeeeee-0000-4000-8000-000000000009',pct=100,packId='p',expiresAt=ex,reserved=False)
PCT=dict(id='eeeeeeee-0000-4000-8000-000000000001',pct=20,expiresAt=ex,reserved=False)
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
state={};shots=os.environ.get('SHOTS')
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if u.endswith('/js/v2'):return r.fulfill(content_type='application/javascript',body="window.MercadoPago=class{bricks(){return{create:async(t,id,c)=>{document.getElementById(id).textContent='SDK simulado';c.callbacks.onReady();return{unmount(){}}}}}}")
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=[])
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if '/functions/v1/' in u:
  d=q.post_data_json or {};a=d.get('action')
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=state['pct'],free=state['free']))
  if a=='place':
   state['placed']=d;n=d['expectedSubtotal'];cut=29900 if d.get('freeId') else round(n*.2) if d.get('bonusId') else 0
   state['order']=dict(id='aaaaaaaa-0000-4000-8000-000000000001',method='card',status='pending',items=[],subtotal=n-cut,discount=cut,couponPct=100 if d.get('freeId') else 20,shippingCost=11346,total=n-cut+11346,createdAt=ex,expiresAt=ex)
   return r.fulfill(headers=H,json=state['order'])
  if a=='status':return r.fulfill(headers=H,json=state['order'])
  return r.fulfill(headers=H,json=[] if a=='orders' else {'allowed':True})
 r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  for name,free,pct,qty,pickpct,total,key in [('gratis',FREE,None,1,False,'$113.46','freeId'),('gratis3',FREE,None,3,False,'$711.46','freeId'),('ambas',FREE,PCT,1,False,'$113.46','freeId'),('elige20',FREE,PCT,3,True,'$831.06','bonusId'),('solo20',None,PCT,2,False,'$591.86','bonusId'),('normal',None,None,1,False,'$412.46',None)]:
   state.clear();state.update(free=free,pct=pct)
   c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded')
   strip=g.locator('#bonusStrip')
   if free:expect(strip).to_contain_text('Tienes una playera gratis',timeout=15000)
   elif pct:expect(strip).to_contain_text('Tienes 20% de descuento',timeout=15000)
   if shots and name=='gratis':g.wait_for_timeout(400);g.screenshot(path=f'{shots}/{w}-tienda.png')
   g.evaluate("async n=>{await loadBonus();const p={id:'qa-shirt',name:'Playera QA',price:29900,stock:{M:5}};byId[p.id]=p;cart={'qa-shirt|M':n};$('cartDialog').showModal();shippingTicket='t';chosenRate={rateId:'r',carrier:'QA',service:'QA',cost:11346};quoteSignature=signatureForQuote();renderPaymentSelection(true)}",qty)
   radios=g.locator('input[name="useCard"]');expect(radios).to_have_count(2 if free and pct else 0)
   if pickpct:g.locator('input[name="useCard"][value="pct"]').check()
   foot=g.locator('#cartFoot');expect(foot).to_contain_text(total)
   if key=='freeId':expect(foot).to_contain_text('Tu carta Playera gratis')
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,name)
   if shots and name in('gratis','ambas'):g.wait_for_timeout(200);g.screenshot(path=f'{shots}/{w}-{name}.png')
   g.locator('#placeTestOrder').click();expect(g.get_by_text('SDK simulado',exact=False)).to_be_visible(timeout=10000)
   d=state['placed'];assert {k for k in('freeId','bonusId') if d.get(k)}==({key} if key else set()),d
   assert not errs,errs;c.close()
 b.close();print('PASS checkout: gratis, gratis + 2, ambas cartas, cambiar a 20%, solo 20% y sin carta, en 320, 390 y 1280.')
