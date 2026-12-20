# Writes the portable real-map bundle: every layer in projected metres + a 30 m terrain grid
import sys,json,gzip,numpy as np
sys.path.insert(0,'/home/user/rm/tools');from render import L,EXT,G,elev
from PIL import Image
import os;SUF=os.environ.get('RM_SUFFIX','');OUT=sys.argv[1]
ext=[int(np.floor(EXT[0])),int(np.floor(EXT[1])),int(np.ceil(EXT[2])),int(np.ceil(EXT[3]))]
NAMES={'road':['motorway','trunk','primary','secondary','tertiary','residential','service','track','path'],'rail':['rail'],'waterline':['river','canal','stream','ditch'],'waterpoly':['water'],
 'cover':[None,'barren','alpine','grass','shrub','crop','wetland','forest','urban','sand','rock'],'land':[None,'barren','alpine','grass','shrub','crop','wetland','forest','urban','sand','rock'],
 'use':['residential','commercial','industrial','farm','park','pitch','golf','cemetery','school','ski','quarry'],'bld':['building'],'peak':['peak','saddle'],'place':['city','town','village','hamlet']}
def ex(k,x):
  if k=='road':return {'name':x[0],'ref':x[1]}
  if k=='bld':return {'h':round(x,1)} if x else {}
  if k in('peak',):return {'name':x[0],'elev':x[1]}
  if k=='place':return {'name':x[0],'pop':x[1]}
  return {'name':x} if isinstance(x,str) else {}
out={'about':'Xybertruck real map. One continuous map, single projection. Coordinates are metres east/north of the SW corner (x,y). Map data (c) OpenStreetMap contributors, Overture Maps Foundation (release 2026-12-16.0).',
 'proj':G['proj'],'squeeze':({'note':'y was squeezed between y_orig and y_new: y_new=interp(y_orig, warp_orig, warp_new)','warp_orig':[round(v-ext[1]) for v in G['warp'][0][::50]],'warp_new':[round(v-ext[1]) for v in G['warp'][1][::50]]} if G.get('warp') else None),'origin_m':ext[:2],'size_m':[ext[2]-ext[0],ext[3]-ext[1]],'bbox_lonlat':G['bbox_ll'],'classes':NAMES,'layers':{}}
for k,v in L.items():
  out['layers'][k]=[dict({'c':NAMES[k][c],'xy':np.round(xy-ext[:2],1).ravel().tolist()},**ex(k,x)) for c,xy,x in v]
with gzip.open(OUT+'/realmap'+SUF+'-data.json.gz','wt',encoding='utf8') as f:json.dump(out,f,separators=(',',':'),ensure_ascii=False)
mpp=30;W=int(np.ceil(out['size_m'][0]/mpp));H=int(np.ceil(out['size_m'][1]/mpp))
E=elev((ext[0],ext[1],ext[0]+W*mpp,ext[1]+H*mpp),mpp,W,H)
Image.fromarray(np.round(E*10).astype(np.uint16)).save(OUT+'/realmap'+SUF+'-terrain-30m.png')
print(W,H,E.min(),E.max())
