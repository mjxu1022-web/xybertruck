# Paints openworld/sky.jpg: the high flight ground, from the real heights in world-1km.bin plus the land cover and roads pictures.
#   python3 tools/bake_sky.py      (needs numpy and pillow)
import struct,json,gzip,os,numpy as np
from PIL import Image,ImageFilter
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','openworld','')
S=2048;KM=112
b=open(R+'world-1km.bin','rb').read();h=struct.unpack('<I',b[4:8])[0];d=json.loads(b[8:8+h]);W,H,_=d['tz']
z=(np.frombuffer(gzip.decompress(b[8+h:8+h+d['tzlen']]),'<i2').reshape(H,W).astype(np.int32).cumsum(1)*.5)[::-1].astype(np.float32)
up=lambda a:np.array(Image.fromarray(a.astype(np.float32)).resize((S,S),Image.BICUBIC))
def blur(a,r):  # three box passes at quarter size
  a=np.array(Image.fromarray(a.astype(np.float32)).resize((S//4,S//4),Image.BOX));k=max(1,round(r/4))
  for _ in range(3):
    for ax in(0,1):
      q=np.pad(a,[(k+1,k) if x==ax else (0,0) for x in(0,1)],'edge').cumsum(ax,dtype=np.float64);n=a.shape[ax]
      a=((q.take(range(2*k+1,2*k+1+n),ax)-q.take(range(0,n),ax))/(2*k+1)).astype(np.float32)
  return np.array(Image.fromarray(a).resize((S,S),Image.BICUBIC))
zz=up(z);px=KM*1000/S
# light from the north-west and a softer one from the north; slopes count double so foothills show too
gy,gx=np.gradient(zz,px);gx*=2.2;gy*=2.2;n=1/np.sqrt(1+gx*gx+gy*gy)
lit=lambda ax,ay,az:np.clip((-gx*ax-gy*ay+az)*n/np.sqrt(ax*ax+ay*ay+az*az),0,1)
sh=.75*lit(-1,-1,1.05)+.25*lit(-.2,-1,1.4);flat=(.75*1.05/np.sqrt(2+1.05**2)+.25*1.4/np.sqrt(1.04+1.96))  # brightness of level ground
# ridges light, draws dark
rel=zz-blur(zz,26);ridge=np.clip(rel/150,-1,1)
# land cover: 25 m classes stored in every 1 km chunk, after its four line lists and its buildings
NX,NY=d['nx'],d['ny'];B0=8+h+d['tzlen'];G=np.zeros((NY*40,NX*40),np.uint8)
for i in range(NX):
  for j in range(NY):
    a,l=d['chunks'][i*NY+j];u=gzip.decompress(b[B0+a:B0+a+l]);p=0
    for _ in range(4):
      k=struct.unpack_from('<H',u,p)[0];p+=2;t=0
      for f in range(k):t+=struct.unpack_from('<H',u,p+1)[0];p+=3
      p+=t*4
    p+=2+struct.unpack_from('<H',u,p)[0]*10
    G[j*40:j*40+40,i*40:i*40+40]=np.frombuffer(u,np.uint8,1600,p).reshape(40,40)
G=G[::-1];part=lambda *c:np.array(Image.fromarray(np.isin(G,c).astype(np.float32)).resize((S,S),Image.BOX))
sm=lambda a:np.clip(a,0,1)
forest=blur(part(7),4);town=blur(part(8,20,21,22,28),4);farm=part(3,5);water=sm(part(40)*4)
# ground colour by elevation, in metres
stops=[(660,(176,188,120)),(800,(186,190,122)),(1000,(205,184,120)),(1300,(190,158,100)),(1700,(164,134,92)),(2100,(150,132,112)),(2350,(186,180,172)),(2600,(236,240,244)),(2800,(250,252,255))]
xs=[s[0] for s in stops];col=np.stack([np.interp(zz,xs,[s[1][k] for s in stops]) for k in range(3)],-1)
fz=[660,1200,1800,2250,2450];fc=[(104,142,72),(78,122,62),(54,98,58),(74,104,80),(170,184,178)]
fcol=np.stack([np.interp(zz,fz,[c[k] for c in fc]) for k in range(3)],-1)
o=col*(1-forest[...,None]*.88)+fcol*forest[...,None]*.88
o=o*(1-town[...,None]*.5)+np.array([196,184,168])*town[...,None]*.5
fl=(farm*(zz<1200))[...,None]*.6;fk=((np.arange(S)[:,None]//9*7+np.arange(S)[None]//9*13)*2654435761%97%3)[...,None]
o=o*(1-fl)+np.array([[150,184,92],[196,196,104],[128,166,84]])[fk[...,0]]*fl  # farm fields
f=np.clip(1+(sh-flat)*1.55+ridge*.2,.3,1.6)[...,None]
o=o*f;o[...,2]+=np.clip((flat-sh)*40,0,18)            # cool shadows
rg=np.random.default_rng(3);k=rg.random((S,S))
t=(forest>.55)&(k<.13);o[t]*=.74
t=(town>.5)&(k<.09);o[t]=o[t]*.6+rg.choice(np.array([[190,90,70],[90,100,120],[230,220,200],[150,120,95]]),(S,S))[t]*.4
# contour lines: every 100 m, heavier every 500 m, only where the land is not flat
sl=np.hypot(gx,gy)/2.2*px
def line(step,w):
  q=np.abs((zz/step+.5)%1-.5)*step;return np.clip(1-q/np.maximum(sl*w,.8),0,1)*(sl>4)
c=np.clip(line(100,.55)*.3+line(500,.8)*.38,0,.55)[...,None];o=o*(1-c)+np.array([74,46,26])*c
w=water[...,None];o=o*(1-w)+np.array([58,136,196])*w
o+=rg.integers(-3,4,(S,S))[...,None]
# highways turn orange, because blue ones read as rivers
im=Image.fromarray(np.clip(o,0,255).astype(np.uint8));rd=np.array(Image.open(R+'roads.png').convert('RGBA'));q=(rd[...,2]>230)&(rd[...,0]<200);rd[q,:3]=(236,124,52);rd=Image.fromarray(rd);im.paste(rd,(0,0),rd)
im.save(R+'sky.jpg',quality=87);print(os.path.getsize(R+'sky.jpg'))
