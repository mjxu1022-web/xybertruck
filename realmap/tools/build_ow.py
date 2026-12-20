# Open-world data for phones: the real map packed as 2 km chunks in one file.
#  stored real: roads, rail, rivers/streams, lakes, a 25 m land-class grid, 120 m terrain,
#               real buildings only in named places people will recognise
#  stored as rules: building count and size per 100 m cell (the phone generates the buildings from a seed)
# Usage: RM_DIR=/tmp/rmw/ RM_LAYERS=layers_cut.pkl python build_ow.py OUTDIR
import os,sys,json,gzip,struct,numpy as np
sys.path.insert(0,'/home/user/rm/tools');import render as R
from PIL import Image,ImageDraw
import shapely
from shapely.geometry import Polygon,box as sbox
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
L=R.L;X0,Y0=float(np.floor(R.EXT[0])),float(np.floor(R.EXT[1]));W=R.EXT[2]-X0;H=R.EXT[3]-Y0
S=2000;NX=int(np.ceil(W/S));NY=int(np.ceil(H/S))
DM=json.load(open('/home/user/rm/drive/meta.json'))
# ---------- 1. land classes, 25 m (0 bare ground, 1-10 cover, 20-30 land use, 40 water)
CM=25;cw=NX*S//CM;ch=NY*S//CM
def P(c):return [(float((x-X0)/CM),float((Y0+ch*CM-y)/CM)) for x,y in c]
def landpass(side):
  im=Image.new('L',(cw,ch),0);d=ImageDraw.Draw(im);sd=lambda x:(not R.CUT) or x[2][1]==side
  for lay,off in (('cover',0),('land',0),('use',20)):
    for k,c,x in sorted(L[lay],key=lambda f:f[0]):
      if sd((k,c,x)) and len(c)>=3:d.polygon(P(c),fill=int(k)+off)
  return np.array(im)
cls=landpass(0)
if R.CUT:
  c1=landpass(1);xs_=X0+(np.arange(cw)+.5)*CM;ys_=Y0+ch*CM-(np.arange(ch)+.5)*CM;Xg,Yg=np.meshgrid(xs_,ys_)
  dd=Yg-np.interp(Xg,R.CUT['xs'],R.CUT['seam'])
  nz=sum(a*R.vnoise(Xg/wl,Yg/wl,s0) for a,wl,s0 in((2000,7000,1),(1100,2600,2),(500,950,3),(220,330,4),(90,120,5)))
  cls=np.where((dd+nz)>0,c1,cls)
im=Image.fromarray(cls);d=ImageDraw.Draw(im)
for k,c,x in L['waterpoly']:
  if len(c)>=3:d.polygon(P(c),fill=40)
for k,c,x in L['waterline']:
  if k==0:d.line(P(c),fill=40,width=1)
cls=np.array(im)[::-1].copy()  # row 0 = south
print('classes',cls.shape,np.unique(cls).tolist(),flush=True)
# ---------- 2. terrain 120 m (from the 60 m drive terrain), half-metre steps
Z60=np.frombuffer(gzip.decompress(open('/home/user/rm/drive/dem.bin','rb').read()),np.int16).reshape(DM['dh'],DM['dw']).astype(np.float32)/4
th,tw=Z60.shape[0]//2,Z60.shape[1]//2;Z120=Z60[:th*2,:tw*2].reshape(th,2,tw,2).mean((1,3))
zq=np.round(Z120*2).astype(np.int16)  # half metres; cell (j,i) centre at (60+120 i, 60+120 j)
# ---------- 3. real-building zones (places people will recognise) -> real rectangles; elsewhere -> rules
spots={n:(x,y) for n,x,y in DM['spots']};lab={n:(x,y) for x,y,n,k in DM['labels']}
ZONES=[(spots['Downtown Boise'],2600),(spots['City garage'],700),(spots['Kuna garage'],700),(spots['Warm Lake garage'],700),
       (lab['Kuna'],1500),(lab['Warm Lake'],1600),(lab['Cascade'],1300),(lab['Horseshoe Bend'],1000),(lab['Emmett'],1300),(lab['Idaho City'],1000),(lab['Smiths Ferry'],600)]
