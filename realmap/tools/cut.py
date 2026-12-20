# "Cut" variant: remove one band of mountains between Horseshoe Bend and Lake Cascade, rigidly sliding the north
# (Cascade, Warm Lake) down. The seam is found by dynamic programming where both sides already look alike:
# terrain height, land cover, water and roads. True scale and north up everywhere else.
import os,sys,pickle,math,numpy as np
os.environ.setdefault('RM_DIR','/tmp/rmw/')
sys.path.insert(0,'/home/user/rm/tools')
import render as R
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,LineString,box
from shapely import intersection
from pyproj import Transformer
G=R.G;L=R.L;EXT=R.EXT;F=Transformer.from_crs('EPSG:4326',G['proj'],always_xy=True)
C=100.0  # analysis cell, metres
win=(EXT[0],EXT[1],EXT[0]+math.ceil((EXT[2]-EXT[0])/C)*C,EXT[1]+math.ceil((EXT[3]-EXT[1])/C)*C)
W=int((win[2]-win[0])/C);H=int((win[3]-win[1])/C)
E=R.elev(win,C,W,H)  # row 0 = north
def rast(layers,val):
  im=Image.new('I',(W,H),0);d=ImageDraw.Draw(im);P=lambda c:[((x-win[0])/C,(win[3]-y)/C) for x,y in c]
  for k,f in layers:
    for cl,c,_ in L[k]:
      v=f(cl)
      if v is None:continue
      if k in('road','waterline','rail'):d.line(P(c),fill=v,width=1 if k!='waterline' else 2)
      else:d.polygon(P(c),fill=v)
  return np.array(im)
LC=rast([('cover',lambda c:c),('land',lambda c:c)],0)
WAT=rast([('waterpoly',lambda c:1),('waterline',lambda c:1 if c==0 else None)],0)
RD=rast([('road',lambda c:1 if c<=7 else None)],0)
MJ=rast([('road',lambda c:1 if c<=3 else None)],0)
RIV=rast([('waterline',lambda c:1 if c==0 else None)],0)
from scipy.ndimage import maximum_filter
MJ=maximum_filter(MJ,5);RIV=maximum_filter(RIV,5)  # 500 m tolerance for lining up highways and rivers
row=lambda y:int((win[3]-y)/C)
yTop=F.transform(-115.66,44.70)[1];yBot=F.transform(-116.4,43.325)[1]
best=None
XL,XR=-52846.7,52846.7  # output frame
c0=int((XL-win[0])/C);c1=int((XR-win[0])/C)
for Hc in np.arange(36000,46001,1000):
 for dx in np.arange(-7000,15001,1000):
  ys=np.arange(-5000,9001,C)   # south side of the seam (north side is ys+Hc)
  ys=ys[(ys+Hc)<52000]
  if len(ys)<5:continue
  rs=np.array([row(y) for y in ys])[:,None];rn=np.array([row(y+Hc) for y in ys])[:,None];cs=np.arange(c0,c1)[None,:];cn=cs+int(round(dx/C))
  if cn.min()<0 or cn.max()>=W:continue
  cost=(np.abs(E[rs,cs]-E[rn,cn])/40.0)+(LC[rs,cs]!=LC[rn,cn])*2.5+(WAT[rs,cs]!=WAT[rn,cn])*12+(RD[rs,cs]!=RD[rn,cn])*4+(MJ[rs,cs]!=MJ[rn,cn])*500+(RIV[rs,cs]!=RIV[rn,cn])*300
  # DP left->right, seam may move one cell up/down per column (keeps it gently wavy)
  n,m=cost.shape;acc=cost.copy();bp=np.zeros((n,m),int)
  for j in range(1,m):
    prev=np.stack([np.r_[np.inf,acc[:-1,j-1]],acc[:,j-1],np.r_[acc[1:,j-1],np.inf]])
    k=prev.argmin(0);acc[:,j]+=prev[k,np.arange(n)];bp[:,j]=np.arange(n)+k-1
  i=int(acc[:,-1].argmin());tot=acc[i,-1]/m;path=[i]
  for j in range(m-1,0,-1):i=bp[i,j];path.append(i)
  path=path[::-1];pass
  if best is None or tot<best[0]:best=(tot,Hc,ys[np.array(path)],dx);print('best so far',Hc/1000,dx/1000,round(tot,3),flush=True)
