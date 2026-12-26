/* The page: opening files, checking and correcting notes, playing, saving. */
{
"use strict";
const $=id=>document.getElementById(id), esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';'), INST=Music.INST;
Reader.setTemplates(SYMBOLS);
const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/', PDFLIB='https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
const scripts={}; const need=u=>scripts[u]||(scripts[u]=new Promise((y,n)=>{const s=document.createElement('script');s.src=u;s.onload=y;s.onerror=()=>{delete scripts[u];n(Error('net'));};document.head.append(s);}));
const pdfjs=async()=>{ await need(PDFJS+'pdf.min.js'); await need(PDFJS+'pdf.worker.min.js'); return window.pdfjsLib; };

/* ---- saved scores (this device only) ---- */
const DB={open(){ return this.p||(this.p=new Promise(y=>{ try{ const r=indexedDB.open('brass-playalong',1); r.onupgradeneeded=()=>r.result.createObjectStore('songs',{keyPath:'id'}); r.onsuccess=()=>y(r.result); r.onerror=()=>y(null); }catch(e){y(null);} })); },
  async run(m,f){ const d=await this.open(); if(!d) return null; return new Promise(y=>{ try{ const r=f(d.transaction('songs',m).objectStore('songs')); r.onsuccess=()=>y(r.result); r.onerror=()=>y(null); }catch(e){y(null);} }); },
  all(){return this.run('readonly',s=>s.getAll());},get(id){return this.run('readonly',s=>s.get(id));},put(o){return this.run('readwrite',s=>s.put(o));},del(id){return this.run('readwrite',s=>s.delete(id));} };
const mem={get(k){try{return localStorage.getItem('bpa-'+k);}catch(e){return null;}},set(k,v){try{localStorage.setItem('bpa-'+k,v);}catch(e){}}};

let rec=null,song=null,set=null,TL=null,horn=null,view='play',sel=null,undo=[],bad=[],doc=null,docFor=null,lay=null,saveT=0,shown=null;
/* a part that just says Trombone goes to the kind of trombone used last; valve trombone to begin with */
const pickInst=k=>k==='anytrombone'?(mem.get('tbn')||'valve'):INST[k]?k:null;
const defaults=s=>({inst:pickInst(s.inst)||(s.demo?'trombone':mem.get('inst'))||'trumpet',src:'auto',read:'auto',oct:'auto',pct:100});
const toast=(t,ms=4200)=>{ $('toast').textContent=t; $('toast').hidden=false; clearTimeout(toast.t); toast.t=setTimeout(()=>$('toast').hidden=true,ms); };
function persist(){ clearTimeout(saveT); saveT=setTimeout(()=>{ rec.set=set; rec.song=song; rec.title=song.title; DB.put(rec); mem.set('last',rec.id); },250); }

function use(r,go){ stop(); rec=r; song=r.song; set=r.set||(r.set=defaults(song)); undo=[]; sel=null; doc=null; docFor=null; if(!song.tempo) song.tempo=100; tick=0; loop.on=false; loop.a=0; loop.b=Math.min(3,song.bars.length-1); refresh(true); persist(); show(go||'play'); }
/* recompute everything that depends on the notes or the setup */
function refresh(all){ if(!INST[set.inst]) set.inst='trumpet'; Music.finger(song,set); shown=Music.view(song,set); bad=Music.check(song); TL=Music.timeline(song,loop.on,!set.plain); $('badN').hidden=!bad.length; $('badN').textContent=bad.length;
  if(all){ horn=Instrument.mount($('horn'),set.inst); $('title').textContent=song.title||'Untitled'; const sl=[]; song.bars.forEach((b,i)=>sl.push(`<option value="${i}">${i+1}</option>`)); $('loopA').innerHTML=$('loopB').innerHTML=sl.join(''); $('loopA').value=loop.a; $('loopB').value=loop.b; $('tempo').value=set.pct; if(audioReady) Sound.load(INST[set.inst].smp); }
  sub(); tempoText(); lay=null; if(tick>TL.total) tick=0; if(view==='play') paint(true); else drawCheck(); }
const sub=()=>{ const o=song.oct||0,w=['','an octave','two octaves','three octaves'][Math.abs(o)]; $('sub').textContent=[song.name&&!song.demo?song.name:'',INST[set.inst].short,song.demo?'example tune':'',o?`sounding ${w} ${o>0?'higher':'lower'} than written`:''].filter(Boolean).join(' · '); $('sysBtn').innerHTML='<b>'+esc(Music.describe(song,set))+'</b> · change'; };
$('sysBtn').onclick=()=>$('setupBtn').click();
const tempoText=()=>{ $('tempoOut').textContent=`${Math.round(song.tempo*set.pct/100)} bpm · ${set.pct}%`; };
function show(v){ view=v; $('play').hidden=v!=='play'; $('check').hidden=v!=='check'; $('tabPlay').setAttribute('aria-selected',v==='play'); $('tabCheck').setAttribute('aria-selected',v==='check'); if(v==='check'){stop();sel=null;$('ed').hidden=true;drawCheck();} else {lay=null;paint(true);} }

