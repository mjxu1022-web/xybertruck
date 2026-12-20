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
XL,XR=-55946.0,55946.0  # output frame: square (width = height)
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
# Height step across the seam. The broad part of the step (e.g. the Payette canyon at ~830 m against the Cascade
# basin at ~1450 m) is taken out by tilting each side gently towards the middle over several km, half the step
# per side, so roads climb it at a natural grade; only the local leftover is feathered.
ES=R.samp(xs,sy(xs));EN=R.samp(xs+DX,sy(xs)+Hc)
_box=lambda a,n:np.convolve(np.pad(a,n,mode='edge'),np.ones(2*n+1)/(2*n+1),'valid')
_dx=float(np.median(np.diff(xs)));_n=max(1,int(2500/_dx))
OFF=_box(EN-ES,_n);DD=_box(np.clip(np.abs(OFF)*12,2000,9000),_n)
def tilt(x,y):
  d=np.abs(y-np.interp(x,xs,seam));t=np.clip(1-d/np.interp(x,xs,DD),0,1);return 0.5*np.interp(x,xs,OFF)*t*t*(3-2*t)
zS=lambda p:float(R.samp(np.array([p[0]]),np.array([p[1]]))[0]+tilt(p[0],p[1]));zN=lambda p:float(R.samp(np.array([p[0]+DX]),np.array([p[1]+Hc]))[0]-tilt(p[0],p[1]))
def unit(v):n=np.hypot(*v);return v/n if n>1e-9 else np.array([0.,1.])
def herm(p0,t0,p1,t1):
  D=np.hypot(*(p1-p0));t=np.linspace(0,1,max(8,int(D/12)))[:,None];h00=2*t**3-3*t**2+1;h10=t**3-2*t**2+t;h01=-2*t**3+3*t**2;h11=t**3-t**2
  return h00*p0+h10*(t0*D*1.1)+h01*p1+h11*(t1*D*1.1)
def trim(q,e,T):
  # cut length T off end e (0=start,1=end) of polyline q; returns (new q, new end point, travel tangent at that end pointing outward)
  if e==1:q=q[::-1]
  seg=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];T=min(T,seg[-1]*.6)
  j=np.searchsorted(seg,T);p=q[j-1]+(q[j]-q[j-1])*(T-seg[j-1])/max(1e-9,seg[j]-seg[j-1]) if j<len(q) else q[-1]
  nq=np.r_[[p],q[j:]];sg=np.r_[0,np.cumsum(np.hypot(*np.diff(nq,axis=0).T))];bk=min(25.0,sg[-1]);tan=unit(nq[0]-np.array([np.interp(bk,sg,nq[:,0]),np.interp(bk,sg,nq[:,1])])) if len(nq)>1 else np.array([0.,1.])
  if e==1:nq=nq[::-1]
  return nq,p,tan