tot,Hc,seam,DX=best;xs=win[0]+(np.arange(c0,c1)+.5)*C
# smooth the seam a little
k=np.ones(9)/9;seam=np.convolve(np.pad(seam,4,mode='edge'),k,'valid')
print('chosen cut',Hc/1000,'km, shift',DX/1000,'km, seam y from',seam.min()/1000,'to',seam.max()/1000,'km')
x0,x1=XL-30000,XR+30000
line=np.c_[np.r_[x0,xs,x1],np.r_[seam[0],seam,seam[-1]]]
S=Polygon(np.r_[line,[[x1,yBot-5000],[x0,yBot-5000]]])
N=Polygon(np.r_[line+[DX,Hc],[[x1,yTop+5000],[x0,yTop+5000]]])
# land cover gets a ragged, natural edge at the seam (like a tree line) instead of a clean cut
rng=np.random.default_rng(7);lx=line[:,0]
def octave(wl,amp):
  kn=np.arange(lx.min()-wl,lx.max()+2*wl,wl);v=rng.uniform(-1,1,len(kn));return amp*np.interp(lx,kn,v)
xf=np.linspace(lx.min(),lx.max(),int((lx.max()-lx.min())/60))
lx=xf;nz=octave(9000,1400)+octave(3000,700)+octave(900,300)+octave(300,120)
lineN=np.c_[xf,np.interp(xf,line[:,0],line[:,1])+nz]
S2=Polygon(np.r_[lineN,[[x1,yBot-5000],[x0,yBot-5000]]]);N2=Polygon(np.r_[lineN+[DX,Hc],[[x1,yTop+5000],[x0,yTop+5000]]])
SB=Polygon(np.r_[line+[0,4200],[[x1,yBot-5000],[x0,yBot-5000]]]);NB=Polygon(np.r_[line+[DX,Hc-4200],[[x1,yTop+5000],[x0,yTop+5000]]])
def cutfeat(k,c,xy):
  out=[]
  if len(xy)==1:
    p=xy[0]
    from shapely.geometry import Point
    if S.contains(Point(p)):out.append(xy)
    elif N.contains(Point(p)):out.append(xy-[DX,Hc])
    return out
  closed=k in('cover','land','use','waterpoly','bld')
  g=Polygon(xy) if closed else LineString(xy)
  if closed and not g.is_valid:g=g.buffer(0)
  RS=((SB,(0,0)),(NB,(DX,Hc))) if k in('cover','land','use') else ((S,(0,0)),(N,(DX,Hc)))
  for reg,dd in RS:
    if not g.intersects(reg):continue
    q=g if reg.contains(g) else g.intersection(reg)
    for p in (getattr(q,'geoms',None) or [q]):
      if closed and p.geom_type=='Polygon' and p.area>1:out.append(np.asarray(p.exterior.coords)[:-1]-dd)
      elif not closed and p.geom_type=='LineString' and p.length>1:out.append(np.asarray(p.coords)-dd)
  return out
NL={};ends={'s':[],'n':[]}
for k,v in L.items():
  o=[]
  for cl,xy,x in v:
    if k in('cover','land','use'):
      for side,(reg,dd) in enumerate(((SB,(0,0)),(NB,(DX,Hc)))):
        g=Polygon(xy)
        if not g.is_valid:g=g.buffer(0)
        if not g.intersects(reg):continue
        qq=g if reg.contains(g) else g.intersection(reg)
        for p in (getattr(qq,'geoms',None) or [qq]):
          if p.geom_type=='Polygon' and p.area>1:o.append((cl,np.asarray(p.exterior.coords)[:-1]-dd,(x,side)))
      continue
    for q in cutfeat(k,cl,xy):o.append((cl,q,x))
  NL[k]=o
