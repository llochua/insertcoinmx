"""El código postal llena estado y municipio. Servidor simulado: sin red ni datos reales."""
import json,time,os
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';UID='11111111-1111-4111-8111-111111111111'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
S=json.dumps(dict(access_token='tok',refresh_token='r',expires_at=int(time.time())+3600,user=dict(id=UID,email='qa@example.test',email_confirmed_at='y',is_anonymous=False)))
shots=os.environ.get('SHOTS');st={}
CAT=[dict(id='samus',name='Samus',price=29900,offerPrice=None,active=True,stock=dict(S=1,M=2,L=1,XL=0))]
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
  if a=='bonus':return r.fulfill(headers=H,json=dict(bonus=None,free=None))
  if a=='postal':
   cp=d['postalCode'];st['cp'].append(cp);time.sleep(st['lag'])
   if st['caida']:return r.fulfill(status=503,headers=H,json=dict(message='x'))
   return r.fulfill(headers=H,json=dict(places=[dict(city=c,state=e) for c,e in PL.get(cp,[])]))
  if a=='quote':
   st['dir']=d['delivery'];return r.fulfill(headers=H,json=RATES)
  if a=='quote-viejo':
   st['q'].append(d.get('resume'));m=st['mode']
   if m=='viejo':return r.fulfill(status=503,headers=H,json=dict(message='La cotización aún no termina. Intenta nuevamente.'))
   if m=='lenta' and len(st['q'])==2:return r.fulfill(headers=H,json=RATES)
   return r.fulfill(status=202,headers=H,json=dict(pending=True,resume='r%d'%len(st['q'])))
  return r.fulfill(headers=H,json={'allowed':True})
 r.abort()
D=dict(name='QA sintético',phone='5555555555',postalCode='64000',state='Nuevo León',city='Monterrey',colony='Centro',street='Prueba',number='1',reference='Portón')
PL={'77500':[('Benito Juárez','Quintana Roo')],'06700':[('Cuauhtémoc','Ciudad de México')],'50000':[('Municipio Uno','Estado de México'),('Municipio Dos','Estado de México')]}
F=lambda n:g.locator(f'#deliveryForm [name={n}]')
def resto():
 for k in('name','phone','colony','street','number','reference'):F(k).fill(D[k])
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  def abre(**k):
   global g,errs
   st.update(dict(cp=[],lag=0,caida=False,dir=None),**k);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block');c.add_init_script("localStorage.setItem('icmx-auth-qa-nov2026',"+json.dumps(S)+")");c.route('**/*',route)
   g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)));g.goto(O+'/tienda/index.html',wait_until='domcontentloaded');g.wait_for_timeout(500)
   g.evaluate("()=>{cart={'samus|M':1};updateCart();$('cartDialog').open||$('cartDialog').showModal();renderDelivery()}");return c
  def cierra(c):
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
  def foto(n):
   if shots:F('state').scroll_into_view_if_needed();g.wait_for_timeout(150);g.screenshot(path=f'{shots}/cp-{w}-{n}.png')
  # Un municipio: se llena solo, no se edita y así viaja a la cotización. Cambiar el código lo actualiza.
  c=abre();expect(F('city')).to_have_attribute('readonly','');expect(g.locator('#postalHint')).to_contain_text('Con tu código postal');foto('vacio')
  F('postalCode').fill('77500');expect(F('city')).to_have_value('Benito Juárez');expect(F('state')).to_have_value('Quintana Roo');expect(g.locator('#postalHint')).to_be_hidden()
  F('postalCode').fill('0670');expect(F('city')).to_have_value('');F('postalCode').fill('06700');expect(F('city')).to_have_value('Cuauhtémoc');resto();foto('lleno')
  g.locator('#quoteShipping').click();expect(g.locator('#cartTitle')).to_have_text('Elige tu envío',timeout=8000);assert (st['dir']['city'],st['dir']['state'])==('Cuauhtémoc','Ciudad de México')
  g.evaluate('renderDelivery()');expect(F('city')).to_have_value('Cuauhtémoc');assert st['cp']==['77500','06700'],st['cp'];cierra(c)
  # Varios municipios: hay que elegir.
  c=abre();F('postalCode').fill('50000');expect(g.locator('select[name=city]')).to_be_visible();resto();foto('varios');g.locator('#quoteShipping').click();assert st['dir'] is None
  F('city').select_option('Municipio Dos');g.locator('#quoteShipping').click();expect(g.locator('#cartTitle')).to_have_text('Elige tu envío',timeout=8000);assert st['dir']['city']=='Municipio Dos'
  g.evaluate('renderDelivery()');expect(F('city')).to_have_value('Municipio Dos');F('postalCode').fill('77500');expect(g.locator('input[name=city]')).to_have_value('Benito Juárez');cierra(c)
  # Código que no existe: avisa y no cotiza.
  c=abre();F('postalCode').fill('99999');expect(g.locator('#postalHint a')).to_have_attribute('href',__import__('re').compile('wa.me/524444233271'));resto();g.locator('#quoteShipping').click();expect(g.locator('#deliveryStatus')).to_contain_text('Revisa tu código postal');assert st['dir'] is None;foto('no-existe');cierra(c)
  # Respuesta lenta: el toque en «Cotizar envío» espera y sigue solo.
  c=abre(lag=1);resto();F('postalCode').fill('77500');g.locator('#quoteShipping').click();expect(g.locator('#cartTitle')).to_have_text('Elige tu envío',timeout=9000);assert st['dir']['city']=='Benito Juárez';cierra(c)
  # Consulta caída: se escribe a mano.
  c=abre(caida=True);F('postalCode').fill('64000');expect(g.locator('#postalHint')).to_contain_text('No pudimos');F('state').fill('Nuevo León');F('city').fill('Monterrey');resto();foto('a-mano');g.locator('#quoteShipping').click();expect(g.locator('#cartTitle')).to_have_text('Elige tu envío',timeout=8000);assert st['dir']['city']=='Monterrey';cierra(c)
 b.close();print('PASS código postal: un municipio, varios, inexistente, lento y caído; 320, 390 y 1280.')