/* ---- play view ---- */
function layout(){ const w=Math.min(1180,$('lines').clientWidth||340), tall=innerHeight; const s=Math.max(tall<620?6.4:7.6,Math.min(tall<860?10:13,w/48)); const L=Engrave.pack(shown,w/s,0,song.bars.length,w<520?2:4); const at={}; L.forEach((l,k)=>l.forEach(i=>at[i]=k)); return lay={w,s,L,at,cache:{}}; }
const lineOf=k=>lay.cache[k]||(lay.cache[k]=Engrave.line(shown,lay.L[k],lay.w,lay.s,{last:k===lay.L.length-1}));
let shownKey='',curKey='';
const evAt=t=>{ const E=TL.ev; let a=0,b=E.length-1; while(a<b){ const m=(a+b+1)>>1; if(E[m].t<=t+.02)a=m; else b=m-1; } return a; };
function paint(force){ if(!song||view!=='play') return; if(!lay) {layout();force=true;} const k=evAt(tick),e=TL.ev[k]; if(!e) return; const ln=lay.at[e.i];
  let nx=null; for(let q=k;q<TL.ev.length;q++) if(lay.at[TL.ev[q].i]!==ln){nx=lay.at[TL.ev[q].i];break;} if(nx===null&&loop.on) { const f=lay.at[loop.a]; if(f!==ln) nx=f; }
  const key=ln+'/'+nx; if(force||key!==shownKey){ shownKey=key; curKey=''; const box=(n,cur)=>{ const L=lineOf(n); let x=''; if(loop.on) lay.L[n].forEach(i=>{ if(i>=loop.a&&i<=loop.b){const b=L.boxes[i];x+=`<rect class="lp" x="${b.x0}" y="${b.y0}" width="${b.x1-b.x0}" height="${b.y1-b.y0}"/>`;} }); return `<div data-l="${n}">${Engrave.svg(L,x+(cur?'<rect class="cur" rx="5" width="0" height="0"/>':''))}</div>`; }; $('lines').innerHTML=box(ln,true)+(nx!==null?box(nx):lay.L.length>1?`<div style="visibility:hidden">${Engrave.svg(lineOf(Math.max(0,ln-1)))}</div>`:''); }
  const ck=e.i+':'+e.j+':'+k; if(ck!==curKey){ curKey=ck; const L=lineOf(ln),h=L.hits.find(h=>h.i===e.i&&h.j===e.j),g=L.at[e.i+':'+e.j],r=$('lines').querySelector('.cur'); if(h&&r){ const w=lay.s*2.7; r.setAttribute('x',h.cx-w/2); r.setAttribute('width',w); const t=Math.min(L.top-lay.s*.8,g.y!==undefined?Math.min(g.y,g.tip??g.y)-lay.s:1e9); r.setAttribute('y',t); r.setAttribute('height',L.fy+lay.s*.55-t); }
    const n=e.n; $('nn').textContent=n.r?'':Music.nameOf(shown.bars[e.i].notes[e.j]); $('nf').textContent=n.r?'Rest':n.fg===null?'Out of range':INST[set.inst].kind==='slide'?'Position '+n.fg:n.fg==='0'?'Open':(n.fg.length>1?'Valves ':'Valve ')+Music.label(n.fg); if(!n.r&&!set.plain&&(e.dn||e.dg)) $('nf').textContent+=' · '+(e.dn&&e.dg?e.dn+', '+e.dg:e.dn||e.dg); }
  // the slide sets off just before the note, as a player's would
  const look=playing?tick+.07/spt():tick; const f=TL.ev[evAt(look)]; if(f&&!f.n.r) horn.set(f.n.fg); else if(INST[set.inst].kind==='valve') horn.set(''); }

/* ---- playing ---- */
let tick=0,playing=false,audioReady=false,T0=0,c0=0,ptr=0,off=0,ck=0,ckOff=0,clicks=[],timer=0,raf=0; const loop={on:false,a:0,b:3};
const spt=()=>60/(song.tempo*set.pct/100*Music.Q);
const range=()=>{ if(!loop.on) return [0,TL.total]; const a=TL.bars[loop.a],b=TL.bars[loop.b]; return [a.t,b.t+b.L]; };
const wrapW=w=>{ const [a,b]=range(),A=TL.W(a),Z=TL.W(b); return TL.T(loop.on&&w>=Z?A+(w-A)%(Z-A):w); };
const tempoAt=t=>{ let q=song.tempo; if(!set.plain) for(const e of TL.ev){ if(e.t>t+.02) break; if(typeof e.n.tmp==='number') q=e.n.tmp; } return q; };
const beatOf=b=>b.time[1]===8&&b.time[0]%3===0?36:96/b.time[1];
async function start(){ if(!song) return; try{ await Sound.resume(); }catch(e){} audioReady=true; $('go').disabled=true; const lt=setTimeout(()=>toast('Loading the brass sounds…'),500); await Promise.race([Sound.load(INST[set.inst].smp),new Promise(r=>setTimeout(r,9000))]); clearTimeout(lt); $('toast').hidden=true; $('go').disabled=false;
  const [a,b]=range(); if(tick>=b-.01||tick<a) tick=a; clicks=[]; TL.bars.forEach(x=>{ const B=song.bars[x.i],u=beatOf(B),full=Music.barLen(B),sh=x.L<full-.01&&x.i===0?full-x.L:0; for(let q=0;q<full-.01;q+=u) if(q>=sh-.01&&q-sh<x.L-.01) clicks.push({t:x.t+q-sh,s:q===0}); });
  let lead=.12; if($('count').getAttribute('aria-pressed')==='true'){ const B=song.bars[TL.ev[evAt(tick)].i],u=beatOf(B)*spt()*song.tempo/tempoAt(tick),n=Math.max(2,Math.round(Music.barLen(B)/beatOf(B))); const t=Sound.now()+.12; for(let q=0;q<n;q++) Sound.click(t+q*u,q===0); lead+=n*u; }
  begin(lead); }
function begin(lead){ T0=tick; c0=Sound.now()+lead; off=ckOff=0; ptr=TL.ev.findIndex(e=>e.t>=tick-.02); if(ptr<0) ptr=TL.ev.length; ck=clicks.findIndex(c=>c.t>=tick-.02); if(ck<0) ck=clicks.length; playing=true; first=true; icon(); clearInterval(timer); timer=setInterval(feed,80); feed(); cancelAnimationFrame(raf); raf=requestAnimationFrame(frame); }
let first=false;
function feed(){ if(!playing) return; const k=spt(),W=TL.W,W0=W(T0),lim=W0+(Sound.now()+.45-c0)/k,[a,b]=range(),loopW=W(b)-W(a),set1=INST[set.inst].smp,mute=$('mute').getAttribute('aria-pressed')==='true',met=$('metro').getAttribute('aria-pressed')==='true';
  for(let guard=0;guard<400;guard++){ let e=TL.ev[ptr]; if(!e||e.t>=b-.01){ if(!loop.on) break; ptr=TL.ev.findIndex(x=>x.t>=a-.01); off+=loopW; first=true; e=TL.ev[ptr]; } if(W(e.t)+off>lim) break; if(e.m!==null&&(!e.cont||first)&&!mute){ const d=Math.min(e.cont?e.head.sd-(e.t-e.head.t):e.sd,b-e.t); voice(set1,e,d,c0+(W(e.t)+off-W0)*k,k); } first=false; ptr++; }
  for(let guard=0;guard<400;guard++){ let c=clicks[ck]; if(!c||c.t>=b-.01){ if(!loop.on||!clicks.length) break; ck=clicks.findIndex(x=>x.t>=a-.01); ckOff+=loopW; c=clicks[ck]; } if(W(c.t)+ckOff>lim) break; if(met) Sound.click(Math.max(Sound.now(),c0+(W(c.t)+ckOff-W0)*k),c.s); ck++; } }
