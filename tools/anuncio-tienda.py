"""Rotula la ilustración de la Tienda del menú con el descuento, en capas transparentes (no toca menu/final/tienda.webp).
   Salida: menu/anuncio/{20,30,40,gratis}.webp"""
import base64,math
from pathlib import Path
import cv2,numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'menu/anuncio';OUT.mkdir(exist_ok=True)
W,H=960,1340;F=base64.b64encode((ROOT/'tienda/fonts/avenir-700.woff2').read_bytes()).decode()
art=cv2.resize(cv2.imread(str(ROOT/'menu/final/tienda.webp')),(W,H),interpolation=cv2.INTER_CUBIC)
g=cv2.cvtColor(art,cv2.COLOR_BGR2GRAY).astype(np.float32);grain=np.clip(1+(g-cv2.GaussianBlur(g,(0,0),9))/90,.84,1.08)[...,None] # la textura del dibujo también pasa por la letra
AWN=np.float32([[84,424],[735,345],[800,214],[163,337]])      # cara inclinada del toldo
def text(pg,t,w,h,size,fill,edge,sp):
 pg.set_viewport_size(dict(width=w,height=h));pg.set_content(f'<style>@font-face{{font-family:F;src:url(data:font/woff2;base64,{F})}}body{{margin:0}}</style><svg width="{w}" height="{h}"><text x="{w/2}" y="{h/2+size*.355}" text-anchor="middle" font-family="F" font-size="{size}" letter-spacing="{sp}" textLength="{w*.93}" fill="{fill}" stroke="{edge}" stroke-width="{size*.09}" paint-order="stroke" stroke-linejoin="round">{t}</text></svg>')
 pg.evaluate('document.fonts.ready');pg.wait_for_timeout(120);return cv2.imdecode(np.frombuffer(pg.screenshot(omit_background=True),np.uint8),-1)
def warp(im,q):
 h,w=im.shape[:2];im=im.astype(np.float32);im[...,:3]*=im[...,3:]/255
 return cv2.warpPerspective(im,cv2.getPerspectiveTransform(np.float32([[0,h],[w,h],[w,0],[0,0]]),q),(W,H),flags=cv2.INTER_AREA)
def save(p,n):
 a=p[...,3:];c=np.where(a>0,p[...,:3]*255/np.maximum(a,1),0);o=np.dstack([np.clip(c*grain,0,255),a]).astype(np.uint8)
 Image.fromarray(cv2.cvtColor(o,cv2.COLOR_BGRA2RGBA)).save(OUT/f'{n}.webp',quality=88,method=6)
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox']);pg=b.new_page()
 for n,t,z,sp in(('20','<tspan fill="#ffd400">20%</tspan> MENOS',330,0),('30','<tspan fill="#ffd400">30%</tspan> MENOS',330,0),('40','<tspan fill="#ffd400">40%</tspan> MENOS',330,0),('gratis','PLAYERA <tspan fill="#ffd400">GRATIS</tspan>',250,2)):
  save(warp(text(pg,t,1960,400,z,'#fff0cf','#4d0710',sp),AWN),n)
 b.close()
