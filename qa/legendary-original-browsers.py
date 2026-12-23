"""Legendary de la colección Original en el juego real, sin red ni servidor (sorteo local de pruebas).
Uso: python3 qa/legendary-original-browsers.py [carpeta de capturas]"""
import functools,http.server,json,sys,threading
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent.parent;OUT=Path(sys.argv[1] if len(sys.argv)>1 else ROOT/'qa/screenshots');OUT.mkdir(parents=True,exist_ok=True)
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=str(ROOT)));threading.Thread(target=srv.serve_forever,daemon=True).start()
BASE=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
four=lambda i:{f'{i}_{v}':1 for v in 'berf'}
save=lambda have,**k:{'have':have,'rate':{},'ini':'QA1','seen':1,'last':'2026-12-01','extra':9,'test':0,'champ':'','sv':2,'mv':2,'fg':1,'rev':1,'pk':[],'welcomeLeft':0,'welcomeTotal':3,'freeUsed':0,'freeDay':'',**k}
with sync_playwright() as p:
    b=p.chromium.launch()
    def open_(state,q='',size=(390,844)):
        c=b.new_context(viewport={'width':size[0],'height':size[1]},reduced_motion='reduce',service_workers='block')
        c.route('**/*',lambda r:r.continue_() if '127.0.0.1' in r.request.url or r.request.url.startswith('data:') else r.abort())
        c.add_init_script("if(!localStorage.getItem('icmx-album2'))localStorage.setItem('icmx-album2',%s)"%json.dumps(json.dumps(state)))
        g=c.new_page();g.errs=[];g.miss=[];g.on('pageerror',lambda e:g.errs.append(str(e)));g.on('response',lambda r:g.miss.append(r.url) if r.status==404 else None)
        g.goto(BASE+q,wait_until='domcontentloaded');g.wait_for_function("typeof LG_CARDS!=='undefined'&&typeof renderAlbum==='function'");g.wait_for_timeout(1500);g.evaluate("needsEntryAccess=()=>false;document.querySelectorAll('.onb,#title').forEach(e=>e.classList.remove('on'))");return g
    dismiss="document.querySelectorAll('dialog[open]').forEach(d=>d.close())"
    # 1. Secreta: sin Legendary no hay rastro
    g=open_(save(four('aku')));g.evaluate("go('album')");assert g.locator('#pTabs .btn').count()==4
    assert not g.evaluate("[...document.querySelectorAll('#pTabs .btn')].some(b=>/LEGENDARY/.test(b.textContent))")
    assert g.evaluate("LG_LAB")is False
    # 2. El sorteo respeta el 4/4 y no toca lo demás
    r=g.evaluate("""()=>{const L=ICMX_LEGENDARY_CARDS,P=ICMX_PLAYER1_LEVELS,card=id=>LG_CARDS[id+'_l'],go=(have,share=1)=>L.roll(Array.from({length:5},(_,i)=>({k:'aku_'+(i<4?'b':'e'),v:i<4?'b':'e'})),{have,allowed:P.eligibleDesigns(have),card,share}).map(c=>c.k);
      const f=i=>Object.fromEntries([...'berf'].map(v=>[i+'_'+v,1]));
      return {tres:go({aku_b:1,aku_e:1,aku_r:1}),cuatro:go(f('aku')),sinArte:go(f('gameover')),bloqueada:go(f('blowme')),ids:L.ids.length,cat:L.ids.filter(i=>!DB[i]||!P.numberOf(i))}}""")
    assert r['tres']==r['sinArte']==r['bloqueada']==['aku_b']*4+['aku_e'],r
    assert r['cuatro']==['aku_l']*4+['aku_e'] and r['ids']==27 and r['cat']==[],r
    # 3. Abrir un sobre real de la interfaz
    g=open_(save(four('aku')),'?legendary=siempre')
    pts=g.evaluate("collectionPointsLocal()");reg=g.evaluate("uniq()")
    g.wait_for_timeout(3000);g.evaluate(dismiss);g.evaluate("go('pack')");g.wait_for_timeout(600);g.evaluate(dismiss)
    assert g.evaluate("cur==='pack'&&canStartPack()"),g.evaluate("[cur,packReady(),packSelectorState(false)]")
    g.evaluate("openPack()")
    g.wait_for_function("document.querySelector('#disc.on .lg-stage')",timeout=15000);g.screenshot(path=OUT/'legendary-1-sorpresa.png')
    g.evaluate(dismiss);g.locator('#dcReveal').click();g.wait_for_selector('.lg-stage .lg-data');g.wait_for_timeout(700);g.screenshot(path=OUT/'legendary-2-revelada.png')
    assert '¡SECRETO DESCUBIERTO!' in g.locator('.lg-copy').inner_text() and 'sección Legendary' in g.locator('.lg-copy').inner_text()
    s=g.evaluate("JSON.parse(localStorage.getItem('icmx-album2'))");n=s['leg']['aku_l']
    assert n>=3 and not [k for k in s['have'] if k.endswith('_l')],s['leg']
    gain=g.evaluate("hand.filter(c=>c._new).reduce((n,c)=>n+NG_POINTS[c.v],0)");assert g.evaluate("collectionPointsLocal()")==pts+gain
    # respaldo: exportar e importar conserva la Legendary dentro del progreso
    k=g.evaluate("(()=>{const v=validateBackup(buildBackup(),{fromCloud:true});return {ok:v.ok,leg:v.data?.leg,ext:v.ext}})()");assert k['ok'] and k['leg']=={'aku_l':n} and 'leg' not in (k['ext'] or {}).get('unk',{}),k
    g.evaluate("document.querySelectorAll('dialog[open]').forEach(d=>d.close());idx=hand.length-1;$('disc').classList.remove('on');showSum()");g.wait_for_timeout(700);g.screenshot(path=OUT/'legendary-3-resumen.png')
    errs=g.errs
    # 4. Álbum con las 27, a tres anchos
    allh={};[allh.update({f"{i}_{v}":1 for v in 'berf'}) for i in g.evaluate("ICMX_PLAYER1_LEVELS.levels.flatMap(l=>l.designs)")]
    ids=g.evaluate("ICMX_LEGENDARY_CARDS.ids")
    for w,h in((320,640),(390,844),(1280,850)):
        g=open_(save(allh,leg={i+'_l':1 for i in ids}),size=(w,h));g.evaluate(dismiss);g.evaluate("go('album')")
        t=g.locator('#pTabs .lg-tab');assert '27' in t.inner_text();t.click();g.wait_for_timeout(1500)
        assert g.locator('#grid .dt.own').count()==27 and '27' in g.locator('#aSub').inner_text()
        assert g.evaluate("document.documentElement.scrollWidth<=innerWidth")
        g.screenshot(path=OUT/f'legendary-album-{w}.png')
        g.locator('#grid .dt.own[data-d=aku]').click();g.wait_for_timeout(900);assert '4 de 4' in g.locator('#fProg').inner_text();g.screenshot(path=OUT/f'legendary-ficha-{w}.png')
        g.locator('#fVers .vc[data-k=aku_l]').click();g.wait_for_selector('#zFx .lg-data');g.wait_for_timeout(900);g.screenshot(path=OUT/f'legendary-zoom-{w}.png')
        assert g.evaluate("Promise.all(ICMX_LEGENDARY_CARDS.ids.map(async i=>{const f=document.createElement('div');f.className='fx';f.append(new Image());return ngMountFace(f,LG_CARDS[i+'_l'])})).then(a=>a.every(Boolean))")
        errs+=g.errs;bad=[u for u in g.miss if 'legendary' in u];assert not bad,bad
    # exportar imagen para compartir
    assert g.evaluate("(async()=>{const c=document.createElement('canvas');c.width=480;c.height=670;await ngDrawInto(c.getContext('2d'),LG_CARDS.sonic_l,0,0,480,670);return c.getContext('2d').getImageData(240,300,1,1).data[3]})()")==255
    assert not errs,errs
print('LEGENDARY ORIGINAL OK')