/* one sounding note, with its volume shape and style */
const SHORT={stac:.5,marc:.8,port:.8,acc:.93};
function voice(smp,e,d,at,k){ const n0=e.n; if(!set.plain&&!e.cont&&(n0.gr||n0.trill)&&!n0.r){ const lvl=TL.level(e.t+1e-4), sec=(TL.W(e.t+d)-TL.W(e.t))*k, off=n0.snd-n0.m; let used=0; const ka=Music.keyAlt(song.bars[e.i].key), S7={C:0,D:2,E:4,F:5,G:7,A:9,B:11};
    if(n0.gr){ const g=Math.min(.09,sec*.3/n0.gr.length); n0.gr.forEach((q,i)=>Sound.play(smp,12*(q.o+1)+S7[q.s]+(q.acc??ka[q.s])+off,Math.max(Sound.now(),at+i*g),g,{lv:[[0,lvl-1]],leg:i>0,link:true})); used=g*n0.gr.length; }
    if(n0.trill&&sec-used>.3){ const L='CDEFGAB',x=L.indexOf(n0.s)+1,us=L[x%7],up=12*(n0.o+(x>6?1:0)+1)+S7[us]+ka[us]+off; const N=Math.max(4,Math.round((sec-used)/.085)&~1),g=(sec-used)/N; for(let i=0;i<N;i++) Sound.play(smp,i%2?up:e.m,Math.max(Sound.now(),at+used+i*g),g,{lv:[[0,TL.level(e.t+d*i/N+1e-4)]],leg:i>0||used>0,link:i<N-1}); return; }
    if(used){ const w1=TL.T(TL.W(e.t)+used/k); d-=w1-e.t; at+=used; e=Object.assign({},e,{t:w1,n:Object.assign({},n0,{gr:null})}); e.head=e; e.leg=true; e.art=e.art||''; e.after=true; } }
  const W=TL.W,w0=W(e.t),full=(W(e.t+d)-w0)*k,h=e.head||e; const len=h.br?full*.72:h.link&&!(h.art==='stac'||h.art==='port')?full:Math.max(Math.min(full,.09),full*(SHORT[h.art]||1)); const lv=[[0,TL.level(e.t+1e-4)]],N=d>24?6:2; for(let i=1;i<=N;i++) lv.push([full*i/N,TL.level(e.t+d*i/N-1e-4)]); const hit=(e.hit||0)+({acc:3.5,marc:5}[h.art]||0); Sound.play(smp,e.m,Math.max(Sound.now(),at),len,{lv,hit,leg:h.leg&&!e.cont,link:h.link&&len>=full-.001}); }
function frame(){ if(!playing) return; const w=TL.W(T0)+Math.max(0,Sound.now()-Sound.lag()-c0)/spt(); if(!loop.on&&w>=TL.W(TL.total)){ stop(); tick=0; paint(); return; } tick=wrapW(w); paint(); raf=requestAnimationFrame(frame); }
function stop(){ if(!playing) return; playing=false; clearInterval(timer); cancelAnimationFrame(raf); Sound.silence(); icon(); }
function rejoin(f){ const was=playing; if(was) stop(); f(); if(was){ rebuildClicks(); begin(.06); } else paint(true); }
function rebuildClicks(){ clicks=[]; TL.bars.forEach(x=>{ const B=song.bars[x.i],u=beatOf(B); for(let q=0;q<x.L-.01;q+=u) clicks.push({t:x.t+q,s:q===0}); }); }
function icon(){ $('go').innerHTML=playing?'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M5 3h5v18H5zM14 3h5v18h-5z"/></svg>':'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 3l15 9-15 9z"/></svg>'; $('go').setAttribute('aria-label',playing?'Pause':'Play'); }
$('go').onclick=()=>playing?stop():start();
$('restart').onclick=()=>rejoin(()=>{tick=range()[0];});
const toggle=(id,f)=>$(id).onclick=()=>{ const v=$(id).getAttribute('aria-pressed')!=='true'; $(id).setAttribute('aria-pressed',v); f&&f(v); };
toggle('metro');toggle('count');toggle('mute',v=>{ if(v&&playing) rejoin(()=>{}); });
const setLoop=v=>rejoin(()=>{ const bar=TL.ev[evAt(tick)].i; loop.on=v; $('loop').setAttribute('aria-pressed',v); $('loopRow').hidden=!v; TL=Music.timeline(song,v,!set.plain); lay=null; if(v&&(bar<loop.a||bar>loop.b)) tick=range()[0]; else tick=(TL.bars.find(b=>b.i===bar)||TL.bars[0]).t; });
$('loop').onclick=()=>{ if(!loop.on){ const i=TL.ev[evAt(tick)].i; loop.a=i; loop.b=Math.min(song.bars.length-1,i+3); $('loopA').value=loop.a; $('loopB').value=loop.b; } setLoop(!loop.on); };
$('loopA').onchange=()=>{loop.a=+$('loopA').value;if(loop.b<loop.a){loop.b=loop.a;$('loopB').value=loop.b;}setLoop(true);};
$('loopB').onchange=()=>{loop.b=+$('loopB').value;if(loop.a>loop.b){loop.a=loop.b;$('loopA').value=loop.a;}setLoop(true);};
$('tempo').oninput=()=>{ rejoin(()=>{ set.pct=+$('tempo').value; tempoText(); }); persist(); };
const hitAt=(ev,box,L)=>{ const r=box.querySelector('svg').getBoundingClientRect(),x=(ev.clientX-r.left)*L.w/r.width; return L.hits.find(h=>x>=h.x0&&x<h.x1)||L.hits.reduce((a,h)=>Math.abs(h.cx-x)<Math.abs(a.cx-x)?h:a); };
$('lines').onclick=ev=>{ const d=ev.target.closest('[data-l]'); if(!d) return; const h=hitAt(ev,d,lineOf(+d.dataset.l)); const from=evAt(tick); const c=TL.ev.filter(e=>e.i===h.i&&e.j===h.j); if(!c.length) return; const e=c.reduce((a,q)=>Math.abs(q.t-TL.ev[from].t)<Math.abs(a.t-TL.ev[from].t)?q:a); if(loop.on&&(e.i<loop.a||e.i>loop.b)) return; rejoin(()=>{tick=e.t;}); };
document.addEventListener('keydown',e=>{ if(/INPUT|SELECT|BUTTON/.test(e.target.tagName)||document.querySelector('dialog[open]')||e.ctrlKey||e.metaKey) return; if(view==='play'){ if(e.code==='Space'){e.preventDefault();$('go').click();} if(e.key==='Home'){$('restart').click();} } else if(sel){ const k={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'prev',ArrowRight:'next',Delete:'del'}[e.key]; if(k){e.preventDefault();act(k);} } });

