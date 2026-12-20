# Terrain + ground image experiments.
import sys,io,gzip,json,numpy as np,brotli
from PIL import Image
D='/home/user/rm/drive/';m=json.load(open(D+'meta.json'))
Z=np.frombuffer(gzip.decompress(open(D+'dem.bin','rb').read()),np.int16).reshape(m['dh'],m['dw']).astype(np.float32)/4  # 60 m, metres
res={'dem60_today_gz_MB':round(len(open(D+'dem.bin','rb').read())/1e6,2),'dem_shape':list(Z.shape)}
def rowdelta(q,step):
  a=np.round(q/step).astype(np.int32);d=a.copy();d[:,1:]-=a[:,:-1];return d
def zzb(d):
  z=((d<<1)^(d>>31)).astype(np.uint32)
  # 1 byte when small, escape 255 + 2 bytes
  out=bytearray()
  for v in z.ravel().tolist():
    if v<255:out.append(v)
    else:out+=bytes((255,v&255,(v>>8)&255))
  return bytes(out)
def up(a,f):
  # bilinear upsample back to 60 m grid for error
  h,w=Z.shape;ys=np.clip((np.arange(h)+.5)/f-.5,0,a.shape[0]-1.001);xs=np.clip((np.arange(w)+.5)/f-.5,0,a.shape[1]-1.001)
  j=ys.astype(int);i=xs.astype(int);ay=(ys-j)[:,None];ax=(xs-i)[None,:]
  return (a[j][:,i]*(1-ax)+a[j][:,i+1]*ax)*(1-ay)+(a[j+1][:,i]*(1-ax)+a[j+1][:,i+1]*ax)*ay
for step in (0.25,0.5,1.0):
  b=zzb(rowdelta(Z,step));e=np.abs(np.round(Z/step)*step-Z)
  res[f'dem60_rowdelta_{step}m']={'br_MB':round(len(brotli.compress(b,quality=11))/1e6,2),'gz_MB':round(len(gzip.compress(b,9))/1e6,2),'max_err_m':round(float(e.max()),2)}
for f in (2,4):
  a=Z[:Z.shape[0]//f*f,:Z.shape[1]//f*f].reshape(Z.shape[0]//f,f,Z.shape[1]//f,f).mean((1,3))
  b=zzb(rowdelta(a,0.5));U=up(a,f);e=np.abs(U-Z)
  res[f'dem{60*f}_rowdelta_0.5m']={'br_MB':round(len(brotli.compress(b,quality=11))/1e6,3),'rms_err_vs60_m':round(float(np.sqrt((e**2).mean())),1),'p99_err_m':round(float(np.percentile(e,99)),1)}
# PNG 16-bit and WebP lossless (terrarium style RGB) for comparison
a16=np.round((Z+500)*4).astype(np.uint16);bio=io.BytesIO();Image.fromarray(a16).save(bio,'PNG');res['dem60_png16_MB']=round(bio.tell()/1e6,2)
v=np.round((Z+32768)*4).astype(np.uint32);rgb=np.stack([(v>>16)&255,(v>>8)&255,v&255],-1).astype(np.uint8)
bio=io.BytesIO();Image.fromarray(rgb).save(bio,'WEBP',lossless=True,quality=100,method=6);res['dem60_webp_lossless_terrarium_MB']=round(bio.tell()/1e6,2)
# ground image
B=Image.open(D+'base.jpg').convert('RGB');res['base30_jpg_today_MB']=round(len(open(D+'base.jpg','rb').read())/1e6,2);res['base30_decoded_RGBA_MB']=round(B.size[0]*B.size[1]*4/1e6,1)
for fmt,kw in (('JPEG',{'quality':70}),('WEBP',{'quality':70,'method':6}),('AVIF',{'quality':50,'speed':6})):
  bio=io.BytesIO();B.save(bio,fmt,**kw);res[f'base30_{fmt.lower()}']=round(bio.tell()/1e6,2)
# palette proxy for a land-class raster: 16 colours, PNG
P=B.quantize(16,method=Image.Quantize.MEDIANCUT);bio=io.BytesIO();P.save(bio,'PNG',optimize=False);res['base30_16colour_png_MB']=round(bio.tell()/1e6,2)
idx=np.array(P);res['base30_16colour_classes_br_MB']=round(len(brotli.compress(idx.tobytes(),quality=11))/1e6,2)
json.dump(res,open('/home/user/rm/phone/terrain_img.json','w'),indent=1);print(json.dumps(res,indent=1))
