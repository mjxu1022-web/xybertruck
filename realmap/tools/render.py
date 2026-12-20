# Draws the real map (any window, any metres-per-pixel) from layers.pkl + the DEM
import pickle,numpy as np,math,sys
from PIL import Image,ImageDraw,ImageFont,ImageFilter
from pyproj import Transformer
import os
D=os.environ.get('RM_DIR','/tmp/rmdata/');G=pickle.load(open(D+os.environ.get('RM_LAYERS','layers.pkl'),'rb'));L=G['L'];EXT=G['ext']
CUT=G.get('cut')
GT=GZ=None
if CUT and CUT.get('grade'):
  from scipy.spatial import cKDTree as _KD
  _g=np.array(CUT['grade']);GT=_KD(_g[:,:2]);GZ=_g[:,2];GR=_g[:,3];GW=_g[:,4];GID=_g[:,5].astype(int)
ROT=np.array(G['rot']) if G.get('rot') else None
WARP=G.get('warp')  # (y_orig, y_new, scale) for the squeezed variant
unwarp=(lambda v:np.interp(v,WARP[1],WARP[0])) if WARP else (lambda v:v)
squash=(lambda v:np.interp(v,WARP[1],WARP[2])) if WARP else (lambda v:np.ones_like(v))
INV=Transformer.from_crs(G['proj'],'EPSG:4326',always_xy=True)
DEM=np.load(D+'dem_merc.npy');Z,TX0,TY0=map(int,open(D+'dem_merc.txt').read().split())
def bbox_index(layer):
  a=np.array([[c[:,0].min(),c[:,1].min(),c[:,0].max(),c[:,1].max()] for _,c,_ in L[layer]]) if L.get(layer) else np.zeros((0,4))
  return a
BB={k:bbox_index(k) for k in L}
def elev(win,mpp,W,H):
  xs=win[0]+(np.arange(W)+.5)*mpp;ys=win[3]-(np.arange(H)+.5)*mpp
  X,Y=np.meshgrid(xs,unwarp(ys))
  if CUT:  # cut variant: north of the seam samples the land Hc further north; feather the heights across the seam
    fw=np.interp(X,CUT['xs'],CUT['fw']) if 'fw' in CUT else CUT['feather'];d=Y-np.interp(X,CUT['xs'],CUT['seam']);w=np.clip((d+fw)/(2*fw),0,1);w=w*w*(3-2*w)
    tl=0
    if 'off' in CUT:  # broad height step: each side tilts half of it, over dd metres from the seam
      tt=np.clip(1-np.abs(d)/np.interp(X,CUT['xs'],CUT['dd']),0,1);tl=0.5*np.interp(X,CUT['xs'],CUT['off'])*tt*tt*(3-2*tt)
    Z=(1-w)*(samp(X,Y)+tl)+w*(samp(X+CUT.get('dx',0),Y+CUT['Hc'])-tl)
    if GT is not None:  # joining roads get a graded road bed: terrain eases to the road's smooth profile within 80 m
      dq,iq=GT.query(np.c_[X.ravel(),Y.ravel()],k=12,distance_upper_bound=650);m_=np.isfinite(dq[:,0])
      if m_.any():
        # each road curve's bed is worked out on its own (IDW over that curve's points only), then where two beds
        # overlap they are blended by how strongly each one holds the ground, so there is never a hard step between them
        dq=dq[m_];iq=iq[m_];ok=np.isfinite(dq);iq=np.where(ok,iq,iq[:,:1]);gid=np.where(ok,GID[iq],-1)
        zf=Z.ravel().copy();z0=zf[m_];num=np.zeros(len(dq));den=np.zeros(len(dq));T=np.zeros(len(dq))
        for c in range(12):
          g=gid[:,c];sel=ok[:,c]&np.all((gid[:,:c]!=g[:,None]),axis=1)  # first time this curve appears among the neighbours
          if not sel.any():continue
          same=(gid==g[:,None])&ok;wt=np.where(same,1/(dq+3)**2,0);sw=wt.sum(1)+1e-12
          zt=(GZ[iq]*wt).sum(1)/sw;rp=(GR[iq]*wt).sum(1)/sw;wd=(GW[iq]*wt).sum(1)/sw;dmin=np.where(same,dq,np.inf).min(1)
          t_=np.clip((wd-dmin)/np.maximum(1,wd-22),0,1);t_=t_*t_*(3-2*t_)*rp;t_=np.where(sel,t_,0)
          w4=t_**4;num+=w4*zt;den+=w4;T=np.maximum(T,t_)
        zr=np.where(den>0,num/np.maximum(den,1e-12),z0);zf[m_]=z0*(1-T)+zr*T;Z=zf.reshape(Z.shape)
    return Z
  if ROT is not None:X,Y=ROT[0,0]*X+ROT[1,0]*Y,ROT[0,1]*X+ROT[1,1]*Y  # framed copies are rotated: turn back to the projection
  return samp(X,Y)