/* ---- check view ---- */
let groups=[],groups0=null;
function drawCheck(){ const nM=song.bars.reduce((t,b)=>t+(b.jump?1:0)+(b.segno?1:0)+(b.coda?1:0)+(b.fine?1:0)+(b.tocoda?1:0)+b.notes.reduce((u,n)=>u+['dyn','hp','art','ferm','ss','tmp','breath'].filter(k=>n[k]).length,0),0), nN=song.bars.reduce((t,b)=>t+b.notes.filter(n=>!n.r).length,0), fg=song.bars.reduce((t,b)=>t+b.notes.filter(n=>!n.r&&n.fg===null).length,0);
  $('sumT').textContent=`${nN} notes${nM?` and ${nM} markings`:''} in ${song.bars.length} bars. `+(bad.length?`${bad.length===1?'One bar needs':bad.length+' bars need'} a look, marked in red. `:song.pages.length?'Every bar adds up. Compare with the printed line, and tap any note to change it. ':'Tap any note to change it. ')+(fg?`${fg} ${fg===1?'note is':'notes are'} outside this instrument's range.`:'');
  $('nextBad').hidden=!bad.length; $('undo').hidden=!undo.length;
  const H=[]; if(song.notes.includes('hidden')) H.push('Some lines of this score have no names beside them, so bars where this part rests may be missing. Compare the bar count.'); if(rec.pdf&&song.v!==3) H.push('This score was opened with an older version of the note reader. <button data-h="again">Read it again</button> Any corrections you made to it will be lost.'); $('hint').innerHTML=H.join('<br>'); $('hint').hidden=!H.length;
  groups=[]; if(song.sys.length){ const m={}; song.bars.forEach((b,i)=>{ (m[b.sys]||(groups.push(m[b.sys]={sys:song.sys.find(s=>s.id===b.sys),bars:[]}),m[b.sys])).bars.push(i); }); } else groups=[{bars:song.bars.map((_,i)=>i)}];
  const og=groups0, keep=og&&og.id===rec.id&&og.g.length===groups.length&&og.g.every((g,k)=>g.bars.length===groups[k].bars.length); if(keep) groups.forEach((g,k)=>{g.rows=og.g[k].rows;g.w=og.g[k].w;}); groups0={id:rec.id,g:groups};
  if(!keep) $('systems').innerHTML=groups.map((g,k)=>`<div class="sys" data-g="${k}"></div>`).join('');
  groups.forEach((g,k)=>drawGroup(k)); if(!keep) crops(); }
function drawGroup(k){ const g=groups[k],el=$('systems').children[k]; if(!el) return; const w=Math.min(1000,$('scroll').clientWidth-32),s=Math.max(7.2,Math.min(9.5,w/62)); const a=g.bars[0],z=g.bars[g.bars.length-1]+1; if(!g.rows||g.w!==w){ g.rows=Engrave.pack(song,w/s,a,z,w<520?2:4); el.innerHTML=g.rows.map((_,q)=>`<div data-q="${q}">${g.sys&&rec.pdf?`${q?'':'<small>Printed, with the notes read from it underneath</small>'}<canvas></canvas>`:''}<div class="eng"></div></div>`).join(''); if(g.w&&g.w!==w) queue=queue.then(()=>crop(k,rec.id)).catch(()=>{}); g.w=w; } g.L=g.rows.map((ix,q)=>Engrave.line(song,ix,w,s,{last:q===g.rows.length-1}));
  el.querySelectorAll('.eng').forEach((E,q)=>{ const L=g.L[q]; const ix=Object.keys(L.boxes).map(Number); let x='',why=''; ix.forEach(i=>{ const b=L.boxes[i],B=song.bars[i],r=c=>`<rect class="${c}" x="${b.x0}" y="${b.y0}" width="${b.x1-b.x0}" height="${b.y1-b.y0}" rx="4"/>`; if(B.bad) {x+=r('bad'); const bt=Music.beats(B); why+=`<p class="why">Bar ${i+1}: ${B.bad===1?`${bt[0]} beats found, ${bt[1]} expected`:'a note length is uncertain'}</p>`;} if(sel&&sel.i===i) x+=r('bsel'); });
    if(sel){ const t=L.at[sel.i+':'+sel.j]; if(t) x+=`<rect class="sel" x="${t.cx-s*1.4}" y="${(t.y??(L.top+2*s))-s*1.3}" width="${s*2.8}" height="${s*2.6}" rx="5"/>`; } E.innerHTML=Engrave.svg(L,x)+why; }); }
