"""Precio normal tachado y precio con carta, con servidor simulado. Sin red, cobros ni pedidos reales."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
ex=int(time.time()*1000)+864000000
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
FOTO=dict(snes_control='snes',thank_you='thankyou',world_warrior='theworldwarrior',zero='zero')
def item(i,n,offer=None,**k):
 st=dict(S=0,M=0,L=0,XL=0);st.update(k);return dict(id=i,name=n,mockup='mockups/'+FOTO[i]+'.webp',price=29900,offerPrice=offer,effectivePrice=offer or 29900,active=True,stock=st)
CAT=[item('snes_control','SNES',S=1,M=2),item('thank_you','Thank You',S=1),item('world_warrior','World Warrior',M=2),item('zero','Zero',int(os.environ.get('OFERTA','23900')) or None,S=1)]
state={};shots=os.environ.get('SHOTS')
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=CAT)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if '/functions/v1/' in u:
  a=(q.post_data_json or {}).get('action')
  return r.fulfill(headers=H,json=dict(bonus=state['pct'],free=state['free']) if a=='bonus' else [] if a=='orders' else {'allowed':True})
 r.abort()
def carta(pct,**k):return dict(id='eeeeeeee-0000-4000-8000-000000000001',pct=pct,packId='p',expiresAt=ex,reserved=False)|k
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1123,1007)):
  for name,pct,free,normal,oferta in(('20',carta(20),None,'$239.20','$191.20'),('30',carta(30),None,'$209.30','$167.30'),('40',carta(40),None,'$179.40','$143.40'),('sin',None,None,'$299','$239'),('apartada',carta(20,reserved=True),None,'$299','$239'),('vencida',carta(20,expiresAt=1),None,'$299','$239'),('gratis',carta(20),carta(100),'$299','$239')):
   state.update(pct=pct,free=free);rebaja=name in('20','30','40')
   c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded')
   cards=g.locator('.product:not(.sk)');expect(cards).to_have_count(4,timeout=15000);g.evaluate('loadBonus()')
   snes=cards.filter(has_text='SNES');zero=cards.filter(has_text='Zero')
   expect(snes.locator('.now-price')).to_contain_text(normal);expect(zero.locator('.now-price')).to_contain_text(oferta);expect(zero.locator('s')).to_have_text('$299')
   expect(snes.locator('s')).to_have_count(1 if rebaja else 0)
   if rebaja:expect(snes.locator('.sale-label')).to_have_text('−'+name+'%')
   if shots and name in('20','sin'):g.wait_for_timeout(500);g.screenshot(path=f'{shots}/{w}-{name}-tienda.png')
   over=g.evaluate("[...document.querySelectorAll('.price *')].filter(e=>!e.matches('.sr')&&e.getBoundingClientRect().right>e.closest('.info').getBoundingClientRect().right).length");assert over==0,(w,name,over)
   if name=='20':
    snes.locator('.product-hit').click();d=g.locator('#detailDialog');expect(d.locator('.price-note')).to_contain_text('Con tu carta de 20%');d.locator('[data-size=M]').click()
    if w<700:expect(g.locator('#addCartMobile')).to_contain_text('$239.20')
    if shots:g.wait_for_timeout(400);g.screenshot(path=f'{shots}/{w}-detalle.png')
    g.evaluate("addCart();cart['snes_control|M']=2;updateCart();$('cartDialog').showModal();renderCart()")
    row=g.locator('.cart-row');expect(row.locator('s')).to_have_text('$598');expect(row.locator('strong')).to_have_text('$478.40');f=g.locator('#cartFoot');expect(f).to_contain_text('−$119.60');expect(f.locator('.is-total')).to_contain_text('$478.40')
    assert g.evaluate('subtotal()')==59800 # al servidor se le sigue mandando el precio normal
    if shots:g.wait_for_timeout(400);g.screenshot(path=f'{shots}/{w}-carrito.png')
    state['pct']=None;g.evaluate('loadBonus()');expect(row.locator('strong')).to_have_text('$598');expect(f.locator('.is-cut')).to_have_count(0)
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,name);assert not errs,errs;c.close()
 b.close();print('PASS precios: 20, 30, 40, oferta, sin carta, apartada, vencida y con Gratis; 320, 390 y 1123.')
