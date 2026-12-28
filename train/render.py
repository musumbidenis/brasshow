# draw a scene again in another music font, spoil it the way printing, scanning and photographing do, and cut out its staves
import json,numpy as np,cv2,random
from collections import defaultdict
OUT=defaultdict(lambda:defaultdict(list))
for c,P,f in json.load(open('/home/claude/dev/outlines.json')): OUT[f][c].append([np.array(p,np.float32).reshape(-1,2) for p in P])
FONTS=list(OUT)
# figures from book types, for the time signatures of older prints
import glob
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
def _flat(rec):
    P=[];pt=None
    for op,a in rec:
        if op=='moveTo': P.append([a[0]]);pt=a[0]
        elif op=='lineTo': P[-1].append(a[0]);pt=a[0]
        elif op=='curveTo':
            for i in range(1,7): t=i/6;u=1-t; P[-1].append(tuple(u**3*pt[k]+3*u*u*t*a[0][k]+3*u*t*t*a[1][k]+t**3*a[2][k] for k in(0,1)))
            pt=a[2]
    return [np.array(p,np.float32) for p in P if len(p)>2]
FIG=[]
for f in glob.glob('/usr/local/lib/python3.13/site-packages/lilypond-binaries/share/lilypond/*/fonts/otf/*.otf')+glob.glob('/usr/local/lib/python3.13/dist-packages/lilypond-binaries/share/lilypond/*/fonts/otf/*.otf'):
    if not any(k in f for k in('C059-Bold.','C059-Roman','schola-bold.','schola-regular')): continue
    F=TTFont(f); gs=F.getGlyphSet(); cm=F.getBestCmap(); D={}
    for d in range(10):
        pen=DecomposingRecordingPen(gs); gs[cm[48+d]].draw(pen); P=_flat(pen.value); a=np.concatenate(P); h=a[:,1].max()-a[:,1].min(); c=(a.max(0)+a.min(0))/2; D[d]=[(p-c)/h*2*[1,-1] for p in P]
    FIG.append(D)
OLD=False   # older prints: narrower signs, thin figures, lines with gaps

CL='headBlack headHalf headWhole headX headSmall gClef fClef cClef percClef sharp flat natural dsharp dflat restRect restQ rest8 rest16 rest32 flag1u flag1d flag2u flag2d flag3u flag3d dot timeC timeCut ts0 ts1 ts2 ts3 ts4 ts5 ts6 ts7 ts8 ts9 xfermata xaccent xmarc xten xp xm xf xs xz xr xsegno xcoda xtrill trip bar barT mrest tipU tipD beam curveL curveR'.split()
IX={c:i for i,c in enumerate(CL)}
PX=8; HALF=10; H=2*HALF*PX   # eight pixels to a staff space, ten spaces either side of the middle line
def drawpage(sc,R,Z):
    """Z pixels per staff space; returns ink (0..255, ink bright), and the marks with their classes"""
    S=sc['S']; k=Z/S; W=int(sc['w']*k)+2; Hh=int(sc['h']*k)+2; im=np.zeros((Hh,W),np.uint8); F=R.choice(FONTS); G=OUT[F]
    old=OLD and R.random()<.8; sx,sy,shy=(R.uniform(.7,1.08),R.uniform(.92,1.1),R.uniform(-.12,.12)) if old else (1,1,0); fig=R.choice(FIG) if old and FIG and R.random()<.65 else None; fw=R.uniform(.75,1.15)
    def poly(P): cv2.fillPoly(im,[np.round(np.asarray(p,np.float32).reshape(-1,2)*16).astype(np.int32) for p in P],255,cv2.LINE_AA,4)
    def line(x0,y0,x1,y1,w):
        w=max(w*k,1.0); dx,dy=x1-x0,y1-y0; L=max(np.hypot(dx,dy),1e-6); nx,ny=-dy/L*w/2,dx/L*w/2; poly([[x0*k+nx,y0*k+ny,x1*k+nx,y1*k+ny,x1*k-nx,y1*k-ny,x0*k-nx,y0*k-ny]])
    lw=R.uniform(.07,.2)*S; sw=R.uniform(.7,1.6)
    for s in sc['ST']:
        for y in s['ys']: line(s['x0'],y,s['x1'],y,lw)
    for l in sc['hl']: line(*l[:4],max(l[4],.05*S)*R.uniform(.8,1.3))
    for l in sc['lines']: line(*l[:4],l[4]*sw if l[4]<S*.3 else l[4])
    for P in sc['polys']: poly([[v*k for v in p] for p in P])
    marks=[tuple(m) for m in sc['K'] if m[0] in('tipU','tipD','beam','bar','barT','mrest','curveL','curveR','trip')]
    dig=R.random()<.6
    for q in sc['syms']:
        c=q['c']; small=c.startswith('small:'); n=c[6:] if small else c
        if n[:2]=='ts' and dig: n='ts%d'%R.randint(0,9)
        if n[:4]=='flag' and R.random()<.3: n='flag%d%s'%(R.choice([1,2,2,3]),n[5])
        if n in('rest8','rest16') and R.random()<.3: n=R.choice(['rest8','rest16','rest32'])
        g=G.get(n) or OUT['bravura'].get(n)
        if fig and n[:2]=='ts' and n[2:].isdigit():
            P=[(p*[fw,1.]*q['k']+[q['cx'],q['oy']])*k for p in fig[int(n[2:])]]; poly(P); marks.append((n,q['cx'],q['oy'])); continue
        if g:
            i=0
            if n in('restRect','xfermata','xmarc','xaccent','xten') and len(g)>1:
                # these come in two forms: take the one that lies where the original did
                cy=q['cy']-q['oy']; i=min(range(len(g)),key=lambda j:abs((min(p[:,1].min() for p in g[j])+max(p[:,1].max() for p in g[j]))/2*q['k']-cy))
            A=lambda p:np.stack([p[:,0]*sx-p[:,1]*shy,p[:,1]*sy],1) if old and not n.startswith('head') and n[:4]!='flag' and n!='dot' else p; P=[(A(p)*q['k']+[q['ox'],q['oy']])*k for p in g[i]]; poly(P); a=np.concatenate(P)/k; cx,cy=(a[:,0].min()+a[:,0].max())/2,(a[:,1].min()+a[:,1].max())/2
        else: cx,cy=q['cx'],q['cy']
        if small: n='headSmall' if n.startswith('head') else None
        # accidentals are placed by the line or space that they belong to, clefs too
        if n in IX: marks.append((n,cx,q['oy'] if n in('flat','dflat','sharp','natural','dsharp') or n.startswith('head') else cy))
    return im,marks,k