async function openDoc(){ if(docFor===rec.id&&doc) return doc; const lib=await pdfjs(); doc=await lib.getDocument({data:new Uint8Array(rec.pdf.slice(0)),disableFontFace:true,isEvalSupported:false,verbosity:0}).promise; docFor=rec.id; return doc; }
let io=null,queue=Promise.resolve();
function crops(){ if(io) io.disconnect(); if(!rec.pdf||!song.sys.length) return; const id=rec.id; io=new IntersectionObserver(es=>es.forEach(e=>{ if(!e.isIntersecting) return; io.unobserve(e.target); queue=queue.then(()=>crop(+e.target.dataset.g,id)).catch(()=>{}); }),{root:$('scroll'),rootMargin:'400px'}); [...$('systems').children].forEach(c=>io.observe(c)); }
async function crop(k,id){ if(rec.id!==id) return; const g=groups[k],y=g.sys,ys=g.bars.flatMap(i=>song.bars[i].notes.flatMap(n=>n.y===undefined?[]:[n.y,n.sy0??n.y,n.sy1??n.y])),mk=(...k)=>g.bars.some(i=>k.some(q=>song.bars[i][q])||song.bars[i].notes.some(n=>k.some(q=>n[q]))),t=Math.min(y.top-y.S,...ys)-y.S*(mk('tmp','ferm','segno','coda','jump','fine','tocoda','volta','ss','se')?4.8:2.6),h=Math.max(y.bot+y.S,...ys)+y.S*(mk('dyn','hp','hpe')?5:2.4)-t; const d=await openDoc(),p=await d.getPage(y.page+1); const C=[...$('systems').children[k].querySelectorAll('canvas')]; for(let q=0;q<C.length;q++){ const c=C[q],R=g.rows[q],x0=q?song.bars[R[0]].x0-y.S*.6:Math.max(0,y.x0-y.S*2),x1=Math.min(y.x1+y.S,song.bars[R[R.length-1]].x1+y.S*.6); const sc=Math.min(2.4,(c.clientWidth||340)*Math.min(3,devicePixelRatio||1)/(x1-x0)); c.width=(x1-x0)*sc; c.height=h*sc; const cx=c.getContext('2d'); cx.fillStyle='#fff'; cx.fillRect(0,0,c.width,c.height); await p.render({canvasContext:cx,viewport:p.getViewport({scale:sc,offsetX:-x0*sc,offsetY:-t*sc})}).promise; } }
$('systems').onclick=ev=>{ const q=ev.target.closest('[data-q]'); if(!q) return; const k=+q.closest('[data-g]').dataset.g,h=hitAt(ev,q,groups[k].L[+q.dataset.q]); pick({i:h.i,j:h.j}); };
const groupOf=i=>groups.findIndex(g=>g.bars.includes(i));
function pick(s,scroll){ const old=sel; sel=s; if(old) drawGroup(groupOf(old.i)); if(s) drawGroup(groupOf(s.i)); editor(); if(s) reveal(); }
function reveal(){ const r=$('systems').querySelector('.sel'); if(r) r.closest('[data-q]').scrollIntoView({block:'nearest'}); }
let badAt=-1; $('nextBad').onclick=()=>{ const n=bad.find(i=>i>badAt)??bad[0]; badAt=n; pick({i:n,j:0},true); };
$('toPlay').onclick=()=>show('play');
$('hint').onclick=async e=>{ if(e.target.dataset.h!=='again') return; toast('Reading the score again…',60000); try{ const s=await readPdf(rec.pdf,rec.part); s.title=song.title; if(!s.tempo) s.tempo=song.tempo; rec.song=s; $('toast').hidden=true; groups0=null; use(rec,'check'); }catch(x){ toast('The score could not be read again. Check your connection.'); } };
const LEN=[[1,'Whole'],[2,'Half'],[4,'Quarter'],[8,'8th'],[16,'16th'],[32,'32nd'],[64,'64th']];
const KEYS=[-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7], TIMES=['2/4','3/4','4/4','5/4','2/2','3/8','6/8','9/8','12/8'];
function editor(){ const E=$('ed'); if(!sel){E.hidden=true;return;} const b=song.bars[sel.i],n=b.notes[sel.j]; if(!n){sel=null;E.hidden=true;return;} E.hidden=false; const B=(a,t,on,lab)=>`<button data-a="${a}"${on===undefined?'':` aria-pressed="${!!on}"`}${lab?` aria-label="${lab}"`:''}>${t}</button>`; const S=(id,lab,L,v)=>`<select id="${id}" aria-label="${lab}">${L.map(o=>`<option value="${o[0]}"${String(o[0])===String(v)?' selected':''}>${o[1]}</option>`).join('')}</select>`; const nav=b.jump?b.jump+(b.al||''):b.segno?'segno':b.tocoda?'tocoda':b.coda?'coda':b.fine?'fine':''; const T=b.time.join('/'); const kd=INST[set.inst].kind;
  E.innerHTML=`<div><strong>Bar ${sel.i+1}: ${n.r?'rest':Music.nameOf(n)+n.o}</strong>${B('prev','◀',undefined,'Previous note')}${B('next','▶',undefined,'Next note')}${B('close','Done')}</div>
  ${n.r?'':`<div><span>Pitch</span>${B('up','Up')}${B('down','Down')}${B('a-1','♭',n.a===-1,'Flat')}${B('a0','♮',n.a===0,'Natural')}${B('a1','♯',n.a===1,'Sharp')}${B('tie','Tie to next',n.tie)}</div>`}
  <div><span>Length</span>${LEN.map(l=>B('l'+l[0],l[1],!n.full&&n.b===l[0])).join('')}${B('dot','Dot',n.dots)}${B('trip','Triplet',n.t)}</div>
  <div><span>Note</span>${B('rest',n.r?'Make a note':'Make a rest')}${B('add','Add after')}${B('del','Delete')}</div>
  ${n.r?'':`<div><span>${kd==='slide'?'Position':'Valves'}</span>${Music.choices(n,set.inst).map(f=>B('f'+f,f==='0'?'Open':Music.label(f),n.fg===f)).join('')}${n.f&&n.f[kd]?B('fx','Automatic'):''}</div>`}
  <div><span>Marks</span>${S('eDyn','Dynamic',[['','No dynamic'],...'ppp pp p mp mf f ff fff fp sfz'.split(' ').map(d=>[d,d])],n.dyn||'')}${S('eHp','Louder or softer',[['','No hairpin'],['<','Louder from here'],['>','Softer from here'],['e','Ends here']],n.hp||(n.hpe?'e':''))}${n.r?'':S('eArt','Style',[['','No accent'],['stac','Staccato'],['acc','Accent'],['ten','Tenuto'],['marc','Marcato'],['port','Portato']],n.art||'')}${B('ferm','Fermata',n.ferm)}${n.r?'':B('ss','Slur from',n.ss)+B('se','Slur to',n.se)}${S('eTmp','Tempo change',[['','No tempo change'],['rit','rit.'],['accel','accel.'],['atempo','a tempo'],...(typeof n.tmp==='number'?[[n.tmp,'♩ = '+n.tmp]]:[])],n.tmp||'')}</div>
  <div><span>Bar on</span><select id="eKey" aria-label="Key from this bar">${KEYS.map(k=>`<option value="${k}"${k===b.key?' selected':''}>${k===0?'No sharps or flats':Math.abs(k)+(k>0?' sharp':' flat')+(Math.abs(k)>1?'s':'')}</option>`).join('')}</select><select id="eTime" aria-label="Time from this bar">${(TIMES.includes(T)?TIMES:[T,...TIMES]).map(t=>`<option${t===T?' selected':''}>${t}</option>`).join('')}</select>${B('rs','Repeat from here',b.rs)}${B('re','Repeat back',b.re)}${S('eNav','Jump signs',[['','No jump sign'],['segno','Segno'],['tocoda','To Coda'],['coda','Coda starts'],['fine','Fine'],['DC','D.C.'],['DCfine','D.C. al Fine'],['DCcoda','D.C. al Coda'],['DS','D.S.'],['DSfine','D.S. al Fine'],['DScoda','D.S. al Coda']],nav)}</div>`;
  const put=(id,f)=>{ const x=$(id); if(x) x.onchange=()=>{ snap(); f(x.value); changed(); }; }; const kv=(k,v)=>{ if(v) n[k]=v; else delete n[k]; };
  put('eDyn',v=>kv('dyn',v)); put('eArt',v=>kv('art',v)); put('eTmp',v=>kv('tmp',/^\d+$/.test(v)?+v:v)); put('eHp',v=>{ delete n.hp; delete n.hpt; delete n.hpe; if(v==='e') n.hpe=1; else if(v) n.hp=v; });
  put('eNav',v=>{ for(const k of ['segno','tocoda','coda','fine','jump','al']) delete b[k]; if(/^D/.test(v)){ b.jump=v.slice(0,2); if(v.length>2) b.al=v.slice(2); } else if(v) b[v]=1; });
  const span=(f,same)=>{ snap(); const old=JSON.stringify(same(b)); for(let i=sel.i;i<song.bars.length&&JSON.stringify(same(song.bars[i]))===old;i++) f(song.bars[i]); changed(); };
  $('eKey').onchange=e=>{const v=+e.target.value;span(x=>x.key=v,x=>x.key);}; $('eTime').onchange=e=>{const v=e.target.value.split('/').map(Number);span(x=>x.time=v.slice(),x=>x.time);}; }
