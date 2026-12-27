"""Entrega local y Playera gratis a convenir. Todo simulado: sin red ni cobros."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
CAT=[dict(id='samus',name='Samus',price=29900,offerPrice=None,active=True,stock=dict(S=1,M=2,L=1,XL=0))]
LOCAL=dict(local=True,rates=[dict(rateId='local',carrier='Entrega local',service='A convenir',cost=0,days='')],ticket='t.t')
FEDEX=dict(rates=[dict(rateId='33333333-3333-4333-8333-333333333333',carrier='FedEx',service='Express',cost=11346,days='3')],ticket='t.t')
GRATIS=dict(rates=[dict(rateId='gratis',carrier='Envío a convenir',service='Playera gratis',cost=0,days='')],ticket='t.t')
PCT=dict(id='88888888-8888-4888-8888-888888888888',pct=20,expiresAt=int(time.time()*1000)+86400000,reserved=False)
FREE=dict(id='99999999-9999-4999-8999-999999999999',pct=100,expiresAt=int(time.time()*1000)+86400000,reserved=False)
shots=os.environ.get('SHOTS');st={}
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
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=PCT if st['both'] else None,free=FREE if st['free'] else None))
  if a=='quote':return r.fulfill(headers=H,json=LOCAL if d['delivery']['postalCode'].startswith('78') else GRATIS if d.get('freeId') else FEDEX)
  if a=='place':
   st['place']=d;free='freeId' in d;sub=0 if free else 29900
   o=dict(id=d['requestId'],method=d['method'],status='confirmed' if free else 'pending',items=[dict(id='samus',name='Samus',size='M',qty=1,unitPrice=29900)],subtotal=sub,discount=29900-sub,couponPct=100 if free else None,shippingCost=0,total=sub,expiresAt=int(time.time()*1000)+86400000)
   if not free:o['bankInstructions']=dict(bank='QA',beneficiary='QA',account='1',clabe='0'*18)
   return r.fulfill(headers=H,json=o)
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
D=dict(name='QA sintético',phone='5555555555',postalCode='78000',state='San Luis Potosí',city='San Luis Potosí',colony='Centro',street='Prueba',number='1',reference='Portón')
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  for mode in('local','gratis','foraneo','gratis-far','gratis-2','cambia'):
   st.update(free=mode.startswith('gratis') or mode=='cambia',both=mode=='cambia',place=None);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(700)
   g.evaluate("async n=>{await loadBonus();cart={'samus|M':n};updateCart();$('cartDialog').open||$('cartDialog').showModal();renderDelivery()}",2 if mode=='gratis-2' else 1)
   d={**D,'postalCode':'64000'} if mode in('foraneo','gratis-far','gratis-2','cambia') else D
   for k,v in d.items():g.locator(f'#deliveryForm [name={k}]').fill(v)
   shot=lambda n:shots and g.screenshot(path=f'{shots}/{w}-{mode}-{n}.png')
   g.click('#quoteShipping');dlg=g.locator('#cartDialog');btn=g.locator('#confirmShipping')
   if mode=='gratis-2':
    expect(dlg).to_contain_text('FedEx');g.locator('[name=shipRate]').check();g.click('#confirmShipping');expect(g.locator('#cartFoot')).to_contain_text('$412.46')
   elif mode=='cambia':
    g.click('#confirmShipping');expect(dlg).to_contain_text('Envío a convenir');g.locator('[name=useCard][value=pct]').click()
    expect(g.locator('#deliveryStatus')).to_contain_text('Vuelve a cotizar');shot('2');g.click('#quoteShipping');g.locator('[name=shipRate]').check();g.click('#confirmShipping');expect(g.locator('#cartFoot')).to_contain_text('$352.66');expect(g.locator('[name=useCard][value=pct]')).to_be_checked()
   elif mode=='foraneo':
    expect(btn).to_be_disabled();g.locator('[name=shipRate]').check();expect(g.locator('#cartFoot')).to_contain_text('$412.46');expect(dlg).not_to_contain_text('convenir')
    g.click('#confirmShipping');expect(dlg).to_contain_text('FedEx · Express')
   else:
    expect(btn).to_be_enabled();expect(dlg).to_contain_text('Este pago no incluye envío');expect(dlg).not_to_contain_text('Paqueterías');shot('1');g.click('#confirmShipping')
    expect(dlg).to_contain_text('Envío a convenir' if mode=='gratis-far' else 'Entrega local a convenir');g.wait_for_timeout(300)
    if mode!='local':
     expect(g.locator('#cartFoot')).to_contain_text('$0');expect(g.locator('[name=pay]')).to_have_count(0);expect(g.locator('#placeTestOrder')).to_have_text('Confirmar pedido')
    else:
     expect(g.locator('#cartFoot')).to_contain_text('A convenir');g.locator('[name=pay][value=transfer]').check()
    shot('2');g.click('#placeTestOrder');expect(dlg).to_contain_text('Pedido confirmado' if mode!='local' else 'Datos para transferencia');expect(dlg).to_contain_text('acordar la entrega');shot('3')
    assert st['place']['rateId']==('gratis' if mode=='gratis-far' else 'local') and st['place']['method']=='transfer'
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close()
print('PASS entrega local')
