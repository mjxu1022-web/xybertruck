# Pulls Overture Maps features for the whole real-map box into /tmp/rmdata/<type>.parquet
import pyarrow.fs as fs,pyarrow.parquet as pq,pyarrow as pa,pyarrow.compute as pc,sys,time
from concurrent.futures import ThreadPoolExecutor
s3=fs.S3FileSystem(anonymous=True,region='us-west-2')
R='overturemaps-us-west-2/release/2026-12-16.0'
import os
B=tuple(map(float,os.environ.get('RM_BBOX','-116.80,43.18,-115.50,44.75').split(',')))
def stats(rg,name):
  for i in range(rg.num_columns):
    c=rg.column(i)
    if c.path_in_schema==name and c.statistics and c.statistics.has_min_max:return c.statistics.min,c.statistics.max
def scan(path):
  md=pq.ParquetFile(s3.open_input_file(path)).metadata;keep=[]
  for g in range(md.num_row_groups):
    rg=md.row_group(g);a=stats(rg,'bbox.xmin');b=stats(rg,'bbox.xmax');c=stats(rg,'bbox.ymin');d=stats(rg,'bbox.ymax')
    if a and a[0]<=B[2] and b[1]>=B[0] and c[0]<=B[3] and d[1]>=B[1]:keep.append(g)
  return path,keep
theme,cols=sys.argv[1],sys.argv[2].split(',')
fl=[f.path for f in s3.get_file_info(fs.FileSelector(R+'/'+theme)) if f.path.endswith('.parquet') or 'part' in f.path]
t=time.time()
with ThreadPoolExecutor(16) as ex:res=[r for r in ex.map(scan,fl) if r[1]]
print(theme,'files',len(res),'rgs',sum(len(r[1]) for r in res),round(time.time()-t),flush=True)
def rd(r):
  tb=pq.ParquetFile(s3.open_input_file(r[0])).read_row_groups(r[1],columns=cols+['bbox']);bb=tb.column('bbox')
  m=pc.and_(pc.and_(pc.less_equal(pc.struct_field(bb,'xmin'),B[2]),pc.greater_equal(pc.struct_field(bb,'xmax'),B[0])),pc.and_(pc.less_equal(pc.struct_field(bb,'ymin'),B[3]),pc.greater_equal(pc.struct_field(bb,'ymax'),B[1])))
  return tb.filter(m)
with ThreadPoolExecutor(8) as ex:tabs=list(ex.map(rd,res))
T=pa.concat_tables(tabs);pq.write_table(T,os.environ.get('RM_DIR','/tmp/rmdata/')+theme.split('=')[-1]+'.parquet');print(theme,T.num_rows,round(time.time()-t),flush=True)