const snap=()=>{ undo.push(JSON.stringify(song.bars)); if(undo.length>60) undo.shift(); };
function changed(){ refresh(); editor(); reveal(); persist(); }
$('undo').onclick=()=>{ if(!undo.length) return; song.bars=JSON.parse(undo.pop()); sel=null; $('ed').hidden=true; changed(); };
$('ed').onclick=e=>{ const a=e.target.closest('[data-a]'); if(a) act(a.dataset.a); };
function act(a){ const b=song.bars[sel.i],n=b.notes[sel.j]; const step=d=>{ let {i,j}=sel; j+=d; while(j<0||j>=song.bars[i].notes.length){ i+=d; if(i<0||i>=song.bars.length) return; j=d>0?0:song.bars[i].notes.length-1; } const g=groupOf(sel.i)!==groupOf(i); pick({i,j},g); };
  if(a==='close') return pick(null); if(a==='prev') return step(-1); if(a==='next') return step(1); snap(); delete n.warn;
  if((a==='up'||a==='down')&&!n.r){ const d=n.o*7+Music.LET.indexOf(n.s)+(a==='up'?1:-1); n.s=Music.LET[d%7]; n.o=Math.floor(d/7); delete n.acc; }
  else if(/^a-?\d/.test(a)){ const v=+a.slice(1); delete n.acc; Music.derive(song); if(n.a!==v) n.acc=v; }
  else if(a==='tie'){ n.tie=n.tie?0:1; const q=b.notes[sel.j+1]||(song.bars[sel.i+1]||{notes:[]}).notes[0]; if(n.tie&&!(q&&!q.r&&q.s===n.s&&q.o===n.o)){ n.tie=0; undo.pop(); toast('A tie needs the same note straight after it.'); return; } }
  else if(/^l\d/.test(a)){ n.b=+a.slice(1); delete n.full; } else if(a==='dot') {n.dots=n.dots?0:1; delete n.full;} else if(a==='trip') {n.t=n.t?0:1; delete n.full;}
  else if(a==='rest'){ if(n.r){ delete n.r; delete n.full; let q=null; song.bars.slice(0,sel.i+1).forEach((x,i)=>x.notes.forEach((y,j)=>{ if(!y.r&&(i<sel.i||j<sel.j)) q=y; })); n.s=q?q.s:b.clef==='G'?'B':'D'; n.o=q?q.o:b.clef==='G'?4:3; } else { n.r=1; for(const k of ['s','o','acc','tie','f','fg','art','ss','se','breath'])delete n[k]; } }
  else if(a==='add'){ const c={b:n.full?4:n.b,dots:0,t:n.t}; if(n.r) c.r=1; else {c.s=n.s;c.o=n.o;} if(n.x!==undefined){const q=b.notes[sel.j+1]; c.x=q&&q.x!==undefined?(n.x+q.x)/2:n.x+(b.S||5)*2.5;c.y=n.y;} b.notes.splice(sel.j+1,0,c); sel={i:sel.i,j:sel.j+1}; }
  else if(a==='del'){ b.notes.splice(sel.j,1); if(!b.notes.length) b.notes.push({r:1,full:1,b:1,dots:0}); sel={i:sel.i,j:Math.max(0,sel.j-1)}; }
  else if(a==='fx'){ if(n.f) delete n.f[INST[set.inst].kind]; } else if(/^f\d/.test(a)){ n.f=Object.assign({},n.f,{[INST[set.inst].kind]:a.slice(1)}); }
  else if(a==='ferm'||a==='ss'||a==='se'){ if(n[a]) delete n[a]; else n[a]=1; } else if(a==='rs') b.rs=b.rs?0:1; else if(a==='re') b.re=b.re?0:1; changed(); }

/* ---- opening files ---- */
$('openBtn').onclick=async()=>{ stop(); $('err').hidden=true; $('openDlg').showModal(); await library(); };
async function library(){ const L=((await DB.all())||[]).filter(r=>r.id!=='demo').sort((a,b)=>b.when-a.when); $('lib').innerHTML=L.map(r=>`<li><button data-id="${esc(r.id)}">${esc(r.title||'Untitled')}<small>${esc(INST[r.set.inst].name)}, opened ${new Date(r.when).toLocaleDateString(undefined,{day:'numeric',month:'short'})}</small></button><button data-del="${esc(r.id)}" aria-label="Remove ${esc(r.title||'Untitled')}">Remove</button></li>`).join('')+'<li><button data-id="demo">Jingle Bells<small>Example tune</small></button></li>'; }
$('lib').onclick=async e=>{ const d=e.target.closest('[data-del]'),o=e.target.closest('[data-id]'); if(d){ if(d.dataset.sure){ await DB.del(d.dataset.del); if(rec.id===d.dataset.del) use(demoRec()); library(); } else { d.dataset.sure=1; d.textContent='Sure?'; } return; } if(o){ const r=o.dataset.id==='demo'?demoRec():await DB.get(o.dataset.id); if(r){ r.when=Date.now(); use(r); $('openDlg').close(); } } };
const demoRec=()=>({id:'demo',title:'Jingle Bells',when:Date.now(),song:Music.demo()});
$('file').onchange=()=>{ const f=$('file').files[0]; $('file').value=''; if(f) take(f); };
for(const t of ['dragover','drop','dragleave']) document.addEventListener(t,e=>{ e.preventDefault(); $('drop').classList.toggle('over',t==='dragover'); if(t==='drop'&&e.dataTransfer.files[0]){ if(!$('openDlg').open) $('openBtn').click(); take(e.dataTransfer.files[0]); } });
const fail=t=>{ $('toast').hidden=true; $('err').textContent=t; $('err').hidden=false; if(!$('openDlg').open) $('openDlg').showModal(); };
async function take(f){ $('err').hidden=true; const buf=await f.arrayBuffer(), h=new Uint8Array(buf.slice(0,5)), isPdf=h[0]===37&&h[1]===80&&h[2]===68&&h[3]===70; const id='s'+Date.now(), base=f.name.replace(/\.[^.]+$/,''); toast('Reading the score…',60000);
  try{ if(isPdf){ let r; const pd=buf.slice(0); try{ rec.voice=undefined; r=await readPdf(pd); }catch(e){ if(e.message==='net') return fail('The PDF reader could not load. Check your internet connection and try again.'); if(e.name==='PasswordException') return fail('This PDF is locked with a password. Save an unlocked copy and open that.'); console.error(e); return fail('This PDF could not be opened. Try exporting it again, or open the MusicXML file instead.'); }
      if(r.scan) return fail('This PDF is a scan or photo, so there are no notes in it to read. Open the MusicXML file, or export the PDF straight from the notation program.'); if(r.empty) return fail('No music was found in this PDF. If it is a score, export it as MusicXML and open that file.');
      finishOpen({id,when:Date.now(),pdf:pd,song:r},base,id); }
    else { const s=await Music.readXml(buf); if(!s.bars.length) throw Error('This file has no music in it.'); finishOpen({id,when:Date.now(),xml:buf,song:s},base,id); } }
  catch(e){ console.error(e); fail(/not a MusicXML|no music/.test(e.message)?e.message:'This file could not be read. Open a PDF exported from a notation program, or a MusicXML file.'); } }