BRIDGES=[];JOINS=[]
for k in('road','waterline','rail'):
  feats=NL[k];ends=[]
  for i,(cl,q,x) in enumerate(feats):
    if len(q)<2:continue
    for e in (0,1):
      a=q[0] if e==0 else q[-1];b=q[1] if e==0 else q[-2]
      if abs(a[1]-sy(a[0]))<3:ends.append([cl,a,1 if b[1]>a[1] else -1,i,e])   # side: +1 = feature lies north of the seam
  A=[e for e in ends if e[2]==-1];B=[e for e in ends if e[2]==1];usedA=set();usedB=set();added=0
  pairs=sorted(((abs(a[1][0]-b[1][0])*(1+.5*abs(a[0]-b[0])),ia,ib) for ia,a in enumerate(A) for ib,b in enumerate(B) if abs(a[1][0]-b[1][0])<(4000 if min(a[0],b[0])<=4 else 2500)),key=lambda t:t[0])
  jobs=[]
  for c0,ia,ib in pairs:
    if ia in usedA or ib in usedB or A[ia][3]==B[ib][3]:continue
    usedA.add(ia);usedB.add(ib);jobs.append((A[ia],B[ib]))
  # each joined pair: pull both roads back from the seam and join them with a curve that keeps both headings (no kinks)
  for a,b in jobs:
    off=abs(a[1][0]-b[1][0]);T=float(np.clip(off*.9+120,120,1800))
    # pull back further where the two sides sit at different heights, so the joining road stays under ~10% grade
    for _ in range(8):
      qa,pa,ta=trim(feats[a[3]][1],a[4],T);qb,pb,tb=trim(feats[b[3]][1],b[4],T)
      dz=abs(zS(pa)-zN(pb));ln=np.hypot(*(pb-pa))*1.15+1
      if dz/ln<=0.10 or T>=3000:break
      T=min(3000,T*1.35)
    feats[a[3]]=(feats[a[3]][0],qa,feats[a[3]][2]);feats[b[3]]=(feats[b[3]][0],qb,feats[b[3]][2])
    hb=herm(pa,ta,pb,-tb);JOINS.append(hb);BRIDGES.append([k]+hb[0].round(1).tolist()+hb[-1].round(1).tolist())
    feats.append((min(a[0],b[0]),hb,feats[a[3]][2] if a[0]<=b[0] else feats[b[3]][2]));added+=1
  trimmed=0;dropped=set();taken=[]
  for side,lst,used in((-1,A,usedA),(1,B,usedB)):
    other=[(p,unit(q[min(j+1,len(q)-1)]-q[max(j-1,0)])) for cl,q,x in feats for j,p in enumerate(q) if j%2==0 and 300<abs(p[1]-sy(p[0]))<3000 and np.sign(p[1]-sy(p[0]))==-side] if k=='road' else []
    tree=cKDTree(np.array([o[0] for o in other])) if other else None
    for j,(cl,p,sd,i,e) in enumerate(lst):
      if j in used:continue
      if tree is not None and cl<=6:
        dd,ii=tree.query(p)
        if dd<1800 and all(np.hypot(*(other[ii][0]-t))>250 for t in taken):
          q0,pt,ta=trim(feats[i][1],e,250);tp,tt=other[ii]
          tt=tt if np.dot(tt,tp-pt)>=0 else -tt   # meet the other road heading the way we travel
          hb=herm(pt,ta,tp,tt)
          # a join that would cross another joining road (they sit at different heights) is not made
          crosses=any(np.min(np.hypot(hb[1:-1,None,0]-c[None,:,0],hb[1:-1,None,1]-c[None,:,1]))<30 for c in JOINS if np.hypot(*(c.mean(0)-hb.mean(0)))<6000)
          if not crosses:
            taken.append(other[ii][0]);feats[i]=(feats[i][0],q0,feats[i][2]);JOINS.append(hb)
            BRIDGES.append([k]+hb[0].round(1).tolist()+hb[-1].round(1).tolist());feats.append((cl,hb,feats[i][2]));added+=1;continue
      cl0,q,x=feats[i];dseam=np.abs(q[:,1]-sy(q[:,0]))
      if e==1:q=q[::-1];dseam=dseam[::-1]
      keep=np.argmax(dseam>500)
      if dseam.max()<=500:dropped.add(i);continue
      q=q[keep:];q=q[::-1] if e==1 else q
      feats[i]=(cl0,q,x);trimmed+=1
  NL[k]=[f for i,f in enumerate(feats) if i not in dropped]
  print(k,'seam ends',len(ends),'joined',added,'stopped short',trimmed,'dropped',len(dropped))
FW=np.clip(np.abs(EN-ES-OFF)*8,700,3000);FW=np.convolve(np.pad(FW,15,mode='edge'),np.ones(31)/31,'valid')
print('terrain step at seam: median',round(float(np.median(np.abs(ES-EN)))),'m, max',round(float(np.abs(ES-EN).max())),'m; left after tilt: median',round(float(np.median(np.abs(EN-ES-OFF)))),'max',round(float(np.abs(EN-ES-OFF).max())),'; feather',round(float(FW.min())),'-',round(float(FW.max())),'m')
def zR(p):
  fw=np.interp(p[0],xs,FW);d=p[1]-sy(p[0]);w=np.clip((d+fw)/(2*fw),0,1);w=w*w*(3-2*w);return (1-w)*zS(p)+w*zN(p)
GRADE=[]
# joining roads get a smooth road bed. Busier roads are graded first; a later road that ends on or crosses an
# earlier bed is pinned to that bed's height there, so two beds never meet at different heights.
_jobs=[]
for bi,b in enumerate(BRIDGES):
  if b[0]!='road':continue
  p0=np.array(b[1:3]);p1=np.array(b[3:5])
  for cl,q,x in NL['road']:
    if np.hypot(*(q[0]-p0))<.2 and np.hypot(*(q[-1]-p1))<.2:_jobs.append((cl,bi,q));break
_jobs.sort(key=lambda j:j[0])
# every other road (not a joining curve), densified, so a joining curve that crosses one is pinned to that road's ground
_jid=set(id(q) for _,_,q in _jobs);_RP=[]
for cl,q,x in NL['road']:
  if cl>7 or id(q) in _jid or len(q)<2:continue
  if np.abs(q[:,1]-sy(q[:,0])).min()>12000:continue
  sg_=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];s_=np.arange(0,sg_[-1]+1,8.0)
  _RP+=list(zip(np.interp(s_,sg_,q[:,0]),np.interp(s_,sg_,q[:,1]),[cl]*len(s_)))
