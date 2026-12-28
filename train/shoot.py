# turn clean PDF pages into what a scanner or a phone would give: python3 shoot.py level seed in.pdf outprefix
import sys,subprocess,glob,cv2,numpy as np,random,os
def shoot(g,level,R):
    n=np.random.default_rng(R.randrange(1<<30)); h,w=g.shape; g=g.astype(np.float32)/255; yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
    if level=='clean':
        a=np.radians(R.uniform(-1.2,1.2)); M=cv2.getRotationMatrix2D((w/2,h/2),np.degrees(a),1); g=cv2.warpAffine(g,M,(w,h),borderValue=1); g=cv2.GaussianBlur(g,(0,0),.6); g=.08+.88*g+n.normal(0,.012,g.shape); q=82
    else:
        poor=level=='poor'; k=1.0 if not poor else .72; mg=.06 if not poor else .1; W=int(w*(1+2*mg)); Hh=int(h*(1+2*mg)); paper=np.ones((Hh,W),np.float32)
        curl=(.012 if not poor else .022)*h*R.uniform(.5,1)*R.choice([-1,1]); ph=R.uniform(0,3.14); x=(np.arange(W)-mg*w)/w; d=curl*np.sin(x*3.14*R.uniform(.7,1.2)+ph); sh=.028 if not poor else .05
        src=np.float32([[0,0],[w,0],[w,h],[0,h]]); dst=np.float32([[mg*w+R.uniform(-sh,sh)*w,mg*h+R.uniform(-sh,sh)*h],[mg*w+w+R.uniform(-sh,sh)*w,mg*h+R.uniform(-sh,sh)*h],[mg*w+w+R.uniform(-sh,sh)*w,mg*h+h+R.uniform(-sh,sh)*h],[mg*w+R.uniform(-sh,sh)*w,mg*h+h+R.uniform(-sh,sh)*h]])
        P=cv2.getPerspectiveTransform(src,dst); rot=cv2.getRotationMatrix2D((W/2,Hh/2),R.uniform(-2.5,2.5)*(1.5 if poor else 1),1); P=np.vstack([rot,[0,0,1]])@P; page=cv2.warpPerspective(g,P,(W,Hh),flags=cv2.INTER_AREA,borderValue=-1); page[page<0]=.22+.05*R.random()
        Y,X=np.mgrid[0:Hh,0:W].astype(np.float32); page=cv2.remap(page,X,Y+d[None].astype(np.float32),cv2.INTER_LINEAR,borderValue=.25)
        page=cv2.resize(page,None,fx=k,fy=k,interpolation=cv2.INTER_AREA); Hh,W=page.shape; Y,X=np.mgrid[0:Hh,0:W].astype(np.float32); a=R.uniform(0,6.28); t=(X/W-.5)*np.cos(a)+(Y/Hh-.5)*np.sin(a); L=(.78 if not poor else .5)*(1+t*(.35 if not poor else .7))
        if poor or R.random()<.4: cx=R.uniform(.2,.9)*W; L=L*(1-(.25 if not poor else .4)/(1+np.exp(-(X-cx-(Y-Hh/2)*R.uniform(-.4,.4))/(W*.03))))
        g=(.1+.88*page)*L; g=cv2.GaussianBlur(g,(0,0),.75 if not poor else 1.15); g=g+n.normal(0,.018 if not poor else .035,g.shape); q=78 if not poor else 55
    return cv2.imdecode(cv2.imencode('.jpg',(np.clip(g,0,1)*255).astype(np.uint8),[1,q])[1],0)
if __name__=='__main__':
    level,seed,pdf,out=sys.argv[1],int(sys.argv[2]),sys.argv[3],sys.argv[4]; R=random.Random(seed); t='/tmp/sh_%d'%os.getpid(); subprocess.run(['pdftoppm','-r','200' if level!='photo' else '220','-gray','-png',pdf,t],check=True)
    for i,f in enumerate(sorted(glob.glob(t+'-*.png'))): cv2.imwrite('%s_%d.png'%(out,i),shoot(cv2.imread(f,0),level,R)); os.remove(f)
