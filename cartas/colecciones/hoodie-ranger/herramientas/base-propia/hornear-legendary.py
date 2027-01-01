# Uso: python3 hornear-legendary.py
# Recorte de la ilustración de los seis: un poco más cerca, con el cielo libre para el título.
import base64,io,os
from PIL import Image
from playwright.sync_api import sync_playwright
A=os.path.dirname(os.path.abspath(__file__));C=os.path.dirname(os.path.dirname(A));i='rangerseis'
z=Image.open(f'{C}/fuente/{i}_l.png').convert('RGB').crop((110,419,910,1536)).resize((960,1340),Image.LANCZOS)
b=io.BytesIO();z.save(b,'PNG');src='data:image/png;base64,'+base64.b64encode(b.getvalue()).decode()
with sync_playwright() as p:
    n=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--allow-file-access-from-files']);g=n.new_page(viewport={'width':960,'height':1340})
    g.goto(f'file://{A}/legendary.html');g.evaluate('s=>pinta(s)',src);g.wait_for_timeout(1200)
    im=Image.open(io.BytesIO(g.screenshot(omit_background=True)))
im.save(f'{C}/arte/{i}_l.webp',quality=86,method=6);im.resize((480,670),Image.LANCZOS).save(f'{C}/thumb/{i}_l.webp',quality=84,method=6)
