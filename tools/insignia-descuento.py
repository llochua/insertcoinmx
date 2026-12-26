"""Dibuja las insignias de descuento del menú: una ficha de arcade con cara negra, como las cartas BONUS.
Uso: python3 tools/insignia-descuento.py   → content/bonus/ficha-{20,30,40,gratis}.webp"""
import base64,io,math,sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
FONT=next(f for f in sorted((ROOT/'tienda/fonts').glob('*')) if any(k in f.name.lower() for k in('heavy','bold','700','800')))
N=512;CX,CY,R=262,238,214;DX,DY=-13,30 # canto visible hacia abajo y a la izquierda
P=lambda a,r,x=0,y=0:(CX+r*math.cos(a)+x,CY+r*math.sin(a)+y)
def ficha(label,free):
 ink='#120f1a';gold='#ffd400';light='#fff3a8';deep='#8f6b00'
 face,num,cut,ring=(gold,ink,light,ink) if free else (ink,gold,deep,gold)
 o=[f'<path d="{hull(3)}" fill="{ink}"/><path d="{hull(0)}" fill="{deep}"/>']
 o.append(f'<clipPath id="h"><path d="{hull(0)}"/></clipPath><g clip-path="url(#h)">')
 for i in range(120): # estrías del canto
  a=2*math.pi*i/120
  if math.cos(a)*DX+math.sin(a)*DY>0:
   (x,y),(u,v)=P(a,R),P(a,R,DX,DY);o.append(f'<path d="M{x:.1f} {y:.1f}L{u:.1f} {v:.1f}" stroke="{gold if i%2 else ink}" stroke-width="{5 if i%2 else 3}"/>')
 o.append('</g>')
 o.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="{gold}" stroke="{ink}" stroke-width="4"/>')
 for a0,a1,w in((198,262,7),(268,276,7)): # brillo de corte duro, como tinta
  (x,y),(u,v)=P(math.radians(a0),R-9),P(math.radians(a1),R-9);o.append(f'<path d="M{x:.1f} {y:.1f}A{R-9} {R-9} 0 0 1 {u:.1f} {v:.1f}" fill="none" stroke="{light}" stroke-width="{w}" stroke-linecap="round"/>')
 o.append(f'<circle cx="{CX}" cy="{CY}" r="{R-20}" fill="{face}" stroke="{ink}" stroke-width="4"/>')
 k=96 # dentículos, como los de las fichas acuñadas
 for i in range(k):
  a=2*math.pi*i/k;(x,y),(u,v)=P(a,R-26),P(a,R-37);o.append(f'<path d="M{x:.1f} {y:.1f}L{u:.1f} {v:.1f}" stroke="{ring}" stroke-width="5"/>')
 rt,rb=R-84,R-52
 o.append(f'<defs><path id="t" d="M{CX-rt} {CY}A{rt} {rt} 0 0 1 {CX+rt} {CY}"/><path id="b" d="M{CX-rb} {CY}A{rb} {rb} 0 0 0 {CX+rb} {CY}"/></defs>')
 for p,t in(('t','BONUS'),('b','ENVÍO APARTE' if free else 'DESCUENTO')):o.append(f'<text font-size="{34 if len(t)>10 else 39}" letter-spacing="4" fill="{ring}" text-anchor="middle"><textPath href="#{p}" startOffset="50%">{t}</textPath></text>')
 s=92 if free else 158;y=CY+s*.35
 for x0,y0,c in((0,6,cut),(0,0,num)):o.append(f'<text x="{CX+x0}" y="{y+y0:.1f}" font-size="{s}" letter-spacing="{-2 if free else -8}" fill="{c}" text-anchor="middle">{label}</text>')
 return ''.join(o)
def hull(g):
 a=math.atan2(DY,DX);q=math.pi/2;r=R+g;(x,y),(u,v)=P(a-q,r),P(a+q,r);return f'M{x:.1f} {y:.1f}L{x+DX:.1f} {y+DY:.1f}A{r} {r} 0 0 1 {u+DX:.1f} {v+DY:.1f}L{u:.1f} {v:.1f}Z'
with sync_playwright() as p:
 b=p.chromium.launch(args=['--no-sandbox']);g=b.new_page(viewport=dict(width=N,height=N))
 for n,l in(('20','20%'),('30','30%'),('40','40%'),('gratis','GRATIS')):
  g.set_content(f'<style>@font-face{{font-family:F;src:url(data:font/woff2;base64,{base64.b64encode(FONT.read_bytes()).decode()})}}body{{margin:0;background:transparent}}text{{font-family:F;font-weight:700}}</style><svg width="{N}" height="{N}" viewBox="0 0 {N} {N}">{ficha(l,n=="gratis")}</svg>')
  g.evaluate('document.fonts.ready');g.wait_for_timeout(150)
  Image.open(io.BytesIO(g.screenshot(omit_background=True))).resize((384,384),Image.LANCZOS).save(ROOT/f'content/bonus/ficha-{n}.webp',quality=90,method=6)
 b.close()
print(FONT.name)