rect=np.load('/home/user/rm/phone/rects.npy')  # cx,cy,w,h,ang,height (projection metres)
rl=rect.copy();rl[:,0]-=X0;rl[:,1]-=Y0
inz=np.zeros(len(rl),bool)
for (zx,zy),r in ZONES:inz|=np.hypot(rl[:,0]-zx,rl[:,1]-zy)<r
print('buildings',len(rl),'real',int(inz.sum()),'generated from rules',int((~inz).sum()),flush=True)
# rules: count and typical size per 100 m cell, from the real buildings outside the zones
DC=100;dw,dh=NX*S//DC,NY*S//DC
g=rl[~inz];gi=np.clip((g[:,0]//DC).astype(int),0,dw-1);gj=np.clip((g[:,1]//DC).astype(int),0,dh-1)
cnt=np.zeros((dh,dw),np.int32);np.add.at(cnt,(gj,gi),1)
asum=np.zeros((dh,dw));np.add.at(asum,(gj,gi),np.sqrt(np.maximum(1,g[:,2]*g[:,3])))
hsum=np.zeros((dh,dw));np.add.at(hsum,(gj,gi),g[:,5])
size=np.where(cnt>0,asum/np.maximum(cnt,1),0);hgt=np.where(cnt>0,hsum/np.maximum(cnt,1),0)
cnt=np.minimum(cnt,255).astype(np.uint8);size=np.clip(np.round(size),0,255).astype(np.uint8);hgt=np.clip(np.round(hgt),0,255).astype(np.uint8)
zmask=np.zeros((dh,dw),np.uint8)  # 1 where a real zone covers the cell (no generation there)
cy_,cx_=np.mgrid[0:dh,0:dw];cxm=(cx_+.5)*DC;cym=(cy_+.5)*DC
for (zx,zy),r in ZONES:zmask[np.hypot(cxm-zx,cym-zy)<r]=1
# ---------- 4. vectors split per chunk (a feature is cut where it crosses into another chunk)
def split(F,M=40):
  # each chunk gets every piece of line that comes within M metres of it (pieces near a border are in both chunks),
  # so a chunk can answer "is there a road here" on its own, the same way every time
  out={}
  for c,p in F:
    if len(p)<2:continue
    q=p-[X0,Y0];a0=np.minimum(q[:-1],q[1:]);a1=np.maximum(q[:-1],q[1:])
    i0=np.clip(np.floor((a0[:,0]-M)/S),0,NX-1).astype(int);i1=np.clip(np.floor((a1[:,0]+M)/S),0,NX-1).astype(int)
    j0=np.clip(np.floor((a0[:,1]-M)/S),0,NY-1).astype(int);j1=np.clip(np.floor((a1[:,1]+M)/S),0,NY-1).astype(int)
    for i in range(i0.min(),i1.max()+1):
      for j in range(j0.min(),j1.max()+1):
        m=(i0<=i)&(i1>=i)&(j0<=j)&(j1>=j)
        if not m.any():continue
        idx=np.nonzero(m)[0];br=np.r_[0,np.nonzero(np.diff(idx)>1)[0]+1,len(idx)]
        for u,v in zip(br[:-1],br[1:]):s0=idx[u];s1=idx[v-1];out.setdefault(i*1000+j,[]).append((int(c),q[s0:s1+2]))
  return out
roads=split([(c,q) for c,q,x in L['road']]);wls=split([(c,q) for c,q,x in L['waterline']]);rails=split([(c,q) for c,q,x in L['rail']])
wpol={}
for k,c,x in L['waterpoly']:
  if len(c)<3:continue
  pg=Polygon(c-[X0,Y0]).buffer(0);b=pg.bounds
  for i in range(max(0,int(b[0]//S)),min(NX-1,int(b[2]//S))+1):
    for j in range(max(0,int(b[1]//S)),min(NY-1,int(b[3]//S))+1):
      cc=pg.intersection(sbox(i*S-30,j*S-30,(i+1)*S+30,(j+1)*S+30))
      for gg in getattr(cc,'geoms',[cc]):
        if gg.geom_type=='Polygon' and gg.area>200:wpol.setdefault(i*1000+j,[]).append((0,np.asarray(gg.exterior.coords)[:-1]))
def lines(F,ox,oy):
  # u16 n | per feature: u8 class, u16 points | int16 deltas (first point absolute, local metres)
  b=bytearray(struct.pack('<H',len(F)))
  for c,p in F:b+=struct.pack('<BH',c&255,len(p))
  for c,p in F:
    a=np.round(p-[ox,oy]).astype(np.int32);dlt=a.copy();dlt[1:]-=a[:-1];b+=np.clip(dlt,-32768,32767).astype('<i2').tobytes()
  return b
chunks=[];idx=[];tot=0;raw_tot=0
blob=bytearray()
for i in range(NX):
  for j in range(NY):
    key=i*1000+j;ox,oy=i*S,j*S;b=bytearray()
    for F in (roads.get(key,[]),wls.get(key,[]),rails.get(key,[]),wpol.get(key,[])):b+=lines(F,ox,oy)
    sel=inz&(rl[:,0]>=ox)&(rl[:,0]<ox+S)&(rl[:,1]>=oy)&(rl[:,1]<oy+S);rr=rl[sel]
    b+=struct.pack('<H',len(rr))
    if len(rr):
      b+=np.round(rr[:,0]-ox).astype('<i2').tobytes()+np.round(rr[:,1]-oy).astype('<i2').tobytes()
      b+=np.clip(np.round(rr[:,2]*2),1,65535).astype('<u2').tobytes()+np.clip(np.round(rr[:,3]*2),1,65535).astype('<u2').tobytes()
      b+=np.round(rr[:,4]/np.pi*255).astype(np.uint8).tobytes()+np.clip(np.round(rr[:,5]),0,255).astype(np.uint8).tobytes()
    k=S//CM;b+=cls[j*k:(j+1)*k,i*k:(i+1)*k].tobytes()
    k=S//DC;sl=np.s_[j*k:(j+1)*k,i*k:(i+1)*k];b+=cnt[sl].tobytes()+size[sl].tobytes()+hgt[sl].tobytes()+zmask[sl].tobytes()
    gz=gzip.compress(bytes(b),9,mtime=0);idx.append([len(blob),len(gz)]);blob+=gz;raw_tot+=len(b)
head={'v':1,'S':S,'nx':NX,'ny':NY,'W':W,'H':H,'cm':CM,'dc':DC,'tz':[tw,th,120],'labels':DM['labels'],'spots':DM['spots'],'seam':DM.get('seam'),
      'zones':[[round(x),round(y),r] for (x,y),r in ZONES]}
zd=zq.astype(np.int32);zd[:,1:]-=zq[:,:-1].astype(np.int32)  # row deltas
tz=gzip.compress(zd.astype('<i2').tobytes(),9,mtime=0)
head['tzlen']=len(tz);head['chunks']=idx
hj=json.dumps(head,separators=(',',':')).encode()
data=struct.pack('<4sI','XOW1'.encode(),len(hj))+hj+tz+bytes(blob)
open(OUT+'/world.bin','wb').write(data)
import base64;open(OUT+'/world.b64.txt','w').write(base64.b64encode(data).decode())
s=np.array([c[1] for c in idx])
print(json.dumps({'world_MB':round(len(data)/1e6,2),'terrain_120m_KB':round(len(tz)/1e3),'chunks':len(idx),'chunks_MB':round(len(blob)/1e6,2),'unpacked_all_MB':round(raw_tot/1e6,1),
  'chunk_KB_median':round(float(np.median(s))/1e3,1),'chunk_KB_max':round(float(s.max())/1e3,1),'header_KB':round(len(hj)/1e3,1)}))
# small overview picture for the minimap (whole map, about 220 m per pixel)
mi=R.render((X0,Y0,X0+NX*S,Y0+NY*S),NX*S/512,labels=False,blds=False,minroad=3);mi.convert('RGB').save(OUT+'/mini.jpg',quality=82)
print('mini.jpg',os.path.getsize(OUT+'/mini.jpg')//1024,'KB')