def samp(X,Y):
  lon,lat=INV.transform(X,Y);n=2**Z
  px=((lon+180)/360*n-TX0)*256-.5;py=((1-np.arcsinh(np.tan(np.radians(lat)))/np.pi)/2*n-TY0)*256-.5
  i=np.clip(px.astype(int),0,DEM.shape[1]-2);j=np.clip(py.astype(int),0,DEM.shape[0]-2);ax=np.clip(px-i,0,1);ay=np.clip(py-j,0,1)
  return (DEM[j,i]*(1-ax)+DEM[j,i+1]*ax)*(1-ay)+(DEM[j+1,i]*(1-ax)+DEM[j+1,i+1]*ax)*ay
def shade(E,mpp,sy=None):
  gy,gx=np.gradient(E,mpp);gy=-gy
  if sy is not None:gy=gy*sy[:,None]  # undo the squeeze so slopes look natural  # rows go south
  az,alt=math.radians(315),math.radians(40)
  sl=np.arctan(np.hypot(gx,gy)*1.6);asp=np.arctan2(-gx,gy)
  # standard hillshade with NW light
  hs=np.sin(alt)*np.cos(sl)+np.cos(alt)*np.sin(sl)*np.cos(az-np.arctan2(gy,-gx)-math.pi/2)
  return np.clip(hs,0,1)
BG=(217,205,165)
def vnoise(x,y,seed):
  ix=np.floor(x).astype(np.int64);iy=np.floor(y).astype(np.int64);fx=x-ix;fy=y-iy;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy)
  h=lambda a,b:(np.modf(np.abs(np.sin(a*127.1+b*311.7+seed*74.7))*43758.5453)[0])*2-1
  return (h(ix,iy)*(1-fx)+h(ix+1,iy)*fx)*(1-fy)+(h(ix,iy+1)*(1-fx)+h(ix+1,iy+1)*fx)*fy
