# Packs the real map into one self-contained pan/zoom viewer (realmap.html) + a data bundle for later game fitting
import sys,io,json,gzip,base64,struct,numpy as np,pickle
sys.path.insert(0,'/home/user/rm/tools');from render import render,L,EXT,G,INV
from pyproj import Transformer
import os
TITLE=os.environ.get('RM_TITLE','Xybertruck real map');BLURB=os.environ.get('RM_BLURB','One continuous map in a single projection, true scale and true north. Drag to pan, scroll or pinch to zoom.')
OUT=sys.argv[1];BMPP=float(sys.argv[2]) if len(sys.argv)>2 else 30
FWD=Transformer.from_crs('EPSG:4326',G['proj'],always_xy=True)
ext=[int(np.floor(EXT[0])),int(np.floor(EXT[1])),int(np.ceil(EXT[2])),int(np.ceil(EXT[3]))]
# 1) base raster: land cover, land use, terrain shading, lakes (no roads/buildings: those are vectors)
win=(ext[0],ext[1],ext[0]+np.ceil((ext[2]-ext[0])/BMPP)*BMPP,ext[1]+np.ceil((ext[3]-ext[1])/BMPP)*BMPP)
im=render(win,BMPP,roads=False,blds=False,wlines=False);bio=io.BytesIO();im.save(bio,'JPEG',quality=74);base=bio.getvalue()
print('base',im.size,len(base)//1024,'KB',flush=True)
# 2) vectors, delta-coded int32 metres from the map's SW corner
def pack(layer,keep=lambda k,c,x:True):
  F=[(k,c) for k,c,x in L[layer] if keep(k,c,x)]
  cls=np.array([k for k,_ in F],np.uint8);cnt=np.array([len(c) for _,c in F],np.uint16)
  allc=np.concatenate([np.round(c-[ext[0],ext[1]]).astype(np.int32) for _,c in F]);d=allc.copy();d[1:]-=allc[:-1]
  # reset delta at each feature start? keep running delta across features (decoder mirrors it)
  return {'n':len(F),'cls':cls,'cnt':cnt,'xy':d.ravel()}
layers={'road':pack('road'),'rail':pack('rail'),'wl':pack('waterline'),'bld':pack('bld')}
buf=io.BytesIO();meta={}
for k,v in layers.items():
  meta[k]={'n':v['n']}
  for a in ('cls','cnt','xy'):
    while buf.tell()%4:buf.write(b'\0')
    meta[k][a]=[buf.tell(),v[a].size];buf.write(v[a].tobytes())
raw=buf.getvalue();gz=gzip.compress(raw,9);print('vectors raw',len(raw)//1024,'KB gz',len(gz)//1024,'KB',flush=True)
# 3) labels
lab=[]
for k,c,(n,pop) in L['place']:lab.append([round(c[0,0]-ext[0]),round(c[0,1]-ext[1]),n,'place',k,pop or 0])
for k,c,(n,e) in L['peak']:lab.append([round(c[0,0]-ext[0]),round(c[0,1]-ext[1]),n+(f' {round(e*3.281):,} ft' if e else ''),'peak',k,0])
seen={}
for k,c,(n,ref) in L['road']:
  t=ref if (ref and k<=3) else (n.upper() if n else None)
  if not t or k>5:continue
  ln=np.hypot(*np.diff(c,axis=0).T).sum()
  if ln<300:continue
  m=c[len(c)//2];key=(t,int(m[0]//(2500 if k<=3 else 900)),int(m[1]//(2500 if k<=3 else 900)))
  if key in seen:continue
  seen[key]=1;a=c[max(0,len(c)//2-1)];b=c[min(len(c)-1,len(c)//2+1)];ang=float(np.degrees(np.arctan2(-(b[1]-a[1]),b[0]-a[0])))
  if ang>90:ang-=180
  if ang<-90:ang+=180
  lab.append([round(m[0]-ext[0]),round(m[1]-ext[1]),t,'road',k,round(ang,1)])
for k,c,n in L['waterpoly']:
  if n:
    a=0.5*abs(np.dot(c[:,0],np.roll(c[:,1],1))-np.dot(c[:,1],np.roll(c[:,0],1)))
    if a>150000:lab.append([round(c[:,0].mean()-ext[0]),round(c[:,1].mean()-ext[1]),n,'water',0,round(a)])
seenw={}
for k,c,n in L['waterline']:
  if n and k==0:
    m=c[len(c)//2];key=(n,int(m[0]//6000),int(m[1]//6000))
    if key in seenw:continue
    seenw[key]=1;lab.append([round(m[0]-ext[0]),round(m[1]-ext[1]),n,'river',0,0])
for k,c,n in L['use']:
  if n and k in(4,6,7) and len(c)>4:
    a=0.5*abs(np.dot(c[:,0],np.roll(c[:,1],1))-np.dot(c[:,1],np.roll(c[:,0],1)))
    if a>20000:lab.append([round(c[:,0].mean()-ext[0]),round(c[:,1].mean()-ext[1]),n,'park',0,round(a)])
# game landmarks: the three garages and three bosses, at their real spots
def road_mid(name):
  for k,c,(n,ref) in L['road']:
    if n==name:return c[len(c)//2]
import render as _R
WP=_R.WARP
warp=(lambda v:np.interp(v,WP[0],WP[1])) if WP else (lambda v:v)
RT=_R.ROT if _R.ROT is not None else np.eye(2)
CT=_R.CUT
def ll(lat,lon):
  x,y=RT@np.array(FWD.transform(lon,lat))
  if CT and y>np.interp(x-CT['dx'],CT['xs'],CT['seam'])+CT['Hc']:x,y=x-CT['dx'],y-CT['Hc']
  return np.array([x,float(warp(y))])
MK=[('KUNA GARAGE (Dedication Way)',road_mid('South Dedication Way'),'garage'),('CITY GARAGE (Lilybrook Place)',road_mid('North Lilybrook Place'),'garage'),('WARM LAKE GARAGE',ll(44.6530,-115.6548),'garage'),
    ('KUNA CAVE boss',ll(43.41206,-116.44980),'boss'),('ALBERTSONS STADIUM boss',ll(43.60297,-116.19593),'boss'),('WARM LAKE boss',ll(44.6464,-115.6689),'boss')]
JUMPS=[['Whole map',None],['Boise',43.615,-116.21,6],['Kuna',43.49,-116.42,6],['Warm Lake',44.65,-115.66,6],['Emmett',43.873,-116.50,8],['Idaho City',43.828,-115.834,4],['Horseshoe Bend',43.914,-116.197,4]]
jumps=[[j[0]]+([] if j[1] is None else [round(v) for v in (ll(j[1],j[2])-[ext[0],ext[1]])]+[j[3]]) for j in JUMPS]
marks=[[round(p[0]-ext[0]),round(p[1]-ext[1]),n,t] for n,p,t in MK if p is not None]
# 4) x,y -> lon,lat: quadratic fit (good to a few metres) for the cursor readout
from render import unwarp
wy=np.arange(ext[1],ext[3]+500,500.0);wo=unwarp(wy)
if _R.CUT:wo=np.r_[wo[0],wo[-1]+_R.CUT['Hc']+20000];wy=np.r_[wy[0],wy[-1]+_R.CUT['Hc']+20000]
gx,gy=np.meshgrid(np.linspace(ext[0],ext[2],25),np.linspace(wo[0],wo[-1],25));lo,la=INV.transform(*(RT.T@np.stack([gx.ravel(),gy.ravel()])));lo=lo.reshape(gx.shape);la=la.reshape(gx.shape)
X=(gx.ravel()-ext[0])/1000;Y=(gy.ravel()-ext[1])/1000;A=np.stack([np.ones_like(X),X,Y,X*X,X*Y,Y*Y,X**3,X*X*Y,X*Y*Y,Y**3],1)
cl=np.linalg.lstsq(A,lo.ravel(),rcond=None)[0];ca=np.linalg.lstsq(A,la.ravel(),rcond=None)[0]
print('fit err m',np.abs(A@ca-la.ravel()).max()*110574,np.abs(A@cl-lo.ravel()).max()*80000)
cfg={'W':ext[2]-ext[0],'H':ext[3]-ext[1],'bmpp':BMPP,'bw':im.size[0],'bh':im.size[1],'meta':meta,'labels':lab,'marks':marks,'jumps':jumps,'title':TITLE,'blurb':BLURB,'lon':cl.tolist(),'cut':({'xs':[round(v-ext[0]) for v in CT['xs'][::5]],'seam':[round(v-ext[1]) for v in CT['seam'][::5]],'dx':CT['dx'],'Hc':CT['Hc']} if CT else None),'wy':[round(v-ext[1]) for v in wy],'wo':[round(v-ext[1]) for v in wo],'lat':ca.tolist(),'proj':G['proj'],'ext':ext}
html=open('/home/user/rm/tools/viewer.html').read()
html=html.replace('/*CFG*/null',json.dumps(cfg,separators=(',',':'),ensure_ascii=False)).replace('BASE64JPG',base64.b64encode(base).decode()).replace('BASE64VEC',base64.b64encode(gz).decode())
open(OUT,'w',encoding='utf8').write(html);print('html',len(html)//1024,'KB',len(lab),'labels')
