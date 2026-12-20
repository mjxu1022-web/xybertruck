# Squarer variant: the mountain band between Horseshoe Bend and Warm Lake is squeezed north-south.
# Everything south of ~lat 43.98 stays true scale; Warm Lake (lat 44.60-44.70) stays true scale at the top.
import pickle,numpy as np,sys
from pyproj import Transformer
D='/tmp/rmdata/';G=pickle.load(open(D+'layers.pkl','rb'))
TR=Transformer.from_crs('EPSG:4326',G['proj'],always_xy=True)
TARGET=float(sys.argv[1]) if len(sys.argv)>1 else 120000   # final height in metres
yA=TR.transform(-116.15,43.985)[1]       # squeeze starts just north of Horseshoe Bend / Idaho City
yW=TR.transform(-115.66,44.600)[1]       # Warm Lake band starts
yT=TR.transform(-115.66,44.700)[1]       # new top edge
RAMP=6000
y=np.arange(G['ext'][1],yT+1,10.0)
def prof(smin):
  s=np.ones_like(y)
  r1=np.clip((y-yA)/RAMP,0,1);r2=np.clip((yW-y)/RAMP,0,1);t=np.minimum(r1,r2);t=t*t*(3-2*t)
  return 1-(1-smin)*t
def total(smin):return np.sum(prof(smin))*10
lo,hi=0.01,1
for _ in range(60):
  m=(lo+hi)/2
  if total(m)>TARGET-(y[0]-G['ext'][1]):hi=m
  else:lo=m
smin=(lo+hi)/2;s=prof(smin);yn=G['ext'][1]+np.concatenate([[0],np.cumsum((s[1:]+s[:-1])/2*10)])
W=lambda v:np.interp(v,y,yn)
L={}
for k,v in G['L'].items():
  out=[]
  for c,xy,x in v:
    if xy[:,1].min()>yT:continue
    q=xy.copy();q[:,1]=W(q[:,1]);out.append((c,q,x))
  L[k]=out
ext=(G['ext'][0],G['ext'][1],G['ext'][2],float(yn[-1]))
pickle.dump({'L':L,'proj':G['proj'],'bbox_ll':G['bbox_ll'],'ext':ext,'warp':(y,yn,s)},open(D+'layers_shrunk.pkl','wb'))
print('squeeze',round(1/smin,2),'x  height',round((ext[3]-ext[1])/1000,1),'km  width',round((ext[2]-ext[0])/1000,1),'km  band',round((yW-yA)/1000,1),'km ->',round((W(yW)-W(yA))/1000,1),'km')
