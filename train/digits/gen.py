import json,pymupdf as F,random,cv2,numpy as np,os,glob,sys
F.TOOLS.set_small_glyph_heights(True)
r=random.Random(11); os.makedirs('/tmp/mk/tr',exist_ok=True)
pdfs=sorted(glob.glob('/home/claude/test/*_rnd*.pdf')+glob.glob('/home/claude/test/*_mark*.pdf')+glob.glob('/home/claude/test/band*.pdf')+glob.glob('/home/claude/test/*_jingle.pdf'))
L='/usr/share/fonts/truetype/'; V='/home/claude/dl/node_modules/@vexflow-fonts/'
FF=[('tibo',None),('tibo',None),('hebo',None),('tiro',None),('helv',None),('tiit',None),('tibi',None),('heit',None),('f1',L+'dejavu/DejaVuSerif-Bold.ttf'),('f2',L+'dejavu/DejaVuSans-Bold.ttf'),('f3',L+'dejavu/DejaVuSerif.ttf'),('f4',L+'liberation/LiberationSerif-BoldItalic.ttf'),('f5',L+'liberation/LiberationSansNarrow-Bold.ttf'),*[('e%d'%i,'/tmp/mk/ed_%s2.ttf'%n) for i,n in enumerate(['Bold','Bold','Bold','Roman','BdIta','Italic','Bold'])],('f6',L+'liberation/LiberationSansNarrow-Regular.ttf')]
OT=[p for p in glob.glob(V+'*/*.otf')]; lab={}
for z in range(int(sys.argv[1])):
    f=r.choice(pdfs); d=F.open(f); p=d[r.randrange(len(d))]; W=r.choice([1100,1250,1400,1600,1900,2300]); k=W/p.rect.width; P=[]
    px=p.get_pixmap(matrix=F.Matrix(2,2),colorspace=F.csGRAY); ink=np.frombuffer(px.samples,np.uint8).reshape(px.h,px.stride)<200
    fam=[r.choice(FF) for _ in range(3)]; base=r.uniform(6.3,10.5) if r.random()<.6 else r.uniform(10,14)
    for _ in range(900):
        x,y=r.uniform(30,p.rect.width-40),r.uniform(40,p.rect.height-30); sz=base*r.uniform(.9,1.1); n=r.choice([1,1,1,2,2,3]); s=''.join(r.choice('0123456789' if r.random()<.45 else '0123') for _ in range(n)); s+=r.choice(['','','','.'])
        if OT and r.random()<.3: fn,ff,s=('o%d'%(q:=r.randrange(len(OT))),OT[q],''.join(chr(0xE080+int(c)) for c in (s if r.random()<.4 else s[:1]) if c!='.')); sz*=r.uniform(1.7,2.7); kind='m'; tail=r.random()<.6
        else: (fn,ff),kind=r.choice(fam),'t'
        ft=F.Font(fontfile=ff) if ff else F.Font(fn); w=ft.text_length(s,sz)+(sz*.13 if kind=='m' else 0); h=sz*(.72 if kind=='t' else .52)
        if kind=='m': bx=(x-1,y-h*.55-1.5,x+w+1,y+h*.62+1.5)
        else: bx=(x-1.2,y-h-1.2,x+w+1.2,y+1.8)
        a=ink[int(bx[1]*2):int(bx[3]*2)+1,int(bx[0]*2):int(bx[2]*2)+1]
        if a.size==0 or a.any() or bx[2]>p.rect.width-15 or bx[0]<15: continue
        p.insert_text((x,y),s,fontname=fn,fontfile=ff,fontsize=sz); cx=x
        if kind=='m' and tail: p.insert_text((x+w-sz*r.uniform(.08,.15),y-sz*.02+h*.42),chr(0xE1E7),fontname=fn,fontfile=ff,fontsize=sz*r.uniform(.8,1.1))
        for c in s:
            cw=ft.text_length(c,sz); v=str(ord(c)-0xE080) if ord(c)>0xE000 else c
            if v!='.': P.append([v,cx*k,bx[1]*k,(cx+cw)*k,bx[3]*k])
            cx+=cw
        ink[int(bx[1]*2):int(bx[3]*2)+1,int(bx[0]*2):int(bx[2]*2)+1]=True
        if len(P)>150: break
    px=p.get_pixmap(matrix=F.Matrix(k,k),colorspace=F.csGRAY); g=np.frombuffer(px.samples,np.uint8).reshape(px.h,px.stride)[:,:px.w].copy()
    if r.random()<.6:
        g=cv2.GaussianBlur(g,(0,0),r.uniform(.4,1.1)); g=np.clip(g*r.uniform(.7,1)+r.uniform(0,40)+np.random.default_rng(z).normal(0,r.uniform(0,9),g.shape),0,255).astype(np.uint8)
    cv2.imwrite(f'/tmp/mk/tr/{z}.jpg',g,[cv2.IMWRITE_JPEG_QUALITY,r.choice([50,65,80,92])]); lab[z]=P
json.dump(lab,open('/tmp/mk/tr/lab.json','w')); print(len(lab),sum(map(len,lab.values())))
