"""Mi perfil: vitrina de favoritas. Todo simulado: sin red ni progreso real."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
def route(r):
 u=r.request.url
 if u.startswith(O):
  f=ROOT/u.split('?')[0].split('#')[0].replace(O+'/','')
  if f.is_dir():f=f/'index.html'
  return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
 r.abort()
SET="""n=>{const L=ICMX_PLAYER1_LEVELS.levels[0].designs;S.have={};if(n){L.forEach(d=>S.have[d+'_b']=1);S.have.hyrule_f=S.have.gatosamurai_f=S.have.samus_f=1}
 cloudSync={...(cloudSync||{}),navidadIdentity:()=>'qa',navidadPending:()=>false,navidadState:async()=>null};ngRemote={uid:'qa',state:{have:{},next:0,extra:0,revision:1,active:true}};go('profile')}"""
CUENTA="()=>{globalThis.icmxAvatarAuthUser={id:'qa',user_metadata:{}};globalThis.icmxFavoritesSaveForUser=async k=>{if(window.falla)throw Error('x');icmxAvatarAuthUser={id:'qa',user_metadata:{icmx_favorites:k}}}}"
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
 for w,h in((390,844),(320,640),(1280,800)):
  c=b.new_context(viewport=dict(width=w,height=h),service_workers='block',reduced_motion='reduce');c.route('**/*',route);g=c.new_page();errs=[];g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(O+'/index.html?preview=tienda&carta=hyrule_f',wait_until='load');g.wait_for_function("typeof icmxBonusReveal==='function'&&cur==='pack'&&ngCollection",timeout=30000)
  g.evaluate(SET,0);expect(g.locator('#profileShowcase [data-go-pack]')).to_be_visible();expect(g.locator('#profileFavEdit')).to_be_hidden()
  g.evaluate(SET,1);have=g.evaluate('JSON.stringify(S.have)');show=lambda:g.evaluate("[...profileShowcase.querySelectorAll('[data-k]')].map(x=>x.dataset.k)")
  expect(g.locator('#profileFavTitle')).to_have_text('Mis favoritas');expect(g.locator('#profileFavEdit')).to_have_text('Elegir');assert all(k.endswith('_f') for k in show()) and len(show())==3
  pick=lambda k:g.locator(f'#favGrid [data-k="{k}"]').click()
  g.click('#profileFavEdit');expect(g.locator('#favSave')).to_be_disabled()
  assert g.evaluate("favGrid.querySelectorAll('.fx').length")==0;nodo=g.evaluate_handle('favGrid.firstChild')
  ks=['samus_f','hyrule_b','gatosamurai_f']
  for k in ks+['arcade_b']:pick(k)
  expect(g.locator('#favNote')).to_contain_text('Ya tienes tres');expect(g.locator('#favCount')).to_have_text('3 de 3')
  g.click('#favSave');assert g.evaluate('cur')=='profile' and show()==ks;expect(g.locator('#profileFavEdit')).to_have_text('Cambiar')
  # volver sin guardar no cambia nada; una carta que ya no se tiene desaparece
  g.click('#profileFavEdit');assert g.evaluate('n=>n===favGrid.firstChild',nodo),'no se rehace al reabrir'
  pick(ks[0]);g.click('#favBack');assert show()==ks
  g.evaluate("()=>{delete S.have.hyrule_b;renderProfile()}");assert show()==['samus_f','gatosamurai_f'];g.evaluate("()=>{S.have.hyrule_b=1;renderProfile()}")
  g.evaluate("localStorage.setItem('icmx-favoritas-v1','{malo');renderProfile()");assert len(show())==3
  g.locator('#profileShowcase [data-k]').first.click();assert g.evaluate("$('zoom').open");g.evaluate("$('zoom').close()")
  # con cuenta: si el guardado falla se conserva lo anterior y se queda en la pantalla
  g.evaluate(CUENTA);g.evaluate("renderProfile()");g.click('#profileFavEdit');pick('samus_f');g.evaluate('falla=1');g.click('#favSave');expect(g.locator('#favNote')).to_contain_text('No se pudo guardar');assert g.evaluate('cur')=='favSelect' and g.evaluate('favSaved().length')==0
  g.evaluate('falla=0');g.click('#favSave');expect(g.locator('#profile')).to_be_visible();assert show()==['samus_f']
  # si falta una miniatura se monta la carta completa
  g.evaluate("()=>{go('profile');openFavs();favGrid.firstChild.querySelector('img').src='cm/no-existe.webp'}");expect(g.locator('#favGrid button').first.locator('.fx')).to_be_visible();g.click('#favBack')
  # premios: solo si hay; la gratis primero; apartada o vencida no sale
  expect(g.locator('#profilePrizes')).to_be_hidden()
  PR="([b,f])=>{tiendaOpen=true;const m=30*864e5,c=(p,x)=>p&&{id:'p'+p,pct:p,packId:'p',expiresAt:Date.now()+(x||m),reserved:false};cloudSync.myBonus=async()=>b==='apartada'?{...c(20),reserved:true}:b==='vencida'?c(20,-5):c(b);cloudSync.myFree=async()=>c(f);window.dispatchEvent(new Event('focus'))}"
  g.evaluate(PR,[20,100]);expect(g.locator('.pf-prize')).to_have_count(2);expect(g.locator('.pf-prize').first).to_contain_text('PLAYERA GRATIS');expect(g.locator('.pf-prize').last).to_contain_text('20% DE DESCUENTO')
  if os.environ.get('SHOTS'):g.evaluate("document.querySelector('#profile .profile-scroll').scrollTop=0");g.wait_for_timeout(2500);g.screenshot(path=f"{os.environ['SHOTS']}/premios2-{w}.png")
  g.evaluate(PR,[20,0]);expect(g.locator('.pf-prize')).to_have_count(1)
  if os.environ.get('SHOTS'):g.wait_for_timeout(500);g.screenshot(path=f"{os.environ['SHOTS']}/premios-{w}.png")
  for no in('apartada','vencida'):g.evaluate(PR,[20,0]);expect(g.locator('.pf-prize')).to_have_count(1);g.evaluate(PR,[no,0]);expect(g.locator('#profilePrizes')).to_be_hidden()
  g.evaluate(PR,[20,0]);g.locator('.pf-prize button').click();assert g.evaluate('cur')=='tienda'
  assert {**__import__('json').loads(have)}=={**g.evaluate('S.have')} and g.evaluate('document.documentElement.scrollWidth<=innerWidth') and not errs,errs;c.close()
 b.close();print('PASS perfil: premios, sin cartas, elegir, tope, volver, cuenta y fallo; tres pantallas.')
