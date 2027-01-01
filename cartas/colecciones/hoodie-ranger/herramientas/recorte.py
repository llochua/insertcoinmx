# Hoodie Ranger · separa la prenda del fondo. Las seis fotos están alineadas (<1 px):
# (máscaras previas <color>.m.png con rembg/isnet-general-use en la carpeta de trabajo)
# se segmentan por separado y se usa la mediana como silueta única para toda la colección.
import cv2,numpy as np
N=['negra','roja','azul','amarilla','rosa','verde']
S='/home/claude/hoodie_in/hoodie_ranger_%s_base.webp'
M=np.median(np.stack([cv2.imread(f'{c}.m.png',0).astype(np.float32) for c in N]),0)/255
g=(M>.5).astype(np.uint8)
n,l,s,_=cv2.connectedComponentsWithStats(g);g=(l==1+np.argmax(s[1:,4])).astype(np.uint8)
n,l,s,_=cv2.connectedComponentsWithStats(1-g)
for i in range(1,n):
    if s[i,4]<3000:g[l==i]=1
f=(cv2.GaussianBlur(g.astype(np.float32),(0,0),2.4)>.5).astype(np.float32)
# Axilas: triángulo crema mínimo entre manga y torso que el segmentador deja dentro.
L=np.median(np.stack([cv2.cvtColor(cv2.imread(S%c).astype(np.float32)/255,cv2.COLOR_BGR2LAB) for c in N]),0)
cr=(L[...,0]>78)&(L[...,2]>1.2);z=np.zeros_like(cr);z[735:815,205:238]=1;z[735:815,783:819]=1
cr=cv2.dilate(cv2.morphologyEx((cr&z).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3))),np.ones((3,3)));print('axilas',cr.sum())
f=np.where(cr>0,0,f).astype(np.float32)
a=np.clip((cv2.GaussianBlur(f,(0,0),1.2)-.42)/.5,0,1)
core=cv2.erode((f>0).astype(np.uint8),np.ones((9,9)))>0
_,lb=cv2.distanceTransformWithLabels((~core).astype(np.uint8),cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
idx=np.zeros(lb.max()+1,int);idx[lb[core]]=np.flatnonzero(core)
ys,xs=np.where(a>.02);x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1;print(x0,x1,y0,y1,x1-x0,y1-y0)
for c in N:
    im=cv2.imread(S%c)
    near=im.reshape(-1,3)[idx[lb]]
    out=np.where(((a>0)&~core)[...,None],cv2.GaussianBlur(near,(3,3),0),im)
    out[a==0]=0
    cv2.imwrite(f'{c}.cut.png',np.dstack([out,(a*255).astype(np.uint8)])[y0:y1,x0:x1])
