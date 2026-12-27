"""«Comprar» en el ranking de popularidad. Todo simulado: sin red ni progreso real."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS');state={}
T=dict(hyrule=(5,0,0,1),gameover=(3,1,0,0),virtual=(2,0,0,0),gatosamurai=(2,1,2,0),linkfloyd=(2,0,2,0),fotonicos=(1,0,0,0),sailors=(1,0,0,0),fatality=(1,0,0,0),nerv=(2,0,0,1),collector=(0,2,0,0))
AGG=[dict(id=k,likes=dict(total=0,positive=0),reta=dict(wins=0,matches=0),tiers=dict(zip(('goty','genial','ok','mmm'),v))) for k,v in T.items()]
def item(i,n,active=True):return dict(id=i,name=i,price=29900,offerPrice=None,effectivePrice=29900,active=active,mockup=None,stock=dict(S=n,M=0,L=0,XL=0))
CAT=[item('hyrule',3),item('gameover',4),item('gatosamurai',1),item('nerv',1),item('virtual',0),item('linkfloyd',2,False),item('samus',4)]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=state['open'])
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=CAT) if state['cat'] else r.fulfill(status=500,headers=H)
 r.abort()
SET="""async([rows,open])=>{const m=await import('./content/community-ranking.mjs?v=20261130rank');communityRanking=m.createCommunityRanking({request:async()=>rows});await communityRanking.refresh();tiendaOpen=open;recordView='pop';go('scores');renderScores()}"""
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((320,640),(390,844),(1280,800)):
  for name,op,cat,n in(('normal',True,True,4),('cerrada',False,True,0),('sincatalogo',True,False,0)):
   state.update(open=op,cat=cat);c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
   g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'",timeout=30000)
   g.evaluate(SET,[AGG,op]);g.wait_for_timeout(500);rows=g.locator('#communityRankRows .r');expect(rows).to_have_count(10);expect(g.locator('.pop-buy')).to_have_count(n)
   if n:
    assert g.evaluate("[...document.querySelectorAll('.has-shirt')].map(x=>x.dataset.design).join()")=='hyrule,gameover,gatosamurai,nerv'
    # Nombre y enlace alineados, dentro de su columna y sin desborde.
    assert g.evaluate("[...document.querySelectorAll('.has-shirt')].every(r=>{const [a,z]=r.querySelector('.pop-text').children,x=a.getBoundingClientRect(),y=z.getBoundingClientRect(),i=r.querySelector('img').getBoundingClientRect(),d=r.lastChild.getBoundingClientRect();return Math.abs(x.left-y.left)<1&&x.left>=i.right&&Math.max(x.right,y.right)<=d.left&&y.top-x.bottom>=6&&r.offsetHeight>=48})"),w
    g.evaluate("renderScores();renderCommunityBoard()");g.wait_for_timeout(100);expect(g.locator('.pop-buy')).to_have_count(4)
    if shots:g.locator('#communityRankRows').scroll_into_view_if_needed();g.screenshot(path=f'{shots}/ranking-{w}.png')
    # Tocar cualquier parte de la fila abre esa playera; una fila sin existencias no hace nada.
    rows.nth(2).click();assert g.evaluate('cur')=='scores'
    g.evaluate("()=>{window.__ev=[];window.gtag=(...a)=>__ev.push(a);window.__ab=[];const f=$('tiendaFrame');Object.defineProperty(f,'contentWindow',{value:{abrirPlayera:id=>__ab.push(id),postMessage(){}}})}")
    bx=rows.nth(1).bounding_box();rows.nth(1).click(position=dict(x=bx['width']-10,y=bx['height']/2));assert g.evaluate('[cur,__ab.join()]')==['tienda','gameover'],g.evaluate('[cur,__ab]')
    assert g.evaluate("__ev.some(e=>e[1]==='ranking_comprar'&&e[2].diseno==='gameover')")
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errs,errs;c.close()
 b.close();print('PASS ranking: existencias, tienda cerrada, sin catálogo y toque en la fila; tres pantallas.')