# rejoin roads and rivers that end on the seam: pair south and north ends that are close, bridge with a short smooth S
sy=lambda x:np.interp(x,xs,seam)
from scipy.spatial import cKDTree
def bridge(pa,pb,up):
  # pa on the south side heading north (up), pb on the north side; an S-curve that keeps each road's heading
  L0=max(250,abs(pa[0]-pb[0])*0.6);t=np.linspace(0,1,28)[:,None]
  P1=pa+[0,L0*.5];P2=pb-[0,L0*.5]
  return (1-t)**3*pa+3*(1-t)**2*t*P1+3*(1-t)*t**2*P2+t**3*pb
for k in('road','waterline','rail'):
  feats=NL[k];ends=[]
  for i,(cl,q,x) in enumerate(feats):
    if len(q)<2:continue
    for e in (0,1):
      a=q[0] if e==0 else q[-1];b=q[1] if e==0 else q[-2]
      if abs(a[1]-sy(a[0]))<3:ends.append([cl,a,1 if b[1]>a[1] else -1,i,e])   # side: +1 = feature lies north of the seam
  A=[e for e in ends if e[2]==-1];B=[e for e in ends if e[2]==1];usedA=set();usedB=set();added=0
  pairs=sorted(((abs(a[1][0]-b[1][0])*(1+.5*abs(a[0]-b[0])),ia,ib) for ia,a in enumerate(A) for ib,b in enumerate(B) if abs(a[1][0]-b[1][0])<(4000 if min(a[0],b[0])<=4 else 2500)),key=lambda t:t[0])
  for c0,ia,ib in pairs:
    if ia in usedA or ib in usedB:continue
    usedA.add(ia);usedB.add(ib);a,b=A[ia],B[ib]
    feats.append((min(a[0],b[0]),bridge(a[1],b[1],1),feats[a[3]][2] if a[0]<=b[0] else feats[b[3]][2]));added+=1
  # leftovers: join to the nearest road across the seam if one is close, else stop the road short of the seam
  trimmed=0;dropped=set()
  for side,lst,used in((-1,A,usedA),(1,B,usedB)):
    other=np.array([p for cl,q,x in feats for p in q[::2] if abs(p[1]-sy(p[0]))<3000 and np.sign(p[1]-sy(p[0]))==-side]) if k=='road' else np.zeros((0,2))
    tree=cKDTree(other) if len(other) else None
    for j,(cl,p,sd,i,e) in enumerate(lst):
      if j in used:continue
      if tree is not None:
        dd,ii=tree.query(p)
        if dd<1800:
          q=other[ii];feats.append((cl,bridge(p,q,1) if side==-1 else bridge(q,p,1),feats[i][2]));added+=1;continue
      cl0,q,x=feats[i];dseam=np.abs(q[:,1]-sy(q[:,0]))
      if e==1:q=q[::-1];dseam=dseam[::-1]
      keep=np.argmax(dseam>500)
      if dseam.max()<=500:dropped.add(i);continue
      q=q[keep:];q=q[::-1] if e==1 else q
      feats[i]=(cl0,q,x);trimmed+=1
  NL[k]=[f for i,f in enumerate(feats) if i not in dropped]
  print(k,'seam ends',len(ends),'joined',added,'stopped short',trimmed,'dropped',len(dropped))
yTopN=yTop-Hc
ext=(XL,yBot,XR,yTopN)
for k in NL:NL[k]=[(c,q,x) for c,q,x in NL[k] if q[:,1].max()>yBot-500 and q[:,1].min()<yTopN+500 and q[:,0].max()>XL-500 and q[:,0].min()<XR+500]
pickle.dump({'L':NL,'proj':G['proj'],'bbox_ll':G['bbox_ll'],'ext':ext,'cut':{'xs':xs.tolist(),'seam':seam.tolist(),'Hc':float(Hc),'dx':float(DX),'feather':700}},open(os.environ['RM_DIR']+'layers_cut.pkl','wb'))
print('size km',round((ext[2]-ext[0])/1000,1),'x',round((ext[3]-ext[1])/1000,1))
