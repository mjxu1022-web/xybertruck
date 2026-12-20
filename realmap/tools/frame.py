# True-scale square framings of the real map (no squeezing): an optional rotation, then a square crop.
#   python3 frame.py rotated   -> Kuna Cave bottom-left, Warm Lake top-right, map turned ~20 deg
#   python3 frame.py wide      -> north-up square from Kuna Cave to Warm Lake, widened east-west
import pickle,numpy as np,math,sys,os
from pyproj import Transformer
D=os.environ.get('RM_DIR','/tmp/rmw/');G=pickle.load(open(D+'layers.pkl','rb'))
F=Transformer.from_crs('EPSG:4326',G['proj'],always_xy=True);P=lambda la,lo:np.array(F.transform(lo,la))
kc,wl=P(43.41206,-116.4498),P(44.6464,-115.6689)
mode=sys.argv[1]
if mode=='rotated':
  d=wl-kc;th=math.radians(45)-math.atan2(d[1],d[0]);M=float(sys.argv[2]) if len(sys.argv)>2 else 6000
  R=np.array([[math.cos(th),-math.sin(th)],[math.sin(th),math.cos(th)]]);a=R@kc-M;side=(R@wl+M-a).max()
  x0,y0=a;x1,y1=a+side
else:
  R=np.eye(2);th=0;y0=P(43.365,-116.1)[1];y1=P(44.705,-116.1)[1];side=y1-y0;xc=P(44.0,-116.1)[0];x0=xc-side/2;x1=xc+side/2
L={}
for k,v in G['L'].items():
  out=[]
  for c,xy,x in v:
    q=xy@R.T
    if q[:,0].max()<x0-500 or q[:,0].min()>x1+500 or q[:,1].max()<y0-500 or q[:,1].min()>y1+500:continue
    out.append((c,q,x))
  L[k]=out
pickle.dump({'L':L,'proj':G['proj'],'bbox_ll':G['bbox_ll'],'ext':(x0,y0,x1,y1),'rot':R.tolist(),'rot_deg':math.degrees(th)},open(D+f'layers_{mode}.pkl','wb'))
print(mode,'rotation',round(math.degrees(th),1),'deg  square',round(side/1000,1),'km', {k:len(v) for k,v in L.items()})
