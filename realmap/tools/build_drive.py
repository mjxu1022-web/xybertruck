# Data for the 1:1 driving test: vectors (roads, rail, rivers, lakes, buildings), base ground image, 60 m terrain,
# labels, garages, and two pre-computed routes over the real road network (both cross the cut).
import os,sys,io,json,gzip,numpy as np,networkx as nx
sys.path.insert(0,'/home/user/rm/tools');import render as R
from pyproj import Transformer
OUT=sys.argv[1];os.makedirs(OUT,exist_ok=True)
L=R.L;G=R.G;EXT=R.EXT;ext=[int(np.floor(EXT[0])),int(np.floor(EXT[1])),int(np.ceil(EXT[2])),int(np.ceil(EXT[3]))];W=ext[2]-ext[0];H=ext[3]-ext[1]
FWD=Transformer.from_crs('EPSG:4326',G['proj'],always_xy=True);CT=R.CUT
def ll(lat,lon):
  x,y=FWD.transform(lon,lat)
  if CT and y>np.interp(x-CT['dx'],CT['xs'],CT['seam'])+CT['Hc']:x,y=x-CT['dx'],y-CT['Hc']
  return np.array([x,y])
# 1) ground image 30 m/px
BM=30;win=(ext[0],ext[1],ext[0]+np.ceil(W/BM)*BM,ext[1]+np.ceil(H/BM)*BM)
im=R.render(win,BM,roads=False,blds=False,wlines=False);im.save(OUT+'/base.jpg',quality=80);print('base',im.size,flush=True)
# 2) terrain 60 m (int16 metres*4), row 0 = south
DM=60;dw,dh=int(np.ceil(W/DM))+1,int(np.ceil(H/DM))+1
Z=R.elev((ext[0]-DM/2,ext[1]-DM/2,ext[0]-DM/2+dw*DM,ext[1]-DM/2+dh*DM),DM,dw,dh)[::-1]
open(OUT+'/dem.bin','wb').write(gzip.compress(np.round(Z*4).astype(np.int16).tobytes(),9));print('dem',dw,dh,flush=True)
# 3) vectors
def pack(F):
  cls=np.array([k for k,_ in F],np.uint8);cnt=np.array([len(c) for _,c in F],np.uint16)
  a=np.concatenate([np.round(c-[ext[0],ext[1]]).astype(np.int32) for _,c in F]);d=a.copy();d[1:]-=a[:-1];return cls,cnt,d.ravel()
lay={'road':[(k,c) for k,c,x in L['road']],'rail':[(k,c) for k,c,x in L['rail']],'wl':[(k,c) for k,c,x in L['waterline']],'wp':[(0,c) for k,c,x in L['waterpoly']],
 'bld':[(min(255,int(round((x or 0)))) if True else 0,c) for k,c,x in L['bld']]}
buf=io.BytesIO();meta={}
for k,F in lay.items():
  meta[k]={'n':len(F)}
  for nm,a in zip(('cls','cnt','xy'),pack(F)):
    while buf.tell()%4:buf.write(b'\0')
    meta[k][nm]=[buf.tell(),a.size];buf.write(a.tobytes())
open(OUT+'/vec.bin','wb').write(gzip.compress(buf.getvalue(),9))
# 4) routes on the real road graph (cars only: no footpaths)
SP={0:31,1:27,2:22,3:20,4:17,5:12,6:8,7:9}
Gr=nx.Graph();key=lambda p:(round(p[0]*2),round(p[1]*2))
for k,c,x in L['road']:
  if k>7 or k==6:continue   # cars only, and no parking-lot/service lanes
  for a,b in zip(c[:-1],c[1:]):
    d=float(np.hypot(*(b-a)));Gr.add_edge(key(a),key(b),w=d/SP[k],d=d,k=int(k))
big=max(nx.connected_components(Gr),key=len);Gr=Gr.subgraph(big).copy()
nodes=np.array(list(Gr.nodes()))/2.0
from scipy.spatial import cKDTree;tr=cKDTree(nodes)
def snap(p):return tuple((nodes[tr.query(p)[1]]*2).round().astype(int))
def road_mid(name):
  for k,c,(n,ref) in L['road']:
    if n==name:return c[len(c)//2]
P={'city':road_mid('North Lilybrook Place'),'kuna':road_mid('South Dedication Way'),'warm':ll(44.6530,-115.6548),'hsb':ll(43.9137,-116.1973),'smiths':ll(44.3,-116.08),'cascade':ll(44.5163,-116.0418)}
routes={}
for name,(a,b) in {'City garage to Warm Lake garage':('city','warm'),'Horseshoe Bend to Cascade on SH-55 (over the cut)':('hsb','cascade')}.items():
  path=nx.shortest_path(Gr,snap(P[a]),snap(P[b]),weight='w');pts=np.array(path)/2.0
  dist=sum(Gr[u][v]['d'] for u,v in zip(path[:-1],path[1:]));t=sum(Gr[u][v]['w'] for u,v in zip(path[:-1],path[1:]))
  ks=[Gr[u][v]['k'] for u,v in zip(path[:-1],path[1:])]
  routes[name]={'pts':(pts-[ext[0],ext[1]]).round(1).tolist(),'cls':ks,'km':round(dist/1000,1),'min_at_limits':round(t/60,1)}
  print(name,round(dist/1000,1),'km',round(t/60,1),'min at road speeds',flush=True)
# 5) labels + spots
lab=[[round(c[0,0]-ext[0]),round(c[0,1]-ext[1]),n,k] for k,c,(n,p) in L['place']]
spots=[['City garage',*(P['city']-ext[:2]).round().tolist()],['Kuna garage',*(P['kuna']-ext[:2]).round().tolist()],['Warm Lake garage',*(P['warm']-ext[:2]).round().tolist()],
 ['Horseshoe Bend',*(P['hsb']-ext[:2]).round().tolist()],['The cut (SH-55 at Smiths Ferry)',*(ll(44.22,-116.09)-ext[:2]).round().tolist()],['Downtown Boise',*(ll(43.6150,-116.2023)-ext[:2]).round().tolist()]]
json.dump({'W':W,'H':H,'bmpp':BM,'bw':im.size[0],'bh':im.size[1],'dm':DM,'dw':dw,'dh':dh,'meta':meta,'labels':lab,'spots':spots,'routes':routes,
 'seam':{'xs':[round(v-ext[0]) for v in CT['xs'][::5]],'y':[round(v-ext[1]) for v in CT['seam'][::5]]} if CT else None},open(OUT+'/meta.json','w'),separators=(',',':'))
for f in os.listdir(OUT):print(f,os.path.getsize(OUT+'/'+f)//1024,'KB')
# the page loads base64 text copies (static hosts that only serve common file types)
import base64
for n in ('vec','dem'):open(OUT+'/'+n+'.b64.txt','w').write(base64.b64encode(open(OUT+'/'+n+'.bin','rb').read()).decode())
