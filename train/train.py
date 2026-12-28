import numpy as np,torch,torch.nn as nn,torch.nn.functional as F,sys,time,json,math
from render import CL
NC=len(CL); H=160; torch.set_num_threads(2)
class Net(nn.Module):
    """a strip 160 pixels high -> for every half-space column and quarter-space row: which sign is centred there, and where exactly"""
    def __init__(s,C=64,dil=(1,2,1,4,1,2,1,4,1,2,1)):
        super().__init__(); s.C=C; s.inp=nn.Conv2d(16,C,3,padding=1,bias=False); s.b0=nn.BatchNorm2d(C); s.dw=nn.ModuleList(); s.pw=nn.ModuleList(); s.bn=nn.ModuleList(); s.dil=dil
        for d in dil: s.dw.append(nn.Conv2d(C,C,3,padding=d,dilation=d,groups=C,bias=False)); s.pw.append(nn.Conv2d(C,C,1,bias=False)); s.bn.append(nn.BatchNorm2d(C))
        s.out=nn.Conv2d(C,2*(NC+2),1); nn.init.constant_(s.out.bias,-4.5)
    def forward(s,x):
        x=F.pixel_unshuffle(x,4); x=F.relu(s.b0(s.inp(x)))
        for d,p,b in zip(s.dw,s.pw,s.bn): x=x+F.relu(b(p(d(x))))
        o=s.out(x); B,_,h,w=o.shape; o=o.view(B,2,NC+2,h,w).permute(0,2,3,1,4).reshape(B,NC+2,h*2,w); return o[:,:NC],o[:,NC:]
class Data:
    def __init__(s,n): z=np.load(n+'.npz'); s.wx,s.wy=z['wx'],z['wy']; s.x=np.memmap(n+'.x',np.uint8,'r').reshape(-1,H); s.y=np.fromfile(n+'.y',np.float32).reshape(-1,3); s.n=len(s.wx)-1
    def get(s,i,off,W):
        a,b=s.wx[i],s.wx[i+1]; n=b-a; off=int(off*max(0,n-W)); x=np.zeros((W,H),np.uint8); q=s.x[a+off:min(b,a+off+W)]; x[:len(q)]=q; L=s.y[s.wy[i]:s.wy[i+1]].copy(); L[:,1]-=off/8; return x.T,L[(L[:,1]>=0)&(L[:,1]<W/8)]
class Both:
    def __init__(s,names):
        s.D=[Data(n) for n in names]; s.st=np.cumsum([0]+[d.n for d in s.D]); s.n=int(s.st[-1]); s.y=np.concatenate([d.y for d in s.D]); s.wy=np.concatenate([[0],np.cumsum(np.concatenate([np.diff(d.wy) for d in s.D]))])
    def get(s,i,o,W): k=int(np.searchsorted(s.st,i,'right')-1); return s.D[k].get(i-s.st[k],o,W)
def target(Ls,W):
    h,w=80,W//4; B=len(Ls); T=np.zeros((B,NC,h,w),np.float32); O=np.zeros((B,2,h,w),np.float32); M=np.zeros((B,1,h,w),np.float32)
    for b,L in enumerate(Ls):
        for c,x,y in L:
            c=int(c); gx=x*2-.5; gy=y*4-.5; i=int(round(gx)); j=int(round(gy))
            for dj in(-2,-1,0,1,2):
                for di in(-1,0,1):
                    jj,ii=j+dj,i+di
                    if 0<=jj<h and 0<=ii<w:
                        v=math.exp(-((jj-gy)**2/1.1+(ii-gx)**2/.5)); v=1. if di==0 and dj==0 else min(v,.95)
                        if v>T[b,c,jj,ii]: T[b,c,jj,ii]=v
                        if abs(dj)<=1 and(di==0 or dj==0): O[b,0,jj,ii]=gx-ii; O[b,1,jj,ii]=(gy-jj)/2; M[b,0,jj,ii]=1
    return T,O,M
def lossf(p,o,T,O,M):
    pr=torch.sigmoid(p).clamp(1e-5,1-1e-5); pos=T==1; n=pos.sum().clamp(min=1); l=-(torch.where(pos,(1-pr)**2*torch.log(pr),(1-T)**4*pr**2*torch.log(1-pr))).sum()/n
    return l+ (torch.abs(o-O)*M).sum()/M.sum().clamp(min=1)*1.5
