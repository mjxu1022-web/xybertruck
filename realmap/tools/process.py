# Overture (lat/lon) -> one continuous real map in a single projection (meters).
# Transverse Mercator centred on the box, so north is up and distances are true (<0.1% error).
import pyarrow.parquet as pq,numpy as np,pickle,collections,math
from shapely import wkb
from shapely.geometry import box
from shapely.ops import transform
from pyproj import Transformer
import os
B=tuple(map(float,os.environ.get('RM_BBOX','-116.80,43.18,-115.50,44.75').split(',')))
PROJ='+proj=tmerc +lat_0=43.965 +lon_0=-116.15 +k=1 +x_0=0 +y_0=0 +ellps=WGS84 +units=m +no_defs'
TR=Transformer.from_crs('EPSG:4326',PROJ,always_xy=True)
BOX=box(*B)
D=os.environ.get('RM_DIR','/tmp/rmdata/')
def pj(g):return transform(lambda x,y,z=None:TR.transform(x,y),g)
def parts(g,kind):
  t=g.geom_type
  if t in('LineString','Polygon','Point'):return [g] if t.startswith(kind) or (kind=='Line' and t=='LineString') else []
  if hasattr(g,'geoms'):return [p for x in g.geoms for p in parts(x,kind)]
  return []
def rd(name,cols):return pq.read_table(D+name+'.parquet',columns=cols).to_pylist()
def clip(gb):
  g=wkb.loads(gb)
  if not g.intersects(BOX):return None
  if not BOX.contains(g):g=g.intersection(BOX)
  return pj(g)
def lin(g,tol):return [np.asarray(l.simplify(tol).coords,np.float64)[:,:2] for l in parts(g,'Line') if l.length>0]
def pol(g,tol,minA=0):
  out=[]
  for p in parts(g,'Polygon'):
    if p.area<minA:continue
    p=p.simplify(tol)
    if p.is_empty:continue
    for q in parts(p,'Polygon'):out.append(np.asarray(q.exterior.coords,np.float64)[:-1,:2])
  return out
nm=lambda r:((r.get('names') or {}).get('primary')) if r.get('names') else None
L=collections.defaultdict(list)   # layer -> list of (class, coords, extra)
# ---- roads and rail
RC={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'unclassified':5,'living_street':5,'unknown':5,'road':5,'service':6,'track':7,'footway':8,'path':8,'cycleway':8,'steps':8,'bridleway':8,'pedestrian':8}
for r in rd('segment',['geometry','subtype','class','names','routes']):
  g=clip(r['geometry'])
  if g is None:continue
  if r['subtype']=='rail':
    for c in lin(g,3):L['rail'].append((0,c,None))
    continue
  k=RC.get(r['class'])
  if k is None:continue
  ref=None
  for rt in r['routes'] or []:
    n=rt.get('network') or ''
    if rt.get('ref') and n.startswith('US'):ref=('I-' if n=='US:I' else 'US-' if n=='US:US' else 'SH-')+rt['ref'];break
  for c in lin(g,2 if k<8 else 3):L['road'].append((k,c,(nm(r),ref)))
# ---- water
for r in rd('water',['geometry','subtype','class','names']):
  if r['subtype']=='human_made' or r['class'] in('swimming_pool','wastewater','sewage'):continue
  g=clip(r['geometry'])
  if g is None:continue
  n=nm(r)
  for c in pol(g,4,200):L['waterpoly'].append((0,c,n))
  wc={'river':0,'canal':1,'stream':2,'ditch':3,'drain':3}.get(r['class'])
  if wc is not None:
    for c in lin(g,4):L['waterline'].append((wc,c,n))
# ---- land (draw order low->high is the class number)
LC={'barren':1,'moss':2,'grass':3,'shrub':4,'crop':5,'wetland':6,'forest':7,'urban':8}
for r in rd('land_cover',['geometry','subtype']):
  k=LC.get(r['subtype'])
  g=clip(r['geometry']) if k else None
  if g is None:continue
  for c in pol(g,15,2000):L['cover'].append((k,c,None))
LAND={'wood':7,'tree':7,'forest':7,'scrub':4,'shrub':4,'shrubbery':4,'heath':4,'grassland':3,'grass':3,'sand':9,'beach':9,'bare_rock':10,'rock':10,'stone':10,'wetland':6}
for r in rd('land',['geometry','subtype','class','names','elevation']):
  g0=wkb.loads(r['geometry'])
  if g0.geom_type=='Point':
    if r['class'] in('peak','saddle') and BOX.contains(g0) and nm(r):
      x,y=TR.transform(g0.x,g0.y);L['peak'].append((0 if r['class']=='peak' else 1,np.array([[x,y]]),(nm(r),r['elevation'])))
    continue
  k=LAND.get(r['class'])
  g=clip(r['geometry']) if k else None
  if g is None:continue
  for c in pol(g,6,400):L['land'].append((k,c,None))
LU={'residential':0,'commercial':1,'retail':1,'industrial':2,'construction':2,'brownfield':2,'farmland':3,'farmyard':3,'orchard':3,'vineyard':3,
    'park':4,'garden':4,'grass':4,'meadow':4,'recreation_ground':4,'village_green':4,'playground':4,'pitch':5,'golf_course':6,'fairway':6,'tee':6,'green':6,'cemetery':7,'school':8,'downhill':9,'nordic':9,'quarry':10}
LUS={'golf':6,'winter_sports':9,'education':8,'cemetery':7,'resource_extraction':10,'campground':4,'military':2}
for r in rd('land_use',['geometry','subtype','class','names']):
  k=LU.get(r['class'],LUS.get(r['subtype']))
  if k is None:continue
  g=clip(r['geometry'])
  if g is None:continue
  for c in pol(g,3,100):L['use'].append((k,c,nm(r) if k in(4,6,7) else None))
# ---- buildings
for r in rd('building',['geometry','height','num_floors','class']):
  g=clip(r['geometry'])
  if g is None:continue
  h=r['height'] or ((r['num_floors'] or 0)*3.2) or None
  for c in pol(g,.8,8):L['bld'].append((0,c,h))
# ---- places
POP={}
for r in rd('division',['geometry','subtype','names','class','population']):
  if r['subtype'] not in('locality',):continue
  g=wkb.loads(r['geometry'])
  if g.geom_type!='Point' or not BOX.contains(g):continue
  x,y=TR.transform(g.x,g.y);L['place'].append(({'city':0,'town':1,'village':2,'hamlet':3}.get(r['class'],2),np.array([[x,y]]),(nm(r),r['population'])))
x0,y0=TR.transform(B[0],B[1]);x1,y1=TR.transform(B[2],B[3]);xa,ya=TR.transform(B[0],B[3]);xb,yb=TR.transform(B[2],B[1])
ext=(min(x0,xa),min(y0,yb),max(x1,xb),max(y1,ya))
pickle.dump({'L':dict(L),'proj':PROJ,'bbox_ll':B,'ext':ext},open(D+'layers.pkl','wb'))
for k,v in L.items():print(k,len(v),sum(len(c) for _,c,_ in v),'pts')
print('extent m',[round(e) for e in ext],'size km',round((ext[2]-ext[0])/1000,1),round((ext[3]-ext[1])/1000,1))