def worn(im,R,Z):
    n=np.random.default_rng(R.randrange(1<<30)); h,w=im.shape; t=cv2.resize(n.random((h//5+1,w//14+1),dtype=np.float32),(w,h),interpolation=cv2.INTER_LINEAR); k=int(Z*.24)|1; thick=cv2.dilate(cv2.erode(im,np.ones((k,k),np.uint8)),np.ones((k+2,k+2),np.uint8)); im=im.copy(); im[(t>R.uniform(.7,.92))&(thick<100)]=0; return im
def smooth(R,n,m,amp):
    a=np.array([R.gauss(0,amp) for _ in range(m)],np.float32); return cv2.resize(a[None],(n,1),interpolation=cv2.INTER_CUBIC)[0]
def spoil(im,R,Z,level):
    """level 0 clean scan .. 1 poor photograph; returns grey page, dark ink on light paper, 0..1"""
    r=R.random(); g=im
    if r<.4: d=R.randint(1,max(1,int(Z*.09*(1+level)))); g=cv2.dilate(g,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(d+1,d+1)))
    elif r<.5: g=cv2.erode(g,np.ones((2,2),np.uint8))
    native=R.uniform(9,18) if level<.5 else R.uniform(7.5,14); f=native/Z; sig=R.uniform(.1,.35+.45*level)/f*.8
    g=cv2.GaussianBlur(g,(0,0),max(sig*.6,.3)); g=cv2.resize(g,None,fx=f,fy=f,interpolation=cv2.INTER_AREA).astype(np.float32)/255
    if R.random()<.35: # ink that did not take, and dirt
        n=np.random.default_rng(R.randrange(1<<30)); t=cv2.GaussianBlur(n.random(g.shape,dtype=np.float32),(0,0),R.uniform(.8,2.2)); t=(t-t.mean())/t.std(); g=g*(1-np.clip((t-R.uniform(1.6,2.6))*2,0,1)); 
        if R.random()<.5: g=np.maximum(g,np.clip((-t-R.uniform(2.6,3.4))*2,0,1)*R.uniform(.3,1))
    h,w=g.shape; ink=R.uniform(.55,1)-.15*level*R.random(); 
    if level>.3 and R.random()<.4: g=np.maximum(g,g[:,::-1]*R.uniform(.05,.22))
    p=1-g*ink
    yy,xx=np.mgrid[0:h,0:w].astype(np.float32); lo=1-R.uniform(0,.55)*level; a=R.uniform(0,6.28); t=((xx/w-.5)*np.cos(a)+(yy/h-.5)*np.sin(a))+.5; p*=lo+(1-lo)*np.clip(t,0,1)
    n=np.random.default_rng(R.randrange(1<<30)); p=p+n.normal(0,R.uniform(.004,.02+.05*level),p.shape).astype(np.float32)
    if R.random()<.3: p=(cv2.GaussianBlur(p,(0,0),R.uniform(.3,.4+.5*level)))
    if R.random()<(.5 if OLD else .15) and level<.6: p=(p>R.uniform(.4,.65)).astype(np.float32)
    q=R.randint(35,92); p=cv2.imdecode(cv2.imencode('.jpg',(np.clip(p,0,1)*255).astype(np.uint8),[1,q])[1],0).astype(np.float32)/255
    return p,native
def even(p,S):
    """the same evening-out that the phone does: paper to 0, ink to 1"""
    b=max(2,int(round(S*.5))); h,w=p.shape; m=p[:h//b*b,:w//b*b].reshape(h//b,b,w//b,b).max((1,3)); m=cv2.dilate(m,np.ones((3,3),np.uint8)); m=cv2.blur(m,(5,5)); bg=cv2.resize(m,(w,h),interpolation=cv2.INTER_LINEAR); d=np.clip(1-p/np.maximum(bg,.05),0,1); k=np.percentile(d,99); return np.clip(d/max(k*.92,.08),0,1).astype(np.float32)
def strips(sc,R,level=None):
    level=R.random()**1.3 if level is None else level; Z=20; im,marks,k=drawpage(sc,R,Z); im=worn(im,R,Z) if OLD and R.random()<.55 else im; p,nat=spoil(im,R,Z,level); e=even(p,nat); f=nat/sc['S']; out=[]
    for s in sc['ST']:
        S=sc['S']*(1+R.gauss(0,.012)); x0=s['x0']-2*S; n=int((s['x1']-s['x0']+4*S)/S*PX)
        # what is left of tilt, curl and stretch once the staff has been traced
        am=.05+.05*level; X=x0+np.arange(n)/PX*S+smooth(R,n,8,.12*S*level)+0; Y=(s['ys'][0]+s['ys'][4])/2+smooth(R,n,14,am*S*.7)+R.gauss(0,.03)*S; sh=R.gauss(0,.02+.03*level); rows=(np.arange(H)+.5)/PX-HALF; bend=1+smooth(R,n,6,.012)
        my=(Y[None]+rows[:,None]*S*bend[None])*f-.5; mx=(X[None]+rows[:,None]*S*sh)*f-.5
        st=cv2.remap(e,mx.astype(np.float32),my.astype(np.float32),cv2.INTER_LINEAR,borderValue=0)
        L=[]
        for m in marks:
            c,x,y=m[0],m[1],m[2]
            i=np.searchsorted(X,x)
            if i<=0 or i>=n: continue
            v=(y-Y[i])/(S*bend[i])
            if abs(v)>HALF-.1: continue
            j=(x-x0-v*S*sh)/S*PX; j=np.searchsorted(X+v*S*sh,x)
            if 0<=j<n: L.append((IX[c],j/PX,v+HALF))
        out.append((st,L))
    return out
if __name__=='__main__':
    import sys
    R=random.Random(int(sys.argv[2])); sc=json.load(open(sys.argv[1]))[0]; o=strips(sc,R,float(sys.argv[3])); rows=[]
    for st,L in o[:4]:
        c=cv2.cvtColor(((1-st)*255).astype(np.uint8),cv2.COLOR_GRAY2BGR); c=cv2.resize(c,None,fx=2,fy=2)
        for a,x,y in L: h=(a*47)%180; col=tuple(int(v) for v in cv2.cvtColor(np.uint8([[[h,255,220]]]),cv2.COLOR_HSV2BGR)[0,0]); cv2.circle(c,(int(x*16),int(y*16)),4,col,1)
        rows.append(c[:,:1500])
    w=max(r.shape[1] for r in rows); cv2.imwrite('/tmp/st.png',np.vstack([np.pad(r,((0,6),(0,w-r.shape[1]),(0,0)),constant_values=200) for r in rows]))
