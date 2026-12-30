"""El primer sobre suena: el permiso de audio llega al levantar el dedo, no al ponerlo.
Usa CDP sin gesto simulado: page.evaluate de Playwright activaría el audio y escondería la falla. Sin red ni progreso real."""
import os,re
from pathlib import Path
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];O='https://insertcoinmx.com'
MOCK=re.search(r'MOCK="""(.*?)"""',(ROOT/'tests/sobre-mesa-browser.py').read_text(encoding='utf-8'),re.S).group(1).replace('musicAllowed=true;','')
def route(r):
 u=r.request.url
 if not u.startswith(O):return r.abort()
 f=ROOT/unquote(u.split('?')[0].split('#')[0].replace(O+'/',''))
 if f.is_dir():f=f/'index.html'
 return r.fulfill(path=f) if f.is_file() else r.fulfill(status=404)
INI="""(()=>{window.L=[];const t0=performance.now();const log=(...a)=>L.push([Math.round(performance.now()-t0),...a]);window.LOG=log;
const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){const n=this.src.split('/').pop();const r=p.call(this);r.then(()=>log('play ok',n),e=>log('play NO',n,e.name));return r};
const A=window.AudioContext;let id=0;window.CTX=[];window.AudioContext=class extends A{constructor(...a){super(...a);this.n=++id;CTX.push(this);log('ctx',this.n,this.state,navigator.userActivation.hasBeenActive);this.addEventListener('statechange',()=>log('ctx',this.n,'->',this.state))}};
const s=OscillatorNode.prototype.start;OscillatorNode.prototype.start=function(...a){log('osc',this.context.n,this.context.state);return s.apply(this,a)};
for(const e of ['pointerdown','pointerup','click'])addEventListener(e,()=>{window.EV=e;setTimeout(()=>{if(window.EV===e)window.EV=''},0);log('--',e)},true)})()"""

# Regla del iPhone: un contexto solo se enciende dentro de pointerup/click; cada <audio> tambien, y las interrupciones dejan 'interrupted'
IOS="""(()=>{const ok=()=>['pointerup','click'].includes(window.EV);window.INTERRUMPE=()=>CTX.forEach(c=>{c._st='interrupted'});
const A=window.AudioContext;window.AudioContext=class extends A{constructor(...a){super(...a);this._st=ok()?'running':'suspended'}get state(){return this._st}resume(){if(ok()){if(this._st!=='running')LOG('ctx',this.n,this._st,'-> running');this._st='running';return super.resume()}LOG('resume rechazado');return new Promise(()=>{})}};
const p=HTMLMediaElement.prototype.play;HTMLMediaElement.prototype.play=function(){if(!this._u&&!ok()){LOG('play NO (ios)',this.src.split('/').pop());return Promise.reject(new DOMException('x','NotAllowedError'))}this._u=1;return p.call(this)}})()"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
 for modo in('android','iphone'):
  for ruta in('menu','directo','interrumpido'):
   if ruta=='interrumpido' and modo=='android':continue
   c=b.new_context(viewport=dict(width=390,height=844),service_workers='block',has_touch=True,is_mobile=True);c.add_init_script(INI)
   if modo=='iphone':c.add_init_script(IOS)
   c.route('**/*',route);g=c.new_page();cd=c.new_cdp_session(g);W=g.wait_for_timeout
   def ev(x):
    r=cd.send('Runtime.evaluate',dict(expression=x,userGesture=False,returnByValue=True,replMode=True))
    assert 'exceptionDetails' not in r,r['exceptionDetails']
    return r['result'].get('value')
   def tap(x,y):
    cd.send('Input.dispatchTouchEvent',dict(type='touchStart',touchPoints=[dict(x=x,y=y)]));W(70);cd.send('Input.dispatchTouchEvent',dict(type='touchEnd',touchPoints=[]))
   g.goto(O+'/index.html',wait_until='commit');W(4500)
   ev('('+MOCK+')()');ev("LL=ICMX_PLAYER1_LEVELS.levels[0].designs;qa.cartas=[LL[0]+'_b',LL[1]+'_b',LL[2]+'_e',LL[3]+'_r',LL[4]+'_b'];S.have={}")
   assert not ev('navigator.userActivation.hasBeenActive'),'la prueba ya desbloqueó el audio'
   if ruta!='directo':tap(195,30);W(500)
   ev("document.querySelectorAll('dialog[open]').forEach(d=>d.close());go('home');packSelection=0;ngForced=null;go('pack')");W(700)
   if ruta=='interrumpido':ev('INTERRUMPE()')
   ev('L.length=0');tap(*ev("(r=>[r.left+r.width*.4,r.top+r.height*.7])($('pk').getBoundingClientRect())"));W(5000)
   m=[q for q in ev('ICMX_MESA.estado().mano') if q['k'].endswith('_e')][0];tap(m['x'],m['y']);W(2500)
   l=ev('L');osc=[x[3] for x in l if x[1]=='osc']
   assert osc and set(osc)=={'running'},(modo,ruta,'el rasgado sale mudo',osc)
   assert ev('musicAllowed&&!MUSIC.general.paused&&MUSIC.general.volume>0'),(modo,ruta,'sin música')
   assert any(x[1]=='play ok' and x[2]=='holo.mp3' for x in l),(modo,ruta,'sin efecto Holo')
   print('PASS',modo,ruta);c.close()
 b.close()
