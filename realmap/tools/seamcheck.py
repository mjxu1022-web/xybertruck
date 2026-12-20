# Audits the cut seam: joins between road pieces near the seam (heading change), grades on the joining curves,
# roads that just stop at the seam, and the terrain grade across the seam.
import sys,json,numpy as np
sys.path.insert(0,'/home/user/rm/tools');import render as R
from scipy.spatial import cKDTree
L=R.L;CUT=R.CUT;xs=np.array(CUT['xs']);sm=np.array(CUT['seam']);sy=lambda x:np.interp(x,xs,sm)
def tan(q,e):
  q=q if e==0 else q[::-1];sg=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];bk=min(25.0,sg[-1]);v=q[0]-np.array([np.interp(bk,sg,q[:,0]),np.interp(bk,sg,q[:,1])]);return v/max(1e-9,np.hypot(*v))
near=[(i,cl,q) for i,(cl,q,x) in enumerate(L['road']) if len(q)>1 and np.abs(q[:,1]-sy(q[:,0])).min()<3500]
E=[(i,cl,e,(q[0] if e==0 else q[-1]),tan(q,e)) for i,cl,q in near for e in (0,1)]
tr=cKDTree(np.array([x[3] for x in E]))
BE=np.array([b[1:3] for b in CUT['bridges'] if b[0]=='road']+[b[3:5] for b in CUT['bridges'] if b[0]=='road'])
bt=cKDTree(BE);isb=lambda p:bt.query(p)[0]<0.5
ang=[];
cnt=lambda p:len(tr.query_ball_point(p,0.5))
for a,b in tr.query_pairs(0.5):
  A,B=E[a],E[b]
  if A[0]==B[0] or not isb(A[3]) or cnt(A[3])!=2:continue
  # A's outward tangent should be opposite to B's outward tangent for a straight join
  t=np.degrees(np.arccos(np.clip(-np.dot(A[4],B[4]),-1,1)));ang.append((t,min(A[1],B[1]),A[3].round().tolist()))
br=[(cl,q) for cl,q,x in L['road'] if len(q)>=8 and isb(q[0]) and isb(q[-1])]
# baseline: whole mountain roads of similar length (0.5-4.5 km, class 5-7) well north of the cut
cand=[(cl,q) for cl,q,x in L['road'] if 5<=cl<=7 and len(q)>=4 and np.abs(q[:,1]-sy(q[:,0])).min()>12000 and q[:,1].min()>sm.min()]
cand=[c for c in cand if 500<np.hypot(*np.diff(c[1],axis=0).T).sum()<4500]
base=[cand[j] for j in np.random.default_rng(1).choice(len(cand),min(150,len(cand)),replace=False)]
def grade(q):
  seg=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];ss=np.arange(0,seg[-1],20.0)
  if len(ss)<3:return 0
  P=np.c_[np.interp(ss,seg,q[:,0]),np.interp(ss,seg,q[:,1])];z=np.array([R.elev((p[0]-.5,p[1]-.5,p[0]+.5,p[1]+.5),1,1,1)[0,0] for p in P])
  return float(np.abs(np.diff(z)).max()/20*100)
grades=[(grade(q),cl) for cl,q in br];bgr=[grade(q) for cl,q in base]
allv=cKDTree(np.concatenate([q for cl,q,x in L['road']]))
def dead(p):return len(allv.query_ball_point(p,1.0))<=1
dang=[(int(cl),round(float(p[0]))) for cl,q,x in L['road'] for p in (q[0],q[-1]) if abs(p[1]-sy(p[0]))<300 and dead(p)]
dbase=[(int(cl),0) for cl,q,x in L['road'] for p in (q[0],q[-1]) if abs(p[1]-sy(p[0])-15000)<300 and dead(p)]
gm=[]
for xx in xs[::10]:
  col=R.elev((xx-10,sy(xx)-3500,xx+10,sy(xx)+3500),20,1,350)[:,0];gm.append(float(np.abs(np.diff(col)).max()/20*100))
gm=np.array(gm)
# compare with the same statistic far from the seam (natural terrain), as a baseline
gb=[]
for xx in xs[::10]:
  col=R.elev((xx-10,sy(xx)+12000,xx+10,sy(xx)+19000),20,1,350)[:,0];gb.append(float(np.abs(np.diff(col)).max()/20*100))
A=np.array([a[0] for a in ang]) if ang else np.zeros(1)
print(json.dumps({'joins_checked':len(ang),'join_heading_change_deg':{'median':round(float(np.median(A)),1),'p95':round(float(np.percentile(A,95)),1),'max':round(float(A.max()),1)},
 'joins_over_20deg':[a for a in ang if a[0]>20][:12],'joining_curves':len(grades),'curve_max_grade_pct':{'median':round(float(np.median([g for g,_ in grades])),1),'p95':round(float(np.percentile([g for g,_ in grades],95)),1)},
 'curve_grade_baseline_ordinary_mountain_roads_pct':{'median':round(float(np.median(bgr)),1),'p95':round(float(np.percentile(bgr,95)),1)},'dead_ends_within_300m_of_seam':len(dang),'dead_ends_same_band_15km_north_baseline':len(dbase),'by_class':{c:sum(1 for d in dang if d[0]==c) for c in range(9) if any(d[0]==c for d in dang)},
 'terrain_steepest_grade_near_seam_pct':{'median':round(float(np.median(gm)),1),'p95':round(float(np.percentile(gm,95)),1)},
 'terrain_steepest_grade_away_from_seam_pct':{'median':round(float(np.median(gb)),1),'p95':round(float(np.percentile(gb,95)),1)}},indent=0))
