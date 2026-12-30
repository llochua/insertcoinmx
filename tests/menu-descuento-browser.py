"""Carta de descuento sobre la Tienda en el menú. Todo simulado: sin red ni progreso real."""
import json,time,os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com';ex=int(time.time()*1000)+30*864*10**5
H={'access-control-allow-origin':O,'access-control-allow-methods':'*','access-control-allow-headers':'*'}
shots=os.environ.get('SHOTS');state={}
def cat(o=None):return [dict(id=i,name=i,price=29900,offerPrice=None,effectivePrice=e,active=True,mockup=None,stock=dict(S=1,M=1,L=0,XL=0)) for i,e in(('samus',29900),('hyrule',o or 29900))]
def route(r):
 q=r.request;u=q.url
 if q.method=='OPTIONS':return r.fulfill(status=204,headers=H)
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 if 'icmx_live_shop_status' in u:return r.fulfill(headers=H,json=True)
 if 'icmx_live_shop_catalog' in u:return r.fulfill(headers=H,json=state['cat']) if state['cat'] else r.fulfill(status=500,headers=H)
 r.abort()
SET="""([b,f])=>{cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',myBonus:async()=>b&&{id:'b1',pct:b,packId:'p',expiresAt:%d,reserved:false},myFree:async()=>f&&{id:'f1',pct:100,packId:'p',expiresAt:%d,reserved:false}};tiendaOpen=true;go('home');mi=MODES().findIndex(m=>m.id==='tienda');renderHome()}"""%(ex,ex)
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox'])
 for w,h in((844,390),(390,844),(320,640),(891,1093),(1280,800)):
  for name,bonus,free,c0,text in(('20',20,None,cat(),'$299$239.20Tienes hasta el'),('40',40,None,cat(),'$299$179.40Tienes hasta el'),('desde',20,None,cat(23900),'Desde $299$191.20'),('sinred',30,None,None,'En todas las playeras'),('gratis',20,True,cat(),'$0Solo pagas envío'),('nada',None,None,cat(),'Encuentra tu talla')):
   state['cat']=c0;c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
   g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&cloudSync!==null",timeout=30000);g.evaluate(SET,[bonus,free])
   t=g.locator('#mFan>[data-mode=tienda]');expect(t.locator('.lab span')).to_contain_text(text,timeout=8000);expect(t.locator('.mb-band')).to_have_count(1 if name!='nada' else 0)
   expect(g.locator('#mGo')).to_have_text({'gratis':'ELEGIR MI PLAYERA','nada':'VER PLAYERAS'}.get(name,f'USAR MI {bonus}%'))
   if shots and name in('20','gratis','nada'):g.screenshot(path=f'{shots}/menu-{w}-{name}.png')
   if name!='nada':
    try:g.wait_for_function("()=>{const i=document.querySelector('.mb-band'),l=document.querySelector('.has-bonus .lab');return i&&l&&i.scrollWidth<=i.clientWidth+1&&l.scrollWidth<=l.clientWidth+1}",timeout=8000)
    except Exception:pass
    assert g.evaluate("()=>{const i=document.querySelector('.mb-band'),l=document.querySelector('.has-bonus .lab');return i.scrollWidth<=i.clientWidth+1&&l.scrollWidth<=l.clientWidth+1}"),(w,name,g.evaluate("()=>{const l=document.querySelector('.has-bonus .lab');return [l.scrollWidth,l.clientWidth,l.innerText,getComputedStyle(l.querySelector('.mb-price')).fontSize]}"))
    g.evaluate("mi=0;renderHome()");expect(g.locator("#mTabs>[data-mode=tienda]")).to_have_attribute("data-off","Gratis" if free else f"{bonus}%")
    if shots and name=='20':g.wait_for_timeout(450);g.screenshot(path=f'{shots}/menu-{w}-inicio.png')
    # Volver de una sección conserva la oferta mientras el servidor responde (también si la tienda escribió en localStorage); otra cuenta o una carta vencida no la heredan.
    back="()=>{const band=()=>document.querySelector('.mb-band');const was=band();cloudSync.myBonus=cloudSync.myFree=()=>new Promise(()=>{});go('album');window.dispatchEvent(new Event('storage'));go('home');return !!was&&band()===was}"
    assert g.evaluate(back),(w,name,'parpadea al volver')
    assert g.evaluate("()=>{const e=tiendaBonus.expiresAt;tiendaBonus.expiresAt=1;go('album');go('home');const gone=!document.querySelector('.mb-band');return gone&&e>1}"),(w,name,'vencida')
    g.evaluate(SET,[bonus,free]);expect(t.locator('.mb-band')).to_have_count(1)
    assert g.evaluate("()=>{cloudSync.myBonus=cloudSync.myFree=()=>new Promise(()=>{});cloudSync.navidadIdentity=()=>'otra';go('album');go('home');return !document.querySelector('.mb-band')}"),(w,name,'otra cuenta')
    g.evaluate(SET,[bonus,free]);expect(t.locator('.mb-band')).to_have_count(1)
    # Sin respuesta del servidor (undefined) la oferta sigue; si la tienda avisa que la carta se usó, al regresar ya no está.
    g.evaluate("async()=>{window.__m=[cloudSync.myBonus,cloudSync.myFree];cloudSync.myBonus=cloudSync.myFree=async()=>undefined;go('album');go('home');await new Promise(r=>setTimeout(r,0))}");expect(t.locator('.mb-band')).to_have_count(1)
    g.evaluate("()=>{[cloudSync.myBonus,cloudSync.myFree]=__m.map(f=>async()=>{const x=await f();return x&&{...x,reserved:true}});cur='tienda';new BroadcastChannel('icmx-shop-live-remote-'+ 'https://ncsloozpsjhflujpwqoi.supabase.co').postMessage('change')}");g.wait_for_function('tiendaBonus===null',timeout=5000)
    assert g.evaluate("()=>{go('home');return !document.querySelector('.mb-band')}"),(w,name,'carta usada')
    g.evaluate(SET,[bonus,free]);expect(t.locator('.mb-band')).to_have_count(1)
    # Entrar a la tienda no quita el aviso de la pestaña.
    g.evaluate("go('tienda')");g.wait_for_function("cur==='tienda'");g.evaluate("()=>{go('home');mi=0;renderHome()}");expect(g.locator('#mTabs>[data-mode=tienda] .me-w')).to_have_attribute('data-n','1' if free else f'{bonus}%')
    # Recargar: sale desde el primer momento, aunque el servidor no conteste y sin repetir la consulta. Otra sesión, o una carta vencida, no la ve.
    pct=100 if free else bonus
    def recarga(user,vence,visible):
     g.evaluate("([u,p,x])=>{const c={id:'b1',pct:p,expiresAt:x,reserved:false};localStorage.setItem('icmx-tienda-abierta','1');localStorage.setItem('icmx-cloud-active-account-v1','qa');localStorage.setItem('icmx-auth-qa-nov2026',JSON.stringify({access_token:'x.y.z',refresh_token:'r',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+36000,user:{id:u}}));localStorage.setItem('icmx-carta-vigente',JSON.stringify({uid:'qa',known:p===100?[null,c]:[c,null]}))}",[user,pct,vence])
     g.goto(O+'/index.html',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'");assert g.evaluate('tiendaBonus?.pct??null')==(pct if visible else None),(w,name,user,vence)
    recarga('qa',ex,True);g.evaluate("go('home')");g.wait_for_timeout(1500);expect(t.locator('.mb-band')).to_have_count(1)
    recarga('otra',ex,False);recarga('qa',1000,False)
    g.evaluate("localStorage.clear()");g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&cloudSync!==null",timeout=30000);g.evaluate(SET,[bonus,free]);expect(t.locator('.mb-band')).to_have_count(1)
    g.evaluate("()=>{cloudSync.myBonus=async()=>null;cloudSync.myFree=async()=>null;go('home')}");expect(t.locator('.mb-band')).to_have_count(0);expect(t.locator('.lab span')).to_have_text('Encuentra tu talla');expect(g.locator('#mTabs>[data-off]')).to_have_count(0)
   assert g.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,name);assert not errs,errs;c.close()
 b.close();print('PASS menú: 20, 40, precios distintos, sin catálogo, gratis y sin carta; cinco pantallas.')
