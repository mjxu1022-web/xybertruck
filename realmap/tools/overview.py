import sys;sys.path.insert(0,'/home/user/rm/tools');from render import *
win=EXT;mpp=float(sys.argv[1]);out=sys.argv[2]
im=render(win,mpp,ss=1);im.save(out);print(im.size)
