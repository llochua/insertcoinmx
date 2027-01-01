# Uso: python3 hornear-especial.py rangerroja [dy 0-16] [aro]
# La ilustración (2:3) entra completa: 880x1320, y las orillas (200 px por lado) se estiran a 240 para llenar el ancho.
import base64,io,os,sys
from PIL import Image
from playwright.sync_api import sync_playwright
A=os.path.dirname(os.path.abspath(__file__));C=os.path.dirname(os.path.dirname(A));i=sys.argv[1];dy=float(sys.argv[2]) if len(sys.argv)>2 else 8;aro=sys.argv[3] if len(sys.argv)>3 else '0'
a=Image.open(f'{C}/fuente/{i}_f.png').convert('RGB').resize((880,1320),Image.LANCZOS);z=Image.new('RGB',(960,1320))
z.paste(a,(40,0));z.paste(a.crop((0,0,200,1320)).resize((240,1320),Image.LANCZOS),(0,0));z.paste(a.crop((680,0,880,1320)).resize((240,1320),Image.LANCZOS),(720,0))
b=io.BytesIO();z.save(b,'PNG');src='data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
with sync_playwright() as p:
    n=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--allow-file-access-from-files']);g=n.new_page(viewport={'width':960,'height':1340})
    g.goto(f'file://{A}/especial.html');g.evaluate('([s,d,a])=>pinta(s,d,a)',[src,dy,aro]);g.wait_for_timeout(1200)
    im=Image.open(io.BytesIO(g.screenshot(omit_background=True)))
im.save(f'{C}/arte/{i}_f.webp',quality=86,method=6);im.resize((480,670),Image.LANCZOS).save(f'{C}/thumb/{i}_f.webp',quality=84,method=6)