async function readPdf(buf,part){ const lib=await pdfjs(); const d=await lib.getDocument({data:new Uint8Array(buf.slice(0)),disableFontFace:true,isEvalSupported:false,verbosity:0}).promise; return Reader.readPdf(d,lib.OPS,{part,voice:rec&&rec.voice,prefer:mem.get('inst'),progress:(i,n)=>{ if(n>1) toast(`Reading page ${i} of ${n}…`,60000); }}); }
function finishOpen(r,base){ if(!r.song.title||r.song.title==='Untitled') r.song.title=base; $('toast').hidden=true; if($('openDlg').open) $('openDlg').close(); use(r,'check'); if(r.song.parts>1){ $('setupBtn').click(); toast(`${r.song.parts} parts found. Choose yours.`,5000); } }

/* ---- setup ---- */
$('inst').innerHTML=Object.entries(INST).map(([k,v])=>`<option value="${k}">${v.name}</option>`).join('');
$('src').innerHTML='<option value="auto">Automatic</option>'+Object.entries(INST).filter(([k])=>k!=='trombone').map(([k,v])=>`<option value="${k}">Treble clef for ${v.short}</option>`).join('')+'<option value="concert">Concert pitch (sounds as printed)</option>';
$('bpm').innerHTML=Array.from({length:45},(_,i)=>40+i*4).map(v=>`<option>${v}</option>`).join('');
function fillSetup(){ const I=INST[set.inst]; $('inst').value=set.inst; $('src').value=set.src||'auto'; const G=song.bars.some(b=>b.clef==='G'); $('srcRow').hidden=!G; const k=song.concert?'concert':song.src||set.inst; $('srcNote').textContent=(set.src||'auto')!=='auto'?'':typeof song.srcTr==='number'?'Taken from the file.':k==='concert'?'Taken as concert pitch.':'Taken as a part for '+INST[k].short+'.'; $('readRow').hidden=!!I.home; $('read').value=I.home?'auto':set.read||'auto';
  $('chart').textContent=I.kind==='slide'?'B♭ 1, F 1, C 6 or 3, D 4 or 1, E♭ 3, G 4, A 2: the standard positions.':Music.describe(song,set)+(/Treble/.test(Music.describe(song,set))?', D 1-3, E 1-2, G open, A 1-2, B 2.':I.base%12===3?', F 1, G open, A 2, C 1-2.':', C 1-3, D 1-2, E♭ 1, G 1-2, A 2.');
  $('oct').value=set.oct; $('octNote').textContent=set.oct==='auto'?(song.oct?`Now sounding ${['','one octave','two octaves','three octaves'][Math.abs(song.oct)]} ${song.oct>0?'above':'below'} the written notes, to fit the instrument.`:'Now sounding where written.'):''; if(![...$('bpm').options].some(o=>+o.value===song.tempo)) $('bpm').add(new Option(song.tempo,song.tempo),0); $('bpm').value=song.tempo; $('follow').checked=!set.plain; $('voice').value=rec.voice||'hi'; $('voiceRow').hidden=!rec.pdf;
  $('partRow').hidden=!(song.parts>1); if(song.parts>1) $('part').innerHTML=Array.from({length:song.parts},(_,i)=>`<option value="${i}"${i===(song.part??rec.part??0)?' selected':''}>${esc((song.partNames&&song.partNames[i])||'Line '+(i+1)+' from the top')}</option>`).join(''); }
$('setupBtn').onclick=()=>{ stop(); fillSetup(); $('setupDlg').showModal(); };
const chg=f=>()=>{ f(); refresh(true); fillSetup(); persist(); };
$('inst').onchange=chg(()=>{ set.inst=$('inst').value; mem.set('inst',set.inst); if(/valve|trombone/.test(set.inst)) mem.set('tbn',set.inst); }); $('src').onchange=chg(()=>{set.src=$('src').value;}); $('read').onchange=chg(()=>{set.read=$('read').value;}); $('oct').onchange=chg(()=>{const v=$('oct').value;set.oct=v==='auto'?v:+v;}); $('bpm').onchange=chg(()=>{song.tempo=+$('bpm').value;});
$('follow').onchange=chg(()=>{set.plain=$('follow').checked?0:1;});
async function reread(){ const p=song.parts>1?+$('part').value:0; toast('Reading that part…',60000); try{ const s=rec.pdf?await readPdf(rec.pdf,p):await Music.readXml(rec.xml,p); if(!s.tempo) s.tempo=song.tempo; if(!s.title) s.title=song.title; rec.part=p; rec.song=s; rec.set=Object.assign({},set,{oct:'auto',src:'auto',read:'auto',inst:pickInst(s.inst)||set.inst}); $('toast').hidden=true; if($('setupDlg').open) $('setupDlg').close(); groups0=null; use(rec,'check'); }catch(e){ console.error(e); toast('That part could not be read. Check your connection and try again.'); } }
$('part').onchange=reread; $('voice').onchange=()=>{ rec.voice=$('voice').value; reread(); };
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('tabPlay').onclick=()=>show('play'); $('tabCheck').onclick=()=>show('check');