COVER={1:(216,207,186),2:(206,214,192),3:(214,214,166),4:(205,200,152),5:(226,218,160),6:(184,212,196),7:(146,176,124),8:(214,207,198),9:(236,223,181),10:(200,194,184)}
USE_={0:(226,221,214),1:(234,212,212),2:(221,212,224),3:(230,224,168),4:(186,218,160),5:(170,212,142),6:(178,222,160),7:(176,200,160),8:(234,218,192),9:(232,238,245),10:(207,197,187)}
USE=dict(USE_);USE[2]=(221,212,224)
WATER=(156,203,232);WLINE=(110,170,215)
RD={0:((214,120,60),(240,150,80),16),1:((214,140,70),(244,172,96),13),2:((210,160,80),(248,204,110),11),3:((200,170,100),(250,222,140),9),4:((180,170,150),(255,255,255),7),5:((190,180,165),(255,255,255),5),6:((195,185,170),(250,250,250),3),7:(None,(160,128,96),2),8:(None,(176,128,112),1.2)}
def render(win,mpp,labels=True,ss=1,blds=True,minroad=None,font=None,roads=True,wlines=True):
  """win=(xmin,ymin,xmax,ymax) metres. returns RGB Image"""
  W=int(round((win[2]-win[0])/mpp));H=int(round((win[3]-win[1])/mpp))
  s=ss;w2,h2=W*s,H*s;m=mpp/s
  P=lambda c:[(float((x-win[0])/m),float((win[3]-y)/m)) for x,y in c]
  img=Image.new('RGB',(w2,h2),BG);d=ImageDraw.Draw(img)
  def vis(k):
    b=BB[k];return np.nonzero((b[:,2]>=win[0])&(b[:,0]<=win[2])&(b[:,3]>=win[1])&(b[:,1]<=win[3]))[0] if len(b) else []
  minpx=lambda k:[i for i in vis(k) if (BB[k][i,2]-BB[k][i,0])+(BB[k][i,3]-BB[k][i,1])>m*1.5]
  def landpass(d,side):
    sd=lambda x:(not CUT) or x[2][1]==side
    for i in sorted(minpx('cover'),key=lambda i:L['cover'][i][0]):
      k,c,x=L['cover'][i]
      if sd(L['cover'][i]):d.polygon(P(c),fill=COVER[k])
    for i in sorted(minpx('land'),key=lambda i:L['land'][i][0]):
      k,c,x=L['land'][i]
      if sd(L['land'][i]):d.polygon(P(c),fill=COVER[k])
    for i in sorted(minpx('use'),key=lambda i:L['use'][i][0]):
      k,c,x=L['use'][i]
      if sd(L['use'][i]):d.polygon(P(c),fill=USE[k])
  landpass(d,0)
  if CUT:  # two land-cover layers, south and north of the cut, mixed in natural-looking patches near the seam
    im2=Image.new('RGB',(w2,h2),BG);landpass(ImageDraw.Draw(im2),1)
    xs_=win[0]+(np.arange(w2)+.5)*m;ys_=win[3]-(np.arange(h2)+.5)*m;X_,Y_=np.meshgrid(xs_,ys_)
    dd=Y_-np.interp(X_,CUT['xs'],CUT['seam'])
    nz=sum(a*vnoise(X_/wl,Y_/wl,s0) for a,wl,s0 in((2000,7000,1),(1100,2600,2),(500,950,3),(220,330,4),(90,120,5)))
    mk=((dd+nz)>0)
    a1=np.asarray(img);a2=np.asarray(im2);img=Image.fromarray(np.where(mk[...,None],a2,a1))
    d=ImageDraw.Draw(img)
  # terrain shading on the land
  E=elev(win,mpp,W,H);hs=shade(E,mpp,squash(win[3]-(np.arange(H)+.5)*mpp))
  a=np.asarray(img.resize((W,H),Image.BILINEAR) if s>1 else img,np.float32)
  f=(.55+.62*hs)[...,None];a=np.clip(a*f,0,255).astype(np.uint8);img=Image.fromarray(a)
  if s>1:img=img.resize((w2,h2),Image.BILINEAR)
  d=ImageDraw.Draw(img)
  for i in minpx('waterpoly'):d.polygon(P(L['waterpoly'][i][1]),fill=WATER)
  for i in (vis('waterline') if wlines else []):
    k,c,_=L['waterline'][i];wpx=[max(1.5,30/m),max(1,6/m),max(.8,3/m),max(.6,2/m)][k]
    if k>=2 and mpp>25:continue
    d.line(P(c),fill=WLINE if k else WATER,width=max(1,round(wpx)))
  if blds and mpp<=8:
    for i in minpx('bld'):d.polygon(P(L['bld'][i][1]),fill=(196,184,170),outline=(160,148,134) if mpp<3 else None)
  rv=vis('road');minroad=minroad if minroad is not None else (8 if mpp<6 else 7 if mpp<15 else 5 if mpp<40 else 4)
  for i in (vis('rail') if roads else []):d.line(P(L['rail'][i][1]),fill=(110,110,110),width=max(1,round(2*s)))
  if not roads:rv=[]
  rl=sorted([i for i in rv if L['road'][i][0]<=minroad],key=lambda i:-L['road'][i][0])
  sc=lambda k:max(RD[k][2]/(mpp**.55)*s*1.1,1.0*s if k<=4 else .8*s)
  for pas in (0,1):
    for i in rl:
      k,c,_=L['road'][i];cas,fill,_=RD[k];wd=sc(k)
      if pas==0:
        if cas and wd>=2.5:d.line(P(c),fill=cas,width=round(wd+2*s),joint='curve')
      else:d.line(P(c),fill=fill,width=max(1,round(wd)),joint='curve')
  if s>1:img=img.resize((W,H),Image.LANCZOS)
  return img
