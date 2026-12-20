# Real terrain for the map box: Terrarium DEM tiles (AWS open data, zoom 12) mosaicked into one lat/lon grid
import math,os,io,urllib.request,numpy as np
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
import os
Z=12;B=tuple(map(float,os.environ.get('RM_BBOX','-116.80,43.18,-115.50,44.75').split(',')));D='/tmp/rmdata/dem';os.makedirs(D,exist_ok=True)
n=2**Z
tx=lambda lon:(lon+180)/360*n
ty=lambda lat:(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
x0,x1=int(tx(B[0])),int(tx(B[2]));y0,y1=int(ty(B[3])),int(ty(B[1]))
def get(k):
  x,y=k;p=f'{D}/{x}_{y}.png'
  if not os.path.exists(p):open(p,'wb').write(urllib.request.urlopen(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{Z}/{x}/{y}.png',timeout=60).read())
  a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32);return k,a[...,0]*256+a[...,1]+a[...,2]/256-32768
ks=[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]
with ThreadPoolExecutor(12) as ex:T=dict(ex.map(get,ks))
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),np.float32)
for (x,y),a in T.items():M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=a
np.save(os.environ.get('RM_DIR','/tmp/rmdata/')+'dem_merc.npy',M);open(os.environ.get('RM_DIR','/tmp/rmdata/')+'dem_merc.txt','w').write(f'{Z} {x0} {y0}')
print(len(ks),'tiles',M.shape,M.min(),M.max())