def evalu(net,D,n=160,thr=.35):
    net.eval(); tp=np.zeros(NC);fp=np.zeros(NC);fn=np.zeros(NC)
    with torch.no_grad():
        for i in range(0,min(n,D.n)):
            x,L=D.get(i,0,((D.wx[i+1]-D.wx[i])//4)*4); p,o=net(torch.from_numpy(x[None,None].astype(np.float32)/255)); p=torch.sigmoid(p); m=F.max_pool2d(p,(3,3),1,1); pk=((p==m)&(p>thr))[0].nonzero().numpy(); o=o[0].numpy(); used=set()
            P=[(p[0,c,j,k].item(),c,(k+o[0,j,k]+.5)/2,(j+2*o[1,j,k]+.5)/4) for c,j,k in pk]; P.sort(reverse=True)
            for s,c,xx,yy in P:
                best=None
                for q,(cc,a,b) in enumerate(L):
                    if cc==c and q not in used and abs(a-xx)<.45 and abs(b-yy)<.3: best=q;break
                if best is None: fp[c]+=1
                else: used.add(best); tp[c]+=1
            for q,(cc,_,_) in enumerate(L):
                if q not in used: fn[int(cc)]+=1
    net.train(); return tp,fp,fn
def show(r):
    tp,fp,fn=r; print('  recall %.4f precision %.4f |'%(tp.sum()/(tp+fn).sum(),tp.sum()/(tp+fp).sum()),' '.join('%s %d-%d'%(CL[i],fn[i],fp[i]) for i in np.argsort(-(fp+fn))[:16] if fp[i]+fn[i]),flush=True)
if __name__=='__main__':
    name,C,mins,lr=sys.argv[1],int(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4]); init=sys.argv[5] if len(sys.argv)>5 else None; data=sys.argv[6] if len(sys.argv)>6 else 'trainA'
    D=Both(data.split(',')); V=Data('val'); net=Net(C); 
    if init: net.load_state_dict(torch.load(init))
    cn=np.bincount(D.y[:,0].astype(int),minlength=NC)+1.; w=(cn.max()/cn)**.45; own=np.repeat(np.arange(D.n),np.diff(D.wy)); PB=np.zeros(D.n); np.maximum.at(PB,own,w[D.y[:,0].astype(int)]); PB=PB+PB.mean()*.5; PB/=PB.sum(); print({CL[i]:int(cn[i]) for i in np.argsort(cn)[:22]}); print(sum(p.numel() for p in net.parameters()),'weights',D.n,'strips'); opt=torch.optim.AdamW(net.parameters(),lr=lr,weight_decay=1e-4); R=np.random.default_rng(int(time.time())); t0=time.time(); it=0; W=448; B=10; ls=[]; last=0
    while (el:=(time.time()-t0)/60)<mins:
        f=el/mins; g=lr*min(1,(it+1)/200)*(.5+.5*math.cos(math.pi*f))+1e-5
        for q in opt.param_groups: q['lr']=g
        S=[D.get(i,R.random(),W) for i in R.choice(D.n,B,p=PB)]; T,O,M=target([s[1] for s in S],W); x=torch.from_numpy(np.stack([s[0] for s in S])[:,None].astype(np.float32)/255)
        if R.random()<.3: x=x**float(R.uniform(.6,1.6))
        
        with torch.autocast('cpu',dtype=torch.bfloat16): p,o=net(x)
        p,o=p.float(),o.float(); l=lossf(p,o,*map(torch.from_numpy,(T,O,M))); opt.zero_grad(); l.backward(); torch.nn.utils.clip_grad_norm_(net.parameters(),5.); opt.step(); ls.append(l.item()); it+=1
        if el-last>6: last=el; print('%.1f min, step %d, loss %.3f'%(el,it,np.mean(ls[-300:])),flush=True); show(evalu(net,V,80)); torch.save(net.state_dict(),name+'.pt')
    torch.save(net.state_dict(),name+'.pt'); print('done',it,np.mean(ls[-300:])); show(evalu(net,V,400))
