import numpy as np,torch,torch.nn as nn,json,base64,os
def L(n): x=np.fromfile(n+'.x',np.float32).reshape(-1,143); return x,np.fromfile(n+'.y',np.uint8).astype(int)
A=[L('d_a'),L('d_b')]+([L('d_r')] if os.path.exists('d_r.x') else []); X=np.concatenate([a[0] for a in A]); Y=np.concatenate([a[1] for a in A]); Xt,Yt=L('d_t'); torch.manual_seed(1); print(np.bincount(Y))
def fit(X,Y,ep):
    m=nn.Sequential(nn.Linear(143,72),nn.ReLU(),nn.Linear(72,12)); o=torch.optim.AdamW(m.parameters(),2e-3,weight_decay=2e-3); s=torch.optim.lr_scheduler.OneCycleLR(o,6e-3,total_steps=ep*(len(X)//256+1)); x,y=torch.tensor(X),torch.tensor(Y); w=torch.ones(12); f=nn.CrossEntropyLoss(weight=w,label_smoothing=.03)
    for e in range(ep):
        for b in torch.randperm(len(x)).split(256):
            z=x[b].clone(); z[:,:140]=torch.clamp(z[:,:140]*(1+.15*torch.randn(len(b),1))+.04*torch.randn(len(b),140),0,1.2); z[:,140:142]*=1+.05*torch.randn(len(b),2)
            l=f(m(z),y[b]); o.zero_grad(); l.backward(); o.step(); s.step()
    return m
m=fit(X,Y,12); p=torch.softmax(m(torch.tensor(X)),1).detach().numpy(); bad=(Y==11)&(p[:,:11].max(1)>.6); print('dropped',bad.sum()); X,Y=X[~bad],Y[~bad]; m=fit(X,Y,45); m.eval()
p=torch.softmax(m(torch.tensor(Xt)),1).detach().numpy(); q=p.argmax(1); print('test',(q==Yt).mean()); 
for c in range(12): print(c,'right',round((q[Yt==c]==c).mean(),3),'false',int(((q==c)&(Yt!=c)).sum()),'of',int((Yt==c).sum()))
W=[t.detach().numpy() for t in m.parameters()]; out=[]
for w in W: k=np.abs(w).max()/127; out.append([float('%.6g'%k),base64.b64encode(np.round(w/k).astype(np.int8).tobytes()).decode()])
json.dump(out,open('digits.json','w')); print(os.path.getsize('digits.json'))
