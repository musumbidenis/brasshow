import random
def song(title,bars,kind,key=-2,volta=False,name='1st Cornet',seed=1):
    R=random.Random(seed); S='CDEFGAB'; o=[]; 
    for b in range(1,bars+1):
        n=''
        def note(d,t,beam=None):
            p=R.randint(0,9); st=S[(p+4)%7]; oc=4+(p+4)//7; al={'B':-1 if key<=-1 else 0,'E':-1 if key<=-2 else 0}.get(st,0)
            return f'<note><pitch><step>{st}</step>{f"<alter>{al}</alter>" if al else ""}<octave>{oc}</octave></pitch><duration>{d}</duration><type>{t}</type></note>'
        if kind=='hymn': n=''.join(note(4,'quarter') for _ in range(4)) if b%4 else note(8,'half')+note(8,'half')
        elif kind=='march': n=''.join(note(2,'eighth') for _ in range(8)) if b%2 else ''.join(note(4,'quarter') for _ in range(4))
        else: n=''.join(note(1,'16th') for _ in range(16))
        at=f'<attributes><divisions>4</divisions><key><fifths>{key}</fifths></key><time><beats>4</beats><beat-type>4</beat-type></time><clef><sign>G</sign><line>2</line></clef><transpose><diatonic>-1</diatonic><chromatic>-2</chromatic></transpose></attributes><direction><sound tempo="96"/></direction>' if b==1 else ''
        l=r=''
        if volta and b==1: l='<barline location="left"><bar-style>heavy-light</bar-style><repeat direction="forward"/></barline>'
        if volta and b==bars-1: l='<barline location="left"><ending number="1" type="start"/></barline>'; r='<barline location="right"><ending number="1" type="stop"/><repeat direction="backward"/></barline>'
        if volta and b==bars: l='<barline location="left"><ending number="2" type="start"/></barline>'; r='<barline location="right"><ending number="2" type="stop"/></barline>'
        o.append(f'<measure number="{b}">{l}{at}{n}{r}</measure>')
    return f'<?xml version="1.0"?><score-partwise version="3.1"><work><work-title>{title}</work-title></work><part-list><score-part id="P1"><part-name>{name}</part-name></score-part></part-list><part id="P1">{"".join(o)}</part></score-partwise>'
L=[('Long March Of The Morning',150,'march'),('Tune For A Short Walk',8,'hymn'),('Ĩmwe Ya Mũthenya',16,'hymn'),('Running Semiquavers',24,'wide'),('Evening Hymn',32,'hymn'),('A Very Long Title That Goes On And On Until It Has To Be Made Smaller',48,'march'),('Parade Step',40,'march'),('Little Echo',12,'march')]
for i,(t,b,k) in enumerate(L): open(f'/tmp/pk/s{i}.musicxml','w').write(song(t,b,k,volta=i in(2,4,6),seed=i))
