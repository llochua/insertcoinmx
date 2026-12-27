"""Administrador: pedido con entrega local a convenir. Sin red."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';now=int(time.time()*1000);h=36*10**5
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'};sent=[];shots=os.environ.get('SHOTS')
def o(i,**k):return {**dict(id=f'{i}'*8+'-0000-4000-8000-000000000001',method='transfer',status='pending',items=[dict(id='neo',name='Neo Geo',size='M',qty=1,unitPrice=29900)],subtotal=29900,discount=0,couponPct=None,shippingCost=11346,total=41246,createdAt=now-30*h,updatedAt=now,expiresAt=now-6*h,mpState=None,awaitingReview=False,sameAddressPrize=False,archivedAt=None,shipping=dict(carrier='QA',service='QA'),delivery=dict(name='QA',email='qa@example.test',phone='5555555555',street='Prueba',number='1',postalCode='00000',reference='QA')),**k}
L=dict(shipping=dict(rateId='local',carrier='Entrega local',service='A convenir'),shippingCost=0,status='confirmed',manualConfirmedAt=now)
ORD=[o(1,total=29900,manualReference='X1',**L),o(2,subtotal=0,discount=29900,couponPct=100,total=0,manualReference='SIN COBRO',**L),o(3,status='confirmed',manualConfirmedAt=now,manualReference='X2'),o(4,subtotal=0,discount=29900,couponPct=100,total=0,manualReference='SIN COBRO 4',**{**L,'shipping':dict(rateId='gratis',carrier='Envío a convenir',service='Playera gratis')})]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','');return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'record_shipment' in u:sent.append(q.post_data_json);ORD[0]['status']='shipped';return r.fulfill(headers=H,json=ORD[0])
 if '/rpc/' in u:return r.fulfill(headers=H,json=dict(products=[],orders=ORD,salesEnabled=True) if 'admin' in u and 'claim' not in u else True)
 if '/auth/v1/' in u:return r.fulfill(headers=H,json=dict(access_token='t',refresh_token='r',expires_in=3600,user=dict(id='1')))
 r.abort()
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w in(390,1280):
  sent.clear();ORD[0]['status']='confirmed';c=b.new_context(viewport=dict(width=w,height=900),service_workers='block');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/tienda/admin.html')
  g.locator('input[type=email]').first.fill('qa@example.test');g.locator('input[type=password]').first.fill('sintetica');g.locator('form').first.evaluate('f=>f.requestSubmit()')
  expect(g.locator('body')).to_contain_text('Acordar entrega',timeout=15000)
  ver=lambda i:(g.evaluate("id=>document.querySelector('[data-detail=\"'+id+'\"]').click()",ORD[i]['id']),g.wait_for_timeout(300))
  cerrar=lambda:g.evaluate("[...document.querySelectorAll('dialog[open]')].forEach(d=>d.close())")
  d=g.locator('dialog[open]');ver(2);expect(d.get_by_role('button',name='Registrar envío')).to_be_visible();cerrar()
  ver(3);expect(d).to_contain_text('Acordar envío');expect(d.get_by_role('button',name='Registrar envío')).to_be_visible();cerrar()
  ver(1);expect(d).to_contain_text('sin cobro');cerrar()
  ver(0);expect(d).to_contain_text('a convenir con el comprador');expect(d.get_by_role('button',name='Registrar envío')).to_have_count(0)
  if shots:g.screenshot(path=f'{shots}/{w}-admin-local.png')
  d.get_by_role('button',name='Marcar como entregado').click();assert not sent;d.get_by_role('button',name='Confirmar: ya se entregó').click();g.wait_for_timeout(500)
  assert sent and sent[0]['p_carrier']=='Entrega local',sent;expect(g.locator('body')).to_contain_text('Entregado')
  assert not errs,errs;c.close()
 b.close();print('PASS administrador: entrega local; 390 y 1280.')