_RP=np.array(_RP);_RT=cKDTree(_RP[:,:2])
for cl,bi,q in _jobs:
  seg=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];Lc=seg[-1];ss=np.arange(0,Lc+1,3.0)
  X_=np.interp(ss,seg,q[:,0]);Y_=np.interp(ss,seg,q[:,1])
  cs=[0.0,Lc];cz=[zR((X_[0],Y_[0])),zR((X_[-1],Y_[-1]))];cw=[0.0,0.0]
  if GRADE:
    _G=np.array(GRADE);_T=cKDTree(_G[:,:2]);dd,ii=_T.query(np.c_[X_,Y_],distance_upper_bound=10)
    hit=np.isfinite(dd)
    # group consecutive hits into one contact; pin at its closest point
    j=0
    while j<len(ss):
      if not hit[j]:j+=1;continue
      k_=j
      while k_+1<len(ss) and hit[k_+1]:k_+=1
      m=j+int(np.argmin(dd[j:k_+1]));g_=_G[ii[m]]
      zc=g_[2]*g_[3]+zR((X_[m],Y_[m]))*(1-g_[3])
      if ss[m]<30:cz[0]=zc
      elif ss[m]>Lc-30:cz[1]=zc
      else:cs.append(float(ss[m]));cz.append(zc)
      j=k_+1
  dd3,ii3=_RT.query(np.c_[X_,Y_],distance_upper_bound=8);hit3=np.isfinite(dd3)&(ss>40)&(ss<Lc-40)
  j=0
  while j<len(ss):
    if not hit3[j]:j+=1;continue
    k_=j
    while k_+1<len(ss) and hit3[k_+1]:k_+=1
    if ss[k_]-ss[j]<60:  # a crossing, not a road running alongside
      m=j+int(np.argmin(dd3[j:k_+1]))
      if all(abs(ss[m]-c_)>40 for c_ in cs):cs.append(float(ss[m]));cz.append(zR((X_[m],Y_[m])))
    j=k_+1
  o=np.argsort(cs);cs=np.array(cs)[o];cz=np.array(cz)[o]
  Z_=np.interp(ss,cs,cz)
  if len(cs)>2:  # soften the kinks at pinned points
    n_=101;Z2=np.convolve(np.pad(Z_,n_//2,mode='edge'),np.ones(n_)/n_,'valid');tt=np.clip(np.minimum(ss,Lc-ss)/150,0,1);Z_=Z2*tt+Z_*(1-tt)
    for c_,z_ in zip(cs,cz):  # keep pinned heights exact
      w_=np.clip(1-np.abs(ss-c_)/40,0,1);Z_=Z_*(1-w_)+z_*w_
  if GRADE:  # where this road runs alongside an earlier bed (roads merging in a Y), ease onto that bed's height
    d2,i2=_T.query(np.c_[X_,Y_],distance_upper_bound=70);ok2=np.isfinite(d2)
    if ok2.any():
      w_=np.zeros(len(ss));zE=Z_.copy();g2=_G[i2[ok2]]
      w_[ok2]=np.clip((70-d2[ok2])/50,0,1)*g2[:,3];w_=w_*w_*(3-2*w_)
      zE[ok2]=g2[:,2]*g2[:,3]+np.array([zR((a_,b_)) for a_,b_ in zip(X_[ok2],Y_[ok2])])*(1-g2[:,3])
      w_=np.convolve(np.pad(w_,20,mode='edge'),np.ones(41)/41,'valid');Z_=Z_*(1-w_)+zE*w_
  for si,gx_,gy_,gz_ in zip(ss,X_,Y_,Z_):
    rp=min(1.0,min(si,Lc-si)/60.0);rp=rp*rp*(3-2*rp)
    GRADE.append([round(float(gx_),1),round(float(gy_),1),round(float(gz_),1),round(rp,3),round(min(600,22+3*abs(zR((gx_,gy_))-gz_)),1),len(BRIDGES)+bi])
print('graded road points',len(GRADE))
yTopN=yTop-Hc
ext=(XL,yBot,XR,yTopN)
for k in NL:NL[k]=[(c,q,x) for c,q,x in NL[k] if q[:,1].max()>yBot-500 and q[:,1].min()<yTopN+500 and q[:,0].max()>XL-500 and q[:,0].min()<XR+500]
pickle.dump({'L':NL,'proj':G['proj'],'bbox_ll':G['bbox_ll'],'ext':ext,'cut':{'xs':xs.tolist(),'seam':seam.tolist(),'Hc':float(Hc),'dx':float(DX),'feather':700,'fw':FW.tolist(),'off':OFF.tolist(),'dd':DD.tolist(),'bridges':BRIDGES,'grade':GRADE}},open(os.environ['RM_DIR']+'layers_cut.pkl','wb'))
print('size km',round((ext[2]-ext[0])/1000,1),'x',round((ext[3]-ext[1])/1000,1))
