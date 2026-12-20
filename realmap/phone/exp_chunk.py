# Chunking: split the map into square chunks, encode each chunk on its own (roads, water, rail, building rects,
# 60 m terrain patch, ground image tile), and report total download, chunk size spread, and what a phone holds
# in memory for the chunks around the truck.
import sys,io,json,gzip,numpy as np,brotli
sys.path.insert(0,'/home/user/rm/tools');import render as R
from PIL import Image
L=R.L;X0,Y0=R.EXT[0],R.EXT[1];W=R.EXT[2]-X0;H=R.EXT[3]-Y0
D='/home/user/rm/drive/';m=json.load(open(D+'meta.json'))
Z=np.frombuffer(gzip.decompress(open(D+'dem.bin','rb').read()),np.int16).reshape(m['dh'],m['dw'])
B=Image.open(D+'base.jpg').convert('RGB');BA=np.array(B)[::-1]  # row 0 = south
rect=np.load('/home/user/rm/phone/rects.npy')
def zz(a):return (a<<1)^(a>>31)
def varints(arr):
  out=bytearray()
  for v in arr.tolist():
    while v>=128:out.append((v&127)|128);v>>=7
    out.append(v)
  return out
def split(F,S):
  out={}
  for c,p in F:
    if len(p)<2:continue
    mid=(p[1:]+p[:-1])/2;k=(np.floor((mid[:,0]-X0)/S).astype(int),np.floor((mid[:,1]-Y0)/S).astype(int))
    key=k[0]*1000+k[1];br=np.r_[0,np.nonzero(np.diff(key))[0]+1,len(key)]
    for a,b in zip(br[:-1],br[1:]):out.setdefault(int(key[a]),[]).append((c,p[a:b+1]))
  return out
def polys(F,S):
  out={}
  for c,p in F:
    cx=p[:,0].mean();cy=p[:,1].mean();out.setdefault(int(np.floor((cx-X0)/S))*1000+int(np.floor((cy-Y0)/S)),[]).append((c,p))
  return out
def enc(feats,ox,oy):
  cls=bytes(int(c)&255 for c,_ in feats);cnt=varints(np.array([len(p) for _,p in feats],np.int64));parts=[]
  for _,p in feats:
    a=np.round(p-[ox,oy]).astype(np.int64);d=a.copy();d[1:]-=a[:-1];parts.append(zz(d.ravel()))
  return cls+bytes(cnt)+bytes(varints(np.concatenate(parts) if parts else np.zeros(0,np.int64)))
lays={'road':[(c,q) for c,q,x in L['road']],'wl':[(c,q) for c,q,x in L['waterline']],'rail':[(c,q) for c,q,x in L['rail']]}
res={}
for S in (2000,4000):
  sp={k:split(F,S) for k,F in lays.items()};wp=polys([(0,q) for c,q,x in L['waterpoly']],S)
  nx=int(np.ceil(W/S));ny=int(np.ceil(H/S));sizes=[];mem=[];pts=[]
  for i in range(nx):
    for j in range(ny):
      key=i*1000+j;ox=X0+i*S;oy=Y0+j*S;blob=bytearray();npt=0
      for k in ('road','wl','rail'):
        F=sp[k].get(key,[]);blob+=enc(F,ox,oy);npt+=sum(len(p) for _,p in F)
      F=wp.get(key,[]);blob+=enc(F,ox,oy);npt+=sum(len(p) for _,p in F)
      sel=(rect[:,0]>=ox)&(rect[:,0]<ox+S)&(rect[:,1]>=oy)&(rect[:,1]<oy+S);rr=rect[sel];nb=len(rr)
      if nb:
        cx=np.round(rr[:,0]-ox).astype(np.int64);cy=np.round(rr[:,1]-oy).astype(np.int64)
        blob+=bytes(varints(zz(cx)))+bytes(varints(zz(cy)))+bytes(varints(np.clip(np.round(rr[:,2:4]),1,1e6).astype(np.int64).ravel()))+bytes(np.round(rr[:,4]/np.pi*255).astype(np.uint8))+bytes(rr[:,5].astype(np.uint8))
      vec=len(brotli.compress(bytes(blob),quality=11))
      g=S//60;dz=Z[j*g:j*g+g+1,i*g:i*g+g+1].astype(np.int32);dz=np.round(dz/2);d=dz.copy();d[:,1:]-=dz[:,:-1]  # 0.5 m steps
      dem=len(brotli.compress(bytes(varints(zz(d.astype(np.int64)).ravel())),quality=11))
      t=S//30;tile=BA[j*t:j*t+t,i*t:i*t+t];bio=io.BytesIO();Image.fromarray(np.ascontiguousarray(tile[::-1])).save(bio,'WEBP',quality=70,method=6);img=bio.tell()
      sizes.append((vec,dem,img));pts.append(npt)
      # decoded in memory: Int16 local xy (4 B/pt) + 12 B/feature index, rects 12 B each, terrain Float32, ground tile RGBA
      mem.append(npt*4+nb*12+(g+1)**2*4+t*t*4)
  s=np.array(sizes);tot=s.sum(0)
  r={'chunks':len(s),'total_MB':{'vectors':round(tot[0]/1e6,2),'terrain':round(tot[1]/1e6,2),'ground_webp30m':round(tot[2]/1e6,2),'all':round(tot.sum()/1e6,2)},
     'chunk_KB_median':round(float(np.median(s.sum(1)))/1e3,1),'chunk_KB_p95':round(float(np.percentile(s.sum(1),95))/1e3,1),'chunk_KB_max':round(float(s.sum(1).max())/1e3,1),
     'chunk_mem_KB_median':round(float(np.median(mem))/1e3),'chunk_mem_KB_max':round(float(max(mem))/1e3)}
  mm=np.array(mem).reshape(nx,ny)
  for win in (3,5):
    worst=max(mm[a:a+win,b:b+win].sum() for a in range(nx-win+1) for b in range(ny-win+1))
    r[f'resident_{win}x{win}_worst_MB']=round(worst/1e6,1)
  res[f'chunk_{S//1000}km']=r;print(S,json.dumps(r),flush=True)
json.dump(res,open('/home/user/rm/phone/chunk.json','w'),indent=1)
