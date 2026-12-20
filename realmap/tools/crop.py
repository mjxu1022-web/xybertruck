import sys;sys.path.insert(0,'/home/user/rm/tools');from render import *
x0,y0,x1,y1,mpp=map(float,sys.argv[1:6]);im=render((x0*1000,y0*1000,x1*1000,y1*1000),mpp);im.save(sys.argv[6]);print(im.size)
