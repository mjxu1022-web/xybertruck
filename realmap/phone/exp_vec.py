# Vector size experiments for the open-world map: simplification, building shapes, quantization, chunking.
import sys,os,gzip,json,numpy as np,brotli,time
sys.path.insert(0,'/home/user/rm/tools');import render as R
import shapely
from shapely.geometry import LineString,Polygon
L=R.L;X0,Y0=R.EXT[0],R.EXT[1]
def zz(a):return (a<<1)^(a>>31)
def varints(arr):
  out=bytearray()
  for v in arr.tolist():
    while v>=128:out.append((v&127)|128);v>>=7
    out.append(v)
  return out
def enc(feats,q=1.0):
  # feats: list of (cls, Nx2 array) -> class bytes, varint counts, zigzag varint deltas (per feature) at q metres
  cls=bytes(int(c)&255 for c,_ in feats);cnt=varints(np.array([len(p) for _,p in feats],np.int64))
  parts=[]
  for _,p in feats:
    a=np.round((p-[X0,Y0])/q).astype(np.int64);d=a.copy();d[1:]-=a[:-1];parts.append(zz(d.ravel()))
  allv=np.concatenate(parts) if parts else np.zeros(0,np.int64)
  return cls+bytes(cnt)+bytes(varints(allv))
def sizes(b):return len(gzip.compress(b,9)),len(brotli.compress(b,quality=11))
res={}
roads=[(c,q) for c,q,x in L['road']];bld=[(min(255,int(round(x or 0))),q) for c,q,x in L['bld']]
npts=lambda F:sum(len(p) for _,p in F)
res['roads_points']=npts(roads);res['bld_points']=npts(bld);res['bld_count']=len(bld)
# int32 raw (as today) for reference
raw=lambda F:np.concatenate([p for _,p in F]).size*4
res['roads_raw_int32_MB']=raw(roads)/1e6;res['bld_raw_int32_MB']=raw(bld)/1e6
for tol in (0,1,2,4):
  F=roads if tol==0 else [(c,np.asarray(LineString(p).simplify(tol,preserve_topology=False).coords)) for c,p in roads]
  for q in (1.0,0.5):
    g,b=sizes(enc(F,q));res[f'roads_tol{tol}_q{q}']={'points':npts(F),'gz_MB':round(g/1e6,2),'br_MB':round(b/1e6,2)}
  print('roads',tol,res[f'roads_tol{tol}_q1.0'],flush=True)
g,b=sizes(enc(bld,1.0));res['bld_polygons_q1']={'points':npts(bld),'gz_MB':round(g/1e6,2),'br_MB':round(b/1e6,2)}
F=[(c,np.asarray(Polygon(p).simplify(1.5).exterior.coords)[:-1]) for c,p in bld if len(p)>=3]
F=[(c,p) for c,p in F if len(p)>=3]
g,b=sizes(enc(F,1.0));res['bld_simplified1.5_q1']={'points':npts(F),'gz_MB':round(g/1e6,2),'br_MB':round(b/1e6,2)}
# oriented rectangles: centre (delta-coded in sorted order), w, h, angle byte, height byte
t=time.time();rect=[]
for c,p in bld:
  if len(p)<3:continue
  r=shapely.minimum_rotated_rectangle(Polygon(p));co=np.asarray(r.exterior.coords)[:4]
  e1=co[1]-co[0];e2=co[2]-co[1];w=np.hypot(*e1);h=np.hypot(*e2);ang=np.arctan2(e1[1],e1[0])%np.pi
  rect.append((co.mean(0)[0],co.mean(0)[1],w,h,ang,c))
rect=np.array(rect);o=np.lexsort((rect[:,0],np.floor(rect[:,1]/500)));rect=rect[o]
cx=np.round(rect[:,0]-X0).astype(np.int64);cy=np.round(rect[:,1]-Y0).astype(np.int64)
dx=cx.copy();dx[1:]-=cx[:-1];dy=cy.copy();dy[1:]-=cy[:-1]
buf=bytes(varints(zz(dx)))+bytes(varints(zz(dy)))+bytes(varints(np.clip(np.round(rect[:,2]),1,10**6).astype(np.int64)))+bytes(varints(np.clip(np.round(rect[:,3]),1,10**6).astype(np.int64)))+bytes(np.round(rect[:,4]/np.pi*255).astype(np.uint8))+bytes(rect[:,5].astype(np.uint8))
g,b=sizes(buf);res['bld_rects']={'count':len(rect),'gz_MB':round(g/1e6,2),'br_MB':round(b/1e6,2)}
# how much area do rectangles add? (shape fidelity)
ar=np.array([Polygon(p).area for c,p in bld if len(p)>=3]);res['bld_rect_area_ratio_median']=round(float(np.median(rect[:,2]*rect[:,3]/np.maximum(1,ar[o]))),3)
small=(rect[:,2]*rect[:,3])<60;res['bld_small_lt60m2_share']=round(float(small.mean()),3)
json.dump(res,open('/home/user/rm/phone/vec.json','w'),indent=1);print(json.dumps(res,indent=1))
np.save('/home/user/rm/phone/rects.npy',rect)