/* ---- fingered PDF ---- */
async function makePdf(){ await need(PDFLIB); const P=window.PDFLib; const out=rec.pdf?await P.PDFDocument.load(rec.pdf.slice(0),{ignoreEncryption:true}):await P.PDFDocument.create(); const bold=await out.embedFont(P.StandardFonts.HelveticaBold), col=P.rgb(.72,.1,.08);
  if(rec.pdf&&song.sys.length){ const d=await openDoc(), inv=[]; for(let i=1;i<=d.numPages;i++){ const v=(await d.getPage(i)).getViewport({scale:1}); inv.push(v); }
    const items=[]; Music.chains(song).forEach(c=>{ const g=c.map(([i,j])=>({b:song.bars[i],n:song.bars[i].notes[j]})); const f=g[0]; if(f.n.x===undefined) return; const same=g.filter(q=>q.b.sys===f.b.sys&&q.n.x!==undefined); items.push({sys:f.b.sys,x:(f.n.x+same[same.length-1].n.x)/2,f:f.n.fg,b:f.b}); });
    const by={}; items.forEach(t=>(by[t.sys]=by[t.sys]||[]).push(t)); const pages=out.getPages();
    for(const id in by){ const L=by[id].sort((a,b)=>a.x-b.x),y=song.sys.find(s=>s.id===+id),S=y.S,size=S*1.75; const W=(f,t)=>bold.widthOfTextAtSize(Music.label(f,t),size); let tight=false; for(let k=0;k+1<L.length;k++) if((W(L[k].f)+W(L[k+1].f))/2+S*.3>L[k+1].x-L[k].x) tight=true;
      const obs=(y.obs||[]); const next=song.sys.filter(s=>s.page===y.page&&s.top>y.bot).reduce((a,s)=>Math.min(a,s.top),1e9); let best=null; for(let o=1.1;o<9;o+=.35){ const t=y.bot+o*S,b=t+size*.76; if(b>next-S*2.2&&best) break; let hit=0; for(const q of L){ const w=W(q.f,tight)/2+S*.12; if(obs.some(r=>r[0]<q.x+w&&r[2]>q.x-w&&r[1]<b+S*.12&&r[3]>t-S*.12)) hit++; } const c=hit+o*.02; if(!best||c<best.c) best={c,b,hit}; if(!hit) break; }
      const pg=pages[y.page],v=inv[y.page]; for(const q of L){ const t=Music.label(q.f,tight),w=W(q.f,tight); const [px,py]=v.convertToPdfPoint(q.x-w/2,best.b); pg.drawText(t,{x:px,y:py,size,font:bold,color:col,rotate:P.degrees(v.rotation)}); } } }
  else { const W=595,H=842,m=42; let pg=null,y=0; const safe=s=>String(s).replace(/♭/g,'b').replace(/♯/g,'#').replace(/[–—]/g,'-').replace(/♩ = /g,'Tempo ').replace(/[^\x20-\x7e\xa0-\xff]/g,''); const page=()=>{pg=out.addPage([W,H]);y=H-m;}; page(); const T=safe(song.title||''); pg.drawText(T,{x:Math.max(m,(W-bold.widthOfTextAtSize(T,20))/2),y:y-14,size:20,font:bold}); y-=34; const nm=safe(song.name||INST[set.inst].name); pg.drawText(nm,{x:(W-bold.widthOfTextAtSize(nm,11))/2,y,size:11,font:bold}); y-=14; const s=5.6,w=W-2*m,ink=P.rgb(0,0,0);
    const PK=Engrave.pack(shown,w/s,0,song.bars.length,5); PK.forEach((ix,k)=>{ const L=Engrave.line(shown,ix,w,s,{last:k===PK.length-1}); if(y-L.h<m) page(); const X=v=>m+v,Y=v=>y-v; for(const o of L.ops){ if(o[0]==='g') pg.drawSvgPath(flip(GLYPHS[o[1]][0]),{x:X(o[2]),y:Y(o[3]),scale:o[4]/250,color:ink}); else if(o[0]==='l') pg.drawLine({start:{x:X(o[1]),y:Y(o[2])},end:{x:X(o[3]),y:Y(o[4])},thickness:o[5],color:ink}); else if(o[0]==='p') pg.drawSvgPath('M'+o[1].join(' ')+'Z',{x:m,y,color:ink}); else if(o[0]==='c'){ const [,a,b,c,h,t]=o,q=(c-a)*.25; pg.drawSvgPath(`M${a} ${b}C${a+q} ${b+h} ${c-q} ${b+h} ${c} ${b}C${c-q} ${b+h+t*Math.sign(h)} ${a+q} ${b+h+t*Math.sign(h)} ${a} ${b}Z`,{x:m,y,color:ink}); } else { const tx=safe(o[1]),wd=bold.widthOfTextAtSize(tx,o[4]); pg.drawText(tx,{x:X(o[2])-wd/2,y:Y(o[3]),size:o[4],font:bold,color:o[0]==='f'?col:ink}); } } y-=L.h+10; }); }
  // a document with many parts: keep only the pages of this one
  if(rec.pdf&&song.sys.length&&song.parts>1){ const keep=new Set(song.sys.map(y=>y.page)); for(let i=out.getPageCount()-1;i>=0;i--) if(!keep.has(i)) out.removePage(i); }
  return out.save(); }
/* font outlines have y upwards; the PDF helper expects y downwards */
const flipC={}; const flip=d=>flipC[d]||(flipC[d]=d.replace(/([MLHVCQSTZ])([^MLHVCQSTZ]*)/g,(_,c,a)=>{ const v=(a.match(/-?\d*\.?\d+/g)||[]).map(Number); return c+(c==='H'?v:c==='V'?v.map(n=>-n):v.map((n,i)=>i%2?-n:n)).join(' '); }));
$('save').onclick=async()=>{ $('save').disabled=true; try{ const dl=window.claude&&claude.use?await Promise.race([claude.use('downloads'),new Promise(r=>setTimeout(r,8000,null))]):null; const bytes=await makePdf(), blob=new Blob([bytes],{type:'application/pdf'}), name=[song.title||'score',song.parts>1?song.name:''].filter(Boolean).join(' - ').replace(/♭/g,'b').replace(/[^\p{L}\p{N} _-]/gu,'').trim()+' - fingered.pdf';
    if(dl) await dl.save({filename:name,data:blob}); else { const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=name; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),20000); } }
  catch(e){ console.error(e); if(!/declin|cancel|denied/i.test(e.code+e.message)) toast(e.message==='net'?'The PDF writer could not load. Check your connection.':'The PDF could not be saved.'); } $('save').disabled=false; };

let rw=innerWidth,rh=innerHeight; addEventListener('resize',()=>{ if(innerWidth===rw&&Math.abs(innerHeight-rh)<90) return; rw=innerWidth; rh=innerHeight; lay=null; if(view==='play') paint(true); else if(song) groups.forEach((g,k)=>drawGroup(k)); });
document.addEventListener('visibilitychange',()=>{ if(document.hidden) stop(); });
icon(); use(demoRec()); const last=mem.get('last'); if(last&&last!=='demo') DB.get(last).then(r=>{ if(r&&r.song&&!playing&&rec.id==='demo') use(r); });
window.BrassApp={take,makePdf,get song(){return song;},get set(){return set;},get tick(){return tick;},refresh};
}
