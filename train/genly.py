# random music that uses every sign the reader should know; only for training
import random,subprocess,sys,os
from multiprocessing import Pool
import lilypond
LY=str(lilypond.executable()); STEP='cdefgab'; SLOW=os.environ.get('SLOW')
WORDS='Sing to the Lord a new song and praise his name for ever A-men glo-ry hal-le-lu-jah Bwana ni mchungaji wangu mapenzi yako yatimizwe'.split()
def pitch(p,al,key):
    n=STEP[p%7]; o=p//7-3; f='!' if al=='!' else ''; return n+al.strip('!')+("'"*o if o>0 else ','*-o)+f
def bar(R,time,st,busy,nov=False):
    L=time[0]*96//time[1]; pos=0; out=[]; comp=time[1]==8 and time[0]%3==0
    if R.random()<(.1 if SLOW else .04) and not nov: return 'R1*%d/%d '%(time[0]*(R.randint(2,30) if st.get('solo') and R.random()<.6 else 1),time[1])
    if R.random()<(.3 if SLOW else .05) and L==96: return note(R,1,0,st)+' '
    if SLOW and L==72 and R.random()<.25: return note(R,2,1,st)+' '
    if SLOW and L==96 and time==(4,2) : pass
    while pos<L:
        left=L-pos; opts=[]
        def add(d,w,s): 
            if d<=left: opts.append((w,d,s))
        q=lambda b,d=0,rest=True: note(R,b,d,st,rest)
        if comp:
            if pos%36==0: add(36,3,lambda:' '.join(q(8) for _ in range(3))); add(36,2,lambda:q(4)+' '+q(8)); add(36,2,lambda:q(4,1)); add(72,1,lambda:q(2,1)); add(36,1*busy,lambda:' '.join(q(16) for _ in range(6))); add(36,1,lambda:q(8,1)+' '+q(16)+' '+q(8))
            else: add(12,1,lambda:q(8))
        else:
            add(24,5,lambda:q(4)); add(48,7 if SLOW else 3,lambda:q(2)); add(72,1,lambda:q(2,1)); add(24,4,lambda:q(8)+' '+q(8)); add(24,2*busy,lambda:' '.join(q(16) for _ in range(4))); add(24,1.6,lambda:q(8,1)+' '+q(16)); add(24,.8,lambda:q(16)+' '+q(8,1)); add(24,1*busy,lambda:q(8)+' '+q(16)+' '+q(16)); add(24,.7*busy,lambda:q(16)+' '+q(16)+' '+q(8)); add(24,.5*busy,lambda:q(16)+' '+q(8)+' '+q(16)); add(36,1.5,lambda:q(4,1)); add(24,5 if SLOW else 1.3,lambda:r'\tuplet 3/2 { '+' '.join(q(8,0,False) for _ in range(3))+' }'); add(48,2 if SLOW else .4,lambda:r'\tuplet 3/2 { '+' '.join(q(4,0,False) for _ in range(3))+' }'); add(24,.3*busy,lambda:' '.join(q(32) for _ in range(8))); add(12,.8,lambda:q(8))
            if pos%24: opts=[(1,12,lambda:q(8))]
        T=sum(o[0] for o in opts); r=R.random()*T
        for w,d,s in opts:
            r-=w
            if r<=0: break
        out.append(s()); pos+=d
    return ' '.join(out)+' '
