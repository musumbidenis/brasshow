/* Notes, fingerings, MusicXML and playback order. No page code here, so it can also run on a server. */
(function (root) {
"use strict";
const SEMI={C:0,D:2,E:4,F:5,G:7,A:9,B:11}, LET='CDEFGAB', Q=24;
const INST={
  trumpet:{name:'Trumpet / cornet',kind:'valve',base:46,lo:52,hi:84,tr:-2,smp:'trumpet'},
  trombone:{name:'Slide trombone',kind:'slide',base:34,lo:40,hi:74,tr:-14,smp:'trombone'},
  valve:{name:'Valve trombone',kind:'valve',base:34,lo:40,hi:72,tr:-14,smp:'trombone'},
  tuba:{name:'Tuba',kind:'valve',base:22,lo:28,hi:62,tr:-26,smp:'tuba'}};

const len=n=>96/n.b*(2-Math.pow(.5,n.dots||0))*(n.t?2/3:1);
const barLen=b=>b.time[0]*96/b.time[1];
const noteLen=(b,n)=>n.full?barLen(b):len(n);
const barSum=b=>b.notes.reduce((t,n)=>t+noteLen(b,n),0);
function keyAlt(k){ const a={}; for(const l of LET)a[l]=0; for(const s of(k>0?'FCGDAEB'.slice(0,k):'BEADGCF'.slice(0,-k)))a[s]=k>0?1:-1; return a; }

/* work out the real pitch of every note from key, accidentals and ties */
function derive(song){ let tie=null; song.bars.forEach(b=>{ const st={},ka=keyAlt(b.key); for(const n of b.notes){ if(n.r){tie=null;n.held=0;continue;} const k=n.s+n.o; let a; n.held=0;
    if(tie&&tie.s===n.s&&tie.o===n.o&&(n.acc===undefined||n.acc===tie.a)){a=tie.a;n.held=1;} else if(n.acc!==undefined){a=n.acc;st[k]=a;} else a=k in st?st[k]:ka[n.s];
    n.a=a; n.m=12*(n.o+1)+SEMI[n.s]+a; tie=n.tie?n:null; } }); return song; }

/* bars whose beats do not add up; pick-up bars and bars split by a repeat are fine */
function check(song){ const B=song.bars,out=[]; B.forEach((b,i)=>{ b.bad=0; const s=barSum(b),L=barLen(b); if(Math.abs(s-L)<.01) { if(b.notes.some(n=>n.warn)) {b.bad=2;out.push(i);} return; }
    if(s<L){ if(i===0) return; if(i===B.length-1&&Math.abs(barSum(B[0])+s-L)<.01) return; const nx=B[i+1],pv=B[i-1]; if(nx&&(b.re||nx.rs)&&Math.abs(s+barSum(nx)-L)<.01) return; if(pv&&(pv.re||b.rs)&&Math.abs(s+barSum(pv)-L)<.01) return; if((b.re||i===B.length-1)&&barSum(B[0])<barLen(B[0])&&Math.abs(barSum(B[0])+s-L)<.01) return; }
    b.bad=1; out.push(i); }); return out; }
const beats=(b)=>{ const u=96/b.time[1], f=x=>{const w=Math.floor(x/u+.001),r=x/u-w;return (w||!r?w:'')+(Math.abs(r-.5)<.02?'½':Math.abs(r-.25)<.02?'¼':Math.abs(r-.75)<.02?'¾':r>.02?'+':'');}; return [f(barSum(b)),b.time[0]]; };

/* ---- fingerings, from the sounding pitch ---- */
const OPEN=[12,19,24,28,31,36,40,43,48], V=['0','2','1','12','23','13','123'];
function valves(m,base){ const n=m-base; if(n===0) return '0'; if(n<6||n>48) return null; for(const o of OPEN) if(o>=n) return V[o-n]||null; return null; }
const PART=[0,12,19,24,28,31,34,36,38,40,43];
function slides(m,base){ const r=[]; for(const p of PART){ const pos=base+p-m+1; if(pos<1||pos>7||(p===34&&pos<2)) continue; r.push(pos); } return r.sort((a,b)=>a-b); }

/* Fingering system. 'C': printed C = open (F = 1), the usual way Bb instruments read; it sounds a tone lower than printed.
   'con': concert pitch, concert Bb = open (concert F = open). Slide positions in bass clef are always concert. */
const system=set=>{ const k=INST[set.inst].kind; return (set.sys&&set.sys[k])||(k==='valve'?'C':'con'); };
/* settings -> how far the sound is from the printed note */
function shift(song,set){ const I=INST[set.inst]; const sy=system(set), tr=b=>sy!=='C'?0:b.clef==='G'?I.tr:I.kind==='valve'?-2:0; let oct=set.oct;
  if(oct==='auto'||oct===undefined){ let best=null; for(const o of [0,1,-1,2,-2]){ let c=0,n=0; for(const b of song.bars) for(const x of b.notes) if(!x.r){ n++; const m=x.m+tr(b)+12*o; if(m<I.lo||m>I.hi) c++; } const s=c+Math.abs(o)*Math.max(.5,n*.03); if(!best||s<best.s-1e-9) best={s,o}; } oct=best?best.o:0; }
  return {oct,tr}; }

/* put n.snd (sounding pitch) and n.fg (fingering) on every note */
function finger(song,set){ derive(song); spans(song); const I=INST[set.inst],{oct,tr}=shift(song,set); song.oct=oct; const run=[];
  song.bars.forEach(b=>b.notes.forEach(n=>{ if(n.r) return; n.snd=n.m+tr(b)+12*oct; n.fg=null; run.push(n); }));
  const own=n=>n.f&&n.f[I.kind];
  if(I.kind==='valve'){ const up=set.match8?12:0; let last=null; run.forEach(n=>{ if(n.held&&last){n.fg=last;} else { n.fg=own(n)||valves(n.snd+up,I.base)||(up?valves(n.snd,I.base):null)||null; } last=n.fg; }); }
  else { // slide: cheapest path through the possible positions, long notes prefer the usual one
    const sec=60/((song.tempo||100)*Q); let prev=null; const T=[]; const list=run.filter(n=>!n.held);
    list.forEach((n,i)=>{ const P=own(n)?[+own(n)]:slides(n.snd,I.base); const row=(P.length?P:[0]).map(p=>{ const alt=p&&p!==P[0]?(len(n)*sec<.22?1.1:3.2):0; let c=alt,from=-1; if(prev){ let best=1e9; prev.forEach((q,k)=>{ const mv=q.p&&p?Math.abs(q.p-p)*(len(list[i-1])*sec<.22?.9:.35):0; if(q.c+mv<best){best=q.c+mv;from=k;} }); c+=best; } return {p,c,from}; }); T.push(row); prev=row; });
    if(prev){ let k=prev.reduce((a,x,i)=>x.c<prev[a].c?i:a,0); for(let i=T.length-1;i>=0;i--){ const r=T[i][k]; list[i].fg=r.p?String(r.p):null; k=r.from; } }
    let last=null; run.forEach(n=>{ if(n.held) n.fg=last; last=n.fg; }); }
  return song; }
const choices=(n,inst)=>{ const I=INST[inst]; return I.kind==='slide'?['1','2','3','4','5','6','7']:V.slice(); };
/* groups of tied notes share one printed fingering */
function chains(song){ const out=[]; let c=null; song.bars.forEach((b,i)=>b.notes.forEach((n,j)=>{ if(n.r){c=null;return;} if(n.held&&c) c.push([i,j]); else out.push(c=[[i,j]]); })); return out; }
const label=(f,tight)=>f===null||f===undefined?'–':f.length>1&&!tight?f.split('').join('-'):f;

/* ---- playing order: repeats, endings, D.C., D.S., Fine and Coda ---- */
function order(song){ const B=song.bars,out=[],done=new Set(); let start=0,pass=1,inV=false,guard=0;
  for(let i=0;i<B.length&&guard++<4000;){ const b=B[i]; if(b.rs&&start!==i){start=i;pass=1;} if(inV&&!b.volta&&pass===2){start=i;pass=1;} inV=!!b.volta;
    if(b.volta&&b.volta!==pass){i++;continue;} out.push(i); if(b.re&&!done.has(i)){done.add(i);pass=2;i=start;inV=false;continue;}
    if(b.jump){ let j=0; if(b.jump==='DS') for(let q=i;q>=0;q--) if(B[q].segno){j=q;break;} let coda=-1; for(let q=B.length-1;q>0;q--) if(B[q].coda){coda=q;break;} const last=v=>{ let q=v; while(B[q]&&B[q].volta) q++; return !(B[q-1]&&B[q-1].volta>B[v].volta); }; let gone=false;
      for(;j<B.length&&guard++<4000;){ const c=B[j]; if(!gone&&c.volta&&!last(j)){j++;continue;} out.push(j); if(!gone&&c.fine&&b.al!=='coda') break; if(!gone&&coda>0&&b.al!=='fine'&&(c.tocoda||j===i)){ gone=true; j=coda; continue; } if(!gone&&j===i) break; j++; }
      break; }
    i++; } return out; }

/* ---- expression ---- */
const LEVEL={pppppp:-24,ppppp:-23,pppp:-22,ppp:-20,pp:-16,p:-12,mp:-8.5,mf:-5.5,f:-2.5,ff:0,fff:1.5,ffff:2,fffff:2,ffffff:2,pf:-4}, HIT={sf:5,fz:5,rf:4,rfz:4,sfz:6,sffz:7,sfp:6,sfpp:6,sfzp:6,fp:6};
const hasDyn=song=>song.bars.some(b=>b.notes.some(n=>n.dyn||n.hp));
/* which slurs and hairpins are still open when a note starts: used for drawing across lines */
function spans(song){ let sl=0,hp=''; for(const b of song.bars) for(const n of b.notes){ n.si=sl; if(n.hpe||n.hp||(n.dyn&&hp)) { n.hi=hp; hp=n.hp||''; } else n.hi=hp; n.ho=hp; sl=Math.max(0,sl-(n.se||0))+(n.ss||0); n.so=sl; } return song; }
/* volume, speed and note style along the timeline */
function express(song,T,on){ const E=T.ev,bar=k=>barLen(song.bars[E[k].i]); let cur=on&&hasDyn(song)?LEVEL.mf:0,name=''; const pts=[[0,cur]]; const add=(t,v)=>pts.push([t,v]); let hp=null;
  const step=(t,v)=>{ add(t,cur); cur=v; add(t,v); };
  if(on) for(let k=0;k<E.length;k++){ const e=E[k],n=e.n; if(hp&&k===hp.end){ cur=hp.to; add(e.t,cur); hp=null; }
    if(n.dyn){ if(hp){cur=hp.from+(hp.to-hp.from)*(e.t-hp.t)/Math.max(1,hp.t1-hp.t);hp=null;} if(HIT[n.dyn]){ e.hit=HIT[n.dyn]; if(/p$/.test(n.dyn)) step(e.t,n.dyn==='sfpp'?LEVEL.pp:LEVEL.p); } else step(e.t,LEVEL[n.dyn]); name=/^s?f+z?p+$/.test(n.dyn)?'p':HIT[n.dyn]?name:n.dyn; }
    if(n.hp){ if(hp){cur=hp.from+(hp.to-hp.from)*(e.t-hp.t)/Math.max(1,hp.t1-hp.t);} const max=e.t+(n.hpt?4:3)*bar(k); let z=k+1; while(z<E.length&&!E[z].n.hpe&&!E[z].n.dyn&&!E[z].n.hp&&(n.hpt||true)&&E[z].t<max) z++; const up=n.hp==='<'; let to=cur+(up?6:-6); for(let q=z;q<Math.min(E.length,z+2);q++) if(E[q].n.dyn&&LEVEL[E[q].n.dyn]!==undefined){ const v=LEVEL[E[q].n.dyn]; if(up?v>cur:v<cur) to=v; break; } to=Math.max(-20,Math.min(1.5,to)); add(e.t,cur); hp={t:e.t,t1:z<E.length?E[z].t:T.total,from:cur,to,end:z,up}; add(hp.t1,to); }
    e.dn=name; e.dg=hp?(hp.up?'getting louder':'getting softer'):''; }
  pts.sort((a,b)=>a[0]-b[0]); 
  T.level=t=>{ let a=0,b=pts.length-1; while(a<b){ const m=(a+b+1)>>1; if(pts[m][0]<=t+1e-6)a=m; else b=m-1; } const p=pts[a],q=pts[a+1]; return !q||q[0]-p[0]<1e-6?p[1]:p[1]+(q[1]-p[1])*Math.min(1,(t-p[0])/(q[0]-p[0])); };
  // speed: W turns ticks into even-tempo ticks
  let q=song.tempo||100,base=q,sp=1,rm=null; const w=[0]; E.forEach((e,k)=>{ const n=e.n; if(on){ if(rm&&e.t>=rm.t1-.01){ sp=rm.back?1:rm.to; rm=null; }
      if(typeof n.tmp==='number'){ q=n.tmp; sp=1; rm=null; } else if(n.tmp==='atempo'){ sp=1; rm=null; } else if(n.tmp==='rit'||n.tmp==='accel'){ const L=bar(k); let t1=e.t+2*L,nx=null; for(let z=k+1;z<E.length;z++) if(E[z].n.tmp){nx=E[z].t;break;} if(nx!==null&&nx<=e.t+8*L) t1=Math.min(nx,e.t+3*L); t1=Math.min(t1,T.total); rm={t:e.t,t1,from:sp,to:sp*(n.tmp==='rit'?.7:1.28),back:!(nx!==null&&nx<=e.t+8*L)&&t1<T.total-.01}; } }
    let s=rm?rm.from+(rm.to-rm.from)*Math.min(1,(e.t+e.d/2-rm.t)/Math.max(1,rm.t1-rm.t)):sp; let r=base/(q*s); if(on&&n.ferm) r*=1.9; e.rate=r; w.push(w[k]+e.d*r); });
  const at=(arr,v)=>{ let a=0,b=arr.length-1; while(a<b){ const m=(a+b+1)>>1; if(arr[m]<=v)a=m; else b=m-1; } return a; }; const ts=E.map(e=>e.t); ts.push(T.total);
  T.W=t=>{ const k=Math.min(E.length-1,at(ts,t)); return w[k]+(t-ts[k])*E[k].rate; }; T.T=v=>{ const k=Math.min(E.length-1,at(w,v)); return ts[k]+(v-w[k])/E[k].rate; };
  // style: length, joined to the next note, joined from the last one
  let open=0,style=''; if(on) for(const e of E){ const n=e.n; if(n.style) style=n.style; const was=open; open=Math.max(0,open-(n.se||0))+(n.ss||0); const h=e.head; if(!e.cont){ h.art=n.art||(style==='stacc'?'stac':''); h.leg=(was>0||style==='legato')&&!!h.after; } h.link=open>0||style==='legato'; h.br=n.breath; const nx=E[E.indexOf(e)+1]; if(nx) nx.head.after=!n.r&&!n.breath; }
  return T; }
function timeline(song,flat,follow=true){ const ev=[],bars=[]; let t=0; const seq=flat?song.bars.map((_,i)=>i):order(song); let prev=null;
  seq.forEach((i,k)=>{ const b=song.bars[i]; bars.push({t,i,L:barSum(b)}); b.notes.forEach((n,j)=>{ const d=noteLen(b,n); const e={t,d,i,j,n,k,m:n.r?null:n.snd}; if(n.held&&prev&&prev.n.tie&&prev.m===e.m){ prev.head.sd+=d; e.head=prev.head; e.cont=1; } else {e.head=e;e.sd=d;} ev.push(e); prev=n.r?null:e; t+=d; }); });
  return express(song,{ev,bars,total:t},follow); }

/* ---- MusicXML ---- */
async function unzip(buf){ const d=new DataView(buf),u=new Uint8Array(buf),files={}; let e=buf.byteLength-22; while(e>=0&&d.getUint32(e,true)!==0x06054b50)e--; if(e<0) throw Error('zip'); let p=d.getUint32(e+16,true); const n=d.getUint16(e+10,true);
  for(let i=0;i<n;i++){ const m=d.getUint16(p+10,true),cs=d.getUint32(p+20,true),nl=d.getUint16(p+28,true),xl=d.getUint16(p+30,true),cl=d.getUint16(p+32,true),o=d.getUint32(p+42,true); const name=new TextDecoder().decode(u.subarray(p+46,p+46+nl)); const s=o+30+d.getUint16(o+26,true)+d.getUint16(o+28,true); const raw=u.slice(s,s+cs);
    if(/\.(xml|musicxml)$/i.test(name)) files[name]=m===0?raw:new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()); p+=46+nl+xl+cl; } return files; }
const dec=u=>new TextDecoder(u[0]===0xff&&u[1]===0xfe?'utf-16le':u[0]===0xfe&&u[1]===0xff?'utf-16be':'utf-8').decode(u);
async function readXml(buf,part=0){ let u=new Uint8Array(buf),txt; if(u[0]===0x50&&u[1]===0x4b){ const f=await unzip(buf); const c=f['META-INF/container.xml']; const nm=c&&(dec(c).match(/full-path="([^"]+\.(?:xml|musicxml))"/i)||[])[1]; txt=dec(f[nm]||f[Object.keys(f).find(k=>!/META-INF/.test(k))]); } else txt=dec(u);
  const doc=new DOMParser().parseFromString(txt,'application/xml'); if(doc.querySelector('parsererror')||!doc.querySelector('score-partwise')) throw Error('This file is not a MusicXML score.');
  const T=(e,s)=>{const x=e&&e.querySelector(s);return x?x.textContent.trim():'';}; const parts=[...doc.querySelectorAll('score-partwise > part')], P=parts[Math.min(part,parts.length-1)];
  const names=[...doc.querySelectorAll('score-part')].map(p=>T(p,'part-name')||'Part'); const nm=names[part]||'';
  const codas=[]; const song={v:2,title:T(doc,'work-title')||T(doc,'movement-title')||(doc.querySelector('credit-words')||{}).textContent||'Untitled',tempo:null,bars:[],sys:[],pages:[],parts:parts.length,partNames:names,notes:[]};
  let pend={},segno=0,coda=0; const dynName=d=>{ const x=d&&d.firstElementChild; return x?(x.tagName==='other-dynamics'?x.textContent.trim():x.tagName):''; };
  let div=1,time=[4,4],key=0,clef='G',tieA=null,chrom=0,volta=0;
  for(const M of P.children){ if(M.tagName!=='measure') continue; const b={time,key,clef,notes:[]}; let voice=null; const st={}; if(volta) b.volta=volta;
    for(const e of M.children){ if(e.tagName==='attributes'){ const d=T(e,'divisions'); if(d) div=+d; const f=T(e,'fifths'); if(f!=='') key=+f; const q=e.querySelector('time'); if(q) time=[+T(q,'beats').split('+').reduce((a,x)=>a+ +x,0),+T(q,'beat-type')]; const c=e.querySelector('clef'); if(c){const s=T(c,'sign'),l=T(c,'line');clef=s==='F'?'F':s==='C'?(l==='3'?'C3':'C4'):'G';} const tr=e.querySelector('transpose'); if(tr) chrom=+T(tr,'chromatic')||0; if(!b.notes.length){b.time=time;b.key=key;b.clef=clef;} }
      else if(e.tagName==='barline'){ const r=e.querySelector('repeat'),v=e.querySelector('ending'); if(r){ if(r.getAttribute('direction')==='forward')b.rs=1; else b.re=1; } if(v){ if(v.getAttribute('type')==='start'){volta=parseInt(v.getAttribute('number'))||1;b.volta=volta;} else volta=0; } }
      else if(e.tagName==='direction'||e.tagName==='sound'){ const sf=T(e,'staff'); if(sf&&sf!=='1'&&e.querySelector('dynamics,wedge')) continue; const snd=e.tagName==='sound'?e:e.querySelector('sound'); let t=+((snd&&snd.getAttribute('tempo'))||0); if(!t&&T(e,'per-minute')){ t=parseFloat(T(e,'per-minute'))*({half:2,eighth:.5,whole:4}[T(e,'beat-unit')]||1)*(e.querySelector('beat-unit-dot')?1.5:1); } if(t){ if(!song.tempo&&!song.bars.length&&!b.notes.length) song.tempo=Math.round(t); else if(Math.round(t)!==(b.lastT||0)) pend.tmp=Math.round(t); }
        const d=dynName(e.querySelector('dynamics')); if(d) pend.dyn=d; for(const w of e.querySelectorAll('wedge')){ const y=w.getAttribute('type'); if(y==='stop') pend.hpe=1; else if(y!=='continue') pend.hp=y==='crescendo'?'<':'>'; }
        if(e.querySelector('segno')) b.segno=1; if(e.querySelector('coda')){ codas.push(song.bars.length+(b.notes.length?1:0)); }
        for(const x of e.querySelectorAll('words')){ const w=x.textContent; if(/\bD\.? ?[CS]\.?|da capo|dal segno/i.test(w)){ b.jump=/D\.? ?S|dal segno/i.test(w)?'DS':'DC'; b.al=/al fine/i.test(w)?'fine':/coda/i.test(w)?'coda':null; } else if(/to coda/i.test(w)) b.tocoda=1; else if(/^\s*fine/i.test(w)) b.fine=1; else if(/^\s*coda/i.test(w)) b.coda=1; else if(/\bdecresc|\bdim/i.test(w)){pend.hp='>';pend.hpt=1;} else if(/\bcresc/i.test(w)){pend.hp='<';pend.hpt=1;} else if(/\brit|\brall/i.test(w)) pend.tmp='rit'; else if(/\baccel/i.test(w)) pend.tmp='accel'; else if(/a tempo/i.test(w)) pend.tmp='atempo'; else if(/\blegato/i.test(w)) pend.style='legato'; else if(/\bstacc/i.test(w)) pend.style='stacc'; } }
      else if(e.tagName==='note'){ if(e.querySelector('grace')) continue; const v=T(e,'voice')||'1',sf=T(e,'staff'); if(voice===null) voice=v; if(v!==voice||(sf&&sf!=='1')) continue;
        const chord=!!e.querySelector('chord'), dur=+T(e,'duration')/div*Q; const ty={whole:1,half:2,quarter:4,eighth:8,'16th':16,'32nd':32}[T(e,'type')]; const n={dots:e.querySelectorAll('dot').length};
        const rest=e.querySelector('rest'); if(ty) n.b=ty; else { n.b=1; let r=96; while(r>dur+.01&&n.b<32){n.b*=2;r/=2;} if(Math.abs(dur-r*1.5)<.01)n.dots=1; }
        if(rest&&(rest.getAttribute('measure')==='yes'||!ty&&Math.abs(dur-barLen(b))<.01)){n.r=1;n.full=1;n.b=1;n.dots=0;} else if(rest) n.r=1;
        if(e.querySelector('time-modification')&&T(e,'actual-notes')==='3') n.t=1; if(!n.r){ n.s=T(e,'step');n.o=+T(e,'octave');n.al=Math.round(+T(e,'alter')||0); if([...e.children].some(x=>x.tagName==='tie'&&x.getAttribute('type')==='start')) n.tie=1; }
        if(!chord){ Object.assign(n,pend); pend={}; } const q=(x)=>e.querySelector('notations '+x); if(!n.r&&!chord){ if(q('strong-accent'))n.art='marc'; else if(q('accent'))n.art='acc'; else if(q('detached-legato')||(q('tenuto')&&q('staccato')))n.art='port'; else if(q('tenuto'))n.art='ten'; else if(q('staccato')||q('staccatissimo'))n.art='stac'; if(q('breath-mark')||q('caesura'))n.breath=1; const c=y=>[...e.querySelectorAll('notations slur')].filter(x=>x.getAttribute('type')===y).length; if(c('start'))n.ss=c('start'); if(c('stop'))n.se=c('stop'); const nd=dynName(q('dynamics')); if(nd)n.dyn=nd; } if(q('fermata'))n.ferm=1;
        if(chord){ const l=b.notes[b.notes.length-1]; if(l&&!l.r&&!n.r&&n.o*12+SEMI[n.s]+n.al>l.o*12+SEMI[l.s]+l.al){ l.s=n.s;l.o=n.o;l.al=n.al;if(n.tie)l.tie=1; } continue; } b.notes.push(n); } }
    if(!b.notes.length) b.notes.push({r:1,full:1,b:1,dots:0}); song.bars.push(b); }
  if(Object.keys(pend).length&&song.bars.length&&pend.hpe){ const l=song.bars[song.bars.length-1].notes; l[l.length-1].hpe=1; }
  if(codas.length){ const z=codas[codas.length-1]; if(!song.bars.some(b=>b.coda)&&(codas.length>1||song.bars.some(b=>b.tocoda))&&song.bars[z]) song.bars[z].coda=1; if(!song.bars.some(b=>b.tocoda)&&codas.length>1&&codas[0]>0) song.bars[codas[0]-1].tocoda=1; }
  // absolute alterations -> accidentals
  let tie=null; for(const b of song.bars){ const st={},ka=keyAlt(b.key); for(const n of b.notes){ if(n.r){tie=null;continue;} const k=n.s+n.o; if(!(tie&&tie.s===n.s&&tie.o===n.o&&tie.a===n.al)){ const cur=k in st?st[k]:ka[n.s]; if(cur!==n.al){n.acc=n.al;st[k]=n.al;} } tie=n.tie?{s:n.s,o:n.o,a:n.al}:null; delete n.al; } }
  const t=nm+' '+song.title; song.inst=/valve/i.test(t)&&/tromb/i.test(t)?'valve':/tromb/i.test(t)?'trombone':/tuba|sousa|bass/i.test(t)?'tuba':/trump|cornet|flugel/i.test(t)?'trumpet':null; song.transposed=chrom%12!==0; return song; }

/* ---- built-in tune ---- */
function demo(){ const k=-3,P=s=>s.split('|').map(b=>({time:[4,4],key:k,clef:'F',notes:b.trim().split(' ').map(w=>{const[p,d]=w.split('/'),n={b:parseInt(d),dots:d.includes('.')?1:0};if(p==='r')n.r=1;else{n.s=p[0];n.o=+p[1];}return n;})}));
  return {title:'Jingle Bells',tempo:110,inst:'trombone',sys:[],pages:[],parts:1,notes:[],demo:1,bars:P('G3/4 G3/4 G3/2|G3/4 G3/4 G3/2|G3/4 B3/4 E3/4. F3/8|G3/2 r/2|A3/4 A3/4 A3/4. A3/8|A3/4 G3/4 G3/4 G3/8 G3/8|G3/4 F3/4 F3/4 G3/4|F3/2 B3/2|G3/4 G3/4 G3/2|G3/4 G3/4 G3/2|G3/4 B3/4 E3/4. F3/8|G3/2 r/2|A3/4 A3/4 A3/4. A3/8|A3/4 G3/4 G3/4 G3/8 G3/8|B3/4 B3/4 A3/4 F3/4|E3/2 r/2')}; }
const nameOf=n=>n.s+({1:'♯','-1':'♭',2:'𝄪','-2':'♭♭'}[n.a]||'');
root.Music={LEVEL,HIT,system,INST,LET,Q,len,barLen,noteLen,barSum,derive,check,beats,valves,slides,finger,choices,chains,label,order,timeline,readXml,demo,nameOf,keyAlt};
})(typeof window!=='undefined'?window:globalThis);
