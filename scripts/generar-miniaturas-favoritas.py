"""Miniaturas de «Mis favoritas» (cm/<carta>.webp, 270 px): cada carta terminada, dibujada por el propio juego.
Uso: python3 scripts/generar-miniaturas-favoritas.py [clave ...]   Sin claves: solo las que falten. --todas: rehace todo.
Correr al agregar cartas o cambiar nombre, arte o plantilla. Si falta una miniatura, el juego monta la carta completa."""
import functools,io,os,sys,threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'cm';OUT.mkdir(exist_ok=True)
class H(SimpleHTTPRequestHandler):
 def log_message(self,*a):pass
srv=ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start()
O=f'http://127.0.0.1:{srv.server_port}';args=sys.argv[1:]
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('CHROME') or None,args=['--no-sandbox'])
 g=b.new_context(viewport=dict(width=390,height=844),device_scale_factor=2,reduced_motion='reduce').new_page();g.route(lambda u:not u.startswith(O),lambda r:r.abort())
 g.goto(O+'/index.html?preview=tienda&carta=hyrule_f');g.wait_for_function('ngCollection&&window.ICMX_CARD_RUNTIME');g.wait_for_timeout(2500)
 g.evaluate("""()=>{document.querySelectorAll('dialog[open]').forEach(d=>d.close());const w=document.createElement('div');w.id='mini';w.className='ev-grid';w.style.cssText='position:fixed;inset:0 auto auto 0;z-index:2147483647;display:block;width:135px';document.body.append(w);
  const s=document.createElement('style');s.textContent='#mini .fx{--rad:0px;border-radius:0!important;width:135px!important}#mini .foil,#mini .glare{display:none!important}#mini *,#mini *::before,#mini *::after{animation:none!important;transition:none!important}';document.head.append(s)}""")
 keys=[k for k in args if not k.startswith('-')] or g.evaluate("[...CARDS.filter(c=>c.img&&!c.bx).map(c=>c.k),...Object.keys(NG_CARDS)]")
 if not args:keys=[k for k in keys if not (OUT/f'{k}.webp').exists()]
 bad=[]
 for k in keys:
  ok=g.evaluate("""async k=>{const c=NG_CARDS[k]||CB[k];mini.querySelectorAll('.fx').forEach(f=>{ICMX_CARD_RUNTIME.reset(f);ngClearFace(f)});mini.innerHTML=favFace(c);const fx=mini.querySelector('.fx');const r=await mountFaceValue(fx,c);await document.fonts.ready;await Promise.all([...fx.querySelectorAll('img')].filter(i=>i.src).map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return r!==false}""",k)
  if not ok:bad.append(k);continue
  im=Image.open(io.BytesIO(g.locator('#mini .fx').screenshot())).convert('RGB').crop((0,0,270,376));im.save(OUT/f'{k}.webp','WEBP',quality=78,method=6)
 b.close()
fs=list(OUT.glob('*.webp'));print(f'{len(keys)-len(bad)} generadas · {len(fs)} en total · {sum(f.stat().st_size for f in fs)/1e6:.1f} MB · sin generar: {bad}')
