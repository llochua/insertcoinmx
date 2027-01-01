# Uso: python3 hornear-ilustrada.py rangernegra e "#141417" [dy] [aro]   (aro: contorno blanco de la pastilla, para fondos negros)
import io,os,sys,urllib.parse as u
from PIL import Image
from playwright.sync_api import sync_playwright
A=os.path.dirname(os.path.abspath(__file__));C=os.path.dirname(os.path.dirname(A));i,v,t=sys.argv[1:4];dy=sys.argv[4] if len(sys.argv)>4 else 0;aro=sys.argv[5] if len(sys.argv)>5 else 0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--allow-file-access-from-files']);pg=b.new_page(viewport={'width':960,'height':1340})
    pg.goto(f'file://{A}/ilustrada.html?'+u.urlencode(dict(id=i,v=v,tela=t,dy=dy,aro=aro)));pg.wait_for_timeout(1500)
    im=Image.open(io.BytesIO(pg.screenshot(omit_background=True)))
im.save(f'{C}/arte/{i}_{v}.webp',quality=86,method=6);im.resize((480,670),Image.LANCZOS).save(f'{C}/thumb/{i}_{v}.webp',quality=84,method=6)
