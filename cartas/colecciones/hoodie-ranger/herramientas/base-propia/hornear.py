# Hornea las bases (sin datos) de las seis Comunes: 960x1340 y miniatura 480x670.
# Uso: python3 hornear.py
import io,os
from PIL import Image
from playwright.sync_api import sync_playwright
A=os.path.dirname(os.path.abspath(__file__));C=os.path.dirname(os.path.dirname(A))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),args=['--no-sandbox','--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':960,'height':1340})
    for c in ['amarilla','azul','negra','roja','rosa','verde']:
        pg.goto(f'file://{A}/carta.html?c={c}&base=1');pg.wait_for_timeout(900)
        i=Image.open(io.BytesIO(pg.screenshot(omit_background=True)))
        i.save(f'{C}/arte/ranger{c}_b.webp',quality=88,method=6);i.resize((480,670),Image.LANCZOS).save(f'{C}/thumb/ranger{c}_b.webp',quality=86,method=6)
