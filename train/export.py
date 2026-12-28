# folds the averages into the weights, rounds them to whole numbers, and writes the model file for the app
import torch,sys,base64,json,numpy as np
from train import Net,CL
C=int(sys.argv[2]); net=Net(C); net.load_state_dict(torch.load(sys.argv[1])); net.eval(); D=[];S=[];B=[]
def put(W): # W: out x in
    s=np.abs(W).max(1)/127+1e-12; D.append(np.round(W/s[:,None]).astype(np.int8).tobytes()); S.append(s.astype(np.float32))
n=lambda t:t.detach().numpy()
g=n(net.b0.weight)/np.sqrt(n(net.b0.running_var)+1e-5); put(n(net.inp.weight).reshape(C,144)*g[:,None]); B.append(n(net.b0.bias)-n(net.b0.running_mean)*g)
for d,p,b in zip(net.dw,net.pw,net.bn):
    g=n(b.weight)/np.sqrt(n(b.running_var)+1e-5); put(n(d.weight).reshape(C,9)); put(n(p.weight).reshape(C,C)*g[:,None]); B.append(n(b.bias)-n(b.running_mean)*g)
put(n(net.out.weight).reshape(-1,C)); B.append(n(net.out.bias)); e=lambda b:base64.b64encode(b).decode()
o=dict(classes=CL,width=C,dil=list(net.dil),wasm=e(open('engine.wasm','rb').read()),data=e(b''.join(D)),scale=e(np.concatenate(S).tobytes()),bias=e(np.concatenate(B).astype(np.float32).tobytes()))
open(sys.argv[3],'w').write('/* The detector that finds music signs in photographs and scans. Taught on music drawn in seven music fonts; made for this app. */\n(typeof self!=="undefined"?self:globalThis).SCAN_MODEL='+json.dumps(o)+';\n'); print(sys.argv[3],len(json.dumps(o))//1024,'KB')