def note(R,b,d,st,rest=True):
    dur=str(b)+'.'*d
    if rest and R.random()<st['rest']: st['tie']=0; return 'r'+dur
    if st.get('tie') and R.random()<.8 and st['last']: core=st['last']
    else:
        st['p']=max(st['lo'],min(st['hi'],st['p']+R.choice([-4,-2,-1,-1,0,1,1,2,3,R.randint(-6,6)]))); al=R.choice(['is','es','!','is','es','!','isis','eses']) if R.random()<st['acc'] else st['key'].get(st['p']%7,'')
        ps=[pitch(st['p'],al,0)]
        if R.random()<st['ch']:
            for k in R.sample([2,2,3,4,5,7,1],R.choice([1,1,2])): 
                if st['p']-k>=st['lo']-2: ps.append(pitch(st['p']-k,st['key'].get((st['p']-k)%7,'') if R.random()>st['acc'] else R.choice(['is','es','!']),0))
        core='<'+' '.join(dict.fromkeys(ps))+'>' if len(ps)>1 else ps[0]
    st['last']=core.replace('!',''); s=core+dur
    st['tie']=0
    if R.random()<st['art']: s+=R.choice(['-.','-.','->','->','--','-^','\\fermata','-.','->'])
    if R.random()<st['dyn']: s+=R.choice('p f mf mp ff pp sf fz sfz fp ppp fff'.split()).join(['\\',''])
    if R.random()<.03: s+=R.choice(['\\segno','\\coda','\\trill'])
    if R.random()<.04: s+=R.choice(['\\<','\\>','\\!'])
    if st.get('sl') and R.random()<.4: s+=')'; st['sl']=0
    elif not st.get('sl') and R.random()<st['slur']: s+='('; st['sl']=1
    if R.random()<.06: s+='~'; st['tie']=1
    if R.random()<.02: s=R.choice([r'\acciaccatura { %s8 } ',r'\grace { %s16 %s16 } '])%((pitch(st['p']+1,'',0),)*1 if 0 else (pitch(st['p']+1,'',0),)) if 0 else r'\acciaccatura { %s8 } '%pitch(st['p']+1,'',0)+s
    if R.random()<.02: s+='^"%s"'%R.choice(['rit.','a tempo','cresc.','Solo','dolce','D.C.','1','2','A','B'])
    return s
