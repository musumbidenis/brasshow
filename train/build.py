import json,glob,random,numpy as np,sys,cv2
from multiprocessing import Pool
cv2.setNumThreads(1)
import render
from render import *
import os
render.OLD=bool(os.environ.get('OLD'))
def job(a):
    f,seed=a; R=random.Random(seed); out=[]
    try: pages=json.load(open(f))
    except Exception: return []
    for sc in R.sample(pages,min(len(pages),2)):
        try: S=strips(sc,R)
        except Exception as e: print(f,repr(e)); continue
        R.shuffle(S)
        for st,L in S[:7]:
            if len(L)<8: continue
            out.append(((st*255).astype(np.uint8),np.array(L,np.float32)))
    return out
if __name__=='__main__':
    out,a,b,rep,seed=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5])
    F=[f for f in sorted(glob.glob('scene/*.json')) if a<=int(f[6:10])<b]; J=[(f,seed+i+r*10007) for r in range(rep) for i,f in enumerate(F)]
    X=[];Y=[];wx=[0];wy=[0]; fx=open(out+'.x','wb'); fy=open(out+'.y','wb')
    with Pool(2) as p:
        for o in p.imap_unordered(job,J,4):
            for st,L in o: fx.write(st.T.tobytes()); fy.write(L.tobytes()); wx.append(wx[-1]+st.shape[1]); wy.append(wy[-1]+len(L))
    np.savez(out+'.npz',wx=wx,wy=wy); print(out,len(wx)-1,'strips',wx[-1],'columns',wy[-1],'marks')