KEYS={'c':0,'g':1,'d':2,'a':3,'e':4,'b':5,'fis':6,'f':-1,'bes':-2,'ees':-3,'aes':-4,'des':-5,'ges':-6}
def keym(k): n=KEYS[k]; return {'cdefgab'.index(x):'is' for x in 'fcgdaeb'[:max(n,0)]} if n>=0 else {'cdefgab'.index(x):'es' for x in 'beadgcf'[:-n]}
def voice(R,clef,key,times,lo,hi,busy,ch=0,rest=.1,extra=1,vo=False):
    st=dict(p=(lo+hi)//2,lo=lo,hi=hi,key=keym(key),acc=R.choice([.02,.08,.2]),art=R.choice([0,.05,.2])*extra,dyn=R.choice([0,.04,.08])*extra,slur=R.choice([0,.1,.25]),ch=ch,rest=rest,last=None,solo=extra==1 and ch==0); s=''
    for i,t in enumerate(times):
        if i==0 or t!=times[i-1]: s+=r'\time %d/%d '%t
        if i and R.random()<.02 and not vo: k=R.choice(list(KEYS)); s+=r'\key %s \major '%k; st['key']=keym(k); s=s
        if i and R.random()<.015 and not vo and clef in('bass','treble'): pass
        s+=bar(R,t,st,busy,vo)+('| ')
        if st.get('sl') and R.random()<.3: pass
        if not vo and i<len(times)-1 and R.random()<.06: s+=R.choice([r'\bar "||" ',r'\bar ".|:" ',r'\bar ":|." ',r'\bar ":|.|:" '])
    return s
def one(seed):
    R=random.Random(seed); kind=R.choices(['part','choir','score'],[.62,.24,.14])[0]; body=''; staffsize=R.choice([16,18,20,20,22,24])
    n=R.randint(6,11) if SLOW and kind=='part' else R.randint(2,5) if kind=='part' else R.randint(1,3) if kind=='choir' else 1
    if kind=='score': staffsize=R.choice([14,16,17])
    for k in range(n):
        key=R.choice(list(KEYS)); base=R.choice([(4,4),(4,4),(3,4),(2,4),(6,8),(2,2),(2,2),(9,8),(3,8),(12,8),(5,4),(6,4)]); nb=R.randint(3,9) if SLOW else R.randint(6,26); times=[base]*nb
        if R.random()<.25: j=R.randint(2,nb-1); times[j:]=[R.choice([(4,4),(3,4),(2,4),(6,8),(7,8)])]*(nb-j)
        busy=R.choice([0,.5,1,2]); tm=R.choice([r'\numericTimeSignature','',''])
        def lyr(nm): return r'\new Lyrics \lyricsto "%s" { %s }'%(nm,' '.join(w.replace('-',' -- ') for w in (R.choice(WORDS) for _ in range(nb*4))))
        def staff(clef,ch=0):
            lo,hi={'treble':R.choice([(28,40),(24,36),(32,45)]),'bass':R.choice([(14,26),(18,30),(11,22)]),'alto':(24,34),'tenor':(21,32)}[clef]; return r'\new Staff { %s \clef %s \key %s \major %s \bar "|." }'%(tm,clef,key,voice(R,clef,key,times,lo+0,hi,busy,ch))
        if kind=='part': m=staff(R.choices(['treble','bass','alto','tenor'],[.62,.33,.03,.02])[0],R.choice([0,0,0,.15,.5]))
        elif kind=='choir':
            tr=[voice(R,'t',key,times,a,b,busy*.3,0,.03,.4,True) for a,b in((32,40),(27,34),(21,28),(14,24))]; L=R.random()<.7
            if R.random()<.25: m=r'\new ChoirStaff << '+' '.join(r'\new Staff { \new Voice = "%d" { \clef %s \key %s \major %s } } %s'%(i,c,key,v,lyr(str(i)) if L else '') for i,(c,v) in enumerate(zip(['treble','treble',R.choice(['treble_8','bass']),'bass'],tr)))+' >>'
            else: m=r'\new ChoirStaff << \new Staff << \clef treble \key %s \major \new Voice = "s" { \voiceOne %s } \new Voice { \voiceTwo %s } >> %s \new Staff << \clef bass \key %s \major \new Voice { \voiceOne %s } \new Voice { \voiceTwo %s } >> >>'%(key,tr[0],tr[1],lyr('s') if L else '',key,tr[2],tr[3])
        else:
            q=R.randint(3,8); times=times[:14]; m=r'\new StaffGroup << '+' '.join(staff('treble' if i<q*.6 else 'bass',R.choice([0,0,.3])) for i in range(q))+' >>'
        body+=r'\markup \fill-line { \null \fontsize #%d \bold "%s" \null } '%(R.randint(1,6),'%d. %s'%(R.randint(1,300),' '.join(R.sample(WORDS,3)).replace('-','').title()))+'\n'+r'\score { %s \layout { indent=%d %s } }'%(m,R.choice([0,0,12]),'' if kind=='part' and R.random()<.5 else '')+'\n'
    comp=r'\compressMMRests' if 0 else ''
    src=r'''\version "2.24.0" \header { tagline=##f } \paper { #(set-paper-size "%s") left-margin=%d right-margin=%d ragged-bottom=%s } #(set-global-staff-size %d) \layout { \context { \Voice \override MultiMeasureRest.expand-limit=#1 } \context { \Score skipBars=##t %s } \context { \Staff \override TimeSignature.style=#'%s } }
%s'''%(R.choice(['a4','a4','a5','letter']),R.randint(6,18),R.randint(6,18),R.choice(['##t','##f']),staffsize,R.choice(['',r'\override SpacingSpanner.common-shortest-duration=#(ly:make-moment 1/16)']),R.choice(['C','C','numbered']),body)
    f='/home/claude/omr/ly/%04d.ly'%seed; open(f,'w').write(src)
    r=subprocess.run([LY,'-s','-dno-point-and-click','-o','/home/claude/omr/pdf/%04d'%seed,f],capture_output=True,text=True,timeout=200)
    return seed,r.returncode,r.stderr[:200]
if __name__=='__main__':
    a,b=int(sys.argv[1]),int(sys.argv[2])
    with Pool(2) as p:
        for s,c,e in p.imap_unordered(one,range(a,b)):
            if c: print(s,c,e)
